"""API 시험 결함(D-01·D-04·D-08·D-09·D-14) 수정 확인 시험."""

import datetime as dt
import logging
import uuid

import pytest
from fastapi.testclient import TestClient

from app.application.models import (
    ApiConfig,
    ConfirmedAdditionSnapshot,
    ConfirmedPhotoSnapshot,
    ConfirmedSpaceSnapshot,
    DeliveryError,
    ErrorCode,
    LandlordResponseRequest,
    ResponseTarget,
)
from app.domain.models import KST, ResponseKind, ShotType, SpaceCode, SpaceStatus
from app.presentation.api import LinkTokenMaskFilter, create_app, mask_link_token
from tests.conftest import World
from tests.fakes import NOW
from tests.test_services import code_of, token_of

LINK = "q8ZtM3vR0pLw6YbN2xKc4HsD7fJa9GeU"
ADDITION_ID = str(uuid.uuid4())


@pytest.mark.parametrize(
    "secret",
    [LINK + ".abcdefghijklmnop", "KAKAOAUTHCODE123", "eyJhbGciOiJIUzI1NiJ9.e30.sig"],
)
def test_쿼리_문자열의_민감한_값도_접속_기록에서_가림(secret: str):
    for query in (f"state={secret}", f"code={secret}", f"access_token={secret}", f"error_description={secret}"):
        masked = mask_link_token(f"GET /api/auth/kakao/web-callback?{query}&x=1 HTTP/1.1")
        assert secret not in masked
        assert "x=1" in masked
    both = mask_link_token(f"GET /api/auth/kakao/web-callback?state={LINK}.nonce1234567890ab&code=AUTH123 HTTP/1.1")
    assert LINK not in both and "AUTH123" not in both and "nonce1234567890ab" not in both


def test_접속_기록_필터는_uvicorn_인자_모양_그대로_쿼리까지_가림():
    """uvicorn.access는 (접속자, 메서드, 경로+쿼리, 버전, 상태) 튜플을 인자로 씀."""
    record = logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        1,
        '%s - "%s %s HTTP/%s" %d',
        (
            "127.0.0.1:5000",
            "GET",
            f"/api/auth/kakao/web-callback?state={LINK}.abcdefghijklmnop&code=AUTH123",
            "1.1",
            302,
        ),
        None,
    )
    assert LinkTokenMaskFilter().filter(record) is True
    rendered = record.getMessage()
    assert LINK not in rendered and "AUTH123" not in rendered and "abcdefghijklmnop" not in rendered
    assert "/api/auth/kakao/web-callback" in rendered and "302" in rendered
    plain = logging.LogRecord("uvicorn.access", logging.INFO, __file__, 1, "%s", ("/api/me/records?page=2",), None)
    LinkTokenMaskFilter().filter(plain)
    assert plain.getMessage() == "/api/me/records?page=2"


def _with_additions(world: World) -> None:
    snapshot = world.reader.confirmed[world.record_id]
    photo = ConfirmedPhotoSnapshot(
        photoNo="P-9", shotType=ShotType.WIDE, receivedAt=NOW, thumbnailKey="rec/t9.jpg", originalKey="rec/o9.jpg"
    )
    snapshot.additions = [
        ConfirmedAdditionSnapshot(
            additionId=ADDITION_ID,
            dayN=3,
            registeredAt=dt.datetime(2026, 12, 4, 9, 0, tzinfo=KST),
            spaces=[ConfirmedSpaceSnapshot(spaceCode=SpaceCode.WINDOW, status=SpaceStatus.DEFECT, photos=[photo])],
        )
    ]


def _respond(world: World, token: str, **target: object):
    request = LandlordResponseRequest(
        target=ResponseTarget(scope="ITEM", **target),  # type: ignore[arg-type]
        kind=ResponseKind.OBJECTION,
        text="다른 의견",
    )
    return world.services.response.submit_landlord_response(world.landlord, token, str(uuid.uuid4()), request)


