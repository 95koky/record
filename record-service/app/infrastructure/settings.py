"""기록 서비스 환경변수 설정 로더.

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

    db_dsn: SecretStr = Field(validation_alias="REC_DB_DSN")  # 계정별 PostgreSQL 접속 정보(D-05)
    photo_bucket: str  # PHOTO_BUCKET, 사진 버킷 이름
    read_url_ttl_seconds: int  # READ_URL_TTL_SECONDS, 사진 읽기 주소 기한(초)
    token_signing_key: SecretStr  # TOKEN_SIGNING_KEY, 두 서비스가 같은 값을 씀
    idempotency_retention_hours: int  # IDEMPOTENCY_RETENTION_HOURS, 같은 요청 키 결과 보관 시간
    fixed_now: str | None = None  # FIXED_NOW, 시험 전용 고정 시계(ISO 8601). 운영에서는 비워 둠
    kakao_client_id: str  # KAKAO_CLIENT_ID, 카카오 REST API 키
    kakao_client_secret: SecretStr  # KAKAO_CLIENT_SECRET, 인가 코드 교환용
    kakao_web_redirect_uri: str  # KAKAO_WEB_REDIRECT_URI
    kakao_app_redirect_uri: str  # KAKAO_APP_REDIRECT_URI
    kakao_timeout_seconds: float  # KAKAO_TIMEOUT_SECONDS, 호출 1회당 제한(초)
    token_ttl_seconds: int  # TOKEN_TTL_SECONDS, 로그인 정보 유효 시간(초)
    late_upload_threshold_minutes: int  # LATE_UPLOAD_THRESHOLD_MINUTES, "늦게 올라감" 표시 기준(분)
    messenger_webhook_url: SecretStr | None = None  # MESSENGER_WEBHOOK_URL, 없으면 알림 전송 안 함
    app_env: str = "local"  # APP_ENV, production이면 시험용 고정 시계가 켜져 있을 때 시작을 거절함
    aws_region: str = "ap-northeast-2"  # AWS_REGION
    aws_endpoint_url_s3: str | None = None  # AWS_ENDPOINT_URL_S3, 로컬 S3 호환 컨테이너를 쓸 때만 지정
    photo_key_prefix: str = "rec/"  # PHOTO_KEY_PREFIX, 사진 저장 키 접두사(서비스별 구분)
    thumbnail_max_edge: int = 480  # THUMBNAIL_MAX_EDGE, 화면용 작은 사본의 긴 변(픽셀)
    s3_connect_timeout_seconds: float = 3.0  # S3_CONNECT_TIMEOUT_SECONDS, C-11
    s3_read_timeout_seconds: float = 10.0  # S3_READ_TIMEOUT_SECONDS, C-11
    messenger_timeout_seconds: float = 3.0  # MESSENGER_TIMEOUT_SECONDS, C-11
    aws_profile: str | None = None  # AWS_PROFILE, 비우면 기본 자격 증명 탐색을 씀
    kakao_token_url: str = "https://kauth.kakao.com/oauth/token"  # KAKAO_TOKEN_URL, 인가 코드 교환 주소
    kakao_user_url: str = "https://kapi.kakao.com/v2/user/me"  # KAKAO_USER_URL, 사용자 확인 주소
    landlord_policy_version: str = (
        "landlord-web-v1"  # LANDLORD_POLICY_VERSION, 임대인 웹 로그인 회원의 고지 판 번호(임의값)
    )

    @field_validator("fixed_now", "aws_profile", "aws_endpoint_url_s3", "messenger_webhook_url", mode="before")
    @classmethod
    def empty_to_none(cls, value: object) -> object:
        """환경변수가 빈 문자열이면 값이 없는 것으로 봄(선택 설정을 비워 둔 .env 대응)."""
        return None if isinstance(value, str) and not value.strip() else value


def load_api_settings() -> ApiSettings:
    """API 진입점 설정을 환경변수에서 읽어 반환함."""
    return ApiSettings()


def load_settings() -> Settings:
    """백킹서비스·외부 연동 설정을 환경변수에서 읽어 반환함.

    예외: 필수 환경변수가 없으면 pydantic ValidationError를 발생시킴.
    """
    return Settings()  # type: ignore[call-arg]  # 값은 환경변수에서 채워짐
