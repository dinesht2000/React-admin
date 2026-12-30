import csv
import io
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError
from app.core.security import create_access_token
from app.db.models import User
from app.db.session import SessionLocal, engine
from app.main import app

NEW_USER = {"name": "Chen Li", "email": "Chen_1@Example.com", "password": "pw", "role": "developer"}


def upload(client, headers, content, name="users.csv"):
    data = content if isinstance(content, bytes) else content.encode()
    return client.post("/users/upload-csv", headers=headers, files={"file": (name, data)})


# Sessions

def test_login_ignores_email_case_and_rejects_bad_or_inactive_accounts(client, auth, db):
    login = lambda username, password: client.post("/auth/login", json={"username": username, "password": password})
    assert login(" Admin@Example.com ", "secret1").status_code == 200
    assert login("admin@example.com", "wrong").status_code == 401
    db.query(User).filter(User.email == "end_user@example.com").update({"status": "inactive"})
    db.commit()
    assert login("end_user@example.com", "secret1").status_code == 403


@pytest.mark.parametrize("header", [None, "Bearer", "Bearer ", "Bearer nonsense"])
def test_requests_without_a_valid_token_are_401(client, header):
    assert client.get("/users", headers={"Authorization": header} if header else {}).status_code == 401


@pytest.mark.parametrize("change", ["delete", {"status": "inactive"}, {"account_role": "admin"}])
def test_token_stops_working_when_the_account_changes(client, auth, user_id, change):
    admin, target = auth("admin"), auth("corporate_admin")
    url = f"/users/{user_id('corporate_admin')}"
    assert client.get("/users", headers=target).status_code == 200
    response = client.delete(url, headers=admin) if change == "delete" else client.put(url, headers=admin, json=change)
    assert response.status_code == 200
    assert client.get("/users", headers=target).status_code == 401


def test_token_stops_working_when_the_password_changes(client, auth, user_id):
    admin, old = auth("admin"), auth("end_user")
    url = f"/users/{user_id('end_user')}"
    assert client.put(url, headers=admin, json={"password": "new"}).status_code == 200
    response = client.get("/users", headers=old)
    assert (response.status_code, response.json()["detail"]) == (401, "Your password has changed. Please sign in again.")
    assert client.get("/users", headers=admin).status_code == 200


def test_forged_expired_and_incomplete_tokens_are_401(client, auth, user_id):
    claims = jwt.get_unverified_claims(auth("admin")["Authorization"].removeprefix("Bearer "))
    status = lambda token: client.get("/users", headers={"Authorization": f"Bearer {token}"}).status_code
    hour = timedelta(hours=1)
    assert status(create_access_token(claims, hour)) == 200
    assert status(jwt.encode(claims, "another key")) == 401
    assert status(create_access_token(claims, -hour)) == 401
    for missing in ("sub", "account_role", "pwd"):
        assert status(create_access_token({k: v for k, v in claims.items() if k != missing}, hour)) == 401


# Roles

@pytest.mark.parametrize("role", ["corporate_admin", "end_user"])
def test_only_admin_can_create_delete_import_and_export(client, auth, user_id, role):
    headers = auth(role)
    assert client.post("/users", headers=headers, json=NEW_USER).status_code == 403
    assert client.delete(f"/users/{user_id('admin')}", headers=headers).status_code == 403
    assert upload(client, headers, "name,email,password\n").status_code == 403
    assert client.get("/users/export-csv", headers=headers).status_code == 403


def test_corporate_admin_can_only_change_the_job_role(client, auth, user_id):
    headers, url = auth("corporate_admin"), f"/users/{user_id('end_user')}"
    put = lambda body: client.put(url, headers=headers, json=body)
    assert put({"role": "manager"}).json()["role"] == "manager"
    assert put({"role": None}).json()["role"] is None
    for body in ({}, {"name": "New Name"}, {"role": "manager", "status": "inactive"}, {"role": None, "account_role": "admin"}):
        assert put(body).status_code == 403
    after = client.get(url, headers=headers).json()
    assert (after["name"], after["role"], after["status"], after["account_role"]) == ("end_user", None, "active", "end_user")


def test_end_user_cannot_update(client, auth, user_id):
    assert client.put(f"/users/{user_id('end_user')}", headers=auth("end_user"), json={"role": "manager"}).status_code == 403


def test_admin_cannot_remove_their_own_access(client, auth, user_id):
    headers, url = auth("admin"), f"/users/{user_id('admin')}"
    assert client.delete(url, headers=headers).status_code == 400
    assert client.put(url, headers=headers, json={"status": "inactive"}).status_code == 400
    assert client.put(url, headers=headers, json={"account_role": "end_user"}).status_code == 400
    # The form sends the unchanged values along
    assert client.put(url, headers=headers, json={"name": "Boss", "status": "active", "account_role": "admin"}).status_code == 200


