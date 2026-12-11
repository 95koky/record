"""요청 검사. 로그인, 같은 요청 키 형식, 응답 본문 변환을 맡음(업무 판단은 하지 않음)."""

import re
import uuid
from collections.abc import Callable
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from ..application.models import ErrorCode, FieldError, RecordError
from ..application.services import RecordServices

SESSION_COOKIE = "bj_session"
NONCE_COOKIE = "bj_oauth_nonce"
IDEMPOTENCY_HEADER = "Idempotency-Key"
_BEARER = re.compile(r"^Bearer\s+(\S+)$", re.IGNORECASE)

ServicesProvider = Callable[[], RecordServices]


def resolve_provider(services: RecordServices | ServicesProvider) -> ServicesProvider:
    """서비스 묶음 또는 그것을 돌려주는 함수를 함수 모양으로 통일함."""
    if isinstance(services, RecordServices):
        return lambda: services
    return services


class RequestGuard:
    """창구가 쓰는 공통 검사 의존성 모음. 로그인(401)이 본문 검사(400)보다 먼저 나가도록 의존성으로 둠."""

    def __init__(self, provider: ServicesProvider):
        self.provider = provider

    def current_member(self, request: Request) -> str:
        """Bearer 헤더(앱) 또는 bj_session 쿠키(임대인 웹)의 로그인 정보로 회원 번호를 돌려줌.

        예외: 로그인 정보가 없거나 검사에 실패하면 UNAUTHENTICATED(401)임.
        """
        matched = _BEARER.match(request.headers.get("authorization", ""))
        token = matched.group(1) if matched else request.cookies.get(SESSION_COOKIE)
        return self.provider().auth.authenticate(token)

    @staticmethod
    def idempotency_key(request: Request) -> str:
        """같은 요청 키 헤더를 꺼내 UUID 형식을 확인함.

        예외: 없으면 IDEMPOTENCY_KEY_REQUIRED, UUID가 아니면 VALIDATION_FAILED(둘 다 400)임.
        """
        value = request.headers.get(IDEMPOTENCY_HEADER)
        if not value:
            raise RecordError(ErrorCode.IDEMPOTENCY_KEY_REQUIRED, "같은 요청 키(Idempotency-Key)가 필요해요")
        try:
            uuid.UUID(value)
        except ValueError as error:
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field=IDEMPOTENCY_HEADER, reason="UUID 형식이어야 해요")],
            ) from error
        return value


def to_json(model: BaseModel, status_code: int = 200) -> JSONResponse:
    """응답 DTO를 camelCase JSON 응답으로 바꿈. 값이 없는 선택 칸은 빼서 명세의 선택 칸 모양을 지킴."""
    return JSONResponse(drop_none(model.model_dump(mode="json", by_alias=True)), status_code=status_code)


def drop_none(value: Any) -> Any:
    """값이 None인 칸을 재귀적으로 뺌(응답 본문 전용)."""
    if isinstance(value, dict):
        return {k: drop_none(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [drop_none(item) for item in value]
    return value
