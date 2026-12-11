"""서비스 흐름 시험. 포트는 tests/fakes.py의 가짜를 주입함."""

import uuid

import pytest

from app.application.models import (
    DeliveryError,
    DeliveryRequest,
    ErrorCode,
    LandlordResponseRequest,
    LoginEventRequest,
    ResponseTarget,
    ShareLinkRequest,
)
from app.domain.models import (
    AccessStep,
    DeliveryChannel,
    DraftKind,
    LandlordStage,
    LoginEventKind,
    ResponseKind,
    SpaceCode,
)
from tests.conftest import World


def code_of(call) -> ErrorCode:
    with pytest.raises(DeliveryError) as info:
        call()
    return info.value.code


def make_link(w: World):
    return w.services.link.get_or_create_share_link(w.owner, w.record_id, ShareLinkRequest(draftKind=DraftKind.FIRST))


def token_of(w: World) -> str:
    make_link(w)
    return w.repository.find_active_link_by_record(w.record_id).token


def ack_request() -> LandlordResponseRequest:
    return LandlordResponseRequest(target=ResponseTarget(scope="ALL"), kind=ResponseKind.ACKNOWLEDGED)


def test_링크는_한번만_만들고_다시_부르면_같은_링크를_돌려줌(world: World):
    first = make_link(world)
    second = make_link(world)
    assert first.linkUrl == second.linkUrl
    assert len(world.repository.links) == 1
    assert first.messageDraft.text


def test_주인이_아니면_403_기록이_없어도_403(world: World):
    request = ShareLinkRequest(draftKind=DraftKind.FIRST)
    assert code_of(lambda: world.services.link.get_or_create_share_link(world.other, world.record_id, request)) is (
        ErrorCode.FORBIDDEN_NOT_OWNER
    )
    missing = str(uuid.uuid4())
    assert code_of(lambda: world.services.link.get_or_create_share_link(world.owner, missing, request)) is (
        ErrorCode.FORBIDDEN_NOT_OWNER
    )


def test_확정_전이면_409(world: World):
    world.reader.owners[world.record_id] = world.reader.owners[world.record_id].model_copy(
        update={"moveInConfirmed": False}
    )
    assert code_of(lambda: make_link(world)) is ErrorCode.RECORD_NOT_CONFIRMED


def test_보냄_기록은_같은_키면_첫_결과_재전송_다른_내용이면_422(world: World):
    make_link(world)
    key = str(uuid.uuid4())
    body = DeliveryRequest(channel=DeliveryChannel.KAKAOTALK, round=DraftKind.FIRST)
    first, replayed = world.services.link.record_delivery(world.owner, world.record_id, key, body)
    assert replayed is False and first.replayed is False
    again, replayed = world.services.link.record_delivery(world.owner, world.record_id, key, body)
    assert replayed is True and again.replayed is True and again.deliveryId == first.deliveryId
    assert len(world.repository.deliveries) == 1
    other = DeliveryRequest(channel=DeliveryChannel.SMS, round=DraftKind.FIRST)
    assert code_of(lambda: world.services.link.record_delivery(world.owner, world.record_id, key, other)) is (
        ErrorCode.IDEMPOTENCY_KEY_REUSED
    )


def test_링크가_없으면_보냄_기록은_404(world: World):
    body = DeliveryRequest(channel=DeliveryChannel.SMS, round=DraftKind.FIRST)
    assert code_of(
        lambda: world.services.link.record_delivery(world.owner, world.record_id, str(uuid.uuid4()), body)
    ) is (ErrorCode.LINK_UNAVAILABLE)


def test_링크_다시_만들기는_이전_링크를_폐기하고_응답이_있으면_409(world: World):
    old = token_of(world)
    result = world.services.link.reissue_share_link(world.owner, world.record_id)
    assert old not in result.linkUrl
    assert world.repository.find_link_by_token(old).revoked_at is not None
    token = world.repository.find_active_link_by_record(world.record_id).token
    world.services.viewer.view_shared_record(world.landlord, token)
    world.services.response.submit_landlord_response(world.landlord, token, str(uuid.uuid4()), ack_request())
    assert code_of(lambda: world.services.link.reissue_share_link(world.owner, world.record_id)) is (
        ErrorCode.LANDLORD_ALREADY_RESPONDED
    )
    assert code_of(lambda: world.services.link.unbind_link_viewer(world.owner, world.record_id)) is (
        ErrorCode.LANDLORD_ALREADY_RESPONDED
    )


