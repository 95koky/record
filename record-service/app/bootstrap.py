"""기록 서비스 조립 지점. 설정 로딩 → 구현체 생성 → 서비스 조립을 이곳에서만 수행함."""

import logging
import os
from datetime import datetime
from typing import Any

import boto3
import httpx
from botocore.config import Config

from .application.access import PhotoViewBuilder
from .application.addition_service import AdditionService
from .application.archive_service import ArchiveService
from .application.auth_service import AuthService
from .application.capture_service import CaptureService
from .application.compare_service import CompareService
from .application.confirm_service import ConfirmService
from .application.health_service import HealthService
from .application.house_service import HouseService
from .application.models import ApiConfig, ServicePolicy
from .application.ports import ClockPort
from .application.progress_service import ProgressService
from .application.record_query_service import RecordQueryService
from .application.services import RecordServices
from .infrastructure.clocks import FixedClock, KstClock
from .infrastructure.database import create_engine_from_dsn
from .infrastructure.jwt_auth_token import JwtAuthToken
from .infrastructure.kakao_identity_gateway import KakaoIdentityGateway
from .infrastructure.messenger_alert_gateway import MessengerAlertGateway
from .infrastructure.object_photo_storage import ObjectPhotoStorage
from .infrastructure.pillow_image_inspector import PillowImageInspector
from .infrastructure.settings import Settings, load_api_settings, load_settings
from .infrastructure.sql_member_repository import SqlMemberRepository
from .infrastructure.sql_record_repository import SqlRecordRepository
from .infrastructure.uuid_id_generator import UuidIdGenerator
from .presentation.record_read_adapter import RecordReadPortAdapter

logger = logging.getLogger(__name__)

PRODUCTION_ENV = "production"


def load_api_config() -> ApiConfig:
    """API 진입점 설정(CORS·로그 레벨)을 읽어 application DTO로 변환함."""
    settings = load_api_settings()
    origins = [origin.strip() for origin in settings.cors_allowed_origins.split(",") if origin.strip()]
    return ApiConfig(cors_allowed_origins=origins, log_level=settings.log_level)


def build_clock(fixed_now: str | None, app_env: str) -> ClockPort:
    """서비스 시계를 고름. 빈 값이면 실제 시계, 값이 있으면 시험용 고정 시계(운영 환경에서는 시작 거절)."""
    if not fixed_now:
        return KstClock()
    if app_env == PRODUCTION_ENV:
        raise RuntimeError("운영 환경에서는 FIXED_NOW를 설정할 수 없음")
    return FixedClock(datetime.fromisoformat(fixed_now))


def _build_services(settings: Settings) -> tuple[RecordServices, SqlRecordRepository, UuidIdGenerator]:
    """설정으로 구현체를 만들고 서비스 묶음을 조립함."""
    clock = build_clock(settings.fixed_now, settings.app_env)
    ids = UuidIdGenerator()
    engine = create_engine_from_dsn(settings.db_dsn.get_secret_value())
    records = SqlRecordRepository(engine)
    members = SqlMemberRepository(engine)
    if not settings.aws_profile:
        os.environ.pop("AWS_PROFILE", None)  # 빈 값이면 botocore가 이름 없는 프로필을 찾다 실패하므로 치움
    s3: Any = boto3.Session(profile_name=settings.aws_profile).client(
        "s3",
        region_name=settings.aws_region,
        endpoint_url=settings.aws_endpoint_url_s3 or None,
        config=Config(
            connect_timeout=settings.s3_connect_timeout_seconds,
            read_timeout=settings.s3_read_timeout_seconds,
            retries={"max_attempts": 1},
            signature_version="s3v4",
        ),
    )
    storage = ObjectPhotoStorage(s3, settings.photo_bucket, settings.photo_key_prefix, settings.thumbnail_max_edge)
    webhook = settings.messenger_webhook_url.get_secret_value() if settings.messenger_webhook_url else None
    alerts = MessengerAlertGateway(httpx.Client(timeout=settings.messenger_timeout_seconds), webhook or None)
    identity = KakaoIdentityGateway(
        httpx.Client(timeout=settings.kakao_timeout_seconds),
        settings.kakao_client_id,
        settings.kakao_client_secret.get_secret_value(),
        settings.kakao_web_redirect_uri,
        settings.kakao_token_url,
        settings.kakao_user_url,
    )
    tokens = JwtAuthToken(settings.token_signing_key.get_secret_value(), settings.token_ttl_seconds, clock)
    policy = ServicePolicy(
        read_url_ttl_seconds=settings.read_url_ttl_seconds,
        late_upload_threshold_minutes=settings.late_upload_threshold_minutes,
        idempotency_retention_hours=settings.idempotency_retention_hours,
    )
    views = PhotoViewBuilder(storage, clock, policy)
    services = RecordServices(
        auth=AuthService(
            identity,
            members,
            records,
            tokens,
            clock,
            ids,
            alerts,
            settings.kakao_app_redirect_uri,
            settings.landlord_policy_version,
        ),
        house=HouseService(records, clock, ids),
        capture=CaptureService(records, storage, PillowImageInspector(), clock, ids, alerts),
        progress=ProgressService(records, views, clock),
        confirm=ConfirmService(records, storage, clock, ids, alerts),
        addition=AdditionService(records, clock, ids),
        archive=ArchiveService(records, views, clock),
        compare=CompareService(records, views),
        query=RecordQueryService(records),
        health=HealthService(records, storage, clock),
    )
    return services, records, ids


def create_services() -> RecordServices:
    """포트 구현체를 생성해 서비스 묶음을 조립함. 필수 환경변수가 없으면 ValidationError로 알림."""
    services, _records, _ids = _build_services(load_settings())
    return services


def create_record_read_adapter() -> RecordReadPortAdapter:
    """전달확인 서비스가 주입받는 기록 읽기 포트 어댑터를 조립함(HTTP 경로 없음, 같은 프로세스 함수 호출)."""
    services, _records, ids = _build_services(load_settings())
    return RecordReadPortAdapter(services.query, ids.new_trace_id)
