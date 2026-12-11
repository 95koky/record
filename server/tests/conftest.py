"""조립 시험 공통 준비. 접속 정보는 루트 .env에서 읽고, 사진 저장소는 로컬 서명만 되는 시험용 값으로 채움."""

import importlib.util
import os
import re
import time
import uuid
from collections.abc import Iterator
from pathlib import Path
from types import ModuleType

import pytest

ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT / ".env"
TEST_DATA = ROOT / "test-data"
OFFLINE_NAMES = (
    "REC_DB_DSN",
    "DLV_DB_DSN",
    "PHOTO_BUCKET",
    "TOKEN_SIGNING_KEY",
    "TOKEN_TTL_SECONDS",
    "KAKAO_CLIENT_ID",
    "KAKAO_CLIENT_SECRET",
    "KAKAO_WEB_REDIRECT_URI",
    "KAKAO_APP_REDIRECT_URI",
    "IDEMPOTENCY_RETENTION_HOURS",
    "LATE_UPLOAD_THRESHOLD_MINUTES",
    "READ_URL_TTL_SECONDS",
    "LINK_BASE_URL",
)

# 시험 데이터(test-data/accounts.json, seed/*.sql)의 고정 값. 문서: docs/develop/test-data.md 2장
RECORD_CONFIRMED = "00000000-0000-4000-8000-000000000202"  # R-02, 입주 확정, 임대인 링크 L-02
RECORD_DRAFT = "00000000-0000-4000-8000-000000000201"  # R-01, 입주 미확정
LINK_CONFIRMED = "seed-link-0002-aaaaaaaaaaaaaaaaaaaaaaaaa"  # L-02(R-02, landlord-a에 묶임)


def read_env_file() -> dict[str, str]:
    """루트 .env를 읽어 이름·값 쌍으로 돌려줌. 값은 출력하지 않음."""
    values: dict[str, str] = {}
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            matched = re.match(r"^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$", line)
            if matched:
                values[matched.group(1)] = matched.group(2).strip("'\"")
    return values


def load_make_token() -> ModuleType:
    """시험 토큰 도구(test-data/make_token.py)를 모듈로 불러옴. 서버에 로그인 우회를 두지 않고 도구가 직접 서명함."""
    spec = importlib.util.spec_from_file_location("make_token", TEST_DATA / "make_token.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def offline_env(monkeypatch: pytest.MonkeyPatch) -> None:
    """DB에 닿지 않는 시험용 환경. 접속 주소는 아무도 듣지 않는 포트로 두고, 비밀 값은 매번 새로 만듦."""
    secret = uuid.uuid4().hex
    values = {
        "REC_DB_DSN": f"postgresql://rec_app:{secret}@localhost:1/none",
        "DLV_DB_DSN": f"postgresql://dlv_app:{secret}@localhost:1/none",
        "PHOTO_BUCKET": "offline-bucket",
        "TOKEN_SIGNING_KEY": secret,
        "TOKEN_TTL_SECONDS": "600",
        "KAKAO_CLIENT_ID": "offline-client",
        "KAKAO_CLIENT_SECRET": secret,
        "KAKAO_WEB_REDIRECT_URI": "https://localhost/auth/web-callback",
        "KAKAO_APP_REDIRECT_URI": "bangjeung://auth",
        "KAKAO_TIMEOUT_SECONDS": "5.0",
        "IDEMPOTENCY_RETENTION_HOURS": "24",
        "LATE_UPLOAD_THRESHOLD_MINUTES": "10",
        "READ_URL_TTL_SECONDS": "600",
        "LINK_BASE_URL": "https://localhost",
        "AWS_ACCESS_KEY_ID": "offline-" + secret[:12],
        "AWS_SECRET_ACCESS_KEY": secret,
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    for name in ("APP_ENV", "FIXED_NOW", "AWS_PROFILE", "AWS_ENDPOINT_URL_S3", "CORS_ALLOWED_ORIGINS"):
        monkeypatch.delenv(name, raising=False)


@pytest.fixture
def db_env(monkeypatch: pytest.MonkeyPatch) -> Iterator[dict[str, str]]:
    """실제 PostgreSQL 시험용 환경. 루트 .env의 접속 정보를 쓰되, 사진 주소 서명용 값만 시험용으로 채움.

    사진 저장소(S3)는 크리덴셜이 없어 실호출하지 않음. 읽기 주소는 서명만 로컬에서 계산하므로 임의 키로도 만들어짐.
    """
    env = read_env_file()
    for name in ("REC_DB_DSN", "DLV_DB_DSN", "TOKEN_SIGNING_KEY"):
        if not (os.environ.get(name) or env.get(name)):
            pytest.skip(f"{name}이 없어 실제 DB 시험을 건너뜀(루트 .env 필요)")
    for name, value in env.items():
        if name not in os.environ:
            monkeypatch.setenv(name, value)
    for name in ("PHOTO_BUCKET",):
        if not os.environ.get(name):
            monkeypatch.setenv(name, "local-signing-bucket")
    secret = uuid.uuid4().hex
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "local-" + secret[:12])
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", secret)
    for name in ("FIXED_NOW", "APP_ENV"):  # 실제 시계로 시험함
        monkeypatch.delenv(name, raising=False)
    yield dict(os.environ)


@pytest.fixture
def token_for(db_env: dict[str, str]):
    """별칭 또는 회원 번호로 시험 로그인 토큰을 만들어 주는 함수를 돌려줌."""
    import json

    maker = load_make_token()
    accounts = {
        a["alias"]: a["memberId"]
        for a in json.loads((TEST_DATA / "accounts.json").read_text(encoding="utf-8"))["accounts"]
    }

    def issue(who: str) -> str:
        now = int(time.time())
        claims = {"sub": accounts.get(who, who), "iat": now, "exp": now + 600}
        return maker.sign_hs256(claims, db_env["TOKEN_SIGNING_KEY"])

    return issue
