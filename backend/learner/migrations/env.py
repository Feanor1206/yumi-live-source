import asyncio

from alembic import context
from sqlalchemy import Connection

from app.core.settings import get_settings
from app.infra.database import create_db


def run_migrations(connection: Connection) -> None:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()


async def run_with_engine() -> None:
    engine = create_db(get_settings().async_database_url)
    try:
        async with engine.begin() as connection:
            await connection.run_sync(run_migrations)
    finally:
        await engine.dispose()


if context.is_offline_mode():
    context.configure(url=get_settings().async_database_url, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
elif (existing := context.config.attributes.get("connection")) is not None:
    run_migrations(existing)
else:
    asyncio.run(run_with_engine())
