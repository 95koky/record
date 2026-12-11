"""SQLAlchemy 엔진 생성. 연결 URL은 환경변수 설정에서 만들고 드라이버는 psycopg 3으로 고정함."""

from sqlalchemy import URL, Engine, create_engine
from sqlalchemy.engine import make_url

from .settings import Settings

DRIVER_NAME = "postgresql+psycopg"
POOL_SIZE = 5  # 연결 풀 크기(HLA 12.1.2): 서비스당 5 + 초과 5
MAX_OVERFLOW = 5


def to_psycopg_url(dsn: str) -> URL:
    """`postgresql://...` 형태의 접속 정보를 psycopg 3 드라이버 URL로 바꿈. 비밀번호의 특수문자는 URL 파서가 처리함."""
    return make_url(dsn).set(drivername=DRIVER_NAME)


def create_database_engine(settings: Settings) -> Engine:
    """커넥션 풀을 가진 엔진을 만듦. 애플리케이션 수명 동안 하나만 사용함."""
    url = to_psycopg_url(settings.db_dsn.get_secret_value())
    return create_engine(url, pool_size=POOL_SIZE, max_overflow=MAX_OVERFLOW, pool_pre_ping=True)