def test_링크_열기는_사람만_단계를_쌓고_미리보기_접속은_쌓지_않음(world: World):
    token = token_of(world)
    landing = world.services.viewer.open_share_link(token, "KAKAOTALK-scrap/1.0")
    assert "***" in landing.maskedAddress and "502" not in landing.maskedAddress
    assert world.repository.steps == []
    world.services.viewer.open_share_link(token, "KAKAOTALK 10.8.0")
    assert [s[1] for s in world.repository.steps] == [AccessStep.LINK_OPENED]


def test_없는_링크와_폐기된_링크는_같은_404(world: World):
    old = token_of(world)
    world.services.link.reissue_share_link(world.owner, world.record_id)
    for token in (old, "x" * 43, "짧음"):
        assert code_of(lambda t=token: world.services.viewer.open_share_link(t, None)) is ErrorCode.LINK_UNAVAILABLE


def test_로그인_시작과_사건은_단계_줄을_쌓음(world: World):
    token = token_of(world)
    started = world.services.viewer.start_landlord_login(token)
    assert started.authorize_url.endswith(f"state={token}.{started.nonce}")
    world.services.viewer.record_login_event(token, LoginEventRequest(kind=LoginEventKind.LOGIN_FAILED))
    assert [s[1] for s in world.repository.steps] == [AccessStep.LOGIN_CLICKED, AccessStep.LOGIN_FAILED]


def test_첫_열람은_계정을_묶고_같은_계정은_열람수가_늘고_다른_계정은_403(world: World):
    token = token_of(world)
    first = world.services.viewer.view_shared_record(world.landlord, token)
    assert first.mode == "LANDLORD" and first.respondEnabled
    world.services.viewer.view_shared_record(world.landlord, token)
    assert world.repository.find_view_summary(world.record_id).view_count == 2
    assert code_of(lambda: world.services.viewer.view_shared_record(world.other, token)) is (
        ErrorCode.LINK_BOUND_TO_OTHER_ACCOUNT
    )
    assert len(world.repository.find_other_account_attempts(world.record_id)) == 1


def test_기록_주인이_자기_링크를_열면_미리보기이고_묶지도_세지도_않음(world: World):
    token = token_of(world)
    view = world.services.viewer.view_shared_record(world.owner, token)
    assert view.mode == "OWNER_PREVIEW" and not view.respondEnabled
    assert world.repository.find_link_by_token(token).bound_member_id is None
    assert world.repository.find_view_summary(world.record_id).view_count == 0


def test_집주인_화면으로_보기는_주인만_확정_뒤에만(world: World):
    view = world.services.viewer.get_owner_preview(world.owner, world.record_id)
    assert view.mode == "OWNER_PREVIEW"
    assert code_of(lambda: world.services.viewer.get_owner_preview(world.other, world.record_id)) is (
        ErrorCode.FORBIDDEN_NOT_OWNER
    )
    world.reader.owners[world.record_id] = world.reader.owners[world.record_id].model_copy(
        update={"moveInConfirmed": False}
    )
    assert code_of(lambda: world.services.viewer.get_owner_preview(world.owner, world.record_id)) is (
        ErrorCode.RECORD_NOT_CONFIRMED
    )


def test_응답은_묶인_계정만_남기고_같은_키는_재전송(world: World):
    token = token_of(world)
    world.services.viewer.view_shared_record(world.landlord, token)
    key = str(uuid.uuid4())
    line, replayed = world.services.response.submit_landlord_response(world.landlord, token, key, ack_request())
    assert replayed is False
    again, replayed = world.services.response.submit_landlord_response(world.landlord, token, key, ack_request())
    assert replayed is True and again.responseId == line.responseId
    assert len(world.repository.responses) == 1
    assert (
        code_of(
            lambda: world.services.response.submit_landlord_response(
                world.other, token, str(uuid.uuid4()), ack_request()
            )
        )
        is ErrorCode.NOT_BOUND_ACCOUNT
    )
    assert (
        code_of(
            lambda: world.services.response.submit_landlord_response(
                world.owner, token, str(uuid.uuid4()), ack_request()
            )
        )
        is ErrorCode.OWNER_PREVIEW_ONLY
    )


