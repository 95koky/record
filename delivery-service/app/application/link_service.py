"""공유 링크 서비스. 링크·메시지 초안 만들기, 보냈다고 남기기, 새 링크 만들기, 열람 계정 풀기."""

from ..domain.link_rules import generate_link_token, is_uuid, new_id
from ..domain.message_rules import build_message_draft
from ..domain.models import (
    DefectFact,
    DeliveryLine,
    DraftKind,
    ShareLink,
    ShotType,
    SpaceStatus,
)
from .models import (
    ConfirmedRecordSnapshot,
    ConfirmedSpaceSnapshot,
    DeliveryError,
    DeliveryRequest,
    DeliveryResponse,
    ErrorCode,
    IdempotencyScope,
    MessageDraft,
    ReadScope,
    RecordOwnerSnapshot,
    ServicePolicy,
    ShareLinkRequest,
    ShareLinkResponse,
    UnbindResponse,
)
from .ports import ClockPort, DeliveryRepositoryPort, RecordReaderPort
from .service_support import check_replay, find_replay, request_digest, retained_since

DELIVERY_OPERATION = "recordDelivery"


def collect_defects(spaces: list[ConfirmedSpaceSnapshot]) -> list[DefectFact]:
    """공간 목록에서 메시지 초안에 넣을 흠을 모음.

    기준(집계 통일): '흠 있음' 상태 공간의 가까이(CLOSE) 사진 1장이 흠 1건. 흠 없음·해당 없음 공간은 가까이 사진이
    있어도 세지 않음. 가까이 사진이 없는 흠 있음 공간은 공간당 1건으로 셈.
    """
    facts: list[DefectFact] = []
    for space in spaces:
        if space.status is not SpaceStatus.DEFECT:
            continue
        close = [photo for photo in space.photos if photo.shotType is ShotType.CLOSE]
        if close:
            facts += [DefectFact(space.spaceCode.value, p.label.value if p.label else None, p.text) for p in close]
        else:
            facts.append(DefectFact(space.spaceCode.value, None, None))
    return facts


