"""LandlordStatusRouter: 임대인 상태 보기와 집주인 화면으로 보기 창구 2개."""

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..application.models import ErrorResponse, LandlordRecordView, LandlordStatusResponse
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_landlord_status_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """임차인 쪽 상태 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["LandlordStatus"])

    @router.get(
        "/records/{recordId}/landlord-status",
        response_model=LandlordStatusResponse,
        responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
        operation_id="getLandlordStatus",
        summary="임대인 상태 보기(6단계, 볼 때 계산)",
    )
    def get_landlord_status(recordId: str, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """임대인 상태 보기(getLandlordStatus)."""
        return JSONResponse(to_json(provider().status.get_landlord_status(member_id, recordId)))

    @router.get(
        "/records/{recordId}/landlord-preview",
        response_model=LandlordRecordView,
        responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 409: {"model": ErrorResponse}},
        operation_id="getOwnerPreview",
        summary="집주인 화면으로 보기(본인 미리 보기)",
    )
    def get_owner_preview(recordId: str, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """집주인 화면으로 보기(getOwnerPreview)."""
        return JSONResponse(to_json(provider().viewer.get_owner_preview(member_id, recordId)))

    return router
