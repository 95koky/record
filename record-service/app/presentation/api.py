"""기록 서비스 FastAPI 진입점. 요청 변환·서비스 호출·오류 응답만 담당함."""

import logging
import uuid

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from ..application.models import ApiConfig, ErrorCode, ErrorResponse, FieldError, RecordError
from ..application.services import RecordServices
from .archive_router import create_archive_router
from .auth_router import create_auth_router
from .capture_router import create_capture_router
from .confirm_router import create_confirm_router
from .health_router import create_health_router
from .house_router import create_house_router
from .progress_router import create_progress_router
from .request_guard import RequestGuard, ServicesProvider, drop_none, resolve_provider

logger = logging.getLogger(__name__)

API_PREFIX = "/api"
_TRACE_ID_LENGTH = 10


def _new_trace_id() -> str:
    """요청 추적 번호(10자 16진수)."""
    return uuid.uuid4().hex[:_TRACE_ID_LENGTH]


def _error_body(
    code: ErrorCode,
    message: str,
    field_errors: list[FieldError] | None = None,
    details: dict[str, object] | None = None,
    trace_id: str | None = None,
) -> dict[str, object]:
    """공통 오류 본문을 만듦. 비어 있는 칸별 오류·추가 정보는 뺌."""
    body = ErrorResponse(
        code=code,
        message=message,
        fieldErrors=field_errors or [],
        details=details,
        traceId=trace_id or _new_trace_id(),
    )
    dumped: dict[str, object] = drop_none(body.model_dump(mode="json"))
    if not dumped.get("fieldErrors"):
        dumped.pop("fieldErrors", None)
    return dumped


def _field_name(location: tuple[int | str, ...]) -> str:
    """검사 실패 위치에서 요청 구분(body·query·path·header·cookie)을 떼고 칸 이름만 남김."""
    parts = [str(part) for part in location]
    if parts and parts[0] in {"body", "query", "path", "header", "cookie"}:
        parts = parts[1:]
    return ".".join(parts) or "body"


def register_error_handlers(app: FastAPI) -> None:
    """서비스 오류·입력 검사 실패·예상 밖 오류를 공통 오류 응답으로 바꾸는 처리기를 등록함."""

    @app.exception_handler(RecordError)
    async def handle_record_error(request: Request, error: RecordError) -> JSONResponse:
        """서비스 오류를 코드별 상태와 공통 오류 본문으로 바꿈."""
        return JSONResponse(
            status_code=error.status_code,
            content=_error_body(error.code, error.message, error.field_errors, error.details, error.trace_id),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
        """입력 검사 실패를 400 VALIDATION_FAILED와 칸별 이유로 바꿈(기본 422를 명세의 400으로 맞춤)."""
        fields = [FieldError(field=_field_name(item["loc"]), reason=item["msg"]) for item in error.errors()]
        return JSONResponse(
            status_code=400, content=_error_body(ErrorCode.VALIDATION_FAILED, "입력값을 확인해 주세요", fields)
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(request: Request, error: StarletteHTTPException) -> JSONResponse:
        """경로 없음(404)·허용 안 된 메서드(405) 같은 프레임워크 오류를 공통 오류 본문으로 바꿈(Allow 헤더는 유지).

        계약 오류 코드 27개에 405 전용 코드가 없어 404는 RESOURCE_NOT_FOUND, 그 밖의 4xx는 VALIDATION_FAILED를 씀.
        """
        if error.status_code == 404:
            code, message = ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요"
        elif error.status_code >= 500:
            code, message = ErrorCode.INTERNAL_ERROR, "잠시 뒤 다시 시도해 주세요"
        else:
            code, message = ErrorCode.VALIDATION_FAILED, "요청 방식이나 주소를 확인해 주세요"
        return JSONResponse(status_code=error.status_code, content=_error_body(code, message), headers=error.headers)

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, error: Exception) -> JSONResponse:
        """예상 밖 오류를 500으로 바꿈. 원인은 서버 기록에만 남기고 응답에는 싣지 않음."""
        logger.error("처리하지 못한 오류: %s", type(error).__name__, exc_info=error)
        return JSONResponse(
            status_code=500, content=_error_body(ErrorCode.INTERNAL_ERROR, "잠시 뒤 다시 시도해 주세요")
        )


def create_router(services: RecordServices | ServicesProvider) -> APIRouter:
    """창구 라우터 7개를 하나로 묶어 돌려줌. 루트 조립 지점이 `/api` 접두어로 붙임.

    인자: 서비스 묶음 또는 그것을 처음 부를 때 만들어 주는 함수. 함수면 요청이 올 때까지 조립을 미룸.
    """
    provider = resolve_provider(services)
    guard = RequestGuard(provider)
    router = APIRouter()
    router.include_router(create_auth_router(provider))
    router.include_router(create_house_router(provider, guard))
    router.include_router(create_capture_router(provider, guard))
    router.include_router(create_progress_router(provider, guard))
    router.include_router(create_confirm_router(provider, guard))
    router.include_router(create_archive_router(provider, guard))
    router.include_router(create_health_router(provider))
    return router


def create_app(services: RecordServices | None = None, config: ApiConfig | None = None) -> FastAPI:
    """단독 실행·시험용 FastAPI 앱을 생성함.

    인자: services·config를 주입하면 그대로 사용하고, 없으면 bootstrap으로 조립함(테스트는 가짜 주입).
    반환값: 경로·CORS·오류 처리기가 등록된 FastAPI 앱임. 서버 1개 조립은 루트 조립 지점이 create_router를 씀.
    """
    if config is None:
        from ..bootstrap import load_api_config  # 지연 import: 주입 시 환경변수를 읽지 않음

        config = load_api_config()
    logging.basicConfig(level=config.log_level)

    app = FastAPI(title="record-service", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_allowed_origins,  # CORS_ALLOWED_ORIGINS, 하드코딩 금지
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_error_handlers(app)
    cached_services = services

    def get_services() -> RecordServices:
        """주입된 서비스 묶음을 우선 반환하고, 없으면 최초 호출 시 한 번만 조립함."""
        nonlocal cached_services
        if cached_services is None:
            from ..bootstrap import create_services

            cached_services = create_services()
        return cached_services

    app.include_router(create_router(get_services), prefix=API_PREFIX)
    app.include_router(create_health_router(get_services))  # 단독 실행 기동 확인용 별칭(/health)
    return app
