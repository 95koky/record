"""로그인 전 첫 화면 규칙. 동·호수 가리기, 자동 미리보기 접속 판정, 고정 안내 문안."""

import re

# 카카오톡이 링크를 미리 읽어 갈 때 붙는 접속 이름표 표지(대소문자 무시). 사람이 연 접속은 이 표지가 없음
_PREVIEW_AGENT_MARKERS = ("kakaotalk-scrap", "kakaotalk scrap")
_UNIT_NUMBER = re.compile(r"[0-9A-Za-z-]+(?=동|호)")
_FALLBACK_DETAIL = "***동 ***호"

SENDER_LABEL = "새로 입주한 분이 보냈어요"
# PRD FR-17 확정 6줄 중 글 4줄(②~⑤). ①은 SENDER_LABEL+주소, ⑥은 로그인 버튼. 문구는 고치지 않음
# 줄 순서: MEANING_NOTICE(②) -> LANDLORD_NOTICE(③) -> BINDING_NOTICE(④) -> LOGIN_GUIDE(⑤)
MEANING_NOTICE = "입주 날 집 상태를 같이 봐 두면, 퇴거 때 같은 사진을 보고 이야기할 수 있어요"
LANDLORD_NOTICE = "확인 버튼은 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요"
BINDING_NOTICE = (
    "이 기록은 처음 로그인한 카카오 계정 1개에서만 열려요. 기록을 받으실 분의 계정으로 로그인해 주세요. "
    "보내신 분은 앱의 '집주인 화면으로 보기'에서 확인할 수 있어요"
)
LOGIN_GUIDE = "로그인은 카카오 계정 기준이며, 방증은 실제 집주인인지 확인하지 않아요"


def is_preview_agent(user_agent: str | None) -> bool:
    """카카오톡 자동 미리보기 접속이면 True. 이 접속은 '링크 열림' 횟수에 세지 않음."""
    if not user_agent:
        return False
    lowered = user_agent.lower()
    return any(marker in lowered for marker in _PREVIEW_AGENT_MARKERS)


def mask_address(address: str, address_detail: str) -> str:
    """동·호수를 `***`로 가린 주소를 만듦. 표기가 없으면 상세 주소 전체를 가리고, 상세 주소가 비면 주소만 돌려줌."""
    if not address_detail.strip():
        return address.strip()  # 동·호수가 없는 집(단독주택 등)은 가릴 것이 없음
    masked_detail = _UNIT_NUMBER.sub("***", address_detail)
    if "***" not in masked_detail:
        masked_detail = _FALLBACK_DETAIL
    return f"{address} {masked_detail}".strip()
