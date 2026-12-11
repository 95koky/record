"""CaptureRouter: 공간 상태, 사진 올리기, 상세 기록, 사진 지우기 창구 4개."""

from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from fastapi.responses import JSONResponse

from ..application.models import (
    DefectDetailRequest,
    DefectDetailResponse,
    ErrorResponse,
    PhotoUploadResponse,
    SpaceStatusRequest,
    SpaceStatusResponse,
)
from ..domain.models import RecordPhase, ShotType, SpaceCode, SpaceStatus
from .request_guard import RequestGuard, ServicesProvider, to_json

HASH_PATTERN = r"^[a-f0-9]{64}$"


def create_capture_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """촬영 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["Capture"])
    errors: dict[int | str, dict[str, Any]] = {
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
    }

    @router.put(
        "/records/{recordId}/spaces/{spaceCode}/status",
        response_model=SpaceStatusResponse,
        responses={**errors, 422: {"model": ErrorResponse}},
        operation_id="setSpaceStatus",
        summary="공간 상태 정하기",
    )
    def set_space_status(
        recordId: UUID,
        spaceCode: SpaceCode,
        body: SpaceStatusRequest,
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """공간 상태 정하기(setSpaceStatus)."""
        return to_json(provider().capture.set_space_status(member_id, str(recordId), spaceCode, body))

    @router.post(
        "/records/{recordId}/photos",
        response_model=PhotoUploadResponse,
        status_code=201,
        responses={
            **errors,
            200: {"model": PhotoUploadResponse},
            415: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
            503: {"model": ErrorResponse},
        },
        operation_id="uploadPhoto",
        summary="사진 올리기",
    )
    def upload_photo(
        recordId: UUID,
        file: Annotated[UploadFile, File()],
        photoNo: Annotated[UUID, Form()],
        spaceCode: Annotated[SpaceCode, Form()],
        spaceStatus: Annotated[SpaceStatus, Form()],
        shotType: Annotated[ShotType, Form()],
        phase: Annotated[RecordPhase, Form()],
        clientHash: Annotated[str, Form(pattern=HASH_PATTERN)],
        capturedAt: Annotated[datetime | None, Form()] = None,
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """사진 올리기(uploadPhoto). 같은 사진 번호가 이미 '일치'로 저장되어 있으면 200과 첫 결과를 돌려줌."""
        content = file.file.read()
        response, created = provider().capture.upload_photo(
            member_id,
            str(recordId),
            content,
            file.content_type,
            str(photoNo),
            spaceCode,
            spaceStatus,
            shotType,
            phase,
            capturedAt,
            clientHash,
        )
        return to_json(response, 201 if created else 200)

    @router.put(
        "/photos/{photoNo}/detail",
        response_model=DefectDetailResponse,
        responses=errors,
        operation_id="saveDefectDetail",
        summary="상세 기록 저장",
    )
    def save_defect_detail(
        photoNo: UUID, body: DefectDetailRequest, member_id: str = Depends(guard.current_member)
    ) -> JSONResponse:
        """상세 기록 저장(saveDefectDetail)."""
        return to_json(provider().capture.save_defect_detail(member_id, str(photoNo), body))

    @router.delete(
        "/photos/{photoNo}",
        status_code=204,
        responses={k: v for k, v in errors.items() if k != 400},
        operation_id="deleteDraftPhoto",
        summary="확정 전 사진 지우기",
    )
    def delete_draft_photo(photoNo: UUID, member_id: str = Depends(guard.current_member)) -> Response:
        """확정 전 사진 지우기(deleteDraftPhoto)."""
        provider().capture.delete_draft_photo(member_id, str(photoNo))
        return Response(status_code=204)

    return router
