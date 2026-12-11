"""열람 판정 규칙. 폐기·본인·묶기·같은 계정·다른 계정을 가름."""

from .models import ShareLink, ViewDecision


def decide_view(link: ShareLink | None, member_id: str, owner_member_id: str | None) -> ViewDecision:
    """로그인한 계정이 링크를 열 때 어떻게 처리할지 정함.

    규칙: 폐기·없음이면 열 수 없음. 기록 주인이면 본인 미리 보기(열람으로 세지 않고 묶지 않음).
    묶인 계정이 없으면 이 계정에 묶음. 묶인 계정과 같으면 열람 갱신, 다르면 다른 계정 시도임.
    """
    if link is None or not link.is_active:
        return ViewDecision.UNAVAILABLE
    if owner_member_id is not None and member_id == owner_member_id:
        return ViewDecision.OWNER_PREVIEW
    if link.bound_member_id is None:
        return ViewDecision.BIND
    if link.bound_member_id == member_id:
        return ViewDecision.SAME_ACCOUNT
    return ViewDecision.OTHER_ACCOUNT
