from alembic import context
from app import models  # noqa: F401 - register metadata
from app.config import get_settings
from app.database import Base, build_engine

config = context.config
database_url = get_settings().database_url
# Alembic memakai URL aktif yang sama dengan runtime; '%' di-escape untuk ini.
config.set_main_option("sqlalchemy.url", database_url.replace("%", "%%"))
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(url=config.get_main_option("sqlalchemy.url"), target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    # Hanya schema aplikasi yang dikelola. Schema bawaan Supabase
    # (auth, storage, realtime, vault, extensions) tidak disentuh.
    engine = build_engine(database_url, use_pool=False)
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_schemas=False,
        )
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
