"""ConfirmRouter: 기록 확정과 추가 기록 등록 창구 2개."""

from uuid import UUID

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from ..application.models import (
    AdditionRequest,
    AdditionResponse,
    ConfirmRecordRequest,
    ConfirmRecordResponse,
    ErrorResponse,
)
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_confirm_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """확정·추가 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["Confirm"])

    @router.post(
        "/records/{recordId}/confirm",
        response_model=ConfirmRecordResponse,
        responses={
            400: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
        },
        operation_id="confirmRecord",
        summary="기록 확정",
    )
    def confirm_record(
        recordId: UUID,
        body: ConfirmRecordRequest,
        request: Request,
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """기록 확정(confirmRecord). 같은 요청 키면 첫 결과를 replayed로 돌려줌."""
        key = guard.idempotency_key(request)
        return to_json(provider().confirm.confirm_record(member_id, str(recordId), key, body))

    @router.post(
        "/records/{recordId}/additions",
        response_model=AdditionResponse,
        status_code=201,
        responses={
            200: {"model": AdditionResponse},
            400: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
        },
        operation_id="registerAddition",
        summary="추가 기록 등록",
    )
    def register_addition(
        recordId: UUID,
        body: AdditionRequest,
        request: Request,
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """추가 기록 등록(registerAddition). 같은 요청 키면 200과 첫 결과를 돌려줌."""
        key = guard.idempotency_key(request)
        response, created = provider().addition.register_addition(member_id, str(recordId), key, body)
        return to_json(response, 201 if created else 200)

    return router
