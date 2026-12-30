from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.core.config import DATABASE_URL

engine = create_engine(DATABASE_URL, hide_parameters=True)  # keeps password hashes out of logged errors
SessionLocal = sessionmaker(autoflush=False, autocommit=False, bind=engine)