def test_이의는_사진_키가_링크_접두어를_지켜야_하고_글이_비면_400(world: World):
    token = token_of(world)
    world.services.viewer.view_shared_record(world.landlord, token)
    bad = LandlordResponseRequest(
        target=ResponseTarget(scope="ALL"), kind=ResponseKind.OBJECTION, text="", photoKeys=["other/x.jpg"]
    )
    with pytest.raises(DeliveryError) as info:
        world.services.response.submit_landlord_response(world.landlord, token, str(uuid.uuid4()), bad)
    assert info.value.code is ErrorCode.VALIDATION_FAILED and info.value.field_errors


def test_이의_사진_올리기는_종류를_검사하고_새_키로_저장(world: World):
    token = token_of(world)
    world.services.viewer.view_shared_record(world.landlord, token)
    uploaded = world.services.response.upload_objection_photo(world.landlord, token, b"x", "image/jpeg")
    link = world.repository.find_link_by_token(token)
    assert uploaded.photoKey.startswith(f"dlv/{link.link_id}/")
    assert code_of(
        lambda: world.services.response.upload_objection_photo(world.landlord, token, b"x", "text/plain")
    ) is (ErrorCode.UNSUPPORTED_FILE_TYPE)
    assert code_of(lambda: world.services.response.upload_objection_photo(world.other, token, b"x", "image/jpeg")) is (
        ErrorCode.NOT_BOUND_ACCOUNT
    )


def test_상태_6단계는_볼_때_계산하고_계정을_풀어도_열람수는_유지(world: World):
    status = world.services.status.get_landlord_status
    assert status(world.owner, world.record_id).stage is LandlordStage.NOT_SENT
    token = token_of(world)
    body = DeliveryRequest(channel=DeliveryChannel.KAKAOTALK, round=DraftKind.FIRST)
    world.services.link.record_delivery(world.owner, world.record_id, str(uuid.uuid4()), body)
    assert status(world.owner, world.record_id).stage is LandlordStage.SENT_NOT_VIEWED
    world.services.viewer.view_shared_record(world.landlord, token)
    viewed = status(world.owner, world.record_id)
    assert viewed.stage is LandlordStage.VIEWED_AWAITING and viewed.viewCount == 1 and viewed.canFixLink
    world.services.link.unbind_link_viewer(world.owner, world.record_id)
    assert status(world.owner, world.record_id).viewCount == 1
    world.clock.advance(days=5)
    assert status(world.owner, world.record_id).stage is LandlordStage.VIEWED_NO_RESPONSE
    world.services.viewer.view_shared_record(world.other, token)
    world.services.response.submit_landlord_response(world.other, token, str(uuid.uuid4()), ack_request())
    done = status(world.owner, world.record_id)
    assert done.stage is LandlordStage.ACKNOWLEDGED and not done.canFixLink


def test_상태_조회_오류_순서(world: World):
    assert code_of(lambda: world.services.status.get_landlord_status(world.other, world.record_id)) is (
        ErrorCode.FORBIDDEN_NOT_OWNER
    )
    assert code_of(lambda: world.services.status.get_landlord_status(world.owner, str(uuid.uuid4()))) is (
        ErrorCode.RESOURCE_NOT_FOUND
    )


def test_로그인_확인은_Bearer를_먼저_쿠키를_다음으로_보고_없으면_401(world: World):
    auth = world.services.auth
    assert auth.authenticate("member:a", "member:b") == "a"
    assert auth.authenticate(None, "member:b") == "b"
    assert code_of(lambda: auth.authenticate(None, None)) is ErrorCode.UNAUTHENTICATED
    assert code_of(lambda: auth.authenticate("garbage", None)) is ErrorCode.UNAUTHENTICATED


def test_상태_이의를_남긴_뒤_다른_곳을_확인해도_이의_단계_같은_공간을_다시_확인하면_확인_단계(world: World):
    token = token_of(world)
    world.services.viewer.view_shared_record(world.landlord, token)
    respond = world.services.response.submit_landlord_response
    room = ResponseTarget(scope="ITEM", section="FIRST", spaceCode=SpaceCode.ROOM)
    objection = LandlordResponseRequest(target=room, kind=ResponseKind.OBJECTION, text="벽지가 달라요")
    respond(world.landlord, token, str(uuid.uuid4()), objection)
    respond(world.landlord, token, str(uuid.uuid4()), ack_request())
    status = world.services.status.get_landlord_status
    assert status(world.owner, world.record_id).stage is LandlordStage.OBJECTED
    respond(
        world.landlord, token, str(uuid.uuid4()), LandlordResponseRequest(target=room, kind=ResponseKind.ACKNOWLEDGED)
    )
    assert status(world.owner, world.record_id).stage is LandlordStage.ACKNOWLEDGED
