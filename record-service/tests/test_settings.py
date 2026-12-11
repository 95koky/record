"""환경변수 설정 로더 테스트. 값은 시험용 가짜이며 실제 접속 정보가 아님."""

import pytest
from pydantic import ValidationError

from app.bootstrap import load_api_config
from app.infrastructure.settings import load_settings

REQUIRED_ENV = {
    "REC_DB_DSN": "postgresql+psycopg://u:p@h/db",
    "PHOTO_BUCKET": "b",
    "TOKEN_SIGNING_KEY": "k",
    "READ_URL_TTL_SECONDS": "600",
    "IDEMPOTENCY_RETENTION_HOURS": "24",
    "KAKAO_CLIENT_ID": "id",
    "KAKAO_CLIENT_SECRET": "s",
    "KAKAO_WEB_REDIRECT_URI": "w",
    "KAKAO_APP_REDIRECT_URI": "a",
    "KAKAO_TIMEOUT_SECONDS": "5.0",
    "TOKEN_TTL_SECONDS": "100",
    "LATE_UPLOAD_THRESHOLD_MINUTES": "10",
}


def test_load_settings_reads_required_env_and_hides_secrets(monkeypatch):
    """필수 환경변수를 읽고, 비밀값은 repr에 노출하지 않음."""
    for key, value in REQUIRED_ENV.items():
        monkeypatch.setenv(key, value)
    settings = load_settings()
    assert settings.photo_bucket == "b"
    assert settings.fixed_now is None
    assert "postgresql" not in repr(settings)


def test_load_settings_fails_when_required_env_missing(monkeypatch):
    """필수 환경변수가 없으면 조립 시 ValidationError로 알림."""
    for key in REQUIRED_ENV:
        monkeypatch.delenv(key, raising=False)
    with pytest.raises(ValidationError):
        load_settings()


def test_api_config_splits_cors_origins(monkeypatch):
    """CORS_ALLOWED_ORIGINS의 쉼표 목록을 공백 제거 후 나눔."""
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "https://localhost, http://localhost:3001 ,")
    monkeypatch.setenv("LOG_LEVEL", "DEBUG")
    config = load_api_config()
    assert config.cors_allowed_origins == ["https://localhost", "http://localhost:3001"]
    assert config.log_level == "DEBUG"


def test_empty_optional_env_values_are_treated_as_unset(monkeypatch):
    """선택 설정을 빈 문자열로 둔 .env도 값 없음으로 읽음."""
    for key, value in REQUIRED_ENV.items():
        monkeypatch.setenv(key, value)
    for key in ("FIXED_NOW", "AWS_PROFILE", "MESSENGER_WEBHOOK_URL", "AWS_ENDPOINT_URL_S3"):
        monkeypatch.setenv(key, "")
    settings = load_settings()
    assert (settings.fixed_now, settings.aws_profile, settings.messenger_webhook_url) == (None, None, None)
    assert settings.aws_endpoint_url_s3 is None
