import uuid

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Query as DBQuery, Session
from sqlalchemy import or_
from app.api.deps import get_current_user, get_db, require_admin
from app.db.models import User, AccountRoleEnum, JobRoleEnum, StatusEnum
from app.schemas.auth import NO_NUL
from app.schemas.user import UserCreate, UserResponse, UserUpdate, UserListResponse, CSVUploadResponse
from app.services.csv_service import process_csv_upload, export_users_to_csv
from app.core.security import get_password_hash


# Endpoints are plain `def`: they block on the database and bcrypt, so FastAPI runs them in its thread pool.
router = APIRouter()

MAX_UPLOAD_SIZE = 5 * 1024 * 1024  # 5MB

# Allow-list: sorting by any other column (such as password) would leak its order
SORT_COLUMNS = {
    "id": User.id,
    "name": User.name,
    "email": User.email,
    "role": User.role,
    "status": User.status,
    "account_role": User.account_role,
    "created_at": User.created_at,
    "updated_at": User.updated_at,
}


def users_query(
    role: Optional[str] = Query(None, description="Filter by job role (manager, developer)"),
    status: Optional[str] = Query(None, description="Filter by status (active, inactive)"),
    account_role: Optional[str] = Query(None, description="Filter by account role (admin, corporate_admin, end_user)"),
    search: Optional[str] = Query(None, pattern=NO_NUL, description="Search in name and email"),
    sort_field: Optional[str] = Query(None, description="Field to sort by (name, email, created_at, etc.)"),
    sort_order: str = Query("asc", pattern="^(asc|desc)$", description="Sort order (asc or desc)"),
    db: Session = Depends(get_db),
) -> DBQuery:
    # Filtered and sorted users, shared by the list and the export.
    query = db.query(User)

    for column, enum, value in (
        (User.role, JobRoleEnum, role),
        (User.status, StatusEnum, status),
        (User.account_role, AccountRoleEnum, account_role),
    ):
        if value:
            try:
                query = query.filter(column == enum(value))
            except ValueError:
                allowed = ", ".join(e.value for e in enum)
                raise HTTPException(status_code=400, detail=f"Invalid {column.key}: {value}. Must be one of: {allowed}")

    if search:
        query = query.filter(or_(
            User.name.icontains(search, autoescape=True),
            User.email.icontains(search, autoescape=True),
        ))

    column = SORT_COLUMNS.get(sort_field or "created_at")
    if column is None:
        raise HTTPException(status_code=400, detail=f"Invalid sort_field: {sort_field}")
    # Newest first by default. The id breaks ties so that pages never overlap.
    descending = sort_order == "desc" or not sort_field
    return query.order_by(column.desc() if descending else column.asc(), User.id)


def get_user_or_404(user_id: uuid.UUID, db: Session = Depends(get_db)) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def lock_admins(db: Session, current_user: User) -> None:
    # Call before removing anybody's access. Requests that do so take turns here, and the caller must
    # still be an active admin once it is their turn. As nobody can remove their own access, the
    # caller is always left, even when two admins remove each other at the same moment.
    admins = (
        db.query(User)
        .filter(User.account_role == AccountRoleEnum.admin, User.status == StatusEnum.active)
        .order_by(User.id)
        .populate_existing()
        .with_for_update()
        .all()
    )
    if current_user not in admins:
        raise HTTPException(status_code=401, detail="Your permissions have changed. Please sign in again.")


def save(db: Session, user: User) -> User:
    # The unique constraint decides, which also covers two simultaneous requests.
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Email already registered")
    db.refresh(user)
    return user


@router.get("", response_model=UserListResponse)
def list_users(
    page: int = Query(1, ge=1, description="Page number (starts from 1)"),
    page_size: int = Query(10, ge=1, le=100, description="Number of items per page (max 100)"),
    current_user: User = Depends(get_current_user),
    query: DBQuery = Depends(users_query),
):
    # List users with pagination, sorting, filtering, and search. Any signed-in user.
    return UserListResponse(
        items=query.offset((page - 1) * page_size).limit(page_size).all(),
        total=query.count(),
        page=page,
        page_size=page_size,
    )


# Must stay above "/{user_id}", which would otherwise capture "export-csv" as an id
@router.get("/export-csv")
def export_csv(
    current_user: User = Depends(require_admin),
    query: DBQuery = Depends(users_query),
):
    # Export users as CSV - Admin only. Same filters, search, and sorting as the list.
    return Response(
        content=export_users_to_csv(query.all()),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=users_export.csv"},
    )


@router.post("/upload-csv", response_model=CSVUploadResponse)
def upload_csv(
    file: UploadFile = File(...),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    # Bulk create users from a CSV file - Admin only. Returns per-row errors.
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="File must be a CSV file")

    content = file.file.read(MAX_UPLOAD_SIZE + 1)
    if len(content) > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=400, detail="File size exceeds 5MB limit")
    if not content:
        raise HTTPException(status_code=400, detail="File is empty")

    return process_csv_upload(content, db)


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    current_user: User = Depends(get_current_user),
    user: User = Depends(get_user_or_404),
):
    # Get user by ID - accessible to all authenticated users
    return user


@router.post("", response_model=UserResponse)
def create_user(
    data: UserCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    # Create a new user - Admin only.
    user = User(**data.model_dump(exclude_none=True, exclude={"password"}), password=get_password_hash(data.password))
    db.add(user)
    return save(db, user)


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    data: UserUpdate,
    current_user: User = Depends(get_current_user),
    user: User = Depends(get_user_or_404),
    db: Session = Depends(get_db),
):
    # Update user information.
    # - Admin: Can update all fields
    # - Corporate Admin: Can update only job role
    # - End User: Cannot update

    # Only what was sent. Null means "unchanged", except that it clears the job role.
    changes = {
        field: value
        for field, value in data.model_dump(exclude_unset=True).items()
        if value is not None or field == "role"
    }

    if current_user.account_role == AccountRoleEnum.corporate_admin:
        if set(changes) != {"role"}:
            raise HTTPException(status_code=403, detail="Corporate Admin can only update job role field")
    elif current_user.account_role != AccountRoleEnum.admin:
        raise HTTPException(status_code=403, detail="Insufficient permissions to update user")

    if "status" in changes or "account_role" in changes:
        lock_admins(db, current_user)
    # Changing your own access would lock you out at once
    if user.id == current_user.id and any(
        field in changes and changes[field] != getattr(user, field) for field in ("status", "account_role")
    ):
        raise HTTPException(status_code=400, detail="You cannot change your own status or account role")

    if "password" in changes:
        changes["password"] = get_password_hash(changes["password"])
    for field, value in changes.items():
        setattr(user, field, value)
    return save(db, user)


@router.delete("/{user_id}")
def delete_user(
    current_user: User = Depends(require_admin),
    user: User = Depends(get_user_or_404),
    db: Session = Depends(get_db),
):
    # Delete user - only admin can delete users
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")
    lock_admins(db, current_user)
    db.delete(user)
    db.commit()
    return {"message": "User deleted successfully"}
