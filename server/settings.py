"""서버 조립 설정. 조립 지점이 직접 읽는 환경변수는 이 파일에서만 읽음(서비스별 설정은 각 서비스 bootstrap이 읽음)."""

import os

from pydantic_settings import BaseSettings, SettingsConfigDict

PRODUCTION_ENV = "production"
BLANK_ABLE_AWS_VARIABLES = ("AWS_PROFILE", "AWS_ENDPOINT_URL_S3")


class ServerSettings(BaseSettings):
    """서버 1개 조립에 필요한 설정. 값이 없어도 시작은 되고, 운영 안전 검사만 이 값으로 함."""

    model_config = SettingsConfigDict(extra="ignore")

    app_env: str = "local"  # APP_ENV, 실행 환경 구분(production이면 시험용 우회를 거절)
    fixed_now: str | None = None  # FIXED_NOW, 시험 전용 고정 시계. 운영에서는 비워 둠
    cors_allowed_origins: str = ""  # CORS_ALLOWED_ORIGINS, 쉼표로 구분한 허용 출처 목록
    log_level: str = "INFO"  # LOG_LEVEL
    server_port: int = 8000  # SERVER_PORT, run_server.py가 읽음
    server_host: str = "0.0.0.0"  # SERVER_HOST, run_server.py가 읽음(컨테이너 안에서는 모든 주소를 받아야 함)

    def origins(self) -> list[str]:
        """허용 출처 목록을 쉼표로 나눠 공백 없이 돌려줌."""
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]


def load_server_settings() -> ServerSettings:
    """조립 설정을 환경변수에서 읽어 돌려줌."""
    return ServerSettings()


def clear_blank_aws_variables() -> list[str]:
    """값이 빈 AWS 선택 변수를 프로세스 환경에서 지우고 지운 이름을 돌려줌.

    실행 프로파일이 빈 값으로 채운 AWS_PROFILE·AWS_ENDPOINT_URL_S3를 botocore가 이름 없는 프로필이나 빈 주소로
    읽어 실패하는 일을 막음. 두 서비스가 각자 하던 정리를 합친 앱에서 한 번만 하도록 조립 지점에 모았음.
    """
    cleared = [name for name in BLANK_ABLE_AWS_VARIABLES if name in os.environ and not os.environ[name].strip()]
    for name in cleared:
        del os.environ[name]
    return cleared
