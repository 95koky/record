"""상태 확인 흐름. 데이터베이스와 사진 저장소 연결만 가볍게 확인함."""

from .models import HealthChecks, HealthResponse
from .ports import ClockPort, PhotoStoragePort, RecordRepositoryPort


class HealthService:
    """연결 확인 결과를 한 응답으로 모음. 로그인 검사 없음, 민감 정보 없음."""

    def __init__(self, records: RecordRepositoryPort, storage: PhotoStoragePort, clock: ClockPort):
        self.records, self.storage, self.clock = records, storage, clock

    def check(self) -> HealthResponse:
        """데이터베이스·사진 저장소를 확인함. 하나라도 닿지 않으면 전체가 DOWN임."""
        database = "UP" if self.records.ping() else "DOWN"
        photo_store = "UP" if self.storage.ping() else "DOWN"
        overall = "UP" if database == "UP" and photo_store == "UP" else "DOWN"
        return HealthResponse(
            status=overall,
            checks=HealthChecks(database=database, photo_store=photo_store),
            checked_at=self.clock.now(),
        )
