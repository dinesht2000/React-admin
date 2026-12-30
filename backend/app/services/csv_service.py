"""
CSV import/export service for bulk user operations.
Handles CSV file validation, row processing, and user creation.
"""
import csv
import io
import logging

from typing import Dict, List
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from app.db.models import User
from app.core.security import get_password_hash
from app.schemas.user import UserCreate


logger = logging.getLogger("uvicorn.error")

MAX_ROWS = 500  # one bcrypt hash per row, about 0.2s each, while the browser waits
REQUIRED_COLUMNS = ["name", "email", "password"]
OPTIONAL_COLUMNS = ["role", "status", "account_role"]
EXPORT_COLUMNS = ["id", "name", "email", "role", "status", "account_role", "created_at", "updated_at"]


def validate_csv_columns(headers: List[str]) -> List[str]:
    # Requires every required column and rejects duplicate and unknown ones. Returns the errors.
    named = [h for h in headers if h]
    if not named:
        return ["CSV file has no headers"]

    errors = []
    duplicates = sorted({h for h in named if named.count(h) > 1})
    if duplicates:
        errors.append(f"Duplicate column headers found: {', '.join(duplicates)}")

    errors += [f"Missing required column: {c}" for c in REQUIRED_COLUMNS if c not in named]

    allowed = REQUIRED_COLUMNS + OPTIONAL_COLUMNS
    unknown = [h for h in named if h not in allowed]
    if unknown:
        errors.append(f"Unknown columns found: {', '.join(unknown)}. Allowed columns: {', '.join(allowed)}")
    return errors


def create_user_from_row(row: Dict[str, str], db: Session) -> List[str]:
    # Create a user from one row, under the same rules as the API. Returns the errors.
    if None in row:  # where DictReader puts cells beyond the header
        return ["Row has more cells than the header"]

    values = {k: v.strip() for k, v in row.items() if k and v.strip()}
    for field in OPTIONAL_COLUMNS:
        if field in values:
            values[field] = values[field].lower()

    try:
        data = UserCreate(**values)
    except ValidationError as e:
        return [f"{error['loc'][0]}: {error['msg'].removeprefix('Value error, ')}" for error in e.errors()]

    try:
        # Checked first because hashing is slow; the constraint still decides
        if db.query(User.id).filter(User.email == data.email).first():
            return ["Email already registered"]
        db.add(User(**data.model_dump(exclude={"password"}), password=get_password_hash(data.password)))
        db.commit()
    except IntegrityError:
        db.rollback()
        return ["Email already registered"]
    except SQLAlchemyError:
        # Earlier rows are already saved, so carry on and report this one
        logger.exception("CSV import: could not save a row")
        db.rollback()
        return ["This row could not be saved. Please try it again."]
    return []


def process_csv_upload(file_content: bytes, db: Session) -> Dict:
    # Returns total_rows, users_created and an errors list. Valid rows are kept when others fail.
    def rejected(errors):
        return {"total_rows": 0, "users_created": 0, "errors": [{"row": 0, "errors": errors}]}

    try:
        # utf-8-sig: Excel starts UTF-8 files with a byte order mark
        reader = csv.DictReader(io.StringIO(file_content.decode("utf-8-sig"), newline=""), restval="")
        reader.fieldnames = [h.strip().lower() for h in reader.fieldnames or []]
        # line_num is the line in the file, right even after blank lines. Reading everything
        # first means a file that breaks halfway creates nothing.
        rows = [(reader.line_num, row) for row in reader]
    except (UnicodeDecodeError, csv.Error) as e:
        return rejected([f"Invalid CSV format: {e}"])

    column_errors = validate_csv_columns(reader.fieldnames)
    if column_errors:
        return rejected(column_errors)
    if len(rows) > MAX_ROWS:
        return rejected([f"The file has {len(rows)} rows. Please split it into files of at most {MAX_ROWS}."])

    errors = []
    for line, row in rows:
        row_errors = create_user_from_row(row, db)
        if row_errors:
            errors.append({"row": line, "errors": row_errors})
    return {"total_rows": len(rows), "users_created": len(rows) - len(errors), "errors": errors}


def _safe_cell(value: str) -> str:
    # Spreadsheets run cells that start with these characters as formulas; a quote makes them text
    return f"'{value}" if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


def export_users_to_csv(users: List[User]) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(EXPORT_COLUMNS)
    for user in users:
        writer.writerow([
            str(user.id),
            _safe_cell(user.name),
            _safe_cell(user.email),
            user.role.value if user.role else "",
            user.status.value if user.status else "",
            user.account_role.value if user.account_role else "",
            f"{user.created_at.isoformat()}Z",
            f"{user.updated_at.isoformat()}Z",
        ])
    return output.getvalue()
