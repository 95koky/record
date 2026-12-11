"""시험 전용 포트 가짜 구현. 운영 코드(app/)에는 두지 않음."""

from dataclasses import replace
from datetime import datetime, timedelta

from app.application.models import (
    ConfirmedRecordSnapshot,
    IdempotencyScope,
    IdempotentResult,
    PhotoReadUrl,
    ReadScope,
    RecordOwnerSnapshot,
    StoredObjectionPhoto,
)
from app.application.ports import (
    AccessTokenVerifierPort,
    ClockPort,
    DeliveryRepositoryPort,
    LoginUrlPort,
    PhotoStoragePort,
    RecordReaderPort,
)
from app.domain.models import (
    KST,
    AccessStep,
    DeliveryLine,
    ResponseLine,
    ShareLink,
    ViewTotals,
)

NOW = datetime(2026, 12, 10, 10, 0, tzinfo=KST)


class FakeClock(ClockPort):
    def __init__(self, now: datetime = NOW):
        self.current = now

    def now(self) -> datetime:
        return self.current

    def advance(self, **kwargs: float) -> None:
        self.current += timedelta(**kwargs)


class FakeReader(RecordReaderPort):
    def __init__(self) -> None:
        self.confirmed: dict[str, ConfirmedRecordSnapshot] = {}
        self.owners: dict[str, RecordOwnerSnapshot] = {}

    def read_confirmed(self, record_id: str, scope: ReadScope) -> ConfirmedRecordSnapshot | None:
        return self.confirmed.get(record_id)

    def read_owner(self, record_id: str) -> RecordOwnerSnapshot | None:
        return self.owners.get(record_id)


