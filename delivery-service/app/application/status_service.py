"""임대인 상태 서비스. 6단계를 저장하지 않고 볼 때 서비스 시계로 계산함."""

from ..domain.link_rules import is_uuid
from ..domain.stage_rules import compute_stage, status_text
from .models import DeliveryError, ErrorCode, LandlordStatusResponse, ServicePolicy
from .ports import ClockPort, DeliveryRepositoryPort, PhotoStoragePort, RecordReaderPort
from .service_support import to_response_line


class StatusService:
    """임차인 쪽 임대인 상태 보기 유스케이스."""

    def __init__(
        self,
        reader: RecordReaderPort,
        repository: DeliveryRepositoryPort,
        storage: PhotoStoragePort,
        clock: ClockPort,
        policy: ServicePolicy,
    ):
        self.reader = reader
        self.repository = repository
        self.storage = storage
        self.clock = clock
        self.policy = policy

    def get_landlord_status(self, member_id: str, record_id: str) -> LandlordStatusResponse:
        """기록 주인에게 상태 카드 내용을 돌려줌.

        규칙: 열람이 있으면 '보냈어요'가 없어도 열람 상태를 먼저 보임. 링크 고치기는 응답 전에만 가능함.
        열람 횟수·응답은 기록의 모든 링크를 합쳐 보여 주므로 계정을 풀어도 줄지 않음.
        예외: RESOURCE_NOT_FOUND(404, 기록 없음), FORBIDDEN_NOT_OWNER(403).
        """
        owner = self.reader.read_owner(record_id) if is_uuid(record_id) else None
        if owner is None:
            raise DeliveryError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        if owner.ownerMemberId != member_id:
            raise DeliveryError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
        deliveries = self.repository.find_deliveries(record_id)
        views = self.repository.find_view_summary(record_id)
        responses = self.repository.find_responses(record_id)
        attempts = self.repository.find_other_account_attempts(record_id)
        result = compute_stage(deliveries, views, responses, self.clock.now())
        return LandlordStatusResponse(
            recordId=record_id,
            stage=result.stage,
            stageDayN=result.stage_day_n,
            statusText=status_text(result),
            lastSentAt=deliveries[-1].sent_at if deliveries else None,
            firstViewedAt=views.first_viewed_at,
            lastViewedAt=views.last_viewed_at,
            viewCount=views.view_count,
            responses=[to_response_line(line, self.storage, self.clock, self.policy) for line in responses],
            otherAccountAttempts=attempts,
            canFixLink=not responses,
        )