@pytest.mark.parametrize("remove", ["delete", "deactivate", "demote"])
def test_two_admins_removing_each_other_leave_one(client, auth, db, remove):
    # Both requests pass authentication, then wait for the lock held here
    other = client.post("/users", headers=auth("admin"), json={
        "name": "Other", "email": "other@example.com", "password": "secret1", "account_role": "admin",
    }).json()["id"]
    first = str(db.query(User.id).filter(User.email == "admin@example.com").scalar())
    db.commit()

    def attack(headers, target):
        http = TestClient(app)
        if remove == "delete":
            return http.delete(f"/users/{target}", headers=headers).status_code
        change = {"status": "inactive"} if remove == "deactivate" else {"account_role": "end_user"}
        return http.put(f"/users/{target}", headers=headers, json=change).status_code

    a, b = auth("admin"), auth("other")
    with SessionLocal() as blocker, ThreadPoolExecutor(2) as pool:
        blocker.execute(text("SELECT id FROM users FOR UPDATE"))
        attacks = [pool.submit(attack, a, other), pool.submit(attack, b, first)]
        waiting = text("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")
        deadline = time.monotonic() + 10
        while db.execute(waiting).scalar() < 2 and time.monotonic() < deadline:
            db.rollback()  # a transaction sees one snapshot of the activity
            time.sleep(0.05)
        reached = db.execute(waiting).scalar()
        blocker.rollback()
        statuses = sorted(f.result() for f in attacks)
    assert reached == 2
    assert statuses == [200, 401]
    db.rollback()
    assert db.query(User).filter(User.account_role == "admin", User.status == "active").count() == 1


# Server errors

@pytest.mark.parametrize("error", [OperationalError("SELECT secret", {}, Exception("db is down")), RuntimeError("secret")])
def test_unhandled_errors_are_readable_by_the_browser_and_logged(client, auth, monkeypatch, caplog, error):
    headers = {**auth("admin"), "Origin": "http://localhost:3000"}

    def fail(*args):
        raise error

    monkeypatch.setattr("app.api.v1.users.export_users_to_csv", fail)
    response = client.get("/users/export-csv", headers=headers)
    assert response.status_code == 500
    assert response.json() == {"detail": "The server had a problem. Please try again later."}
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert caplog.records[-1].exc_info[1] is error


def test_nul_characters_are_422(client, auth):
    assert client.post("/auth/login", json={"username": "admin@example.com", "password": "a\0"}).status_code == 422
    assert client.post("/auth/login", json={"username": "a\0", "password": "a"}).status_code == 422
    assert client.get("/users", headers=auth("admin"), params={"search": "a\0"}).status_code == 422


# Create and update

def test_create_then_update(client, auth):
    headers = auth("admin")
    created = client.post("/users", headers=headers, json=NEW_USER).json()
    assert created["email"] == "chen_1@example.com"
    assert "password" not in created
    assert created["created_at"].endswith("Z")
    assert client.post("/users", headers=headers, json=NEW_USER).status_code == 400

    url = f"/users/{created['id']}"
    assert client.put(url, headers=headers, json={"email": "admin@example.com"}).status_code == 400
    updated = client.put(url, headers=headers, json={"role": None, "password": None, "name": "José O'Brien"}).json()
    assert (updated["role"], updated["name"]) == (None, "José O'Brien")

    login = lambda pw: client.post("/auth/login", json={"username": NEW_USER["email"], "password": pw}).status_code
    assert login("pw") == 200  # a null password left it alone
    client.put(url, headers=headers, json={"password": "pw2"})
    assert (login("pw"), login("pw2")) == (401, 200)


@pytest.mark.parametrize("bad", [
    {"name": "<script>"}, {"name": " a "}, {"email": "nope"}, {"password": " pw"}, {"password": ""}, {"password": "a\0b"}, {"role": "wizard"},
])
def test_invalid_input_is_422(client, auth, bad):
    assert client.post("/users", headers=auth("admin"), json={**NEW_USER, **bad}).status_code == 422


# List and export

def test_search_treats_wildcards_as_text(client, auth):
    headers = auth("admin")
    client.post("/users", headers=headers, json=NEW_USER)
    total = lambda search: client.get("/users", headers=headers, params={"search": search}).json()["total"]
    assert total("chen_1@") == 1
    assert total("%") == 0


@pytest.mark.parametrize("path", ["/users", "/users/export-csv"])
@pytest.mark.parametrize("params", [{"sort_field": "password"}, {"sort_field": "metadata"}, {"role": "wizard"}])
def test_bad_sort_and_filter_are_400(client, auth, path, params):
    assert client.get(path, headers=auth("admin"), params=params).status_code == 400


def test_list_and_export_sort_both_ways_and_default_to_newest_first(client, auth):
    headers = auth("admin")
    client.post("/users", headers=headers, json=NEW_USER)

    def names(**params):
        listed = [u["name"] for u in client.get("/users", headers=headers, params=params).json()["items"]]
        export = client.get("/users/export-csv", headers=headers, params=params).text
        assert [r["name"] for r in csv.DictReader(io.StringIO(export))] == listed
        return listed

    ascending = names(sort_field="email", sort_order="asc")
    assert ascending == ["admin", "Chen Li", "corporate_admin", "end_user"]
    assert names(sort_field="email") == ascending
    assert names(sort_field="email", sort_order="desc") == ascending[::-1]
    assert names()[0] == "Chen Li"


