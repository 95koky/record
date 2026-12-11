"""시험용 가짜 포트 구현(메모리). 운영 코드에는 들어가지 않음. 저장소 가짜는 실제 저장소의 잠금·상한 규칙을 따라 함."""

from dataclasses import replace
from datetime import date, datetime, timedelta

from app.application.models import (
    ErrorCode,
    IdempotencyScope,
    ImageInfo,
    IssuedToken,
    RecordError,
    StoredPhotoKeys,
    StoredResult,
)
from app.domain import confirm_rules, progress_rules
from app.domain.models import (
    KST,
    Addition,
    Confirmation,
    DefectLabel,
    HashMatch,
    Member,
    Photo,
    Record,
    RecordPhase,
    SpaceCode,
    SpaceEntry,
    SpaceStatus,
)

NOW = datetime(2026, 12, 11, 10, 0, tzinfo=KST)


class MutableClock:
    """시험에서 시각을 옮길 수 있는 시계."""

    def __init__(self, now: datetime = NOW):
        self.current = now

    def now(self) -> datetime:
        """현재 시험 시각."""
        return self.current


class SeqIds:
    """순서대로 늘어나는 식별자 생성기(같은 값 재현용)."""

    def __init__(self) -> None:
        self.n = 0

    def new_id(self) -> str:
        """UUID 모양의 순번 식별자."""
        self.n += 1
        return f"00000000-0000-4000-8000-{self.n:012d}"

    def new_trace_id(self) -> str:
        """고정 길이 추적 번호."""
        self.n += 1
        return f"{self.n:010x}"


class FakeIdentity:
    """계정 구분 번호를 코드에서 만드는 가짜 신원 제공자. 코드가 'bad'면 인증 실패, 'down'이면 장애."""

    def exchange_app_code(self, authorization_code: str, redirect_uri: str) -> str:
        """앱 코드 교환."""
        return self._exchange(authorization_code)

    def exchange_web_code(self, code: str) -> str:
        """웹 코드 교환."""
        return self._exchange(code)

    @staticmethod
    def _exchange(code: str) -> str:
        if code == "bad":
            raise RecordError(ErrorCode.KAKAO_AUTH_FAILED, "x")
        if code == "down":
            raise RecordError(ErrorCode.IDP_UNAVAILABLE, "x")
        return f"kakao-{code}"


class FakeAlerts:
    """보낸 알림을 모아 두는 가짜."""

    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []

    def notify_failure(self, kind: str, trace_id: str, summary: str) -> None:
        """알림 기록."""
        self.sent.append((kind, trace_id, summary))


class FakeInspector:
    """내용 앞부분 표식으로 종류를 흉내 내는 가짜 검사기. b'GPS'로 시작하면 위치값 있음, b'TXT'면 사진 아님."""

    def inspect(self, content: bytes) -> ImageInfo:
        """검사."""
        if content.startswith(b"TXT"):
            return ImageInfo(None, False)
        return ImageInfo("image/jpeg", content.startswith(b"GPS"))


class FakeStorage:
    """메모리 사진 저장소. fail이 참이면 저장 실패, missing에 담긴 키는 없는 것으로 봄."""

    def __init__(self) -> None:
        self.saved: dict[str, bytes] = {}
        self.fail = False
        self.sign_fail = False  # 참이면 읽기 주소 서명이 실패함(버킷 설정 없음 흉내)
        self.missing: set[str] = set()
        self.up = True
        self.n = 0

    def save_photo(self, record_id: str, photo_no: str, content: bytes, content_type: str) -> StoredPhotoKeys:
        """저장."""
        if self.fail:
            raise RecordError(ErrorCode.PHOTO_STORE_FAILED, "저장 실패")
        self.n += 1
        keys = StoredPhotoKeys(f"{record_id}/{photo_no}-{self.n}_orig", f"{record_id}/{photo_no}-{self.n}_thumb")
        self.saved[keys.original_key] = content
        self.saved[keys.thumbnail_key] = b"t"
        return keys

    def find_missing(self, keys: list[str]) -> list[str]:
        """없는 키."""
        return [k for k in keys if k in self.missing]

    def issue_read_url(self, key: str, ttl_seconds: int) -> str:
        """읽기 주소 흉내."""
        if self.sign_fail:
            raise RecordError(ErrorCode.PHOTO_STORE_FAILED, "저장소를 쓸 수 없어요")
        return f"https://store.test/{key}?ttl={ttl_seconds}"

    def ping(self) -> bool:
        """연결 확인."""
        return self.up


