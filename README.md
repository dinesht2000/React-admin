# React-admin

A user admin dashboard: react-admin frontend, FastAPI + SQLAlchemy + Postgres backend. Admins manage users one by
one or by CSV upload, and export the filtered list as CSV.

## Run

```sh
docker compose up -d --build
docker compose exec backend python seed_users.py   # first time only
```

- App: http://localhost:3000
- API docs: http://localhost:8000/docs

Both reload when you edit the source.

| Seeded login | Password | May |
| --- | --- | --- |
| `admin@example.com` | `admin123` | do everything, except remove their own access |
| `corporate@example.com` | `admin123` | view users and change their job role |

End users may sign in and view. A person is signed out when their password, role or status changes, or their
account is deleted. Change the seeded passwords anywhere but on your own machine.

## Configuration

| Variable | Default |
| --- | --- |
| `SECRET_KEY` | signs the sessions. If unset, a random key is generated in `backend/.secret_key` (git-ignored); delete that file to get a new one. **Set it in any deployment.** |
| `ACCESS_TOKEN_EXPIRE_HOURS` | `24` |
| `DATABASE_URL`, `CORS_ORIGINS`, `REACT_APP_API_URL` | see `docker-compose.yml` |

## CSV upload

UTF-8, at most 500 rows and 5 MB per file. Columns: `name`, `email`, `password`, and optionally `role` (`manager`, `developer`), `status`
(`active`, `inactive`) and `account_role` (`admin`, `corporate_admin`, `end_user`). Valid rows are created even if
others fail; failures are listed by line.

## Tests

The backend tests create and use their own database, `fastapi_test`, never `fastapi_db`.

```sh
docker compose exec backend sh -c "pip install -r requirements-dev.txt && python -m pytest"
docker compose exec -e CI=true frontend npm test
```

The design and its reasons are in [docs/plans/rework-plan.md](docs/plans/rework-plan.md).
