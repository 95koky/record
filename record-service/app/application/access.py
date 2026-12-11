"""기록 접근 검사와 화면용 사진 정보 만들기. 여러 서비스가 함께 씀."""

from datetime import datetime, timedelta

from ..domain.capture_rules import is_late_upload
from ..domain.models import Photo, Record, SpaceState
from .models import ErrorCode, PhotoReadUrl, RecordError, ServicePolicy, SpaceProgress, TenantPhotoView
from .ports import ClockPort, PhotoStoragePort, RecordRepositoryPort


def load_owned_record(
    records: RecordRepositoryPort, record_id: str, member_id: str, missing_as_forbidden: bool = False
) -> Record:
    """기록을 찾아 요청자가 주인인지 확인함. 검사 순서는 404 → 403임.

    인자: missing_as_forbidden이 참이면 없는 기록도 403으로 돌려줌(yaml에 404가 없는 창구용, 기록 유무를 알리지 않음).
    예외: RecordError(RESOURCE_NOT_FOUND, 404) 또는 RecordError(FORBIDDEN_NOT_OWNER, 403).
    """
    record = records.find_record(record_id)
    if record is None:
        if missing_as_forbidden:
            raise RecordError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
        raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
    if record.owner_member_id != member_id:
        raise RecordError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
    return record


class PhotoViewBuilder:
    """사진을 임차인 화면용 모양(작은 사본 읽기 주소 포함)으로 바꿈."""

    def __init__(self, storage: PhotoStoragePort, clock: ClockPort, policy: ServicePolicy):
        self.storage, self.clock, self.policy = storage, clock, policy

    def read_url(self, key: str, photo_no: str | None = None) -> PhotoReadUrl:
        """키로 짧은 기한 읽기 주소를 만들고 만료 시각을 계산함."""
        url = self.storage.issue_read_url(key, self.policy.read_url_ttl_seconds)
        expires_at: datetime = self.clock.now() + timedelta(seconds=self.policy.read_url_ttl_seconds)
        return PhotoReadUrl(photo_no=photo_no, url=url, expires_at=expires_at)

    def photo_view(self, photo: Photo) -> TenantPhotoView:
        """사진 1장의 임차인 화면용 정보. 늦게 올라감은 저장하지 않고 두 시각 차이로 계산함."""
        return TenantPhotoView(
            photo_no=photo.photo_no,
            phase=photo.phase,
            shot_type=photo.shot_type,
            received_at=photo.received_at,
            captured_at=photo.captured_at,
            hash_match=photo.hash_match,
            late_upload=is_late_upload(photo.received_at, photo.captured_at, self.policy.late_upload_threshold_minutes),
            label=photo.label,
            text=photo.text,
            thumbnail=self.read_url(photo.thumbnail_key, photo.photo_no),
        )

    def space_progress(self, state: SpaceState) -> SpaceProgress:
        """공간 한 칸의 진행 상태 응답."""
        return SpaceProgress(
            space_code=state.space_code,
            required=state.required,
            status=state.status,
            filled=state.filled,
            photo_count=len(state.photos),
            photos=[self.photo_view(photo) for photo in state.photos],
        )
