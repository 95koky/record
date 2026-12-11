"""서비스 시험 공통 준비물."""

import datetime as dt
import uuid
from dataclasses import dataclass

import pytest

from app.application.link_service import LinkService
from app.application.member_auth_service import MemberAuthService
from app.application.models import (
    ConfirmedPhotoSnapshot,
    ConfirmedRecordSnapshot,
    ConfirmedSpaceSnapshot,
    RecordOwnerSnapshot,
    ServicePolicy,
)
from app.application.response_service import ResponseService
from app.application.services import DeliveryServices
from app.application.status_service import StatusService
from app.application.viewer_service import ViewerService
from app.domain.models import KST, ShotType, SpaceCode, SpaceStatus
from tests.fakes import NOW, FakeClock, FakeLoginUrls, FakeReader, FakeRepository, FakeStorage, FakeVerifier


@dataclass
class World:
    services: DeliveryServices
    reader: FakeReader
    repository: FakeRepository
    storage: FakeStorage
    clock: FakeClock
    record_id: str
    owner: str
    landlord: str
    other: str


def make_snapshot(record_id: str, owner: str) -> ConfirmedRecordSnapshot:
    photo = ConfirmedPhotoSnapshot(
        photoNo="P-1", shotType=ShotType.WIDE, receivedAt=NOW, thumbnailKey="rec/t1.jpg", originalKey="rec/o1.jpg"
    )
    return ConfirmedRecordSnapshot(
        recordId=record_id,
        ownerMemberId=owner,
        address="서울시 마포구 합정동 12-3",
        addressDetail="101동 502호",
        moveInDate=dt.date(2026, 12, 1),
        moveInConfirmedAt=dt.datetime(2026, 12, 2, 9, 0, tzinfo=KST),
        spaces=[ConfirmedSpaceSnapshot(spaceCode=SpaceCode.ROOM, status=SpaceStatus.NO_DEFECT, photos=[photo])],
    )


@pytest.fixture
def world() -> World:
    owner, landlord, other = (str(uuid.uuid4()) for _ in range(3))
    record_id = str(uuid.uuid4())
    reader, repository, storage, clock = FakeReader(), FakeRepository(), FakeStorage(), FakeClock()
    reader.confirmed[record_id] = make_snapshot(record_id, owner)
    reader.owners[record_id] = RecordOwnerSnapshot(recordId=record_id, ownerMemberId=owner, moveInConfirmed=True)
    policy = ServicePolicy(read_url_ttl_seconds=300, link_base_url="https://app.test", idempotency_retention_hours=24)
    services = DeliveryServices(
        auth=MemberAuthService(FakeVerifier()),
        link=LinkService(reader, repository, clock, policy),
        viewer=ViewerService(reader, repository, storage, clock, FakeLoginUrls(), policy),
        status=StatusService(reader, repository, storage, clock, policy),
        response=ResponseService(reader, repository, storage, clock, policy),
    )
    return World(services, reader, repository, storage, clock, record_id, owner, landlord, other)