def test_응답_대상은_이_기록에_있는_공간_사진_추가기록이어야_함(world: World):
    _with_additions(world)
    token = token_of(world)
    world.services.viewer.view_shared_record(world.landlord, token)
    ok_first = _respond(world, token, section="FIRST", spaceCode=SpaceCode.ROOM, photoNo="P-1")
    ok_addition = _respond(world, token, section="ADDITION", additionId=ADDITION_ID, spaceCode=SpaceCode.WINDOW)
    ok_photo = _respond(world, token, section="ADDITION", additionId=ADDITION_ID, photoNo="P-9")
    assert [ok_first[1], ok_addition[1], ok_photo[1]] == [False, False, False]
    bad_cases = [
        ({"section": "FIRST", "photoNo": "P-404"}, "target.photoNo"),
        ({"section": "FIRST", "photoNo": "P-9"}, "target.photoNo"),  # 추가 기록의 사진을 처음 기록 것으로 지정
        ({"section": "FIRST", "spaceCode": SpaceCode.WINDOW}, "target.spaceCode"),  # 처음 기록에 없는 공간
        ({"section": "FIRST", "spaceCode": SpaceCode.ROOM, "photoNo": "P-9"}, "target.photoNo"),
        ({"section": "ADDITION", "additionId": str(uuid.uuid4())}, "target.additionId"),
        ({"section": "ADDITION", "additionId": ADDITION_ID, "photoNo": "P-1"}, "target.photoNo"),
        ({"section": "FIRST", "additionId": ADDITION_ID}, "target.additionId"),
    ]
    for target, field in bad_cases:
        with pytest.raises(DeliveryError) as info:
            _respond(world, token, **target)
        assert info.value.code is ErrorCode.VALIDATION_FAILED, target
        assert [e.field for e in info.value.field_errors] == [field], target
    assert len(world.repository.responses) == 3


def test_응답_대상_검사는_묶인_계정_검사_뒤이고_전체_응답은_대상_검사를_건너뜀(world: World):
    token = token_of(world)
    bad = LandlordResponseRequest(
        target=ResponseTarget(scope="ITEM", section="FIRST", photoNo="P-404"), kind=ResponseKind.ACKNOWLEDGED
    )
    world.services.viewer.view_shared_record(world.landlord, token)
    assert (
        code_of(lambda: world.services.response.submit_landlord_response(world.other, token, str(uuid.uuid4()), bad))
        is ErrorCode.NOT_BOUND_ACCOUNT
    )
    everything = LandlordResponseRequest(target=ResponseTarget(scope="ALL"), kind=ResponseKind.ACKNOWLEDGED)
    line, _ = world.services.response.submit_landlord_response(world.landlord, token, str(uuid.uuid4()), everything)
    assert line.target.scope == "ALL"


def test_응답_대상이_없으면_창구는_400과_칸_이름을_돌려줌(world: World):
    token = token_of(world)
    world.services.viewer.view_shared_record(world.landlord, token)
    client = TestClient(create_app(world.services, ApiConfig()), raise_server_exceptions=False)
    headers = {"Authorization": f"Bearer member:{world.landlord}", "Idempotency-Key": str(uuid.uuid4())}
    body = {
        "kind": "OBJECTION",
        "text": "x",
        "target": {"scope": "ITEM", "section": "FIRST", "photoNo": str(uuid.uuid4())},
    }
    r = client.post(f"/api/links/{token}/responses", headers=headers, json=body)
    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert r.json()["fieldErrors"][0]["field"] == "target.photoNo"


def test_recordId가_UUID가_아니면_계약에_400이_있는_창구는_400(world: World):
    client = TestClient(create_app(world.services, ApiConfig()), raise_server_exceptions=False)
    owner = {"Authorization": f"Bearer member:{world.owner}"}
    r = client.post("/api/records/not-a-uuid/share-link", headers=owner, json={"draftKind": "FIRST"})
    assert (r.status_code, r.json()["code"]) == (400, "VALIDATION_FAILED")
    r = client.post(
        "/api/records/not-a-uuid/deliveries",
        headers={**owner, "Idempotency-Key": str(uuid.uuid4())},
        json={"channel": "KAKAO", "round": "FIRST"},
    )
    assert r.status_code == 400
    assert client.post("/api/records/not-a-uuid/share-link", json={"draftKind": "FIRST"}).status_code == 401
    # 없는 기록은 기록 유무를 알리지 않고 403 그대로임
    r = client.post(f"/api/records/{uuid.uuid4()}/share-link", headers=owner, json={"draftKind": "FIRST"})
    assert r.status_code == 403


