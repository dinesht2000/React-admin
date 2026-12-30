import os

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ProgrammingError

# Point the app at a separate database, on the same server, before it is imported
TEST_DB = "fastapi_test"
url = make_url(os.getenv("DATABASE_URL", "postgresql+psycopg2://postgres:postgres@localhost:5432/fastapi_db"))
with create_engine(url, isolation_level="AUTOCOMMIT").connect() as conn:
    try:
        conn.execute(text(f"CREATE DATABASE {TEST_DB}"))
    except ProgrammingError:
        pass  # it already exists
os.environ["DATABASE_URL"] = url.set(database=TEST_DB).render_as_string(hide_password=False)
os.environ["SECRET_KEY"] = "test-key"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.security import get_password_hash  # noqa: E402
from app.db.models import User  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "secret1"
PASSWORD_HASH = get_password_hash(PASSWORD)


@pytest.fixture
def db():
    assert engine.url.database == TEST_DB
    with SessionLocal() as session:
        session.query(User).delete()
        for role in ("admin", "corporate_admin", "end_user"):
            session.add(User(name=role, email=f"{role}@example.com", password=PASSWORD_HASH, account_role=role))
        session.commit()
        yield session


@pytest.fixture
def client(db):
    return TestClient(app)


@pytest.fixture
def auth(client):
    # auth("admin") -> headers of a signed-in user with that role
    def login(role):
        response = client.post("/auth/login", json={"username": f"{role}@example.com", "password": PASSWORD})
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}

    return login


@pytest.fixture
def user_id(db):
    return lambda role: str(db.query(User.id).filter(User.email == f"{role}@example.com").scalar())
