# PhishGuard - Database Configuration
# SQLAlchemy ORM setup and database initialization

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import get_settings

settings = get_settings()

# Create database engine
engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in settings.DATABASE_URL else {},
    echo=settings.DEBUG
)

# Create session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create base class for models
Base = declarative_base()


def get_db():
    """Dependency for getting database session"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initialize database tables"""
    Base.metadata.create_all(bind=engine)
    scan_columns = {column["name"] for column in inspect(engine).get_columns("scans")}
    if "analyst_notes" not in scan_columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE scans ADD COLUMN analyst_notes TEXT"))
