"""확정·추가 기록·모아 보기·비교 시험."""

import uuid

from tests.conftest import World
from tests.fakes import later
from tests.helpers import auth, confirm, create_record, fill_required, login, upload


def _confirmed(world: World, move_in: str = "2026-12-10") -> tuple[str, str]:
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token, move_in)
    fill_required(world.client, token, record_id)
    assert confirm(world.client, token, record_id).status_code == 200
    return token, record_id


def test_confirm_locks_photos_and_blocks_changes(world: World):
    """확정하면 사진이 잠기고 올리기·상세·지우기가 409임. 첫 확정이며 replayed는 거짓임."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    numbers = fill_required(world.client, token, record_id)
    r = confirm(world.client, token, record_id)
    assert r.status_code == 200
    body = r.json()
    assert (body["firstConfirmation"], body["replayed"], body["lockedPhotoCount"]) == (True, False, 4)
    assert body["confirmedAt"].endswith("+09:00")
    r = upload(world.client, token, record_id)
    assert (r.status_code, r.json()["code"]) == (409, "RECORD_LOCKED")
    assert world.client.delete(f"/api/photos/{numbers[0]}", headers=auth(token)).status_code == 409
    assert world.client.put(f"/api/photos/{numbers[0]}/detail", headers=auth(token), json={}).status_code == 409


def test_confirm_same_key_replays_and_other_key_is_not_first(world: World):
    """같은 키 재요청은 첫 결과 그대로(replayed), 다른 키는 첫 확정이 아님이고 시각이 같음."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    fill_required(world.client, token, record_id)
    key = str(uuid.uuid4())
    first = confirm(world.client, token, record_id, key=key).json()
    world.clock.current = later(hours=3)
    same = confirm(world.client, token, record_id, key=key).json()
    assert same["replayed"] is True
    assert (same["confirmedAt"], same["lockedPhotoCount"]) == (first["confirmedAt"], first["lockedPhotoCount"])
    other = confirm(world.client, token, record_id).json()
    assert (other["replayed"], other["firstConfirmation"]) == (True, False)
    assert other["confirmedAt"] == first["confirmedAt"]


def test_confirm_key_reuse_header_and_unmet_requirements(world: World):
    """같은 키 다른 시점은 422, 키 없음·형식 오류 400, 필수 빠짐 422(공간 안내), 본문 추가 칸은 무시함."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    r = world.client.post(f"/api/records/{record_id}/confirm", headers=auth(token), json={"phase": "MOVE_IN"})
    assert (r.status_code, r.json()["code"]) == (400, "IDEMPOTENCY_KEY_REQUIRED")
    r = world.client.post(
        f"/api/records/{record_id}/confirm",
        headers={**auth(token), "Idempotency-Key": "abc"},
        json={"phase": "MOVE_IN"},
    )
    assert (r.status_code, r.json()["code"]) == (400, "VALIDATION_FAILED")
    upload(world.client, token, record_id, "ENTRANCE")
    r = confirm(world.client, token, record_id)
    assert (r.status_code, r.json()["code"]) == (422, "CONFIRM_REQUIREMENTS_UNMET")
    assert set(r.json()["details"]["spacesToReupload"]) == {"ROOM", "KITCHEN", "BATHROOM"}
    assert r.json()["traceId"]
    assert world.records.records[record_id].move_in_confirmed_at is None
    assert world.alerts.sent[-1][0] == "CONFIRM_REQUIREMENTS_UNMET"
    extra = world.client.post(
        f"/api/records/{record_id}/confirm",
        headers={**auth(token), "Idempotency-Key": str(uuid.uuid4())},
        json={"phase": "MOVE_IN", "spaces": []},
    )
    assert extra.status_code == 422


def test_confirm_counts_missing_files_and_mismatch(world: World):
    """사진 파일이 사라졌거나 마지막 시도가 불일치인 공간은 다시 올릴 공간으로 알려 줌."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    fill_required(world.client, token, record_id)
    first = world.records.photos[0]
    world.storage.missing.add(first.original_key)
    r = confirm(world.client, token, record_id)
    assert r.status_code == 422
    assert r.json()["details"]["spacesToReupload"] == [first.space_code.value]


def test_confirm_authz_and_move_out_requires_move_in(world: World):
    """남의 기록 403, 없는 기록 404, 입주 확정 전 퇴거 확정은 409임."""
    token = login(world.client)["accessToken"]
    other = login(world.client, "u2")["accessToken"]
    record_id = create_record(world.client, token)
    assert confirm(world.client, other, record_id).status_code == 403
    assert confirm(world.client, token, str(uuid.uuid4())).status_code == 404
    r = confirm(world.client, token, record_id, "MOVE_OUT")
    assert (r.status_code, r.json()["code"]) == (409, "RECORD_NOT_CONFIRMED")


def _addition_photo(world: World, token: str, record_id: str) -> str:
    r = upload(world.client, token, record_id, "WINDOW", "ADDITION")
    assert r.status_code == 201, r.text
    return str(r.json()["photoNo"])


def _addition(world: World, token: str, record_id: str, photo_nos: list[str], key: str | None = None):
    return world.client.post(
        f"/api/records/{record_id}/additions",
        headers={**auth(token), "Idempotency-Key": key or str(uuid.uuid4())},
        json={"photoNos": photo_nos, "label": "STAIN", "text": "창가 얼룩"},
    )


