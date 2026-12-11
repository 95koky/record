"""기록 읽기 포트 시험: 확정 기록만, 늦게 올라감·촬영 시각 없이, 키는 FULL에서만."""

from app.presentation.record_read_adapter import RecordReadPortAdapter
from tests.conftest import World
from tests.fakes import SeqIds
from tests.helpers import confirm, create_record, fill_required, login, upload


def _adapter(world: World) -> RecordReadPortAdapter:
    return RecordReadPortAdapter(world.services.query, SeqIds().new_trace_id)


def test_unconfirmed_record_is_not_readable_but_owner_is(world: World):
    """초안은 404 RECORD_NOT_CONFIRMED, 주인 조회는 200이며 확정 여부만 알림. 없는 기록은 404."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    adapter = _adapter(world)
    draft = adapter.read_confirmed_record(record_id, "FULL")
    assert (draft["status"], draft["body"]["code"]) == (404, "RECORD_NOT_CONFIRMED")
    owner = adapter.read_record_owner(record_id)
    assert owner["status"] == 200
    assert owner["body"]["moveInConfirmed"] is False
    missing = adapter.read_record_owner("00000000-0000-4000-8000-0000000000ff")
    assert (missing["status"], missing["body"]["code"]) == (404, "RESOURCE_NOT_FOUND")


def test_confirmed_record_scope_and_hidden_fields(world: World):
    """SUMMARY는 사진 키가 없고 FULL은 키가 있음. 늦게 올라감·촬영 시각은 어느 쪽에도 없음. 추가 기록 포함."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    fill_required(world.client, token, record_id)
    confirm(world.client, token, record_id)
    adapter = _adapter(world)
    summary = adapter.read_confirmed_record(record_id, "SUMMARY")["body"]
    full = adapter.read_confirmed_record(record_id, "FULL")["body"]
    assert len(full["spaces"]) == 4
    photo = full["spaces"][0]["photos"][0]
    assert photo["thumbnailKey"] and photo["originalKey"]
    assert "thumbnailKey" not in summary["spaces"][0]["photos"][0]
    for forbidden in ("lateUpload", "capturedAt"):
        assert forbidden not in photo
    addition_photo = upload(world.client, token, record_id, "WINDOW", "ADDITION").json()["photoNo"]
    world.client.post(
        f"/api/records/{record_id}/additions",
        headers={"Authorization": f"Bearer {token}", "Idempotency-Key": "5b7e1d2c-3f4a-4b5c-9d6e-7f8a9b0c1d2e"},
        json={"photoNos": [addition_photo]},
    )
    with_addition = adapter.read_confirmed_record(record_id, "FULL")["body"]
    assert with_addition["additions"][0]["dayN"] == 2
    assert with_addition["additions"][0]["spaces"][0]["spaceCode"] == "WINDOW"
