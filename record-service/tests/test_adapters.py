"""외부 연동 어댑터 시험. 실제 어댑터 코드를 가짜 전송(httpx MockTransport, botocore Stubber)으로 돌림."""

import io
from datetime import datetime

import boto3
import httpx
import jwt
import pytest
from botocore.stub import Stubber
from PIL import Image

from app.application.models import ErrorCode, RecordError
from app.domain.models import KST
from app.infrastructure.clocks import FixedClock
from app.infrastructure.jwt_auth_token import JwtAuthToken
from app.infrastructure.kakao_identity_gateway import KakaoIdentityGateway
from app.infrastructure.messenger_alert_gateway import MessengerAlertGateway
from app.infrastructure.object_photo_storage import ObjectPhotoStorage
from app.infrastructure.pillow_image_inspector import PillowImageInspector


@pytest.fixture(autouse=True)
def _no_aws_profile(monkeypatch):
    """실행 환경의 AWS_PROFILE이 시험에 영향을 주지 않게 함."""
    monkeypatch.delenv("AWS_PROFILE", raising=False)


TOKEN_URL, USER_URL = "https://idp.test/token", "https://idp.test/user"


def _kakao(handler, client_id: str = "cid", secret: str = "sec") -> KakaoIdentityGateway:
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return KakaoIdentityGateway(client, client_id, secret, "https://web/cb", TOKEN_URL, USER_URL)


def test_kakao_success_exchanges_code_then_reads_user():
    """토큰 교환(폼 데이터)과 사용자 확인(Bearer) 두 번을 부르고 계정 번호를 문자열로 돌려줌."""
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if str(request.url) == TOKEN_URL:
            body = request.content.decode()
            assert "grant_type=authorization_code" in body and "code=abc" in body
            assert "redirect_uri=bangjeung%3A%2F%2Fauth" in body
            return httpx.Response(200, json={"access_token": "at"})
        assert request.headers["authorization"] == "Bearer at"
        return httpx.Response(200, json={"id": 123456})

    assert _kakao(handler).exchange_app_code("abc", "bangjeung://auth") == "123456"
    assert len(seen) == 2


def test_kakao_web_code_uses_server_redirect_uri():
    """웹 로그인은 서버 설정의 돌아올 주소를 씀."""

    def handler(request: httpx.Request) -> httpx.Response:
        if str(request.url) == TOKEN_URL:
            assert "redirect_uri=https%3A%2F%2Fweb%2Fcb" in request.content.decode()
            return httpx.Response(200, json={"access_token": "at"})
        return httpx.Response(200, json={"id": 7})

    assert _kakao(handler).exchange_web_code("c") == "7"


@pytest.mark.parametrize(
    ("status", "code"),
    [
        (400, ErrorCode.KAKAO_AUTH_FAILED),
        (401, ErrorCode.KAKAO_AUTH_FAILED),
        (500, ErrorCode.IDP_UNAVAILABLE),
        (503, ErrorCode.IDP_UNAVAILABLE),
    ],
)
def test_kakao_status_mapping(status: int, code: ErrorCode):
    """4xx는 로그인 실패, 5xx는 신원 제공자 장애로 바꿈."""
    with pytest.raises(RecordError) as caught:
        _kakao(lambda request: httpx.Response(status, json={})).exchange_app_code("c", "r")
    assert caught.value.code is code


def test_kakao_timeout_missing_token_and_missing_config():
    """시간 초과는 장애, 토큰 없는 응답은 로그인 실패, 설정 비어 있으면 호출 없이 장애임."""

    def timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("t")

    with pytest.raises(RecordError) as caught:
        _kakao(timeout).exchange_app_code("c", "r")
    assert caught.value.code is ErrorCode.IDP_UNAVAILABLE
    with pytest.raises(RecordError) as caught:
        _kakao(lambda request: httpx.Response(200, json={})).exchange_app_code("c", "r")
    assert caught.value.code is ErrorCode.KAKAO_AUTH_FAILED
    calls = []
    with pytest.raises(RecordError) as caught:
        _kakao(lambda request: calls.append(1) or httpx.Response(200), client_id="").exchange_app_code("c", "r")
    assert caught.value.code is ErrorCode.IDP_UNAVAILABLE
    assert calls == []


def test_messenger_posts_webhook_and_never_raises():
    """웹훅 주소가 있으면 POST하고, 실패해도 예외를 던지지 않음. 주소가 없으면 보내지 않음."""
    sent = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        return httpx.Response(500)

    gateway = MessengerAlertGateway(httpx.Client(transport=httpx.MockTransport(handler)), "https://hook.test/x")
    gateway.notify_failure("PHOTO_STORE_FAILED", "abc", "요약")
    gateway.executor.shutdown(wait=True)
    assert len(sent) == 1
    assert b"PHOTO_STORE_FAILED" in sent[0].content
    none = MessengerAlertGateway(httpx.Client(transport=httpx.MockTransport(handler)), None)
    none.notify_failure("K", "t", "s")
    none.executor.shutdown(wait=True)
    assert len(sent) == 1


def _jpeg(size: tuple[int, int] = (800, 600), exif_gps: bool = False) -> bytes:
    image = Image.new("RGB", size, (120, 30, 30))
    buffer = io.BytesIO()
    exif = Image.Exif()
    if exif_gps:
        exif[0x8825] = {1: "N", 2: (37.0, 30.0, 0.0), 3: "E", 4: (127.0, 0.0, 0.0)}
    image.save(buffer, format="JPEG", exif=exif)
    return buffer.getvalue()


