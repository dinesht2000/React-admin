#Security utilities for password hashing and JWT token management.
#Uses bcrypt for password hashing and python-jose for JWT tokens.

import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from app.core.config import SECRET_KEY, ALGORITHM

# Password hashing context using bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def password_fingerprint(password_hash: Optional[str]) -> str:
    # Ties a session to the password it was opened with. Keyed, so it says nothing about the hash.
    return hmac.new(SECRET_KEY.encode(), (password_hash or "").encode(), hashlib.sha256).hexdigest()[:32]

def create_access_token(data: dict, expires_delta: timedelta) -> str:
    return jwt.encode(
        {**data, "exp": datetime.now(timezone.utc) + expires_delta},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )

def decode_token(token: str) -> Optional[dict]:
    # Decode and verify JWT token signature and expiration.
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None
