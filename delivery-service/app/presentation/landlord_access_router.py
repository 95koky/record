"""LandlordAccessRouter: 링크 열기·로그인 시작·로그인 사건·기록 열람 창구 4개."""

from fastapi import APIRouter, Depends, Header, Response
from fastapi.responses import JSONResponse

from ..application.models import (
    ErrorResponse,
    LandlordRecordView,
    LinkLandingResponse,
    LoginEventRequest,
    LoginStartResponse,
)
from .request_guard import RequestGuard, ServicesProvider, to_json

NONCE_COOKIE = "bj_oauth_nonce"
NONCE_COOKIE_PATH = "/api/auth"
NONCE_MAX_AGE_SECONDS = 600


def create_landlord_access_router(provider: ServicesProvider, guard: RequestGuard) -> APIRouter:
    """임대인 열람 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["LandlordAccess"])

    @router.get(
        "/links/{linkToken}",
        response_model=LinkLandingResponse,
        responses={404: {"model": ErrorResponse}},
        operation_id="openShareLink",
        summary="링크 열기(로그인 전 첫 화면)",
    )
    def open_share_link(linkToken: str, user_agent: str | None = Header(default=None)) -> JSONResponse:
        """링크 열기(openShareLink). 로그인 없이 부름."""
        return JSONResponse(to_json(provider().viewer.open_share_link(linkToken, user_agent)))

    @router.post(
        "/links/{linkToken}/login-start",
        response_model=LoginStartResponse,
        responses={404: {"model": ErrorResponse}},
        operation_id="startLandlordLogin",
        summary="임대인 카카오 로그인 시작",
    )
    def start_landlord_login(linkToken: str) -> JSONResponse:
        """임대인 카카오 로그인 시작(startLandlordLogin). 1회용 값을 쿠키에도 심음."""
        started = provider().viewer.start_landlord_login(linkToken)
        response = JSONResponse(to_json(LoginStartResponse(authorizeUrl=started.authorize_url)))
        response.set_cookie(
            NONCE_COOKIE,
            started.nonce,
            max_age=NONCE_MAX_AGE_SECONDS,
            httponly=True,
            secure=True,
            samesite="lax",
            path=NONCE_COOKIE_PATH,
        )
        return response

    @router.post(
        "/links/{linkToken}/login-events",
        status_code=204,
        responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
        operation_id="recordLoginEvent",
        summary="로그인 실패·취소 횟수 남기기",
    )
    def record_login_event(linkToken: str, body: LoginEventRequest) -> Response:
        """로그인 실패·취소 횟수 남기기(recordLoginEvent)."""
        provider().viewer.record_login_event(linkToken, body)
        return Response(status_code=204)

    @router.post(
        "/links/{linkToken}/views",
        response_model=LandlordRecordView,
        responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
        operation_id="viewSharedRecord",
        summary="기록 열람(열람 기록과 링크 계정 묶기)",
    )
    def view_shared_record(linkToken: str, member_id: str = Depends(guard.current_member)) -> JSONResponse:
        """기록 열람(viewSharedRecord)."""
        return JSONResponse(to_json(provider().viewer.view_shared_record(member_id, linkToken)))

    return router
