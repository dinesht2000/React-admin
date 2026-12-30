import os
import secrets
import tempfile
from pathlib import Path


def local_secret_key(path: Path) -> str:
    # Local fallback: a random key kept in a git-ignored file, so sessions survive a restart.
    # Set SECRET_KEY explicitly for any real deployment.
    try:
        if not path.exists():
            # Written in full under another name (mode 0600), then linked into place: the key file is
            # never seen half-written, and if two processes start together the first one wins.
            fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f"{path.name}.")
            try:
                with os.fdopen(fd, "w") as f:
                    f.write(secrets.token_urlsafe(48))
                os.link(tmp, path)
            except FileExistsError:
                pass
            finally:
                os.unlink(tmp)
        key = path.read_text().strip()
    except PermissionError as e:
        raise RuntimeError(
            f"Cannot use the signing key in {path}. Set SECRET_KEY, or make the file yours "
            "(Docker may have created it as root)."
        ) from e
    if not key:
        raise RuntimeError(f"{path} is empty. Delete it to get a new key, or set SECRET_KEY.")
    return key


DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://postgres:postgres@localhost:5432/fastapi_db"
)
SECRET_KEY = os.getenv("SECRET_KEY") or local_secret_key(Path(__file__).resolve().parents[2] / ".secret_key")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_HOURS = int(os.getenv("ACCESS_TOKEN_EXPIRE_HOURS", "24"))