class FakeRepository(DeliveryRepositoryPort):
    def __init__(self) -> None:
        self.links: list[ShareLink] = []
        self.deliveries: list[DeliveryLine] = []
        self.responses: list[ResponseLine] = []
        self.steps: list[tuple[str, AccessStep, str | None, datetime]] = []
        self.views: dict[tuple[str, str], tuple[datetime, datetime, int]] = {}
        self.idem: dict[tuple[str, str, str], tuple[str, dict[str, object]]] = {}

    def _index(self, link_id: str) -> int:
        return next(i for i, link in enumerate(self.links) if link.link_id == link_id)

    def find_active_link_by_record(self, record_id: str) -> ShareLink | None:
        return next((x for x in self.links if x.record_id == record_id and x.is_active), None)

    def find_link_by_token(self, token: str) -> ShareLink | None:
        return next((x for x in self.links if x.token == token), None)

    def save_link_if_absent(self, link: ShareLink) -> ShareLink:
        existing = self.find_active_link_by_record(link.record_id)
        if existing:
            return existing
        self.links.append(link)
        return link

    def _has_responses(self, record_id: str) -> bool:
        ids = {x.link_id for x in self.links if x.record_id == record_id}
        return any(r.link_id in ids for r in self.responses)

    def reissue_link_atomically(self, record_id: str, new_link: ShareLink, revoked_at: datetime) -> ShareLink | None:
        if self._has_responses(record_id):
            return None
        for i, link in enumerate(self.links):
            if link.record_id == record_id and link.is_active:
                self.links[i] = replace(link, revoked_at=revoked_at)
        self.links.append(new_link)
        return new_link

    def unbind_viewer_if_no_response(self, link_id: str) -> bool:
        i = self._index(link_id)
        if self._has_responses(self.links[i].record_id):
            return False
        self.links[i] = replace(self.links[i], bound_member_id=None, bound_at=None)
        return True

    def bind_viewer_if_unbound(self, link_id: str, member_id: str, bound_at: datetime) -> bool:
        i = self._index(link_id)
        if self.links[i].bound_member_id is not None or not self.links[i].is_active:
            return False
        self.links[i] = replace(self.links[i], bound_member_id=member_id, bound_at=bound_at)
        return True

    def upsert_view(self, link_id: str, member_id: str, viewed_at: datetime) -> None:
        first, _, count = self.views.get((link_id, member_id), (viewed_at, viewed_at, 0))
        self.views[(link_id, member_id)] = (first, viewed_at, count + 1)

    def append_access_step(self, link_id: str, step: AccessStep, member_id: str | None, occurred_at: datetime) -> None:
        self.steps.append((link_id, step, member_id, occurred_at))

    def find_idempotent_result(self, scope: IdempotencyScope, retained_since: datetime) -> IdempotentResult | None:
        found = self.idem.get((scope.member_id, scope.operation_id, scope.idem_key))
        return None if found is None else IdempotentResult(found[0], found[1])

    def _store(self, scope: IdempotencyScope, digest: str, result: dict[str, object]) -> IdempotentResult | None:
        key = (scope.member_id, scope.operation_id, scope.idem_key)
        if key in self.idem:
            return IdempotentResult(*self.idem[key])
        self.idem[key] = (digest, result)
        return None

    def append_delivery(
        self,
        line: DeliveryLine,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
    ) -> IdempotentResult | None:
        existing = self._store(scope, request_digest, result)
        if existing is None:
            self.deliveries.append(line)
        return existing

    def append_response(
        self,
        line: ResponseLine,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
    ) -> IdempotentResult | None:
        existing = self._store(scope, request_digest, result)
        if existing is None:
            self.responses.append(line)
        return existing

    def has_responses(self, record_id: str) -> bool:
        return self._has_responses(record_id)

    def find_deliveries(self, record_id: str) -> list[DeliveryLine]:
        return sorted((d for d in self.deliveries if d.record_id == record_id), key=lambda d: d.sent_at)

    def _link_ids(self, record_id: str) -> set[str]:
        return {x.link_id for x in self.links if x.record_id == record_id}

    def find_view_summary(self, record_id: str) -> ViewTotals:
        rows = [v for (lid, _), v in self.views.items() if lid in self._link_ids(record_id)]
        if not rows:
            return ViewTotals(None, None, 0)
        return ViewTotals(min(r[0] for r in rows), max(r[1] for r in rows), sum(r[2] for r in rows))

    def find_responses(self, record_id: str, member_id: str | None = None) -> list[ResponseLine]:
        ids = self._link_ids(record_id)
        return [r for r in self.responses if r.link_id in ids and (member_id is None or r.member_id == member_id)]

    def find_other_account_attempts(self, record_id: str) -> list[datetime]:
        ids = self._link_ids(record_id)
        return [s[3] for s in self.steps if s[0] in ids and s[1] is AccessStep.OTHER_ACCOUNT_ATTEMPT]


class FakeStorage(PhotoStoragePort):
    def __init__(self) -> None:
        self.saved: list[tuple[str, str]] = []

    def save_objection_photo(self, link_id: str, content: bytes, content_type: str) -> StoredObjectionPhoto:
        key = f"dlv/{link_id}/photo-{len(self.saved)}.jpg"
        self.saved.append((key, content_type))
        return StoredObjectionPhoto(photo_key=key)

    def issue_read_url(self, key: str, ttl_seconds: int, expires_at: datetime) -> PhotoReadUrl:
        return PhotoReadUrl(url=f"https://photos.test/{key}?ttl={ttl_seconds}", expiresAt=expires_at)


class FakeVerifier(AccessTokenVerifierPort):
    """토큰 문자열 `member:{번호}` 형식만 받아들이는 가짜 검사기."""

    def verify(self, token: str) -> str:
        from app.application.models import DeliveryError, ErrorCode

        if not token.startswith("member:"):
            raise DeliveryError(ErrorCode.UNAUTHENTICATED, "로그인하지 않았어요")
        return token.split(":", 1)[1]


class FakeLoginUrls(LoginUrlPort):
    def build_authorize_url(self, state: str) -> str:
        return f"https://kakao.test/authorize?state={state}"
