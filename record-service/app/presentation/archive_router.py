"""ArchiveRouter: 내 기록 모아 보기, 원본 읽기 주소, 입주·퇴거 비교 창구 3개."""

from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..application.models import ComparisonResponse, ErrorResponse, MyRecordsResponse, PhotoReadUrl
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_archive_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """모아 보기 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["Archive"])

    @router.get(
        "/me/records",
        response_model=MyRecordsResponse,
        responses={401: {"model": ErrorResponse}},
        operation_id="getMyRecords",
        summary="내 기록 모아 보기",
    )
    def get_my_records(member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """내 기록 모아 보기(getMyRecords)."""
        return to_json(provider().archive.get_my_records(member_id))

    @router.get(
        "/photos/{photoNo}/original-url",
        response_model=PhotoReadUrl,
        responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
        operation_id="issueOriginalReadUrl",
        summary="원본 사진 읽기 주소 받기",
    )
    def issue_original_read_url(photoNo: UUID, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """원본 읽기 주소 발급(issueOriginalReadUrl)."""
        return to_json(provider().archive.issue_original_read_url(member_id, str(photoNo)))

    @router.get(
        "/records/{recordId}/comparison",
        response_model=ComparisonResponse,
        responses={
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
        },
        operation_id="getMoveInOutComparison",
        summary="입주·퇴거 나란히 보기",
    )
    def get_comparison(recordId: UUID, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """입주·퇴거 나란히 보기(getMoveInOutComparison)."""
        return to_json(provider().compare.get_comparison(member_id, str(recordId)))

    return router