class MemoryMembers:
    """메모리 회원 저장소."""

    def __init__(self) -> None:
        self.by_account: dict[str, Member] = {}

    def find_by_kakao_account(self, kakao_account_no: str) -> Member | None:
        """찾기."""
        return self.by_account.get(kakao_account_no)

    def create(self, member: Member) -> Member:
        """만들기(이미 있으면 기존)."""
        return self.by_account.setdefault(member.kakao_account_no, member)


class MemoryRecords:
    """메모리 기록 저장소. 잠금 판정·5장 상한·확정 재검사를 실제 저장소와 같은 규칙으로 처리함."""

    def __init__(self) -> None:
        self.records: dict[str, Record] = {}
        self.entries: dict[tuple[str, RecordPhase, SpaceCode], SpaceEntry] = {}
        self.photos: list[Photo] = []
        self.idem: dict[tuple[str, str, str], StoredResult] = {}
        self.confirmations: dict[tuple[str, RecordPhase], Confirmation] = {}
        self.additions: list[Addition] = []
        self.up = True

    def create_record(self, record: Record) -> Record:
        """기록 저장."""
        self.records[record.record_id] = record
        return record

    def find_record(self, record_id: str) -> Record | None:
        """기록 찾기."""
        return self.records.get(record_id)

    def find_records_by_owner(self, member_id: str) -> list[Record]:
        """주인별 최신순."""
        rows = [r for r in self.records.values() if r.owner_member_id == member_id]
        return sorted(rows, key=lambda r: r.created_at, reverse=True)

    def update_move_out(self, record_id: str, move_out_date: date, alert_dates: list[date]) -> Record:
        """퇴거 예정일 변경."""
        record = replace(self.records[record_id], move_out_date=move_out_date, move_out_alert_dates=tuple(alert_dates))
        self.records[record_id] = record
        return record

    def find_space_entries(self, record_id: str) -> list[SpaceEntry]:
        """공간 상태."""
        return [e for (rid, _p, _s), e in self.entries.items() if rid == record_id]

    def _locked(self, record_id: str, phase: RecordPhase) -> bool:
        return self.records[record_id].is_locked(phase)

    def save_space_status(
        self, record_id: str, phase: RecordPhase, space_code: SpaceCode, status: SpaceStatus, now: datetime
    ) -> SpaceEntry:
        """공간 상태 저장."""
        if self._locked(record_id, phase):
            raise RecordError(ErrorCode.RECORD_LOCKED, "잠김")
        entry = SpaceEntry(record_id, phase, space_code, status, now)
        self.entries[(record_id, phase, space_code)] = entry
        return entry

    def find_photo(self, photo_no: str) -> Photo | None:
        """가장 나중 시도."""
        rows = [p for p in self.photos if p.photo_no == photo_no]
        return max(rows, key=lambda p: p.attempt_no) if rows else None

    def find_photos(self, record_id: str) -> list[Photo]:
        """기록의 모든 시도."""
        return sorted((p for p in self.photos if p.record_id == record_id), key=lambda p: (p.received_at, p.attempt_no))

    def save_photo(self, photo: Photo, max_per_space: int) -> tuple[Photo, bool]:
        """사진 저장."""
        if photo.phase is not RecordPhase.ADDITION and self._locked(photo.record_id, photo.phase):
            raise RecordError(ErrorCode.RECORD_LOCKED, "잠김")
        same = [p for p in self.photos if p.photo_no == photo.photo_no]
        if same and same[0].record_id != photo.record_id:
            raise RecordError(ErrorCode.FORBIDDEN_NOT_OWNER, "x")
        matched = next((p for p in same if p.hash_match is HashMatch.MATCH), None)
        if matched:
            return matched, True
        if photo.hash_match is HashMatch.MATCH:
            counted = {
                p.photo_no
                for p in self.photos
                if p.record_id == photo.record_id
                and p.phase is photo.phase
                and p.space_code is photo.space_code
                and p.hash_match is HashMatch.MATCH
                and not p.deleted
            }
            if len(counted) >= max_per_space:
                raise RecordError(ErrorCode.SPACE_PHOTO_LIMIT_EXCEEDED, "5장")
        saved = replace(photo, attempt_no=len(same) + 1)
        self.photos.append(saved)
        if photo.phase is not RecordPhase.ADDITION:
            self.entries[(photo.record_id, photo.phase, photo.space_code)] = SpaceEntry(
                photo.record_id, photo.phase, photo.space_code, photo.space_status, photo.received_at
            )
        return saved, False

    def _replace_photo(self, photo: Photo, **changes: object) -> Photo:
        new = replace(photo, **changes)  # type: ignore[arg-type]
        self.photos[self.photos.index(photo)] = new
        return new

    def _latest_locked_check(self, photo_no: str) -> Photo:
        photo = self.find_photo(photo_no)
        if photo is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "없음")
        if photo.locked or (photo.phase is not RecordPhase.ADDITION and self._locked(photo.record_id, photo.phase)):
            raise RecordError(ErrorCode.RECORD_LOCKED, "잠김")
        return photo

    def save_photo_detail(self, photo_no: str, label: DefectLabel | None, text: str | None, now: datetime) -> Photo:
        """상세 저장."""
        photo = self._latest_locked_check(photo_no)
        return self._replace_photo(photo, label=label, text=text, detail_saved_at=now)

    def mark_photo_deleted(self, photo_no: str, now: datetime) -> None:
        """지움 표시."""
        photo = self._latest_locked_check(photo_no)
        self._replace_photo(photo, deleted=True)

    def find_idempotent_result(self, scope: IdempotencyScope) -> StoredResult | None:
        """같은 요청 키 결과."""
        return self.idem.get((scope.member_id, scope.operation_id, scope.key))

    def find_confirmation(self, record_id: str, phase: RecordPhase) -> Confirmation | None:
        """확정 결과."""
        return self.confirmations.get((record_id, phase))

    def confirm_atomically(
        self,
        record_id: str,
        phase: RecordPhase,
        scope: IdempotencyScope,
        request_digest: str,
        confirmed_at: datetime,
        required_spaces: tuple[SpaceCode, ...],
    ) -> Confirmation | None:
        """확정."""
        if self._locked(record_id, phase):
            return None
        attempts = [p for p in self.photos if p.record_id == record_id and p.phase is phase]
        states = progress_rules.build_space_states(self.find_space_entries(record_id), attempts, phase)
        if not confirm_rules.check_confirm(states, attempts, set()).ok:
            raise RecordError(ErrorCode.CONFIRM_REQUIREMENTS_UNMET, "모자람")
        hashes: dict[str, str] = {}
        for p in list(self.photos):
            if p.record_id == record_id and p.phase is phase and p.hash_match is HashMatch.MATCH and not p.deleted:
                self._replace_photo(p, locked=True)
                hashes[p.photo_no] = p.server_hash
        field = "move_in_confirmed_at" if phase is RecordPhase.MOVE_IN else "move_out_confirmed_at"
        self.records[record_id] = replace(self.records[record_id], **{field: confirmed_at})
        first = phase is RecordPhase.MOVE_IN
        confirmation = Confirmation(record_id, phase, confirmed_at, first, len(hashes), hashes)
        self.confirmations[(record_id, phase)] = confirmation
        self.idem[(scope.member_id, scope.operation_id, scope.key)] = StoredResult(
            request_digest, {"firstConfirmation": first, "lockedPhotoCount": len(hashes)}
        )
        return confirmation

    def find_additions(self, record_id: str) -> list[Addition]:
        """추가 기록."""
        return [a for a in self.additions if a.record_id == record_id]

    def register_addition_atomically(
        self, addition: Addition, photo_nos: list[str], scope: IdempotencyScope, request_digest: str
    ) -> Addition | None:
        """추가 기록 등록."""
        targets = [
            p
            for p in self.photos
            if p.record_id == addition.record_id
            and p.photo_no in photo_nos
            and p.hash_match is HashMatch.MATCH
            and p.addition_id is None
            and not p.deleted
        ]
        if len(targets) != len(photo_nos):
            return None
        for p in targets:
            self._replace_photo(p, addition_id=addition.addition_id, locked=True)
        self.additions.append(addition)
        self.idem[(scope.member_id, scope.operation_id, scope.key)] = StoredResult(
            request_digest,
            {
                "additionId": addition.addition_id,
                "dayN": addition.day_n,
                "registeredAt": addition.registered_at.isoformat(),
                "lockedPhotoNos": photo_nos,
            },
        )
        return addition

    def ping(self) -> bool:
        """연결 확인."""
        return self.up


class StaticTokens:
    """'token-{회원번호}' 형식의 단순 토큰. 진짜 JWT 시험은 별도."""

    def issue(self, member_id: str) -> IssuedToken:
        """발급."""
        return IssuedToken(f"token-{member_id}", 3600)

    def verify(self, token: str) -> str:
        """확인."""
        if not token.startswith("token-"):
            raise RecordError(ErrorCode.UNAUTHENTICATED, "다시 로그인해 주세요")
        return token[len("token-") :]


def later(days: int = 0, hours: int = 0) -> datetime:
    """기준 시각에서 옮긴 시각."""
    return NOW + timedelta(days=days, hours=hours)
