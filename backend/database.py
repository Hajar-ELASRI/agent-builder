"""Database connection and session lifecycle."""

import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

_backend_dir = Path(__file__).resolve().parent
load_dotenv(_backend_dir / ".env")
_database_file = _backend_dir / "data" / "agent_builder.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{_database_file.as_posix()}")

# The default SQLite directory is local runtime data and is ignored by Git.
if DATABASE_URL == f"sqlite:///{_database_file.as_posix()}":
    _database_file.parent.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite:") else {},
)

if DATABASE_URL.startswith("sqlite:"):
    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(dbapi_connection, _) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    """Base class whose metadata describes all SQLAlchemy tables."""


def get_db() -> Generator[Session, None, None]:
    """Give each HTTP request its own database session and always close it."""
    with SessionLocal() as session:
        yield session