def test_pages_do_not_overlap_when_sort_values_are_equal(client, auth):
    headers = auth("admin")
    page = lambda n: client.get("/users", headers=headers, params={"sort_field": "status", "page_size": 1, "page": n}).json()
    assert len({page(n)["items"][0]["id"] for n in (1, 2, 3)}) == 3


def test_export_applies_filters_and_neutralises_formulas(client, auth, db):
    db.add(User(name="=1+1", email="+x@example.com", password="x", role="manager"))
    db.commit()
    response = client.get("/users/export-csv", headers=auth("admin"), params={"role": "manager"})
    assert response.status_code == 200
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert [(r["name"], r["email"]) for r in rows] == [("'=1+1", "'+x@example.com")]
    assert rows[0]["created_at"].endswith("Z")


# Import

def test_upload_reports_bad_rows_by_line_and_keeps_good_ones(client, auth):
    result = upload(client, auth("admin"), (
        "\ufeffName,email,password,role,status\n"      # byte order mark, as written by Excel
        "Asha Rao,asha@example.com,pw,Manager,active\n"
        "\n"                                           # blank line still counts for line numbers
        "Short Row,short@example.com,pw\n"
        "Only Name\n"
        "Extra Cells,extra@example.com,pw,manager,active,surprise\n"
        "Bad Row,nope,pw,wizard,active\n"
        "Asha Again,ASHA@example.com,pw,,\n"
    ), name="USERS.CSV").json()
    assert (result["total_rows"], result["users_created"]) == (6, 2)
    errors = {e["row"]: " ".join(e["errors"]) for e in result["errors"]}
    assert set(errors) == {5, 6, 7, 8}
    assert "email" in errors[5] and "password" in errors[5]
    assert "more cells" in errors[6]
    assert "email" in errors[7] and "role" in errors[7]
    assert errors[8] == "Email already registered"


@pytest.mark.parametrize("content, expected", [
    ("name,email\nA B,a@example.com\n", "Missing required column: password"),
    ("name,email,password,shoe\n", "Unknown columns found: shoe"),
    (b"\xff\xfe\x00", "Invalid CSV format"),
])
def test_unusable_file_creates_nothing(client, auth, content, expected):
    result = upload(client, auth("admin"), content).json()
    assert result["users_created"] == 0
    assert expected in result["errors"][0]["errors"][0]


def test_upload_rejects_empty_and_non_csv_files(client, auth):
    headers = auth("admin")
    assert upload(client, headers, "").status_code == 400
    assert upload(client, headers, "x", name="users.txt").status_code == 400


@pytest.mark.parametrize("content, expected", [
    ("name,email,password,Name\n", "Duplicate column headers found: name"),
    (",,\nA B,a@example.com,pw\n", "CSV file has no headers"),
])
def test_bad_headers(client, auth, content, expected):
    assert upload(client, auth("admin"), content).json()["errors"][0]["errors"][0] == expected


def test_a_trailing_comma_in_the_header_is_harmless(client, auth):
    assert upload(client, auth("admin"), "name,email,password,\nA B,a@example.com,pw,\n").json()["users_created"] == 1


def test_upload_limits(client, auth, db):
    headers = auth("admin")
    before = db.query(User).count()
    assert "5MB" in upload(client, headers, b"x" * (5 * 1024 * 1024 + 1)).json()["detail"]
    rows = "".join(f"User {i},u{i}@example.com,pw\n" for i in range(501))
    result = upload(client, headers, "name,email,password\n" + rows).json()
    assert result["users_created"] == 0
    assert "at most 500" in result["errors"][0]["errors"][0]
    assert db.query(User).count() == before


def test_one_failing_row_does_not_stop_the_import(client, auth, caplog):
    def fail_on_second(conn, cursor, statement, parameters, context, executemany):
        if statement.startswith("INSERT") and parameters["email"] == "b@example.com":
            raise OperationalError(statement, parameters, Exception("secret"))

    event.listen(engine, "before_cursor_execute", fail_on_second)
    try:
        result = upload(client, auth("admin"), (
            "name,email,password\nA A,a@example.com,pw\nB B,b@example.com,pw\nN N,n@example.com,a\0b\nC C,c@example.com,pw\n"
        )).json()
    finally:
        event.remove(engine, "before_cursor_execute", fail_on_second)
    assert (result["total_rows"], result["users_created"]) == (4, 2)
    assert result["errors"] == [
        {"row": 3, "errors": ["This row could not be saved. Please try it again."]},
        {"row": 4, "errors": ["password: Password contains invalid characters"]},
    ]
    assert "could not save a row" in caplog.text


def test_an_export_with_a_byte_order_mark_can_be_read_back(client, auth):
    # The UI adds the mark for Excel. An export has no passwords, so it is refused, but for that reason only.
    headers = auth("admin")
    export = client.get("/users/export-csv", headers=headers).text
    errors = upload(client, headers, "\ufeff" + export).json()["errors"][0]["errors"]
    assert errors[0] == "Missing required column: password"
    assert "Unknown columns found: id, created_at, updated_at." in errors[1]
