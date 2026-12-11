"""HealthRouter: 상태 확인 창구 1개(로그인 없음, 민감 정보 없음)."""

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from ..application.models import HealthResponse
from .request_guard import ServicesProvider, to_json


def create_health_router(provider: ServicesProvider) -> APIRouter:
    """상태 확인 경로를 등록한 라우터를 만듦."""
    router = APIRouter(tags=["Operations"])

    @router.get(
        "/health",
        response_model=HealthResponse,
        responses={503: {"model": HealthResponse}},
        operation_id="checkHealth",
        summary="상태 확인",
    )
    def check_health() -> JSONResponse:
        """DB·사진 저장소 연결을 확인함. 하나라도 닿지 않으면 503과 실패 항목을 돌려줌."""
        result = provider().health.check()
        return to_json(result, 200 if result.status == "UP" else 503)

    return router
