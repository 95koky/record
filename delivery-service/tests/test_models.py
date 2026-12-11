"""공통 규약(오류 코드·오류 모델) 테스트."""

from app.application.models import ERROR_STATUS, DeliveryError, ErrorCode


def test_error_codes_are_27_and_all_have_status():
    """오류 코드는 27개이고 모두 HTTP 상태가 있음."""
    assert len(ErrorCode) == 27
    assert set(ERROR_STATUS) == set(ErrorCode)


def test_error_uses_status_from_code():
    """상태를 따로 주지 않으면 코드에 정해진 HTTP 상태를 씀."""
    error = DeliveryError(ErrorCode.RECORD_LOCKED, "잠긴 기록")
    assert error.status_code == 409
    assert error.code == ErrorCode.RECORD_LOCKED
