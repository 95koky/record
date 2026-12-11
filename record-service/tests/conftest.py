"""서비스 조립 공통 준비. 가짜 포트로 서비스 묶음과 앱 클라이언트를 만듦."""

from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient

from app.application.access import PhotoViewBuilder
from app.application.addition_service import AdditionService
from app.application.archive_service import ArchiveService
from app.application.auth_service import AuthService
from app.application.capture_service import CaptureService
from app.application.compare_service import CompareService
from app.application.confirm_service import ConfirmService
from app.application.health_service import HealthService
from app.application.house_service import HouseService
from app.application.models import ApiConfig, ServicePolicy
from app.application.progress_service import ProgressService
from app.application.record_query_service import RecordQueryService
from app.application.services import RecordServices
from app.presentation.api import create_app
from tests.fakes import (
    FakeAlerts,
    FakeIdentity,
    FakeInspector,
    FakeStorage,
    MemoryMembers,
    MemoryRecords,
    MutableClock,
    SeqIds,
    StaticTokens,
)

APP_REDIRECT = "bangjeung://auth"


@dataclass
class World:
    """시험 한 건이 쓰는 가짜 세계."""

    services: RecordServices
    records: MemoryRecords
    members: MemoryMembers
    storage: FakeStorage
    alerts: FakeAlerts
    clock: MutableClock
    client: TestClient


@pytest.fixture
def world() -> World:
    """가짜 포트로 조립한 서비스와 테스트 클라이언트."""
    records, members, storage, alerts = MemoryRecords(), MemoryMembers(), FakeStorage(), FakeAlerts()
    clock, ids, tokens = MutableClock(), SeqIds(), StaticTokens()
    policy = ServicePolicy(read_url_ttl_seconds=600, late_upload_threshold_minutes=10, idempotency_retention_hours=24)
    views = PhotoViewBuilder(storage, clock, policy)
    services = RecordServices(
        auth=AuthService(FakeIdentity(), members, records, tokens, clock, ids, alerts, APP_REDIRECT, "landlord-v1"),
        house=HouseService(records, clock, ids),
        capture=CaptureService(records, storage, FakeInspector(), clock, ids, alerts),
        progress=ProgressService(records, views, clock),
        confirm=ConfirmService(records, storage, clock, ids, alerts),
        addition=AdditionService(records, clock, ids),
        archive=ArchiveService(records, views, clock),
        compare=CompareService(records, views),
        query=RecordQueryService(records),
        health=HealthService(records, storage, clock),
    )
    client = TestClient(create_app(services, ApiConfig()), raise_server_exceptions=False)
    return World(services, records, members, storage, alerts, clock, client)
