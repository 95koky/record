"""HouseRouter: 입주 정보 저장과 퇴거 예정일 바꾸기 창구 2개."""

from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..application.models import (
    ErrorResponse,
    HouseInfoRequest,
    HouseInfoResponse,
    MoveOutDateRequest,
    MoveOutDateResponse,
)
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_house_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """집 정보 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["House"])

    @router.post(
        "/records",
        response_model=HouseInfoResponse,
        status_code=201,
        responses={400: {"model": ErrorResponse}, 401: {"model": ErrorResponse}},
        operation_id="createRecordWithHouseInfo",
        summary="집 정보 저장하고 입주 기록 시작",
    )
    def create_record(body: HouseInfoRequest, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """집 정보 저장(createRecordWithHouseInfo)."""
        return to_json(provider().house.create_record(member_id, body), 201)

    @router.patch(
        "/records/{recordId}/move-out-date",
        response_model=MoveOutDateResponse,
        responses={
            400: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
        },
        operation_id="changeMoveOutDate",
        summary="퇴거 예정일 바꾸기",
    )
    def change_move_out_date(
        recordId: UUID, body: MoveOutDateRequest, member_id: str = Depends(guard.current_member)
    ) -> JSONResponse:
        """퇴거 예정일 바꾸기(changeMoveOutDate)."""
        return to_json(provider().house.change_move_out_date(member_id, str(recordId), body))

    return router
