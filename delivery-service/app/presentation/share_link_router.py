"""ShareLinkRouter: 공유 링크·보냄 기록·새 링크 만들기·열람 계정 풀기 창구 4개."""

from uuid import UUID

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from ..application.models import (
    DeliveryRequest,
    DeliveryResponse,
    ErrorResponse,
    ShareLinkRequest,
    ShareLinkResponse,
    UnbindResponse,
)
from .request_guard import RequestGuard, ServicesProvider, to_json


def create_share_link_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """링크 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["ShareLink"])

    @router.post(
        "/records/{recordId}/share-link",
        response_model=ShareLinkResponse,
        responses={
            400: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
        },
        operation_id="getOrCreateShareLink",
        summary="공유 링크와 메시지 초안 가져오기(없으면 만들기)",
    )
    def get_or_create_share_link(
        recordId: UUID, body: ShareLinkRequest, member_id: str = Depends(guard.current_member)
    ) -> JSONResponse:
        """공유 링크와 메시지 초안 가져오기(getOrCreateShareLink)."""
        return JSONResponse(to_json(provider().link.get_or_create_share_link(member_id, str(recordId), body)))

    @router.post(
        "/records/{recordId}/deliveries",
        response_model=DeliveryResponse,
        status_code=201,
        responses={
            200: {"model": DeliveryResponse},
            400: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
        },
        operation_id="recordDelivery",
        summary="보냈다고 남기기",
    )
    def record_delivery(
        recordId: UUID,
        body: DeliveryRequest,
        request: Request,
        member_id: str = Depends(guard.current_member),
    ) -> JSONResponse:
        """보냈다고 남기기(recordDelivery). 같은 요청 키면 200과 첫 결과를 돌려줌."""
        key = guard.idempotency_key(request)
        result, replayed = provider().link.record_delivery(member_id, str(recordId), key, body)
        return JSONResponse(to_json(result), status_code=200 if replayed else 201)

    @router.post(
        "/records/{recordId}/share-link/reissue",
        response_model=ShareLinkResponse,
        status_code=201,
        responses={
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
        },
        operation_id="reissueShareLink",
        summary="새 링크 만들기(이전 링크 폐기)",
    )
    def reissue_share_link(recordId: str, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """새 링크 만들기(reissueShareLink)."""
        return JSONResponse(to_json(provider().link.reissue_share_link(member_id, recordId)), status_code=201)

    @router.delete(
        "/records/{recordId}/share-link/bound-account",
        response_model=UnbindResponse,
        responses={
            401: {"model": ErrorResponse},
            403: {"model": ErrorResponse},
            404: {"model": ErrorResponse},
            409: {"model": ErrorResponse},
        },
        operation_id="unbindLinkViewer",
        summary="열람 계정 풀기(같은 링크 유지)",
    )
    def unbind_link_viewer(recordId: str, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """열람 계정 풀기(unbindLinkViewer)."""
        return JSONResponse(to_json(provider().link.unbind_link_viewer(member_id, recordId)))

    return router