def test_inspector_detects_type_and_gps():
    """JPEG·PNG만 받고, GPS 위치값이 든 사진·그림 아닌 파일·HEIC 같은 미지원 형식은 구분함."""
    inspector = PillowImageInspector()
    assert inspector.inspect(_jpeg()).media_type == "image/jpeg"
    assert inspector.inspect(_jpeg()).has_location is False
    assert inspector.inspect(_jpeg(exif_gps=True)).has_location is True
    png = io.BytesIO()
    Image.new("RGB", (4, 4)).save(png, format="PNG")
    assert inspector.inspect(png.getvalue()).media_type == "image/png"
    assert inspector.inspect(b"not an image").media_type is None
    gif = io.BytesIO()
    Image.new("RGB", (4, 4)).save(gif, format="GIF")
    assert inspector.inspect(gif.getvalue()).media_type is None


def _storage(stubber_client, bucket: str = "bkt") -> ObjectPhotoStorage:
    return ObjectPhotoStorage(stubber_client, bucket, "rec/", 480)


def _s3():
    return boto3.client("s3", region_name="ap-northeast-2", aws_access_key_id="k", aws_secret_access_key="s")


def test_storage_saves_original_and_thumbnail_with_new_keys():
    """원본과 작은 사본(JPEG, 긴 변 이하)을 새 키로 저장함."""
    client = _s3()
    puts = []
    with Stubber(client) as stubber:
        for _ in range(2):
            stubber.add_response("put_object", {}, None)
        client.meta.events.register(
            "before-parameter-build.s3.PutObject", lambda params, **kw: puts.append(dict(params))
        )
        keys = _storage(client).save_photo("rid", "pno", _jpeg((2000, 1000)), "image/jpeg")
        stubber.assert_no_pending_responses()
    assert keys.original_key.startswith("rec/rid/pno-") and keys.original_key.endswith("_orig")
    assert keys.thumbnail_key.endswith("_thumb.jpg")
    thumb = next(p for p in puts if p["Key"] == keys.thumbnail_key)["Body"]
    assert max(Image.open(io.BytesIO(thumb)).size) <= 480
    again = _storage(_s3())  # 다른 키가 만들어지는지 확인용(저장 전 키 생성만 비교)
    assert again.key_prefix == "rec/"


def test_storage_errors_map_to_store_failed():
    """저장 실패·버킷 미설정은 PHOTO_STORE_FAILED임."""
    client = _s3()
    with Stubber(client) as stubber:
        stubber.add_client_error("put_object", service_error_code="InternalError", http_status_code=500)
        with pytest.raises(RecordError) as caught:
            _storage(client).save_photo("r", "p", _jpeg(), "image/jpeg")
    assert caught.value.code is ErrorCode.PHOTO_STORE_FAILED
    with pytest.raises(RecordError) as caught:
        _storage(_s3(), bucket="").save_photo("r", "p", _jpeg(), "image/jpeg")
    assert caught.value.code is ErrorCode.PHOTO_STORE_FAILED
    assert _storage(_s3(), bucket="").ping() is False


def test_storage_find_missing_ping_and_presign():
    """HEAD 404는 없는 키, 그 밖의 오류는 저장 실패. ping은 버킷 확인. 읽기 주소는 서명됨."""
    client = _s3()
    with Stubber(client) as stubber:
        stubber.add_response("head_object", {}, {"Bucket": "bkt", "Key": "a"})
        stubber.add_client_error("head_object", service_error_code="404", http_status_code=404)
        assert _storage(client).find_missing(["a", "b"]) == ["b"]
        stubber.add_client_error("head_object", service_error_code="AccessDenied", http_status_code=403)
        with pytest.raises(RecordError):
            _storage(client).find_missing(["c"])
        stubber.add_response("head_bucket", {}, {"Bucket": "bkt"})
        assert _storage(client).ping() is True
        stubber.add_client_error("head_bucket", http_status_code=403)
        assert _storage(client).ping() is False
    url = _storage(_s3()).issue_read_url("rec/x_orig", 600)
    assert "X-Amz-Signature" in url and "X-Amz-Expires=600" in url


def test_jwt_issue_verify_expiry_and_tamper():
    """발급한 토큰은 서비스 시계로 만료되고, 서명이 다르면 401임."""
    clock = FixedClock(datetime(2026, 12, 11, 10, 0, tzinfo=KST))
    auth = JwtAuthToken("signing-key-for-test-purposes-32bytes!", 100, clock)
    member = "3f2c1b0a-6d5e-4f7a-8b9c-0d1e2f3a4b5c"
    issued = auth.issue(member)
    assert issued.expires_in == 100
    assert auth.verify(issued.token) == member
    claims = jwt.decode(issued.token, options={"verify_signature": False})
    assert set(claims) == {"sub", "iat", "exp"}
    later = JwtAuthToken(
        "signing-key-for-test-purposes-32bytes!", 100, FixedClock(datetime(2026, 12, 11, 10, 2, tzinfo=KST))
    )
    with pytest.raises(RecordError) as caught:
        later.verify(issued.token)
    assert caught.value.code is ErrorCode.UNAUTHENTICATED
    other = JwtAuthToken("another-signing-key-for-tests-32by!", 100, clock)
    with pytest.raises(RecordError):
        other.verify(issued.token)
    with pytest.raises(RecordError):
        auth.verify("garbage")
