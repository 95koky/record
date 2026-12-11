"""PostgreSQL 회원 저장소 어댑터(SQLAlchemy Core, 직접 SQL. 계획서 D-09)."""

from sqlalchemy import Engine, RowMapping, text

from ..application.ports import MemberRepositoryPort
from ..domain.models import KST, Member

_COLUMNS = "member_id, kakao_account_no, privacy_agreed_at, policy_version, created_at"


class SqlMemberRepository(MemberRepositoryPort):
    """MemberRepositoryPort를 rec.member 테이블로 구현함."""

    def __init__(self, engine: Engine):
        self.engine = engine

    def find_by_kakao_account(self, kakao_account_no: str) -> Member | None:
        """계정 구분 번호로 회원 1명을 찾음."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(f"SELECT {_COLUMNS} FROM rec.member WHERE kakao_account_no = :no"), {"no": kakao_account_no}
                )
                .mappings()
                .first()
            )
        return self._to_member(row) if row else None

    def create(self, member: Member) -> Member:
        """회원을 만듦. 동시 첫 로그인이면 유일 제약으로 한 줄만 남고 먼저 저장된 회원을 돌려줌(6.1)."""
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO rec.member (member_id, kakao_account_no, privacy_agreed_at, "
                    "policy_version, created_at) "
                    "VALUES (:member_id, :no, :agreed_at, :policy_version, :created_at) "
                    "ON CONFLICT (kakao_account_no) DO NOTHING"
                ),
                {
                    "member_id": member.member_id,
                    "no": member.kakao_account_no,
                    "agreed_at": member.privacy_agreed_at,
                    "policy_version": member.policy_version,
                    "created_at": member.created_at,
                },
            )
            row = (
                conn.execute(
                    text(f"SELECT {_COLUMNS} FROM rec.member WHERE kakao_account_no = :no"),
                    {"no": member.kakao_account_no},
                )
                .mappings()
                .one()
            )
        return self._to_member(row)

    @staticmethod
    def _to_member(row: RowMapping) -> Member:
        """행을 도메인 회원으로 바꿈(시각은 한국 시간으로 맞춤)."""
        return Member(
            member_id=str(row["member_id"]),
            kakao_account_no=row["kakao_account_no"],
            privacy_agreed_at=row["privacy_agreed_at"].astimezone(KST),
            policy_version=row["policy_version"],
            created_at=row["created_at"].astimezone(KST),
        )
