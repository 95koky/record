"""임대인 응답 검사 규칙. 종류 2개, 글 300자, 대상 모양을 확인함."""

from .models import ResponseTargetValue

MAX_TEXT_LENGTH = 300


def photo_key_prefix(link_id: str) -> str:
    """이 링크로 올린 이의 사진 키가 시작하는 접두사. 다른 링크의 사진 키를 붙이지 못하게 함."""
    return f"dlv/{link_id}/"


def validate_response(
    target: ResponseTargetValue,
    text: str | None,
    photo_keys: list[str],
    link_id: str,
) -> list[tuple[str, str]]:
    """응답 내용을 검사해 (칸 이름, 이유) 목록을 반환함. 비어 있으면 통과임."""
    problems: list[tuple[str, str]] = []
    if text is not None and len(text) > MAX_TEXT_LENGTH:
        problems.append(("text", f"{MAX_TEXT_LENGTH}자까지 쓸 수 있어요"))
    if target.scope == "ITEM" and target.section is None:
        problems.append(("target.section", "항목에 남길 때는 처음 기록인지 추가 기록인지 알려 주세요"))
    prefix = photo_key_prefix(link_id)
    if any(not key.startswith(prefix) for key in photo_keys):
        problems.append(("photoKeys", "이 링크로 올린 사진만 붙일 수 있어요"))
    return problems
