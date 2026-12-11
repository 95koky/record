"""서비스들이 함께 쓰는 보조 함수. 같은 요청 키 처리, 응답 줄 변환, 읽기 주소 발급을 모음."""

import hashlib
import json
from datetime import datetime, timedelta

from ..domain.models import ResponseLine
from .models import (
    DeliveryError,
    ErrorCode,
    IdempotencyScope,
    IdempotentResult,
    LandlordResponseLine,
    PhotoReadUrl,
    ResponseTarget,
    ServicePolicy,
)
from .ports import ClockPort, DeliveryRepositoryPort, PhotoStoragePort


def request_digest(payload: dict[str, object]) -> str:
    """요청 내용의 지문(SHA-256 16진수 64자)을 만듦. 같은 키로 다른 내용이 오는지 가리는 데 씀."""
    canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def retained_since(now: datetime, policy: ServicePolicy) -> datetime:
    """같은 요청 키 결과를 유효로 치는 가장 이른 생성 시각."""
    return now - timedelta(hours=policy.idempotency_retention_hours)


def reused_error() -> DeliveryError:
    """같은 키에 다른 내용이 온 경우의 오류."""
    return DeliveryError(ErrorCode.IDEMPOTENCY_KEY_REUSED, "같은 요청을 다른 내용으로 다시 보냈어요")


def check_replay(found: IdempotentResult | None, digest: str) -> dict[str, object] | None:
    """저장된 첫 결과가 있으면 지문을 대조함.

    반환값: 같은 내용이면 첫 결과(재전송), 저장된 것이 없으면 None.
    예외: 지문이 다르면 IDEMPOTENCY_KEY_REUSED(422)임.
    """
    if found is None:
        return None
    if found.request_digest != digest:
        raise reused_error()
    return found.result


def find_replay(
    repository: DeliveryRepositoryPort,
    scope: IdempotencyScope,
    digest: str,
    now: datetime,
    policy: ServicePolicy,
) -> dict[str, object] | None:
    """같은 요청 키의 첫 결과를 찾아 재전송할 결과를 돌려줌. 없으면 None."""
    return check_replay(repository.find_idempotent_result(scope, retained_since(now, policy)), digest)


def issue_photo_url(
    storage: PhotoStoragePort, clock: ClockPort, policy: ServicePolicy, key: str, photo_no: str | None = None
) -> PhotoReadUrl:
    """사진 키에 짧은 기한 읽기 주소를 붙임."""
    expires_at = clock.now() + timedelta(seconds=policy.read_url_ttl_seconds)
    issued = storage.issue_read_url(key, policy.read_url_ttl_seconds, expires_at)
    return PhotoReadUrl(photoNo=photo_no, url=issued.url, expiresAt=issued.expiresAt)


def to_response_line(
    line: ResponseLine,
    storage: PhotoStoragePort,
    clock: ClockPort,
    policy: ServicePolicy,
    with_photos: bool = True,
) -> LandlordResponseLine:
    """응답 줄을 응답 DTO로 바꿈. with_photos가 True면 이의 사진 읽기 주소를 채움."""
    target = ResponseTarget(
        scope=line.target.scope,  # type: ignore[arg-type]
        section=line.target.section,  # type: ignore[arg-type]
        spaceCode=line.target.space_code,  # type: ignore[arg-type]
        photoNo=line.target.photo_no,
        additionId=line.target.addition_id,
    )
    photos = [issue_photo_url(storage, clock, policy, key) for key in line.photo_keys] if with_photos else []
    return LandlordResponseLine(
        responseId=line.response_id,
        kind=line.kind,
        target=target,
        text=line.text,
        photoKeys=list(line.photo_keys),
        photos=photos,
        respondedAt=line.responded_at,
    )
