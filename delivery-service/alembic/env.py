"""Alembic 실행 환경. 스키마 소유 관리자 계정(DB_ADMIN_DSN)으로 접속하고 이력 표는 dlv 스키마 안에 둠."""

from alembic import context
from sqlalchemy import create_engine

from app.infrastructure.database import to_psycopg_url
from app.infrastructure.settings import load_migration_settings

config = context.config
VERSION_TABLE_SCHEMA = "dlv"  # 서비스마다 이력 표를 따로 둠(public.alembic_version 공유 금지)


def run_migrations_online() -> None:
    """관리자 계정으로 연결해 마이그레이션을 적용함. ORM 메타데이터가 없어 자동 생성은 쓰지 않음(D-09)."""
    url = to_psycopg_url(load_migration_settings().db_admin_dsn.get_secret_value())
    engine = create_engine(url)
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=None,
            version_table_schema=VERSION_TABLE_SCHEMA,
        )
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    raise RuntimeError("오프라인 모드는 지원하지 않음. DB_ADMIN_DSN으로 직접 연결해 적용함")
run_migrations_online()
