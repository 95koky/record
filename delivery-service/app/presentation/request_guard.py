"""요청 검사. 로그인, 같은 요청 키 형식, 응답 본문 변환을 맡음(업무 판단은 하지 않음)."""

import re
from collections.abc import Callable
from typing import Any

from fastapi import Request

from ..application.models import DeliveryError, ErrorCode, FieldError
from ..application.services import DeliveryServices
from ..domain.link_rules import is_uuid

SESSION_COOKIE = "bj_session"
IDEMPOTENCY_HEADER = "Idempotency-Key"
_BEARER = re.compile(r"^Bearer\s+(\S+)$", re.IGNORECASE)

ServicesProvider = Callable[[], DeliveryServices]


def resolve_provider(services: DeliveryServices | ServicesProvider) -> ServicesProvider:
    """서비스 묶음 또는 그것을 돌려주는 함수를 함수 모양으로 통일함."""
    if isinstance(services, DeliveryServices):
        return lambda: services
    return services


class RequestGuard:
    """창구가 쓰는 공통 검사 의존성 모음. 필수 헤더 검증보다 로그인(401)이 먼저 나가도록 요청에서 직접 읽음."""

    def __init__(self, provider: ServicesProvider):
        self.provider = provider

    def current_member(self, request: Request) -> str:
        """Bearer 헤더(앱) 또는 bj_session 쿠키(임대인 웹)의 로그인 정보로 회원 번호를 돌려줌.

        예외: 로그인 정보가 없거나 검사에 실패하면 UNAUTHENTICATED(401)임.
        """
        header = request.headers.get("authorization", "")
        matched = _BEARER.match(header)
        bearer = matched.group(1) if matched else None
        return self.provider().auth.authenticate(bearer, request.cookies.get(SESSION_COOKIE))

    @staticmethod
    def idempotency_key(request: Request) -> str:
        """같은 요청 키 헤더를 꺼내 UUID 형식을 확인함.

        예외: 없으면 IDEMPOTENCY_KEY_REQUIRED, UUID가 아니면 VALIDATION_FAILED(둘 다 400)임.
        """
        value = request.headers.get(IDEMPOTENCY_HEADER)
        if not value:
            raise DeliveryError(ErrorCode.IDEMPOTENCY_KEY_REQUIRED, "같은 요청 키(Idempotency-Key)가 필요해요")
        if not is_uuid(value):
            raise DeliveryError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field=IDEMPOTENCY_HEADER, reason="UUID 형식이어야 해요")],
            )
        return value


def to_json(model: Any) -> Any:
    """응답 DTO를 JSON 값으로 바꿈. 값이 없는 replayed 칸(조회 응답)은 빼서 명세의 선택 칸 모양을 지킴."""
    return _drop_empty_replayed(model.model_dump(mode="json"))


def _drop_empty_replayed(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _drop_empty_replayed(v) for k, v in value.items() if not (k == "replayed" and v is None)}
    if isinstance(value, list):
        return [_drop_empty_replayed(item) for item in value]
    return value
