import logging
import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.db.session import engine
from app.db.base import Base
from app.api.v1 import users, auth

logger = logging.getLogger("uvicorn.error")

app = FastAPI()

# Added before CORS, so it runs inside it: without CORS headers a browser cannot read the
# response and reports a server error as "cannot reach the server".
@app.middleware("http")
async def readable_server_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Unhandled error in %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "The server had a problem. Please try again later."}, status_code=500)

# CORS configuration
cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in cors_origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create database tables
Base.metadata.create_all(engine)

# Include routers
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(auth.router, prefix="/auth", tags=["auth"])

@app.get("/")
async def root():
    return {"message": "Fastapi server is running"}

