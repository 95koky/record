"""기록 읽기 포트 어댑터(RecordReadPortAdapter). 전달확인 서비스가 같은 프로세스에서 함수로 부르는 읽기 전용 계약.

HTTP 경로가 아님(yaml의 inproc 서버). 응답은 {"status": 200|404, "body": camelCase JSON}임.
"""

from collections.abc import Callable
from typing import Any

from pydantic import BaseModel

from ..application.models import RecordError
from ..application.record_query_service import RecordQueryService
from .request_guard import drop_none


class RecordReadPortAdapter:
    """RecordQueryService를 내부 계약의 응답 모양(상태 + 본문)으로 번역함."""

    def __init__(self, query: RecordQueryService, trace_id_factory: Callable[[], str]):
        self.query, self.trace_id_factory = query, trace_id_factory

    def read_confirmed_record(self, record_id: str, scope: str) -> dict[str, Any]:
        """확정 기록을 읽음(readConfirmedRecord). 없거나 확정 전이면 404 RECORD_NOT_CONFIRMED."""
        return self._call(lambda: self.query.read_confirmed_record(record_id, scope))

    def read_record_owner(self, record_id: str) -> dict[str, Any]:
        """기록 주인을 읽음(readRecordOwner). 없으면 404 RESOURCE_NOT_FOUND."""
        return self._call(lambda: self.query.read_record_owner(record_id))

    def _call(self, action: Callable[[], BaseModel]) -> dict[str, Any]:
        """서비스 호출 결과를 상태·본문으로 바꿈."""
        try:
            return {"status": 200, "body": drop_none(action().model_dump(mode="json", by_alias=True))}
        except RecordError as error:
            body = {"code": error.code.value, "message": error.message, "traceId": self.trace_id_factory()}
            return {"status": error.status_code, "body": body}
