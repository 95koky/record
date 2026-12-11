"""전달확인 서비스 포트(Protocol + @abstractmethod). 쓰는 쪽(application)이 소유하고 어댑터가 구현함."""

from abc import abstractmethod
from datetime import datetime
from typing import Protocol

from ..domain.models import AccessStep, DeliveryLine, ResponseLine, ShareLink, ViewTotals
from .models import (
    ConfirmedRecordSnapshot,
    IdempotencyScope,
    IdempotentResult,
    LoginStartResult,
    PhotoReadUrl,
    ReadScope,
    RecordOwnerSnapshot,
    StoredObjectionPhoto,
)


class RecordReaderPort(Protocol):
    """기록 서비스의 확정 기록을 읽기만 하는 계약. 쓰는 길은 없음."""

    @abstractmethod
    def read_confirmed(self, record_id: str, scope: ReadScope) -> ConfirmedRecordSnapshot | None:
        """확정 기록을 읽음.

        인자: record_id는 UUID 형식 문자열임. SUMMARY는 사진 키 없이, FULL은 사진 키를 포함함.
        반환값: 기록이 없거나 확정 전이면 None임.
        예외: 기록 서비스에 닿지 못하면 DeliveryError(DEPENDENCY_UNAVAILABLE)를 발생시킴.
        부수효과: 없음(읽기 전용).
        """

    @abstractmethod
    def read_owner(self, record_id: str) -> RecordOwnerSnapshot | None:
        """기록 주인 계정과 입주 확정 여부를 읽음. 기록이 없으면 None임. 부수효과 없음."""


class DeliveryRepositoryPort(Protocol):
    """공유 링크·보냄·열람·응답을 영속 저장소에서 읽고 쌓는 계약."""

    @abstractmethod
    def find_active_link_by_record(self, record_id: str) -> ShareLink | None:
        """기록의 사용 중 링크를 조회함. 없으면 None임."""

    @abstractmethod
    def find_link_by_token(self, token: str) -> ShareLink | None:
        """링크 값으로 링크를 조회함(폐기된 링크 포함). 없으면 None임."""

    @abstractmethod
    def save_link_if_absent(self, link: ShareLink) -> ShareLink:
        """사용 중 링크가 없을 때만 저장하고, 실제로 사용 중인 링크를 돌려줌.

        동시에 두 요청이 만들면 먼저 저장된 1개만 남고 둘 다 그 링크를 돌려받음.
        부수효과: share_link 1줄 기록(이미 있으면 기록하지 않음).
        """

    @abstractmethod
    def reissue_link_atomically(self, record_id: str, new_link: ShareLink, revoked_at: datetime) -> ShareLink | None:
        """이전 링크 폐기와 새 링크 저장을 한 트랜잭션으로 함.

        반환값: 새 링크. 임대인 응답이 이미 있어 저장소가 거절하면 None임(아무것도 바뀌지 않음).
        """

    @abstractmethod
    def unbind_viewer_if_no_response(self, link_id: str) -> bool:
        """링크에 묶인 계정을 비움. 응답이 있어 저장소가 거절하면 False, 비웠거나 이미 비어 있으면 True임."""

    @abstractmethod
    def bind_viewer_if_unbound(self, link_id: str, member_id: str, bound_at: datetime) -> bool:
        """묶인 계정이 비어 있을 때만 이 계정에 묶음(조건부 갱신). 묶었으면 True, 아니면 False임."""

    @abstractmethod
    def upsert_view(self, link_id: str, member_id: str, viewed_at: datetime) -> None:
        """열람 요약을 쌓음. 처음이면 1회, 이어서 열면 횟수와 마지막 시각을 갱신함."""

    @abstractmethod
    def append_access_step(self, link_id: str, step: AccessStep, member_id: str | None, occurred_at: datetime) -> None:
        """링크 열기·로그인 단계 줄을 쌓음. 로그인 전 단계는 member_id가 None임. 호출마다 바로 확정(커밋)됨."""

    @abstractmethod
    def find_idempotent_result(self, scope: IdempotencyScope, retained_since: datetime) -> IdempotentResult | None:
        """같은 요청 키의 첫 결과를 조회함. retained_since보다 오래된 줄은 없는 것으로 봄."""

    @abstractmethod
    def append_delivery(
        self,
        line: DeliveryLine,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
    ) -> IdempotentResult | None:
        """보냄 줄과 같은 요청 키 결과를 한 트랜잭션으로 저장함.

        반환값: 새로 저장했으면 None. 동시에 같은 키가 먼저 저장돼 있었으면 그 첫 결과를 돌려줌(줄은 저장하지 않음).
        """

    @abstractmethod
    def append_response(
        self,
        line: ResponseLine,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
    ) -> IdempotentResult | None:
        """응답 줄과 같은 요청 키 결과를 한 트랜잭션으로 저장함. 반환 규칙은 append_delivery와 같음.

        방법: 링크 줄을 공유 잠금으로 잡아 링크 고치기와 차례로 처리되게 함.
        """

    @abstractmethod
    def has_responses(self, record_id: str) -> bool:
        """기록의 모든 링크를 통틀어 임대인 응답 줄이 하나라도 있으면 True임."""

    @abstractmethod
    def find_deliveries(self, record_id: str) -> list[DeliveryLine]:
        """기록의 보냄 줄을 보낸 시각 순으로 조회함."""

    @abstractmethod
    def find_view_summary(self, record_id: str) -> ViewTotals:
        """기록의 열람 합계(첫·마지막 시각, 횟수)를 조회함. 열람이 없으면 시각은 None, 횟수는 0임."""

    @abstractmethod
    def find_responses(self, record_id: str, member_id: str | None = None) -> list[ResponseLine]:
        """기록의 응답 줄을 응답 시각 순으로 조회함. member_id를 주면 그 계정의 줄만 돌려줌."""

    @abstractmethod
    def find_other_account_attempts(self, record_id: str) -> list[datetime]:
        """다른 계정 시도 시각 목록을 조회함."""


