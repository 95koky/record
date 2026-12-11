"""촬영 규칙: 필수 공간, 한 공간 사진 상한, 해당 없음 허용, 지문값 대조, 채움 판정."""

import hashlib
from collections.abc import Sequence
from datetime import datetime, timedelta

from .models import HashMatch, Photo, ShotType, SpaceCode, SpaceStatus

REQUIRED_SPACES: tuple[SpaceCode, ...] = (
    SpaceCode.ENTRANCE,
    SpaceCode.ROOM,
    SpaceCode.KITCHEN,
    SpaceCode.BATHROOM,
)
MAX_PHOTOS_PER_SPACE = 5  # 지문값 불일치·지운 사진은 빼고 셈
MAX_TEXT_LENGTH = 100  # 상세 기록 줄글 길이 상한


def is_required(space_code: SpaceCode) -> bool:
    """필수 공간(현관·방·주방·욕실)인지."""
    return space_code in REQUIRED_SPACES


def status_allowed(space_code: SpaceCode, status: SpaceStatus) -> bool:
    """공간 상태가 허용되는지. 해당 없음은 선택 공간과 주방("주방 없음")만 가능함."""
    if status is not SpaceStatus.NOT_APPLICABLE:
        return True
    return space_code is SpaceCode.KITCHEN or not is_required(space_code)


def sha256_hex(content: bytes) -> str:
    """파일 내용의 SHA-256 지문값(16진수 64자)을 계산함."""
    return hashlib.sha256(content).hexdigest()


def decide_hash_match(client_hash: str, server_hash: str) -> HashMatch:
    """앱 지문값과 서버가 다시 계산한 지문값을 대조함(대소문자 무시)."""
    return HashMatch.MATCH if client_hash.lower() == server_hash.lower() else HashMatch.MISMATCH


def is_counted(photo: Photo) -> bool:
    """채운 사진으로 세는지. 지문값 일치이고 지우지 않은 사진만 셈."""
    return photo.hash_match is HashMatch.MATCH and not photo.deleted


def latest_attempts(photos: list[Photo]) -> list[Photo]:
    """같은 사진 번호의 올리기 시도 중 가장 나중 것만 남김(받은 순서 유지)."""
    latest: dict[str, Photo] = {}
    for photo in photos:
        current = latest.get(photo.photo_no)
        if current is None or photo.attempt_no > current.attempt_no:
            latest[photo.photo_no] = photo
    return list(latest.values())


def is_filled(status: SpaceStatus | None, counted_photos: Sequence[Photo]) -> bool:
    """공간이 채워졌는지(프로토타입 기준과 같음).

    - 상태를 아직 정하지 않았으면(None) 사진이 있어도 채우지 않은 것임
    - 해당 없음: 사진 없이 채움
    - 흠 없음: 전체·가까이 가리지 않고 채운 사진 1장 이상
    - 흠 있음: 전체(WIDE) 사진 1장 이상과 가까이(CLOSE) 사진 1장 이상이 모두 있어야 함
    인자: counted_photos는 지문값이 일치하고 지우지 않은 사진 중 사진 번호별 최신 시도만 담은 목록.
    """
    if status is SpaceStatus.NOT_APPLICABLE:
        return True
    if status is SpaceStatus.NO_DEFECT:
        return len(counted_photos) >= 1
    if status is SpaceStatus.DEFECT:
        shots = {photo.shot_type for photo in counted_photos}
        return ShotType.WIDE in shots and ShotType.CLOSE in shots
    return False


def is_late_upload(received_at: datetime, captured_at: datetime | None, threshold_minutes: int) -> bool:
    """늦게 올라감인지. 휴대폰 촬영 시각과 서버 받은 시각의 차이가 기준 분을 넘으면 참임."""
    if captured_at is None:
        return False
    return received_at - captured_at > timedelta(minutes=threshold_minutes)