class LinkService:
    """링크 구역 유스케이스. 기록 주인 확인은 읽기 포트로, 저장은 저장소 포트로 함."""

    def __init__(
        self,
        reader: RecordReaderPort,
        repository: DeliveryRepositoryPort,
        clock: ClockPort,
        policy: ServicePolicy,
    ):
        self.reader = reader
        self.repository = repository
        self.clock = clock
        self.policy = policy

    def get_or_create_share_link(self, member_id: str, record_id: str, request: ShareLinkRequest) -> ShareLinkResponse:
        """공유 링크와 메시지 초안을 돌려주고, 사용 중 링크가 없으면 만듦.

        검사 순서: 기록 주인(403, 기록 유무도 알리지 않음) → 확정 여부(409) → 링크 만들기.
        예외: FORBIDDEN_NOT_OWNER, RECORD_NOT_CONFIRMED.
        부수효과: 링크가 없으면 share_link 1줄 기록(동시에 불러도 1개만 남음).
        """
        self._require_owner(member_id, record_id, ErrorCode.FORBIDDEN_NOT_OWNER, require_confirmed=True)
        snapshot = self.reader.read_confirmed(record_id, ReadScope.SUMMARY)
        if snapshot is None:
            raise DeliveryError(ErrorCode.RECORD_NOT_CONFIRMED, "입주 기록을 확정한 뒤 보낼 수 있어요")
        link = self.repository.find_active_link_by_record(record_id)
        if link is None:
            candidate = ShareLink(new_id(), record_id, generate_link_token(), self.clock.now())
            link = self.repository.save_link_if_absent(candidate)
        return self._link_response(link, snapshot, request.draftKind)

    def record_delivery(
        self, member_id: str, record_id: str, idempotency_key: str, request: DeliveryRequest
    ) -> tuple[DeliveryResponse, bool]:
        """보냈다고 남김. 같은 요청 키는 첫 결과를 그대로 돌려줌.

        반환값: (결과, 재전송 여부). 새로 저장했으면 False, 첫 결과를 다시 준 것이면 True임.
        예외: FORBIDDEN_NOT_OWNER, LINK_UNAVAILABLE(링크 없음), IDEMPOTENCY_KEY_REUSED.
        """
        self._require_owner(member_id, record_id, ErrorCode.LINK_UNAVAILABLE)
        scope = IdempotencyScope(member_id, DELIVERY_OPERATION, idempotency_key)
        digest = request_digest({"recordId": record_id, "channel": request.channel.value, "round": request.round.value})
        now = self.clock.now()
        replay = find_replay(self.repository, scope, digest, now, self.policy)
        if replay is not None:
            return self._replayed(replay), True
        link = self.repository.find_active_link_by_record(record_id)
        if link is None:
            raise DeliveryError(ErrorCode.LINK_UNAVAILABLE, "열 수 없는 링크예요")
        line = DeliveryLine(new_id(), record_id, link.link_id, request.channel, request.round, now)
        result = DeliveryResponse(
            deliveryId=line.delivery_id, channel=line.channel, round=line.round, sentAt=now, replayed=False
        ).model_dump(mode="json")
        existing = self.repository.append_delivery(line, scope, digest, result, retained_since(now, self.policy))
        if existing is not None:
            return self._replayed(check_replay(existing, digest) or {}), True
        return DeliveryResponse.model_validate(result), False

    def reissue_share_link(self, member_id: str, record_id: str) -> ShareLinkResponse:
        """이전 링크를 폐기하고 새 링크와 메시지 초안을 돌려줌. 임대인 응답이 있으면 거절함.

        예외: FORBIDDEN_NOT_OWNER, LINK_UNAVAILABLE, LANDLORD_ALREADY_RESPONDED.
        부수효과: 이전 링크 폐기와 새 링크 저장을 한 트랜잭션으로 함.
        """
        self._require_owner(member_id, record_id, ErrorCode.LINK_UNAVAILABLE)
        snapshot = self.reader.read_confirmed(record_id, ReadScope.SUMMARY)
        if snapshot is None or self.repository.find_active_link_by_record(record_id) is None:
            raise DeliveryError(ErrorCode.LINK_UNAVAILABLE, "열 수 없는 링크예요")
        self._reject_if_responded(record_id)
        now = self.clock.now()
        candidate = ShareLink(new_id(), record_id, generate_link_token(), now)
        link = self.repository.reissue_link_atomically(record_id, candidate, now)
        if link is None:
            raise self._already_responded()
        return self._link_response(link, snapshot, DraftKind.FIRST)

    def unbind_link_viewer(self, member_id: str, record_id: str) -> UnbindResponse:
        """링크에 묶인 계정만 비우고 같은 링크를 유지함. 임대인 응답이 있으면 거절함.

        예외: FORBIDDEN_NOT_OWNER, LINK_UNAVAILABLE, LANDLORD_ALREADY_RESPONDED.
        부수효과: 묶인 계정 비움. 열람·시도 줄은 지우지 않음.
        """
        self._require_owner(member_id, record_id, ErrorCode.LINK_UNAVAILABLE)
        link = self.repository.find_active_link_by_record(record_id)
        if link is None:
            raise DeliveryError(ErrorCode.LINK_UNAVAILABLE, "열 수 없는 링크예요")
        self._reject_if_responded(record_id)
        if not self.repository.unbind_viewer_if_no_response(link.link_id):
            raise self._already_responded()
        return UnbindResponse(linkUrl=self._link_url(link), unboundAt=self.clock.now())

    def _require_owner(
        self, member_id: str, record_id: str, missing_code: ErrorCode, require_confirmed: bool = False
    ) -> RecordOwnerSnapshot:
        """기록 주인인지 확인함. 주인이 아니면 403, 기록이 없을 때의 응답은 창구별 계약(missing_code)을 따름."""
        owner = self.reader.read_owner(record_id) if is_uuid(record_id) else None
        if owner is None:
            if missing_code is ErrorCode.FORBIDDEN_NOT_OWNER:
                raise DeliveryError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
            raise DeliveryError(missing_code, "열 수 없는 링크예요")
        if owner.ownerMemberId != member_id:
            raise DeliveryError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
        if require_confirmed and not owner.moveInConfirmed:
            raise DeliveryError(ErrorCode.RECORD_NOT_CONFIRMED, "입주 기록을 확정한 뒤 보낼 수 있어요")
        return owner

    def _reject_if_responded(self, record_id: str) -> None:
        if self.repository.has_responses(record_id):
            raise self._already_responded()

    @staticmethod
    def _already_responded() -> DeliveryError:
        return DeliveryError(ErrorCode.LANDLORD_ALREADY_RESPONDED, "집주인이 이미 응답해서 링크를 바꿀 수 없어요")

    def _link_url(self, link: ShareLink) -> str:
        return f"{self.policy.link_base_url.rstrip('/')}/l/{link.token}"

    def _link_response(
        self, link: ShareLink, snapshot: ConfirmedRecordSnapshot, draft_kind: DraftKind
    ) -> ShareLinkResponse:
        if draft_kind is DraftKind.SECOND:
            defects = [fact for addition in snapshot.additions for fact in collect_defects(addition.spaces)]
            labels = [f"입주 {addition.dayN}일째 추가" for addition in snapshot.additions]
        else:
            defects = collect_defects(snapshot.spaces)
            labels = []
        draft = build_message_draft(
            snapshot.address, snapshot.addressDetail, snapshot.moveInDate, defects, draft_kind, labels
        )
        return ShareLinkResponse(
            linkUrl=self._link_url(link),
            linkCreatedAt=link.created_at,
            messageDraft=MessageDraft(
                text=draft.text, defectCount=draft.defect_count, omittedDefectCount=draft.omitted_defect_count
            ),
        )

    @staticmethod
    def _replayed(result: dict[str, object]) -> DeliveryResponse:
        response = DeliveryResponse.model_validate(result)
        return response.model_copy(update={"replayed": True})