class PhotoStoragePort(Protocol):
    """이의 사진 저장과 읽기 주소 발급 계약."""

    @abstractmethod
    def save_objection_photo(self, link_id: str, content: bytes, content_type: str) -> StoredObjectionPhoto:
        """이의 사진을 새 키로 저장함(덮어쓰지 않음).

        예외: 저장소 실패 시 DeliveryError(PHOTO_STORE_FAILED)를 발생시킴.
        부수효과: 사진 저장소에 파일 1개 기록.
        """

    @abstractmethod
    def issue_read_url(self, key: str, ttl_seconds: int, expires_at: datetime) -> PhotoReadUrl:
        """짧은 기한 읽기 주소를 서명해 돌려줌. expires_at은 응답에 적을 만료 시각임.

        예외: 서명하지 못하면 DeliveryError(DEPENDENCY_UNAVAILABLE)를 발생시킴.
        """


class ClockPort(Protocol):
    """서비스 시계. 모든 업무 시각은 이 포트의 값만 씀."""

    @abstractmethod
    def now(self) -> datetime:
        """한국 시간대 정보가 붙은 현재 시각을 돌려줌."""


class AccessTokenVerifierPort(Protocol):
    """로그인 정보(토큰) 검사 계약."""

    @abstractmethod
    def verify(self, token: str) -> str:
        """토큰의 서명·만료를 검사해 회원 번호를 돌려줌. 실패하면 DeliveryError(UNAUTHENTICATED)임."""


class LoginUrlPort(Protocol):
    """카카오 로그인 이동 주소 조립 계약. 주소만 만들고 바깥을 호출하지 않음."""

    @abstractmethod
    def build_authorize_url(self, state: str) -> str:
        """돌아올 화면 값(state)을 실어 카카오 이동 주소를 만듦."""


__all__ = [
    "AccessTokenVerifierPort",
    "ClockPort",
    "DeliveryRepositoryPort",
    "LoginStartResult",
    "PhotoStoragePort",
    "RecordReaderPort",
]
