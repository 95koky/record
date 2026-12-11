"""Alembic 실행 환경. 마이그레이션 관리자 계정(DB_ADMIN_DSN)으로 접속하고 rec 스키마에 버전 표를 둠.

ORM 매핑을 쓰지 않으므로(계획서 D-09) 메타데이터는 없고, SQL은 각 마이그레이션이 직접 실행함.
버전 표를 rec 스키마에 두는 이유: delivery-service 마이그레이션과 같은 DB를 쓰므로 public 표를 공유하면 서로 깨짐.
"""

import os

from sqlalchemy import create_engine

from alembic import context
from app.infrastructure.database import to_driver_url

VERSION_TABLE_SCHEMA = "rec"


def _admin_url() -> str:
    """관리자 접속 정보를 환경변수에서 읽어 드라이버가 붙은 URL로 바꿈. 없으면 즉시 실패함."""
    dsn = os.environ.get("DB_ADMIN_DSN")
    if not dsn:
        raise RuntimeError("DB_ADMIN_DSN 환경변수가 필요함(마이그레이션 관리자 접속 정보)")
    return to_driver_url(dsn).render_as_string(hide_password=False)


def run_migrations_online() -> None:
    """관리자 계정으로 접속해 마이그레이션을 적용함."""
    engine = create_engine(_admin_url())
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=None,
            version_table_schema=VERSION_TABLE_SCHEMA,
        )
        with context.begin_transaction():
            context.run_migrations()
        connection.commit()
    engine.dispose()


run_migrations_online()
