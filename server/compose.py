"""서버 1개 조립 지점(부록 A-7). 두 서비스를 FastAPI 앱 1개에 `/api` 접두어로 붙임.

서비스 사이 연결은 이곳에서만 함: 기록 서비스의 읽기 함수 2개를 전달확인 서비스에 함수 호출로 넘김(HTTP 경로 없음).
각 서비스 소스는 서로를 import하지 않고, 두 서비스를 함께 import하는 곳은 루트 `server/`뿐임.
"""

import logging
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from .service_loader import (
    DELIVERY_ALIAS,
    DELIVERY_DIR,
    RECORD_ALIAS,
    RECORD_DIR,
    import_service_module,
)
from .settings import PRODUCTION_ENV, ServerSettings, clear_blank_aws_variables, load_server_settings

API_PREFIX = "/api"
APP_TITLE = "bangjeung-server"
APP_VERSION = "0.1.0"
SECURITY_HEADERS = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}

logger = logging.getLogger(__name__)


class UnsafeConfigurationError(RuntimeError):
    """운영 환경에서 시험용 우회 설정이 켜져 있어 서버 시작을 거절할 때 발생함."""


def ensure_safe_configuration(settings: ServerSettings) -> None:
    """운영 환경에서 시험용 고정 시계(FIXED_NOW)가 켜져 있으면 시작을 거절함(HLA 11.1.2).

    예외: APP_ENV가 production(대소문자·앞뒤 공백 무시)이고 FIXED_NOW에 값이 있으면 UnsafeConfigurationError.
    """
    is_production = settings.app_env.strip().casefold() == PRODUCTION_ENV
    if is_production and settings.fixed_now and settings.fixed_now.strip():
        raise UnsafeConfigurationError("운영 환경(APP_ENV=production)에서는 FIXED_NOW를 설정할 수 없음")


def build_record_services() -> tuple[Any, Callable[..., dict[str, Any]], Callable[..., dict[str, Any]]]:
    """기록 서비스 묶음과 읽기 함수 2개(확정 기록 읽기, 기록 주인 읽기)를 만듦."""
    bootstrap = import_service_module(RECORD_ALIAS, RECORD_DIR, "bootstrap")
    services = bootstrap.create_services()
    adapter = bootstrap.create_record_read_adapter()
    return services, adapter.read_confirmed_record, adapter.read_record_owner


def build_delivery_services(
    read_confirmed_call: Callable[..., dict[str, Any]], read_owner_call: Callable[..., dict[str, Any]]
) -> Any:
    """전달확인 서비스 묶음을 만들고 기록 서비스의 읽기 함수를 꽂음."""
    bootstrap = import_service_module(DELIVERY_ALIAS, DELIVERY_DIR, "bootstrap")
    return bootstrap.create_services(read_confirmed_call=read_confirmed_call, read_owner_call=read_owner_call)


def create_app(
    settings: ServerSettings | None = None,
    record_services: Any | None = None,
    delivery_services: Any | None = None,
) -> FastAPI:
    """서버 1개용 FastAPI 앱을 만듦.

    인자: settings 없으면 환경변수에서 읽음. 서비스 묶음 2개는 시험이 가짜를 꽂을 때만 넘김(둘 다 넘기거나 둘 다 생략).
    예외: UnsafeConfigurationError(운영 + FIXED_NOW), 필수 환경변수가 없으면 서비스 쪽 ValidationError.
    """
    if (record_services is None) != (delivery_services is None):
        raise ValueError("record_services와 delivery_services는 둘 다 넘기거나 둘 다 생략해야 함")
    settings = settings or load_server_settings()
    ensure_safe_configuration(settings)  # 서비스를 만들기 전에, 첫 요청이 아닌 시작 때 검사함

    logging.basicConfig(level=settings.log_level)
    cleared = clear_blank_aws_variables()
    if cleared:
        logger.info("값이 빈 AWS 변수를 환경에서 치움: %s", ", ".join(cleared))

    record_api = import_service_module(RECORD_ALIAS, RECORD_DIR, "presentation.api")
    record_health_module = import_service_module(RECORD_ALIAS, RECORD_DIR, "presentation.health_router")
    delivery_api = import_service_module(DELIVERY_ALIAS, DELIVERY_DIR, "presentation.api")
    if record_services is None:
        record_services, read_confirmed, read_owner = build_record_services()
        delivery_services = build_delivery_services(read_confirmed, read_owner)

    logging.getLogger("uvicorn.access").addFilter(delivery_api.LinkTokenMaskFilter())  # 접속 기록의 링크 값 가림

    app = FastAPI(title=APP_TITLE, version=APP_VERSION)

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
        """개인 정보가 든 응답이 저장·추측되지 않도록 모든 응답에 보안 머리글을 붙임(이미 있으면 그대로 둠)."""
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins(),  # CORS_ALLOWED_ORIGINS, 하드코딩 금지
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    # 두 서비스의 처리기는 서비스 오류 종류가 달라 서로 겹치지 않음. 입력 검사·예상 밖 오류 처리기는 나중에 등록한 쪽이
    # 이김(기록 서비스 것). 두 서비스의 오류 본문 모양은 같아서 어느 쪽이 이겨도 응답 계약은 같음.
    delivery_api.register_error_handlers(app)
    record_api.register_error_handlers(app)
    app.include_router(record_api.create_router(record_services), prefix=API_PREFIX)
    app.include_router(delivery_api.create_router(delivery_services), prefix=API_PREFIX)
    record_health = record_health_module.create_health_router(lambda: record_services)
    for route in record_health.routes:
        route.include_in_schema = False  # /api/health와 operationId가 겹치므로 문서에는 /api/health만 남김
    app.include_router(record_health)  # 기동·상태 확인용 별칭(/health). /api/health는 기록 서비스 라우터가 이미 제공함
    return app
