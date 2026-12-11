"""전달확인 서비스 조립 지점. 설정 로딩 → 구현체 생성 → 서비스 조립을 이곳에서만 수행함."""

import os
from collections.abc import Callable
from typing import Any

import boto3
from botocore.config import Config

from .application.link_service import LinkService
from .application.member_auth_service import MemberAuthService
from .application.models import ApiConfig, ServicePolicy
from .application.ports import ClockPort
from .application.response_service import ResponseService
from .application.services import DeliveryServices
from .application.status_service import StatusService
from .application.viewer_service import ViewerService
from .infrastructure.clocks import FixedClock, KstClock
from .infrastructure.database import create_database_engine
from .infrastructure.in_process_record_reader import InProcessRecordReader
from .infrastructure.jwt_access_token_verifier import JwtAccessTokenVerifier
from .infrastructure.kakao_login_url_builder import KakaoLoginUrlBuilder
from .infrastructure.object_photo_storage import ObjectPhotoStorage
from .infrastructure.settings import Settings, load_api_settings, load_settings
from .infrastructure.sql_delivery_repository import SqlDeliveryRepository

ReadCall = Callable[..., dict[str, Any]]


def load_api_config() -> ApiConfig:
    """API 진입점 설정(CORS·로그 레벨)을 읽어 application DTO로 변환함."""
    settings = load_api_settings()
    origins = [origin.strip() for origin in settings.cors_allowed_origins.split(",") if origin.strip()]
    return ApiConfig(cors_allowed_origins=origins, log_level=settings.log_level)


def _create_clock(settings: Settings) -> ClockPort:
    """FIXED_NOW가 있으면 고정 시계(시험 전용), 없으면 한국 시간 시계를 만듦."""
    return FixedClock.from_iso(settings.fixed_now) if settings.fixed_now else KstClock()


def _create_s3_client(settings: Settings) -> Any:
    """S3 클라이언트를 만듦. 리전·주소·프로필·시간 제한을 설정에서 명시적으로 넘김(C-11)."""
    for name in ("AWS_PROFILE", "AWS_ENDPOINT_URL_S3"):
        if not os.environ.get(name, "x").strip():
            del os.environ[name]  # 실행 프로파일이 빈 값으로 채운 변수를 boto3가 값으로 읽지 않게 함
    session = boto3.Session(profile_name=settings.aws_profile, region_name=settings.aws_region)
    config = Config(
        connect_timeout=settings.s3_connect_timeout_seconds,
        read_timeout=settings.s3_read_timeout_seconds,
        retries={"max_attempts": 2},
        signature_version="s3v4",
    )
    return session.client("s3", endpoint_url=settings.aws_endpoint_url_s3, config=config)


def create_services(
    read_confirmed_call: ReadCall | None = None, read_owner_call: ReadCall | None = None
) -> DeliveryServices:
    """설정을 읽어 포트 구현체를 생성하고 서비스 묶음을 조립함.

    인자: 기록 서비스의 읽기 함수 2개. 루트 조립 지점이 넘기며, 없으면 단독 실행이라 기록을 읽는 창구는 503으로 답함.
    예외: 필수 환경변수가 없으면 ValidationError를 발생시킴(누락 환경변수 이름이 메시지에 포함됨).
    """
    settings = load_settings()
    policy = ServicePolicy(
        read_url_ttl_seconds=settings.read_url_ttl_seconds,
        link_base_url=settings.link_base_url,
        idempotency_retention_hours=settings.idempotency_retention_hours,
    )
    clock = _create_clock(settings)
    reader = InProcessRecordReader(read_confirmed_call, read_owner_call)
    repository = SqlDeliveryRepository(create_database_engine(settings))
    storage = ObjectPhotoStorage(_create_s3_client(settings), settings.photo_bucket)
    login_urls = KakaoLoginUrlBuilder(
        settings.kakao_authorize_url, settings.kakao_client_id, settings.kakao_web_redirect_uri
    )
    verifier = JwtAccessTokenVerifier(settings.token_signing_key.get_secret_value())
    return DeliveryServices(
        auth=MemberAuthService(verifier),
        link=LinkService(reader, repository, clock, policy),
        viewer=ViewerService(reader, repository, storage, clock, login_urls, policy),
        status=StatusService(reader, repository, storage, clock, policy),
        response=ResponseService(reader, repository, storage, clock, policy),
    )