def test_없는_경로_404와_허용_안_된_메서드_405도_공통_오류_모양(world: World):
    client = TestClient(create_app(world.services, ApiConfig()), raise_server_exceptions=False)
    missing = client.get("/api/nope")
    assert missing.status_code == 404 and set(missing.json()) == {"code", "message", "traceId"}
    wrong = client.delete(f"/api/links/{LINK}")
    assert wrong.status_code == 405 and set(wrong.json()) == {"code", "message", "traceId"}
    assert "GET" in wrong.headers["allow"]


def test_읽기_주소_서명이_실패하면_계정_묶기와_열람_줄도_남지_않음(world: World):
    """사진 읽기 주소를 못 만들어 503이어도 계정이 묶이거나 열람이 늘지 않고, 복구 뒤 첫 열람이 정상 동작함(D-14)."""
    token = token_of(world)
    original = world.storage.issue_read_url

    def broken(key, ttl_seconds, expires_at):  # type: ignore[no-untyped-def]
        raise DeliveryError(ErrorCode.DEPENDENCY_UNAVAILABLE, "사진을 불러오지 못했어요")

    world.storage.issue_read_url = broken  # type: ignore[method-assign]
    assert (
        code_of(lambda: world.services.viewer.view_shared_record(world.landlord, token))
        is ErrorCode.DEPENDENCY_UNAVAILABLE
    )
    link = world.repository.find_active_link_by_record(world.record_id)
    assert link is not None and link.bound_member_id is None
    assert world.repository.views == {}
    world.storage.issue_read_url = original  # type: ignore[method-assign]
    view = world.services.viewer.view_shared_record(world.landlord, token)
    assert view.mode == "LANDLORD"
    bound = world.repository.find_active_link_by_record(world.record_id)
    assert bound is not None and bound.bound_member_id == world.landlord
    assert len(world.repository.views) == 1
    # 이미 묶인 다른 계정은 서명이 멀쩡해도 여전히 403이고 열람 수는 그대로임
    assert (
        code_of(lambda: world.services.viewer.view_shared_record(world.other, token))
        is ErrorCode.LINK_BOUND_TO_OTHER_ACCOUNT
    )


def test_흠_건수는_흠_있음_공간의_가까이_사진_수로_셈():
    from app.application.link_service import collect_defects

    def photo(no: str, shot: ShotType) -> ConfirmedPhotoSnapshot:
        return ConfirmedPhotoSnapshot(photoNo=no, shotType=shot, receivedAt=NOW)

    spaces = [
        ConfirmedSpaceSnapshot(
            spaceCode=SpaceCode.ENTRANCE, status=SpaceStatus.NO_DEFECT, photos=[photo("a", ShotType.CLOSE)]
        ),
        ConfirmedSpaceSnapshot(
            spaceCode=SpaceCode.ROOM,
            status=SpaceStatus.DEFECT,
            photos=[photo("b", ShotType.WIDE), photo("c", ShotType.CLOSE), photo("d", ShotType.CLOSE)],
        ),
        ConfirmedSpaceSnapshot(
            spaceCode=SpaceCode.WINDOW, status=SpaceStatus.DEFECT, photos=[photo("e", ShotType.WIDE)]
        ),
        ConfirmedSpaceSnapshot(
            spaceCode=SpaceCode.CLOSET, status=SpaceStatus.NOT_APPLICABLE, photos=[photo("f", ShotType.CLOSE)]
        ),
    ]
    facts = collect_defects(spaces)
    assert [f.space_code for f in facts] == ["ROOM", "ROOM", "WINDOW"]
