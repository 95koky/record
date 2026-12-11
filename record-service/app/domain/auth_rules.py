"""회원 규칙: 동의 확인, 다음 화면 판정, 임대인 로그인 돌아올 화면 값 해석."""

import re
from dataclasses import dataclass
from enum import Enum

from .models import NextScreen

LINK_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{32,64}$")
NONCE_PATTERN = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


class ConsentIssue(Enum):
    """동의 확인 결과."""

    OK = "OK"
    UNDER_AGE = "UNDER_AGE"
    NO_CONSENT = "NO_CONSENT"


@dataclass(frozen=True)
class LandlordState:
    """임대인 웹 로그인 돌아올 화면 값을 풀어 낸 결과(`{링크 값}.{1회용 값}`)."""

    link_token: str
    nonce: str


def check_consent(privacy_agreed: bool, over14_confirmed: bool) -> ConsentIssue:
    """수집 동의와 만 14세 이상 확인을 검사함. 나이 확인을 먼저 봄."""
    if not over14_confirmed:
        return ConsentIssue.UNDER_AGE
    if not privacy_agreed:
        return ConsentIssue.NO_CONSENT
    return ConsentIssue.OK


def decide_next_screen(has_draft: bool, has_confirmed: bool) -> NextScreen:
    """로그인 직후 화면. 확정 전 초안이 있으면 진행판, 없고 확정 기록이 있으면 모아 보기, 둘 다 없으면 집 정보."""
    if has_draft:
        return NextScreen.PROGRESS_BOARD
    if has_confirmed:
        return NextScreen.RECORD_LIST
    return NextScreen.HOUSE_INFO


def parse_landlord_state(state: str) -> LandlordState | None:
    """`{링크 값}.{1회용 값}` 모양을 풀어 냄. 모양이 다르면(주소 등 위조 값 포함) None."""
    link_token, separator, nonce = state.partition(".")
    if not separator or not LINK_TOKEN_PATTERN.match(link_token) or not NONCE_PATTERN.match(nonce):
        return None
    return LandlordState(link_token, nonce)


def landlord_redirect_path(link_token: str, success: bool) -> str:
    """돌아갈 화면 경로. 고정 경로에 링크 값과 결과 값만 붙여 만듦(바깥 주소 불가)."""
    return f"/l/{link_token}?login={'ok' if success else 'fail'}"
