"""임대인 응답 서비스. 이의 사진 올리기, 확인·이의 남기기(쌓기만)."""

from ..domain.link_rules import is_valid_link_token, new_id
from ..domain.models import ResponseLine, ResponseTargetValue, ShareLink
from ..domain.response_rules import validate_response
from .models import (
    DeliveryError,
    ErrorCode,
    FieldError,
    IdempotencyScope,
    LandlordResponseLine,
    LandlordResponseRequest,
    ObjectionPhotoUploadResponse,
    ReadScope,
    ServicePolicy,
)
from .ports import ClockPort, DeliveryRepositoryPort, PhotoStoragePort, RecordReaderPort
from .service_support import check_replay, find_replay, request_digest, retained_since, to_response_line

RESPONSE_OPERATION = "submitLandlordResponse"
ALLOWED_PHOTO_TYPES = ("image/jpeg", "image/heic", "image/png")


class ResponseService:
    """링크에 묶인 계정만 응답을 남길 수 있음. 응답은 쌓기만 하고 기록 서비스 쪽으로 쓰는 길은 없음."""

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

    def upload_objection_photo(
        self, member_id: str, token: str, content: bytes, content_type: str
    ) -> ObjectionPhotoUploadResponse:
        """이의 사진을 사진 저장소에 새 키로 올림(덮어쓰지 않음).

        검사 순서: 링크(404) → 묶인 계정(403) → 파일 종류(415).
        예외: LINK_UNAVAILABLE, NOT_BOUND_ACCOUNT, OWNER_PREVIEW_ONLY, UNSUPPORTED_FILE_TYPE, PHOTO_STORE_FAILED.
        """
        link = self._require_bound_account(member_id, token)
        if content_type.split(";")[0].strip().lower() not in ALLOWED_PHOTO_TYPES:
            raise DeliveryError(ErrorCode.UNSUPPORTED_FILE_TYPE, "사진 파일만 올릴 수 있어요")
        stored = self.storage.save_objection_photo(link.link_id, content, content_type)
        return ObjectionPhotoUploadResponse(photoKey=stored.photo_key, uploadedAt=self.clock.now())

    def submit_landlord_response(
        self, member_id: str, token: str, idempotency_key: str, request: LandlordResponseRequest
    ) -> tuple[LandlordResponseLine, bool]:
        """확인·이의를 새 줄로 쌓음. 같은 요청 키는 첫 결과를 그대로 돌려줌.

        검사 순서: 입력(400) → 링크(404) → 묶인 계정(403) → 대상이 이 기록에 있는지(400) → 같은 요청 키(422).
        반환값: (응답 줄, 재전송 여부).
        """
        link = self._load_active_link(token)
        problems = validate_response(self._target_value(request), request.text, request.photoKeys, link.link_id)
        if problems:
            raise DeliveryError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field=name, reason=reason) for name, reason in problems],
            )
        self._check_bound(member_id, link)
        self._check_target_exists(link, request)
        scope = IdempotencyScope(member_id, RESPONSE_OPERATION, idempotency_key)
        digest = request_digest({"linkId": link.link_id, **request.model_dump(mode="json")})
        now = self.clock.now()
        replay = find_replay(self.repository, scope, digest, now, self.policy)
        if replay is not None:
            return self._replayed(replay), True
        target = self._target_value(request)
        line = ResponseLine(
            new_id(), link.link_id, member_id, request.kind, target, request.text, tuple(request.photoKeys), now
        )
        dto = to_response_line(line, self.storage, self.clock, self.policy)
        result = dto.model_copy(update={"replayed": False}).model_dump(mode="json")
        existing = self.repository.append_response(line, scope, digest, result, retained_since(now, self.policy))
        if existing is not None:
            return self._replayed(check_replay(existing, digest) or {}), True
        return dto.model_copy(update={"replayed": False}), False

    def _check_target_exists(self, link: ShareLink, request: LandlordResponseRequest) -> None:
        """응답 대상(공간·사진·추가 기록)이 이 링크의 기록에 실제로 있는지 확인함. 없으면 400(칸 이름과 이유 포함)."""
        target = request.target
        if target.scope == "ALL":
            return
        snapshot = self.reader.read_confirmed(link.record_id, ReadScope.SUMMARY)
        if snapshot is None:
            raise DeliveryError(ErrorCode.LINK_UNAVAILABLE, "열 수 없는 링크예요")
        problems: list[FieldError] = []
        if target.section == "FIRST":
            spaces = snapshot.spaces
            if target.additionId is not None:
                problems.append(
                    FieldError(field="target.additionId", reason="처음 기록에는 추가 기록 번호를 쓸 수 없어요")
                )
        else:
            additions = [
                a
                for a in snapshot.additions
                if target.additionId is None or target.additionId.lower() == a.additionId.lower()
            ]
            if target.additionId is not None and not additions:
                problems.append(FieldError(field="target.additionId", reason="이 기록에 없는 추가 기록이에요"))
            spaces = [space for addition in additions for space in addition.spaces]
        if target.spaceCode is not None:
            spaces = [space for space in spaces if space.spaceCode == target.spaceCode]
            if not spaces and not problems:
                problems.append(FieldError(field="target.spaceCode", reason="이 기록에 없는 공간이에요"))
        if target.photoNo is not None and not any(
            p.photoNo.lower() == target.photoNo.lower() for s in spaces for p in s.photos
        ):
            if not problems:
                problems.append(FieldError(field="target.photoNo", reason="이 기록에 없는 사진이에요"))
        if problems:
            raise DeliveryError(ErrorCode.VALIDATION_FAILED, "입력값을 확인해 주세요", field_errors=problems)

    def _load_active_link(self, token: str) -> ShareLink:
        link = self.repository.find_link_by_token(token) if is_valid_link_token(token) else None
        if link is None or not link.is_active:
            raise DeliveryError(ErrorCode.LINK_UNAVAILABLE, "열 수 없는 링크예요")
        return link

    def _require_bound_account(self, member_id: str, token: str) -> ShareLink:
        link = self._load_active_link(token)
        self._check_bound(member_id, link)
        return link

    def _check_bound(self, member_id: str, link: ShareLink) -> None:
        """링크에 묶인 계정인지 확인함. 기록 주인 본인이면 OWNER_PREVIEW_ONLY, 그 밖은 NOT_BOUND_ACCOUNT임."""
        if link.bound_member_id == member_id:
            return
        owner = self.reader.read_owner(link.record_id)
        if owner is not None and owner.ownerMemberId == member_id:
            raise DeliveryError(ErrorCode.OWNER_PREVIEW_ONLY, "내 기록은 미리 보기만 할 수 있어요")
        raise DeliveryError(ErrorCode.NOT_BOUND_ACCOUNT, "이 링크를 처음 연 계정만 남길 수 있어요")

    @staticmethod
    def _target_value(request: LandlordResponseRequest) -> ResponseTargetValue:
        target = request.target
        if target.scope == "ALL":
            return ResponseTargetValue("ALL")
        return ResponseTargetValue(
            "ITEM",
            target.section,
            target.spaceCode.value if target.spaceCode else None,
            target.photoNo,
            target.additionId,
        )

    @staticmethod
    def _replayed(result: dict[str, object]) -> LandlordResponseLine:
        return LandlordResponseLine.model_validate(result).model_copy(update={"replayed": True})
