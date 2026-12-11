"""전달확인 서비스 환경변수 설정 로더.

실제 값은 실행 환경과 .env.example에서 주입함. 이 파일에는 이름과 타입만 정의함.
환경변수는 이 파일에서만 읽음.
"""

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class ApiSettings(BaseSettings):
    """API 진입점 설정. 백킹서비스 연결 정보 없이도 /health가 동작하도록 Settings와 분리함."""

    model_config = SettingsConfigDict(extra="ignore")

    cors_allowed_origins: str = ""  # CORS_ALLOWED_ORIGINS, 쉼표 구분 Origin 목록
    log_level: str = "INFO"  # LOG_LEVEL


class Settings(BaseSettings):
    """백킹서비스·외부 연동 설정. 필수 값이 없으면 조립 시 ValidationError로 누락을 알림."""

    model_config = SettingsConfigDict(extra="ignore")

    db_dsn: SecretStr = Field(validation_alias="DLV_DB_DSN")  # 계정별 PostgreSQL 접속 정보(D-05)
    photo_bucket: str  # PHOTO_BUCKET, 사진 버킷 이름
    read_url_ttl_seconds: int  # READ_URL_TTL_SECONDS, 사진 읽기 주소 기한(초)
    token_signing_key: SecretStr  # TOKEN_SIGNING_KEY, 두 서비스가 같은 값을 씀
    idempotency_retention_hours: int  # IDEMPOTENCY_RETENTION_HOURS, 같은 요청 키 결과 보관 시간
    fixed_now: str | None = None  # FIXED_NOW, 시험 전용 고정 시계(ISO 8601). 운영에서는 비워 둠
    kakao_client_id: str  # KAKAO_CLIENT_ID, 카카오 로그인 주소 조립용 REST API 키
    kakao_web_redirect_uri: str  # KAKAO_WEB_REDIRECT_URI
    link_base_url: str  # LINK_BASE_URL, 공유 링크 앞부분 주소
    kakao_authorize_url: str = "https://kauth.kakao.com/oauth/authorize"  # KAKAO_AUTHORIZE_URL, 카카오 인가 주소
    aws_region: str = "ap-northeast-2"  # AWS_REGION
    aws_profile: str | None = None  # AWS_PROFILE, 로컬 전용(운영은 작업 역할)
    aws_endpoint_url_s3: str | None = None  # AWS_ENDPOINT_URL_S3, S3 호환 컨테이너를 쓸 때만
    s3_connect_timeout_seconds: float = 3.0  # S3_CONNECT_TIMEOUT_SECONDS, 연결 시간 제한(C-11)
    s3_read_timeout_seconds: float = 10.0  # S3_READ_TIMEOUT_SECONDS, 읽기 시간 제한(C-11)

    @field_validator("fixed_now", "aws_profile", "aws_endpoint_url_s3", mode="before")
    @classmethod
    def empty_to_none(cls, value: object) -> object:
        """선택 설정이 빈 문자열로 들어오면 값이 없는 것으로 봄(실행 프로파일이 빈 값을 채워 주는 경우 대비)."""
        return None if isinstance(value, str) and not value.strip() else value


class MigrationSettings(BaseSettings):
    """마이그레이션 작업 전용 설정. 서버 실행에는 넣지 않는 관리자 접속 정보임."""

    model_config = SettingsConfigDict(extra="ignore")

    db_admin_dsn: SecretStr = Field(validation_alias="DB_ADMIN_DSN")  # DB_ADMIN_DSN, 스키마 소유 관리자 접속 정보


def load_api_settings() -> ApiSettings:
    """API 진입점 설정을 환경변수에서 읽어 반환함."""
    return ApiSettings()


def load_settings() -> Settings:
    """백킹서비스·외부 연동 설정을 환경변수에서 읽어 반환함.

    예외: 필수 환경변수가 없으면 pydantic ValidationError를 발생시킴.
    """
    return Settings()  # type: ignore[call-arg]  # 값은 환경변수에서 채워짐


def load_migration_settings() -> MigrationSettings:
    """마이그레이션 작업 설정을 환경변수에서 읽어 반환함.

    예외: DB_ADMIN_DSN이 없으면 pydantic ValidationError를 발생시킴.
    """
    return MigrationSettings()  # type: ignore[call-arg]  # 값은 환경변수에서 채워짐
