from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from datetime import timedelta
from app.api.deps import get_db
from app.db.models import StatusEnum, User
from app.schemas.auth import LoginRequest, LoginResponse
from app.core.security import create_access_token, password_fingerprint, verify_password
from app.core.config import ACCESS_TOKEN_EXPIRE_HOURS

router = APIRouter()

@router.post("/login", response_model=LoginResponse)
def login(credentials: LoginRequest, db: Session = Depends(get_db)):

    #User login endpoint.
    #Validates email and password, returns JWT token with account role.

    # Emails are stored lowercase
    email = credentials.username.strip().lower()
    user = db.query(User).filter(User.email == email).first()

    if not user or not user.password or not verify_password(credentials.password, user.password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if user.status == StatusEnum.inactive:
        raise HTTPException(status_code=403, detail="User account is inactive")

    # Create JWT token with user ID and account role
    account_role = user.account_role.value
    token = create_access_token(
        data={"sub": str(user.id), "account_role": account_role, "pwd": password_fingerprint(user.password)},
        expires_delta=timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    )

    return LoginResponse(token=token, account_role=account_role)
