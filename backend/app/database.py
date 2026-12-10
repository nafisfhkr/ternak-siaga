from collections.abc import Generator

from sqlalchemy import Engine, create_engine, pool
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def build_engine(url: str, *, use_pool: bool = True) -> Engine:
    """Satu konfigurasi engine untuk PostgreSQL lokal dan Supabase hosted PostgreSQL.

    Runtime satu worker memakai pool kecil dan konservatif. Alembic memakai NullPool
    karena migrasi adalah proses short-lived. Tidak ada fallback diam-diam ke database
    lain ketika koneksi gagal: URL aktif ditentukan sepenuhnya oleh environment.
    """
    options: dict = {
        "pool_pre_ping": True,
        "connect_args": {"connect_timeout": 10},
    }
    if use_pool:
        options.update(pool_size=5, max_overflow=2, pool_timeout=30, pool_recycle=1800)
    else:
        options["poolclass"] = pool.NullPool
    return create_engine(url, **options)


engine = build_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


def get_db() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session
