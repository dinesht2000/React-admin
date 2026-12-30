# Dependencies for FastAPI endpoints.
# Includes database session management and authentication dependencies.

import hmac
import uuid
from typing import Optional
from fastapi import Depends, HTTPException, status, Header
from sqlalchemy.orm import Session
from app.db.models import AccountRoleEnum, StatusEnum, User
from app.db.session import SessionLocal
from app.core.security import decode_token, password_fingerprint


def get_db():
    # Yields a database session and ensures it's closed after use.
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


def get_current_user(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
) -> User:
    # Resolve the token to a live account. The database is the authority: a token stops
    # working as soon as its account is deleted, deactivated or given another role
    # or password. The UI shows these messages when it signs the user out.
    if not authorization:
        raise _unauthorized("Please sign in to continue")

    payload = decode_token(authorization.removeprefix("Bearer ").strip())
    try:
        user_id = uuid.UUID(payload["sub"])
    except (TypeError, KeyError, ValueError):
        raise _unauthorized("Your session has ended. Please sign in again.")

    user = db.get(User, user_id)
    if not user or user.status == StatusEnum.inactive:
        raise _unauthorized("Your account is no longer active")
    if not hmac.compare_digest(str(payload.get("pwd")), password_fingerprint(user.password)):
        raise _unauthorized("Your password has changed. Please sign in again.")
    if payload.get("account_role") != user.account_role:
        raise _unauthorized("Your permissions have changed. Please sign in again.")
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.account_role != AccountRoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an admin can do this",
        )
    return current_user
