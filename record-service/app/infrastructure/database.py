"""SQLAlchemy 엔진·세션 팩토리 생성. 접속 정보는 설정(REC_DB_DSN)에서만 받음."""

from sqlalchemy import URL, Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

DRIVER_NAME = "postgresql+psycopg"  # psycopg 3 드라이버(psycopg2가 아님)


def to_driver_url(dsn: str) -> URL:
    """`postgresql://...` 형식의 접속 문자열을 psycopg 3 드라이버가 붙은 URL로 바꿈.

    방법: 드라이버 이름이 없으면 SQLAlchemy가 psycopg2를 찾으므로 명시적으로 교체함.
    """
    return make_url(dsn).set(drivername=DRIVER_NAME)


def create_engine_from_dsn(dsn: str) -> Engine:
    """커넥션 풀을 가진 엔진을 만듦. 애플리케이션 수명 동안 하나만 사용함.

    풀 크기는 HLA 12.1.2 기준(pool_size 5 + max_overflow 5, pool_pre_ping 켬).
    """
    return create_engine(to_driver_url(dsn), pool_size=5, max_overflow=5, pool_pre_ping=True)


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """엔진에 묶인 세션 팩토리를 만듦. 커밋 뒤에도 값을 읽을 수 있게 expire_on_commit을 끔."""
    return sessionmaker(engine, expire_on_commit=False)
