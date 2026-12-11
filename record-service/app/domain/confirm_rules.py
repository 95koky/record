"""확정 규칙: 확정 가능 검사와 추가 기록 사진 검사."""

from .capture_rules import is_counted, latest_attempts
from .models import ConfirmCheck, HashMatch, Photo, SpaceCode, SpaceState


def check_confirm(states: list[SpaceState], attempts: list[Photo], missing_file_keys: set[str]) -> ConfirmCheck:
    """확정 가능 여부를 검사함.

    인자: states는 공간별 진행 상태, attempts는 해당 시점의 모든 올리기 시도, missing_file_keys는 사진 저장소에 없는 키.
    방법: 필수 공간이 안 채워졌거나, 지문값이 끝내 불일치인 사진이 있거나, 파일이 없는 사진이 있는 공간을 모음.
    """
    reupload: set[SpaceCode] = {state.space_code for state in states if state.required and not state.filled}
    for photo in latest_attempts(attempts):
        if photo.deleted:
            continue
        if photo.hash_match is HashMatch.MISMATCH:
            reupload.add(photo.space_code)
    for photo in attempts:
        if is_counted(photo) and photo.original_key in missing_file_keys:
            reupload.add(photo.space_code)
    ordered = tuple(code for code in SpaceCode if code in reupload)
    return ConfirmCheck(ok=not ordered, spaces_to_reupload=ordered)


def addition_photos_valid(photos: list[Photo], requested_photo_nos: list[str]) -> bool:
    """추가 기록에 묶을 사진이 모두 올라와 있고(지문값 일치·안 지움·아직 안 묶임)인지."""
    by_no = {photo.photo_no: photo for photo in latest_attempts(photos)}
    for photo_no in requested_photo_nos:
        photo = by_no.get(photo_no)
        if photo is None or not is_counted(photo) or photo.locked or photo.addition_id is not None:
            return False
    return True
