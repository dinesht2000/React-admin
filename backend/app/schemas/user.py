import re
import unicodedata
import uuid
from datetime import datetime, timezone
from typing import Annotated, Optional
from pydantic import AfterValidator, BaseModel, EmailStr, StringConstraints
from app.db.models import AccountRoleEnum, JobRoleEnum, StatusEnum

EMAIL_PATTERN = re.compile(r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$')

def check_name(v: str) -> str:
    # Letters (any script, with combining marks), digits, spaces and - _ . '
    if not all(c.isalnum() or c in " -_.'’" or unicodedata.category(c)[0] == "M" for c in v):
        raise ValueError("Name contains invalid characters")
    return v

def normalize_email(v: str) -> str:
    v = v.strip().lower()
    if not EMAIL_PATTERN.match(v):
        raise ValueError("Invalid email format")
    if len(v) > 254:  # RFC 5321 limit
        raise ValueError("Email address is too long")
    return v

def check_password(v: str) -> str:
    if v.strip() != v:
        raise ValueError("Password cannot have leading or trailing whitespace")
    if "\0" in v:  # bcrypt cannot hash it
        raise ValueError("Password contains invalid characters")
    return v

def as_utc(v: datetime) -> datetime:
    # The database stores naive UTC; say so, or clients read it as local time.
    return v if v.tzinfo else v.replace(tzinfo=timezone.utc)

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100), AfterValidator(check_name)]
Email = Annotated[EmailStr, AfterValidator(normalize_email)]
Password = Annotated[str, StringConstraints(min_length=1, max_length=500), AfterValidator(check_password)]
UTCDatetime = Annotated[datetime, AfterValidator(as_utc)]

class UserCreate(BaseModel):
    name: Name
    email: Email
    password: Password
    role: Optional[JobRoleEnum] = None
    status: Optional[StatusEnum] = StatusEnum.active
    account_role: Optional[AccountRoleEnum] = AccountRoleEnum.end_user

class UserUpdate(BaseModel):
    # All fields optional. Null means "unchanged", except for role, where it clears the value.
    name: Optional[Name] = None
    email: Optional[Email] = None
    password: Optional[Password] = None
    role: Optional[JobRoleEnum] = None
    status: Optional[StatusEnum] = None
    account_role: Optional[AccountRoleEnum] = None

class UserResponse(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    role: Optional[str] = None
    status: str
    account_role: str
    created_at: UTCDatetime
    updated_at: UTCDatetime

    class Config:
        from_attributes = True

class UserListResponse(BaseModel):
    items: list[UserResponse]
    total: int
    page: int
    page_size: int

class CSVUploadError(BaseModel):
    row: int
    errors: list[str]

class CSVUploadResponse(BaseModel):
    total_rows: int
    users_created: int
    errors: list[CSVUploadError]
