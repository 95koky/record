"""어댑터 시험. 외부 호출 없이 계산만 하는 부분과 오류 번역을 확인함(실제 S3·카카오 호출은 하지 않음)."""

import time
from datetime import datetime, timedelta
from urllib.parse import parse_qs, urlparse

import boto3
import jwt
import pytest
from botocore.exceptions import ClientError

from app.application.models import DeliveryError, ErrorCode, ReadScope
from app.domain.models import KST
from app.infrastructure.clocks import FixedClock
from app.infrastructure.database import to_psycopg_url
from app.infrastructure.in_process_record_reader import InProcessRecordReader
from app.infrastructure.jwt_access_token_verifier import JwtAccessTokenVerifier
from app.infrastructure.kakao_login_url_builder import KakaoLoginUrlBuilder
from app.infrastructure.object_photo_storage import ObjectPhotoStorage

# 이 파일 안에서만 쓰는 시험용 서명 키(운영 값 아님)
TEST_KEY = "unit-test-signing-key-0123456789abcdef"
MEMBER = "2b7b5f76-a91a-4da8-bb25-471a444ed3b7"


def sign(**claims: object) -> str:
    return jwt.encode(claims, TEST_KEY, algorithm="HS256")


def test_토큰_검사_성공과_실패():
    verifier = JwtAccessTokenVerifier(TEST_KEY)
    assert verifier.verify(sign(sub=MEMBER, iat=int(time.time()), exp=int(time.time()) + 60)) == MEMBER
    bad = [
        sign(sub=MEMBER, exp=int(time.time()) - 10),
        sign(exp=int(time.time()) + 60),
        sign(sub="not-uuid", exp=int(time.time()) + 60),
        jwt.encode({"sub": MEMBER, "exp": int(time.time()) + 60}, "다른-키-0123456789abcdef0123456789", "HS256"),
        jwt.encode({"sub": MEMBER, "exp": int(time.time()) + 60}, None, "none"),
        "garbage",
    ]
    for token in bad:
        with pytest.raises(DeliveryError) as info:
            verifier.verify(token)
        assert info.value.code is ErrorCode.UNAUTHENTICATED


def test_카카오_이동_주소는_조립만_함():
    builder = KakaoLoginUrlBuilder("https://kauth.example/authorize", "client-id-x", "https://app.example/cb")
    url = builder.build_authorize_url("tok.nonce")
    query = parse_qs(urlparse(url).query)
    assert query["state"] == ["tok.nonce"] and query["response_type"] == ["code"]
    assert query["client_id"] == ["client-id-x"] and query["redirect_uri"] == ["https://app.example/cb"]


def test_접속_주소는_psycopg3_드라이버로_바꿈():
    url = to_psycopg_url("postgresql://u:p%40ss@localhost:5432/db")
    assert url.drivername == "postgresql+psycopg" and url.password == "p@ss"


def test_고정_시계는_한국_시간():
    clock = FixedClock.from_iso("2026-12-10T10:00:00")
    assert clock.now() == datetime(2026, 12, 10, 10, 0, tzinfo=KST)


def make_reader(confirmed=None, owner=None) -> InProcessRecordReader:
    return InProcessRecordReader(confirmed, owner)


def test_읽기_어댑터는_404를_None으로_그_밖의_실패는_503으로_번역():
    assert make_reader(lambda *a: {"status": 404, "body": {}}).read_confirmed("r", ReadScope.SUMMARY) is None
    with pytest.raises(DeliveryError) as info:
        make_reader(lambda *a: {"status": 500, "body": {}}).read_confirmed("r", ReadScope.SUMMARY)
    assert info.value.code is ErrorCode.DEPENDENCY_UNAVAILABLE
    with pytest.raises(DeliveryError) as info:
        make_reader().read_owner("r")
    assert info.value.code is ErrorCode.DEPENDENCY_UNAVAILABLE
    with pytest.raises(DeliveryError):
        make_reader(owner=lambda *a: {"status": 200, "body": {"bad": 1}}).read_owner("r")


def test_읽기_어댑터는_기록_서비스_모양을_번역():
    body = {"recordId": MEMBER, "ownerMemberId": MEMBER, "moveInConfirmed": True}
    snapshot = make_reader(owner=lambda rid: {"status": 200, "body": body}).read_owner("r")
    assert snapshot is not None and snapshot.moveInConfirmed


class RecordingClient:
    """S3 클라이언트 모양의 시험용 대역. 호출 내용을 담고 필요하면 오류를 냄."""

    def __init__(self, error: bool = False):
        self.error = error
        self.calls: list[dict] = []

    def put_object(self, **kwargs):
        if self.error:
            raise ClientError({"Error": {"Code": "AccessDenied", "Message": "x"}}, "PutObject")
        self.calls.append(kwargs)


def test_사진_저장은_링크별_새_키로_올리고_실패는_503():
    client = RecordingClient()
    storage = ObjectPhotoStorage(client, "bucket-test")
    a = storage.save_objection_photo("link-1", b"x", "image/jpeg").photo_key
    b = storage.save_objection_photo("link-1", b"x", "image/jpeg").photo_key
    assert a != b and a.startswith("dlv/link-1/") and a.endswith(".jpg")
    assert client.calls[0]["Bucket"] == "bucket-test" and client.calls[0]["ContentType"] == "image/jpeg"
    with pytest.raises(DeliveryError) as info:
        ObjectPhotoStorage(RecordingClient(error=True), "b").save_objection_photo("l", b"x", "image/png")
    assert info.value.code is ErrorCode.PHOTO_STORE_FAILED


def test_읽기_주소는_실제_boto3로_로컬_서명(monkeypatch):
    monkeypatch.delenv("AWS_PROFILE", raising=False)
    # 서명은 네트워크를 쓰지 않음. 값은 이 시험 안에서만 쓰는 가짜 자격 증명임
    session = boto3.Session(
        aws_access_key_id="AKIATESTONLY", aws_secret_access_key="secret-test-only", region_name="ap-northeast-2"
    )
    storage = ObjectPhotoStorage(session.client("s3"), "bucket-test")
    expires = datetime(2026, 12, 10, 10, 5, tzinfo=KST)
    issued = storage.issue_read_url("dlv/l/a.jpg", 300, expires)
    query = parse_qs(urlparse(issued.url).query)
    assert issued.expiresAt == expires and query["X-Amz-Expires"] == ["300"]
    assert "bucket-test" in issued.url and "dlv/l/a.jpg" in issued.url
    assert timedelta(seconds=300).total_seconds() == 300
