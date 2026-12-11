"""도메인 규칙 시험(외부 연결 없음)."""

import datetime as dt
from datetime import datetime

from app.domain.landing_rules import is_preview_agent, mask_address
from app.domain.link_rules import build_login_state, generate_link_token, is_uuid, is_valid_link_token
from app.domain.message_rules import build_message_draft
from app.domain.models import (
    KST,
    DefectFact,
    DraftKind,
    LandlordStage,
    ResponseKind,
    ResponseLine,
    ResponseTargetValue,
    ShareLink,
    ViewDecision,
    ViewTotals,
)
from app.domain.response_rules import validate_response
from app.domain.stage_rules import compute_stage, view_day_number
from app.domain.view_rules import decide_view

NOW = datetime(2026, 12, 10, 10, 0, tzinfo=KST)


def link(bound: str | None = None, revoked: bool = False) -> ShareLink:
    return ShareLink("l1", "r1", "t", NOW, NOW if revoked else None, bound, NOW if bound else None)


def test_링크_값은_추측하기_어려운_길이이고_형식을_검사():
    token = generate_link_token()
    assert is_valid_link_token(token) and len(token) >= 43
    assert not is_valid_link_token("짧음") and not is_valid_link_token("")
    assert build_login_state(token, "n") == f"{token}.n"


def test_uuid_판별():
    assert is_uuid("2b7b5f76-a91a-4da8-bb25-471a444ed3b7") and not is_uuid("abc")


def test_열람_판정_표():
    assert decide_view(None, "m", "o") is ViewDecision.UNAVAILABLE
    assert decide_view(link(revoked=True), "m", "o") is ViewDecision.UNAVAILABLE
    assert decide_view(link(), "o", "o") is ViewDecision.OWNER_PREVIEW
    assert decide_view(link(), "m", "o") is ViewDecision.BIND
    assert decide_view(link("m"), "m", "o") is ViewDecision.SAME_ACCOUNT
    assert decide_view(link("x"), "m", "o") is ViewDecision.OTHER_ACCOUNT


def test_첫_열람일을_1일째로_세고_한국_날짜_달력으로_6일째_0시에_바뀜():
    first = datetime(2026, 12, 1, 23, 59, tzinfo=KST)
    assert view_day_number(first, datetime(2026, 12, 2, 0, 0, tzinfo=KST)) == 2
    assert view_day_number(first, datetime(2026, 12, 5, 23, 59, tzinfo=KST)) == 5
    assert view_day_number(first, datetime(2026, 12, 6, 0, 0, tzinfo=KST)) == 6


def test_카카오톡_미리보기_접속_판별():
    assert is_preview_agent("KAKAOTALK-scrap/1.0") and is_preview_agent("KakaoTalk-Scrap")
    assert not is_preview_agent("KAKAOTALK 10.8.0") and not is_preview_agent(None)


def test_주소는_동_호수를_가림():
    masked = mask_address("서울시 마포구 합정동 12-3", "101동 502호")
    assert "502" not in masked and "101" not in masked and "***" in masked


def test_동_호수가_비어_있으면_주소만_돌려줌():
    assert mask_address("서울시 마포구 합정동 12-3", "") == "서울시 마포구 합정동 12-3"
    assert mask_address("서울시 마포구 합정동 12-3", "  ") == "서울시 마포구 합정동 12-3"


def test_응답_검증_이의는_글이나_사진_접두어():
    target = ResponseTargetValue("ALL")
    assert validate_response(target, "a" * 301, [], "l1")
    assert validate_response(target, None, ["x/y.jpg"], "l1")
    assert not validate_response(target, "문제 있어요", ["dlv/l1/a.jpg"], "l1")
    assert validate_response(ResponseTargetValue("ITEM"), None, [], "l1")


def test_메시지_초안은_흠이_많으면_일부만_싣고_생략_수를_알림():
    facts = [DefectFact("ROOM", None, None) for _ in range(12)]
    draft = build_message_draft("서울시 마포구", "", dt.date(2026, 12, 1), facts, DraftKind.FIRST, [])
    assert draft.defect_count == 10 and draft.omitted_defect_count == 2
    assert "법적" not in draft.text and ResponseKind.OBJECTION


def _line(n: int, kind: ResponseKind, space: str | None, minute: int, scope: str = "ITEM") -> ResponseLine:
    target = ResponseTargetValue(scope, "FIRST" if scope == "ITEM" else None, space)
    return ResponseLine(
        f"r{n}",
        "l1",
        "m1",
        kind,
        target,
        "글" if kind is ResponseKind.OBJECTION else None,
        (),
        NOW.replace(minute=minute),
    )


def _stage(lines: list[ResponseLine]) -> LandlordStage:
    return compute_stage([], ViewTotals(NOW, NOW, 1), lines, NOW).stage


def test_상태_방에_이의를_남기고_나머지를_확인해도_이의_단계():
    ack, obj = ResponseKind.ACKNOWLEDGED, ResponseKind.OBJECTION
    lines = [
        _line(1, obj, "ROOM", 1),
        _line(2, ack, "ENTRANCE", 2),
        _line(3, ack, "KITCHEN", 3),
        _line(4, ack, "BATHROOM", 4),
    ]
    assert _stage(lines) is LandlordStage.OBJECTED


def test_상태_같은_공간에서_이의_뒤에_확인이_오면_나중_응답을_따름():
    ack, obj = ResponseKind.ACKNOWLEDGED, ResponseKind.OBJECTION
    assert _stage([_line(1, obj, "ROOM", 1), _line(2, ack, "ROOM", 2)]) is LandlordStage.ACKNOWLEDGED
    assert _stage([_line(1, ack, "ROOM", 1), _line(2, obj, "ROOM", 2)]) is LandlordStage.OBJECTED
    # 줄 순서가 아니라 응답 시각 기준
    assert _stage([_line(2, ack, "ROOM", 2), _line(1, obj, "ROOM", 1)]) is LandlordStage.ACKNOWLEDGED


def test_상태_확인만_있으면_확인_이의만_있으면_이의_전체_응답도_같은_규칙():
    ack, obj = ResponseKind.ACKNOWLEDGED, ResponseKind.OBJECTION
    assert _stage([_line(1, ack, "ROOM", 1), _line(2, ack, "KITCHEN", 2)]) is LandlordStage.ACKNOWLEDGED
    assert _stage([_line(1, obj, "ROOM", 1)]) is LandlordStage.OBJECTED
    assert _stage([_line(1, ack, None, 1, scope="ALL")]) is LandlordStage.ACKNOWLEDGED
    assert _stage([_line(1, obj, "ROOM", 1), _line(2, ack, None, 2, scope="ALL")]) is LandlordStage.OBJECTED
    assert _stage([_line(1, ack, None, 1, scope="ALL"), _line(2, obj, "ROOM", 2)]) is LandlordStage.OBJECTED
