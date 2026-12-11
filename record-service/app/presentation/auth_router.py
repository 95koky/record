"""AuthRouter: 임차인 앱 로그인과 임대인 웹 로그인 돌아오기 창구 2개."""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response

from ..application.models import ErrorResponse, TenantLoginRequest, TenantLoginResponse
from .request_guard import NONCE_COOKIE, SESSION_COOKIE, ServicesProvider, to_json

COOKIE_PATH = "/api"
NONCE_COOKIE_PATH = "/api/auth"  # 임대인 웹 로그인 시작이 1회용 값 쿠키를 심는 Path와 같아야 브라우저가 지움


def create_auth_router(provider: ServicesProvider) -> APIRouter:
    """로그인 구역 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["Auth"])

    @router.post(
        "/auth/kakao/app-login",
        response_model=TenantLoginResponse,
        responses={400: {"model": ErrorResponse}, 401: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
        operation_id="loginTenantWithKakao",
        summary="임차인 앱 카카오 로그인",
    )
    def login_tenant(body: TenantLoginRequest) -> JSONResponse:
        """임차인 앱 카카오 로그인(loginTenantWithKakao)."""
        return to_json(provider().auth.login_tenant(body))

    @router.get(
        "/auth/kakao/web-callback",
        status_code=302,
        responses={400: {"model": ErrorResponse}},
        operation_id="handleLandlordKakaoCallback",
        summary="임대인 웹 카카오 로그인 돌아오기",
    )
    def handle_landlord_callback(
        request: Request, state: str, code: str | None = None, error: str | None = None
    ) -> Response:
        """임대인 웹 로그인 돌아오기(handleLandlordKakaoCallback). 결과는 항상 고정 경로로 302 이동함."""
        result = provider().auth.handle_landlord_callback(code, state, error, request.cookies.get(NONCE_COOKIE))
        response = RedirectResponse(result.redirect_path, status_code=302)
        if result.session_token:
            response.set_cookie(
                SESSION_COOKIE,
                result.session_token,
                max_age=result.max_age_seconds,
                httponly=True,
                secure=True,
                samesite="lax",
                path=COOKIE_PATH,
            )
        response.delete_cookie(NONCE_COOKIE, path=NONCE_COOKIE_PATH, httponly=True, secure=True, samesite="lax")
        return response

    return router
