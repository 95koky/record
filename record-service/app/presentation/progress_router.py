"""ProgressRouter: 진행판과 최종확인 창구 2개."""

from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..application.models import ErrorResponse, FinalCheckResponse, ProgressBoardResponse
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_progress_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """진행 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["Progress"])
    errors: dict[int | str, dict[str, Any]] = {
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    }

    @router.get(
        "/records/{recordId}/progress",
        response_model=ProgressBoardResponse,
        responses={**errors, 400: {"model": ErrorResponse}},
        operation_id="getProgressBoard",
        summary="진행판 보기",
    )
    def get_progress_board(
        recordId: UUID,
        phase: Literal["MOVE_IN", "MOVE_OUT"] = "MOVE_IN",
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """진행판 보기(getProgressBoard)."""
        return to_json(provider().progress.get_progress_board(member_id, str(recordId), phase))

    @router.get(
        "/records/{recordId}/final-check",
        response_model=FinalCheckResponse,
        responses=errors,
        operation_id="getFinalCheck",
        summary="최종 확인 보기",
    )
    def get_final_check(recordId: UUID, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """최종 확인 보기(getFinalCheck)."""
        return to_json(provider().progress.get_final_check(member_id, str(recordId)))

    return router
