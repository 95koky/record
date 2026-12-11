"""LandlordResponseRouter: 이의 사진 올리기와 확인·이의 남기기 창구 2개."""

from fastapi import APIRouter, Depends, File, Request, UploadFile
from fastapi.responses import JSONResponse

from ..application.models import (
    ErrorResponse,
    LandlordResponseLine,
    LandlordResponseRequest,
    ObjectionPhotoUploadResponse,
)
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_landlord_response_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """임대인 응답 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["LandlordResponse"])

    @router.post(
        "/links/{linkToken}/objection-photos",
        response_model=ObjectionPhotoUploadResponse,
        status_code=201,
        responses={
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            415: {"model": ErrorResponse},
            503: {"model": ErrorResponse},
        },
        operation_id="uploadObjectionPhoto",
        summary="이의 사진 올리기",
    )
    def upload_objection_photo(
        linkToken: str, file: UploadFile = File(...), member_id: str = Depends(guard.current_member)
    ) -> JSONResponse:
        """이의 사진 올리기(uploadObjectionPhoto). 파일은 읽어서 서비스에 넘김."""
        content = file.file.read()
        result = provider().response.upload_objection_photo(member_id, linkToken, content, file.content_type or "")
        return JSONResponse(to_json(result), status_code=201)

    @router.post(
        "/links/{linkToken}/responses",
        response_model=LandlordResponseLine,
        status_code=201,
        responses={
            200: {"model": LandlordResponseLine},
            400: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
        },
        operation_id="submitLandlordResponse",
        summary="확인·이의 남기기(쌓기만)",
    )
    def submit_landlord_response(
        linkToken: str,
        body: LandlordResponseRequest,
        request: Request,
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """확인·이의 남기기(submitLandlordResponse). 같은 요청 키면 200과 첫 결과를 돌려줌."""
        key = guard.idempotency_key(request)
        line, replayed = provider().response.submit_landlord_response(member_id, linkToken, key, body)
        return JSONResponse(to_json(line), status_code=200 if replayed else 201)

    return router