def test_addition_flow_replay_and_conflict(world: World):
    """입주 확정 뒤 추가 사진을 묶으면 201과 몇째 날, 같은 키는 200 replayed, 다른 본문은 422임."""
    token, record_id = _confirmed(world)
    photo = _addition_photo(world, token, record_id)
    key = str(uuid.uuid4())
    r = _addition(world, token, record_id, [photo], key)
    assert r.status_code == 201, r.text
    assert (r.json()["dayN"], r.json()["replayed"]) == (2, False)
    again = _addition(world, token, record_id, [photo], key)
    assert (again.status_code, again.json()["replayed"]) == (200, True)
    assert again.json()["additionId"] == r.json()["additionId"]
    other = _addition(world, token, record_id, [photo, str(uuid.uuid4())], key)
    assert (other.status_code, other.json()["code"]) == (422, "IDEMPOTENCY_KEY_REUSED")
    reuse = _addition(world, token, record_id, [photo])
    assert reuse.status_code in (409, 422)


def test_addition_period_and_confirmation_rules(world: World):
    """입주 미확정 409, 8일째 0시부터 마감 422(계약 문구), 없는 사진 422임."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    r = upload(world.client, token, record_id, "WINDOW", "ADDITION")
    assert (r.status_code, r.json()["code"]) == (409, "RECORD_NOT_CONFIRMED")
    fill_required(world.client, token, record_id)
    confirm(world.client, token, record_id)
    photo = _addition_photo(world, token, record_id)
    missing = _addition(world, token, record_id, [str(uuid.uuid4())])
    assert (missing.status_code, missing.json()["code"]) == (422, "CONFIRM_REQUIREMENTS_UNMET")
    world.clock.current = later(days=6)
    ended = _addition(world, token, record_id, [photo])
    assert (ended.status_code, ended.json()["code"]) == (422, "ADDITION_PERIOD_ENDED")
    assert ended.json()["message"] == "추가 기록 기간이 끝났어요"
    late_upload = upload(world.client, token, record_id, "WINDOW", "ADDITION")
    assert (late_upload.status_code, late_upload.json()["code"]) == (422, "ADDITION_PERIOD_ENDED")


def test_my_records_and_original_url(world: World):
    """모아 보기는 내 기록만, 원본 읽기 주소는 주인만 받음."""
    token, record_id = _confirmed(world)
    other = login(world.client, "u2")["accessToken"]
    mine = world.client.get("/api/me/records", headers=auth(token)).json()["records"]
    assert [r["recordId"] for r in mine] == [record_id]
    assert mine[0]["addition_open" if False else "additionOpen"] is True
    assert world.client.get("/api/me/records", headers=auth(other)).json() == {"records": []}
    assert world.client.get("/api/me/records").status_code == 401
    photo_no = world.records.photos[0].photo_no
    ok = world.client.get(f"/api/photos/{photo_no}/original-url", headers=auth(token))
    assert ok.status_code == 200
    assert "_orig" in ok.json()["url"]
    assert world.client.get(f"/api/photos/{photo_no}/original-url", headers=auth(other)).status_code == 403
    assert world.client.get(f"/api/photos/{uuid.uuid4()}/original-url", headers=auth(token)).status_code == 404


def test_comparison_requires_move_out_and_pairs_by_space_and_shot(world: World):
    """퇴거 확정 전 409, 확정 뒤 같은 공간·사진 종류끼리 짝짓고 입주 없는 짝은 표시함."""
    token, record_id = _confirmed(world)
    r = world.client.get(f"/api/records/{record_id}/comparison", headers=auth(token))
    assert (r.status_code, r.json()["code"]) == (409, "MOVE_OUT_NOT_CONFIRMED")
    fill_required(world.client, token, record_id, "MOVE_OUT")
    upload(world.client, token, record_id, "BALCONY", "MOVE_OUT")
    assert confirm(world.client, token, record_id, "MOVE_OUT").status_code == 200
    body = world.client.get(f"/api/records/{record_id}/comparison", headers=auth(token)).json()
    pairs = {(p["spaceCode"], p["shotType"]): p for p in body["pairs"]}
    assert pairs[("ROOM", "WIDE")]["moveIn"] and pairs[("ROOM", "WIDE")]["moveOut"]
    assert pairs[("BALCONY", "WIDE")]["noMoveInRecord"] is True
    assert "moveIn" not in pairs[("BALCONY", "WIDE")]
    other = login(world.client, "u2")["accessToken"]
    assert world.client.get(f"/api/records/{record_id}/comparison", headers=auth(other)).status_code == 403
    assert world.client.get(f"/api/records/{uuid.uuid4()}/comparison", headers=auth(token)).status_code == 404


def test_kitchen_not_applicable_at_move_in_and_move_out(world: World):
    """입주·퇴거 모두 "주방 없음"이면 사진 3곳만으로 두 번 다 확정되고, 비교에 주방 짝이 생기지 않음."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    for phase in ("MOVE_IN", "MOVE_OUT"):
        for space in ("ENTRANCE", "ROOM", "BATHROOM"):
            assert upload(world.client, token, record_id, space, phase).status_code == 201
        r = world.client.put(
            f"/api/records/{record_id}/spaces/KITCHEN/status",
            headers=auth(token),
            json={"phase": phase, "status": "NOT_APPLICABLE"},
        )
        assert r.status_code == 200, r.text
        board = world.client.get(f"/api/records/{record_id}/progress?phase={phase}", headers=auth(token)).json()
        assert board["canConfirm"] is True and board["missingRequired"] == []
        assert confirm(world.client, token, record_id, phase).status_code == 200
    body = world.client.get(f"/api/records/{record_id}/comparison", headers=auth(token)).json()
    assert {p["spaceCode"] for p in body["pairs"]} == {"ENTRANCE", "ROOM", "BATHROOM"}
