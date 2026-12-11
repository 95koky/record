"""고정 문구 메시지 초안 규칙. 문구는 정해진 틀에 값만 채우며 글을 새로 지어내지 않음."""

from dataclasses import dataclass
from datetime import date

from .models import DefectFact, DraftKind

MAX_DEFECTS_IN_DRAFT = 10

SPACE_NAMES = {
    "ENTRANCE": "현관",
    "ROOM": "방",
    "KITCHEN": "주방",
    "BATHROOM": "욕실",
    "WINDOW": "창문",
    "OTHER_ROOM": "다른 방",
    "BALCONY": "베란다",
    "CLOSET": "붙박이장",
    "APPLIANCE": "집에 딸린 물건",
}

LABEL_NAMES = {
    "STAIN": "얼룩",
    "SCRATCH": "긁힘",
    "MOLD": "곰팡이",
    "NOT_WORKING": "작동 안 됨",
    "SMELL": "냄새",
    "OTHER": "기타",
}


@dataclass(frozen=True)
class MessageDraftText:
    """메시지 초안 계산 결과."""

    text: str
    defect_count: int
    omitted_defect_count: int


def describe_defect(fact: DefectFact) -> str:
    """흠 한 건을 `욕실 곰팡이`처럼 짧게 적음. 이름표가 없으면 공간 이름과 메모를 씀."""
    space = SPACE_NAMES.get(fact.space_code, fact.space_code)
    detail = LABEL_NAMES.get(fact.label or "") or fact.text or "흠"
    return f"{space} {detail}"


def build_message_draft(
    address: str,
    address_detail: str,
    move_in_date: date,
    defects: list[DefectFact],
    draft_kind: DraftKind,
    addition_labels: list[str],
) -> MessageDraftText:
    """고정 문구에 값을 채워 메시지 초안을 만듦.

    방법: 흠은 최대 10건까지 이름을 적고 넘치면 "외 n건"으로 줄임. 임차인 이름·사진·법적 효력 문구는 넣지 않음.
    인자: addition_labels는 2번째 전달 초안에 적을 "입주 n일째 추가" 문구 목록임(처음 전달이면 무시함).
    반환값: 본문과 넣은 흠 수, 넣지 못한 흠 수.
    """
    shown = defects[:MAX_DEFECTS_IN_DRAFT]
    omitted = max(len(defects) - len(shown), 0)
    home = f"{address} {address_detail}".strip()
    lines = ["새로 입주한 분이 보냈어요."]
    if draft_kind is DraftKind.SECOND:
        lines.append(f"{home}, {move_in_date.isoformat()} 입주 기록에 추가 기록이 생겼어요.")
        lines.append(", ".join(addition_labels) if addition_labels else "추가로 남긴 기록이 아직 없어요.")
    else:
        lines.append(f"{home}, {move_in_date.isoformat()} 입주 때 집 상태 기록이에요.")
    if shown:
        names = ", ".join(describe_defect(fact) for fact in shown)
        suffix = f" 외 {omitted}건" if omitted else ""
        lines.append(f"흠 {len(defects)}건: {names}{suffix}")
    else:
        lines.append("남겨 둔 흠은 없어요.")
    lines.append("아래 링크에서 카카오 로그인 후 볼 수 있어요.")
    return MessageDraftText("\n".join(lines), len(shown), omitted)
