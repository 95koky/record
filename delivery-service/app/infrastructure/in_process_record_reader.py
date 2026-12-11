"""기록 읽기 포트 어댑터. 조립 지점이 넘겨 준 기록 서비스의 읽기 함수 2개를 불러 결과를 번역함."""

from collections.abc import Callable
from typing import Any

from pydantic import ValidationError

from ..application.models import (
    ConfirmedRecordSnapshot,
    DeliveryError,
    ErrorCode,
    ReadScope,
    RecordOwnerSnapshot,
)
from ..application.ports import RecordReaderPort

ReadCall = Callable[..., dict[str, Any]]
_NOT_FOUND = 404
_OK = 200


class InProcessRecordReader(RecordReaderPort):
    """RecordReaderPort를 같은 프로세스의 함수 호출로 구현함. 기록 서비스 코드를 import하지 않음.

    호출 함수의 계약: `{"status": 200|404, "body": yaml 모양 JSON}`을 돌려줌.
    함수가 주어지지 않은 단독 실행에서는 읽기를 쓰는 창구가 DEPENDENCY_UNAVAILABLE(503)로 답함.
    """

    def __init__(self, read_confirmed_call: ReadCall | None, read_owner_call: ReadCall | None):
        self.read_confirmed_call = read_confirmed_call
        self.read_owner_call = read_owner_call

    def read_confirmed(self, record_id: str, scope: ReadScope) -> ConfirmedRecordSnapshot | None:
        """확정 기록을 읽음. 기록 서비스가 404(없음·확정 전)면 None임."""
        body = self._call(self.read_confirmed_call, record_id, scope.value)
        return None if body is None else self._parse(ConfirmedRecordSnapshot, body)

    def read_owner(self, record_id: str) -> RecordOwnerSnapshot | None:
        """기록 주인 정보를 읽음. 기록 서비스가 404면 None임."""
        body = self._call(self.read_owner_call, record_id)
        return None if body is None else self._parse(RecordOwnerSnapshot, body)

    @staticmethod
    def _call(function: ReadCall | None, *args: str) -> dict[str, Any] | None:
        if function is None:
            raise DeliveryError(
                ErrorCode.DEPENDENCY_UNAVAILABLE, "기록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요"
            )
        outcome = function(*args)
        status = outcome.get("status")
        if status == _NOT_FOUND:
            return None
        body = outcome.get("body")
        if status != _OK or not isinstance(body, dict):
            raise DeliveryError(
                ErrorCode.DEPENDENCY_UNAVAILABLE, "기록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요"
            )
        return body

    @staticmethod
    def _parse[T: (ConfirmedRecordSnapshot, RecordOwnerSnapshot)](model: type[T], body: dict[str, Any]) -> T:
        try:
            return model.model_validate(body)
        except ValidationError as error:
            raise DeliveryError(
                ErrorCode.DEPENDENCY_UNAVAILABLE, "기록을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요"
            ) from error
