"""촬영 구역 시험: 공간 상태, 사진 올리기 검사 순서, 상세 기록, 지우기."""

import hashlib
import uuid

from tests.conftest import World
from tests.helpers import auth, confirm, create_record, fill_required, login, upload


def _ready(world: World) -> tuple[str, str]:
    token = login(world.client)["accessToken"]
    return token, create_record(world.client, token)


def test_upload_saves_photo_and_duplicate_returns_first_result(world: World):
    """처음 올리면 201, 같은 사진 번호를 다시 올리면 200과 첫 결과(저장 1건)임."""
    token, record_id = _ready(world)
    photo_no = str(uuid.uuid4())
    first = upload(world.client, token, record_id, photo_no=photo_no)
    assert first.status_code == 201
    assert first.json()["hashMatch"] == "MATCH"
    assert first.json()["countedAsFilled"] is True
    again = upload(world.client, token, record_id, photo_no=photo_no)
    assert again.status_code == 200
    assert again.json()["duplicate"] is True
    assert again.json()["receivedAt"] == first.json()["receivedAt"]
    assert len(world.records.photos) == 1


def test_upload_hash_mismatch_is_saved_but_not_counted(world: World):
    """지문값이 다르면 201이지만 채움으로 세지 않고, 다시 올리면 시도 번호가 늘어남."""
    token, record_id = _ready(world)
    photo_no = str(uuid.uuid4())
    bad = upload(world.client, token, record_id, photo_no=photo_no, client_hash="0" * 64)
    assert bad.status_code == 201
    assert (bad.json()["hashMatch"], bad.json()["countedAsFilled"]) == ("MISMATCH", False)
    good = upload(world.client, token, record_id, photo_no=photo_no, content=b"same")
    assert good.json()["hashMatch"] == "MATCH"
    assert [p.attempt_no for p in world.records.photos] == [1, 2]


def test_upload_rejects_wrong_file_and_location_and_status(world: World):
    """사진 아님 415, 위치값 422, 해당 없음 불허 422."""
    token, record_id = _ready(world)
    assert upload(world.client, token, record_id, content=b"TXT...", content_type="text/plain").status_code == 415
    assert upload(world.client, token, record_id, content=b"TXT...").status_code == 415
    r = upload(world.client, token, record_id, content=b"GPS...")
    assert (r.status_code, r.json()["code"]) == (422, "PHOTO_HAS_LOCATION")
    r = upload(world.client, token, record_id, space="ROOM", status="NOT_APPLICABLE")
    assert (r.status_code, r.json()["code"]) == (422, "SPACE_STATUS_NOT_ALLOWED")
    assert world.records.photos == []


def test_upload_limit_is_five_per_space(world: World):
    """같은 공간 6번째 사진은 409임."""
    token, record_id = _ready(world)
    for _ in range(5):
        assert upload(world.client, token, record_id).status_code == 201
    r = upload(world.client, token, record_id)
    assert (r.status_code, r.json()["code"]) == (409, "SPACE_PHOTO_LIMIT_EXCEEDED")


def test_upload_validation_ownership_and_unauthenticated(world: World):
    """captured_at 시간대 없음 400, 해시 모양 오류 400, 남의 기록 403, 없는 기록 404, 로그인 없음 401."""
    token, record_id = _ready(world)
    other = login(world.client, "u2")["accessToken"]
    r = upload(world.client, token, record_id, extra={"capturedAt": "2026-12-10T09:00:00"})
    assert r.status_code == 400
    assert r.json()["fieldErrors"][0]["field"] == "capturedAt"
    r = upload(world.client, token, record_id, client_hash="xyz")
    assert r.status_code == 400
    assert upload(world.client, other, record_id).status_code == 403
    missing = upload(world.client, token, str(uuid.uuid4()))
    assert (missing.status_code, missing.json()["code"]) == (404, "RESOURCE_NOT_FOUND")
    r = world.client.post(f"/api/records/{record_id}/photos", data={}, files={"file": ("a.jpg", b"x", "image/jpeg")})
    assert r.status_code == 401
    ok = upload(world.client, token, record_id, extra={"capturedAt": "2026-12-10T09:00:00+09:00"})
    assert ok.status_code == 201


def test_upload_storage_failure_returns_503_and_alerts(world: World):
    """저장소 실패는 503과 실패 알림이고 DB에는 남지 않음."""
    token, record_id = _ready(world)
    world.storage.fail = True
    r = upload(world.client, token, record_id)
    assert (r.status_code, r.json()["code"]) == (503, "PHOTO_STORE_FAILED")
    assert world.records.photos == []
    assert world.alerts.sent[0][0] == "PHOTO_STORE_FAILED"


def test_space_status_flow(world: World):
    """부엌은 해당 없음으로 채울 수 있고 필수 공간은 안 됨. 없는 기록은 404, 남의 기록은 403임."""
    token, record_id = _ready(world)
    url = f"/api/records/{record_id}/spaces/KITCHEN/status"
    r = world.client.put(url, headers=auth(token), json={"phase": "MOVE_IN", "status": "NOT_APPLICABLE"})
    assert r.status_code == 200
    assert r.json()["filled"] is True
    r = world.client.put(
        f"/api/records/{record_id}/spaces/ROOM/status",
        headers=auth(token),
        json={"phase": "MOVE_IN", "status": "NOT_APPLICABLE"},
    )
    assert (r.status_code, r.json()["code"]) == (422, "SPACE_STATUS_NOT_ALLOWED")
    r = world.client.put(
        f"/api/records/{uuid.uuid4()}/spaces/KITCHEN/status",
        headers=auth(token),
        json={"phase": "MOVE_IN", "status": "NO_DEFECT"},
    )
    assert (r.status_code, r.json()["code"]) == (404, "RESOURCE_NOT_FOUND")
    other = login(world.client, "u2")["accessToken"]
    r = world.client.put(
        f"/api/records/{record_id}/spaces/KITCHEN/status",
        headers=auth(other),
        json={"phase": "MOVE_IN", "status": "NO_DEFECT"},
    )
    assert (r.status_code, r.json()["code"]) == (403, "FORBIDDEN_NOT_OWNER")
    r = world.client.put(
        f"/api/records/{record_id}/spaces/NOWHERE/status",
        headers=auth(token),
        json={"phase": "MOVE_IN", "status": "NO_DEFECT"},
    )
    assert r.status_code == 400


def test_defect_space_needs_wide_and_close_photos_to_be_filled(world: World):
    """BE-INT-03: 흠 있음은 전체 사진만으로 채움이 아니고 가까이 사진이 더해져야 채움임. 확정도 같은 기준으로 막음."""
    token, record_id = _ready(world)
    board_url = f"/api/records/{record_id}/progress"

    def room_filled() -> bool:
        board = world.client.get(board_url, headers=auth(token)).json()
        return next(s for s in board["spaces"] if s["spaceCode"] == "ROOM")["filled"]

    wide = upload(world.client, token, record_id, "ROOM", status="DEFECT", shot="WIDE")
    assert wide.status_code == 201, wide.text
    assert room_filled() is False
    assert world.client.get(board_url, headers=auth(token)).json()["requiredFilledCount"] == 0
    for space in ("ENTRANCE", "KITCHEN", "BATHROOM"):
        assert upload(world.client, token, record_id, space).status_code == 201
    board = world.client.get(board_url, headers=auth(token)).json()
    assert (board["requiredFilledCount"], board["missingRequired"], board["canConfirm"]) == (3, ["ROOM"], False)
    check = world.client.get(f"/api/records/{record_id}/final-check", headers=auth(token)).json()
    assert (check["requiredFilledCount"], check["canConfirm"]) == (3, False)
    refused = confirm(world.client, token, record_id)
    assert (refused.status_code, refused.json()["code"]) == (422, "CONFIRM_REQUIREMENTS_UNMET")
    status = world.client.put(
        f"/api/records/{record_id}/spaces/ROOM/status",
        headers=auth(token),
        json={"phase": "MOVE_IN", "status": "DEFECT"},
    )
    assert status.json()["filled"] is False
    close = upload(world.client, token, record_id, "ROOM", status="DEFECT", shot="CLOSE")
    assert close.status_code == 201, close.text
    assert room_filled() is True
    board = world.client.get(board_url, headers=auth(token)).json()
    assert (board["requiredFilledCount"], board["canConfirm"]) == (4, True)
    status = world.client.put(
        f"/api/records/{record_id}/spaces/ROOM/status",
        headers=auth(token),
        json={"phase": "MOVE_IN", "status": "DEFECT"},
    )
    assert status.json()["filled"] is True
    assert confirm(world.client, token, record_id).status_code == 200


def test_no_defect_space_is_filled_by_any_single_photo(world: World):
    """BE-INT-03: 흠 없음은 가까이 사진 하나만으로도 채움이고, 지운 뒤에는 다시 비어 있음."""
    token, record_id = _ready(world)
    shot = upload(world.client, token, record_id, "ENTRANCE", status="NO_DEFECT", shot="CLOSE").json()["photoNo"]
    board = world.client.get(f"/api/records/{record_id}/progress", headers=auth(token)).json()
    assert board["requiredFilledCount"] == 1
    assert world.client.delete(f"/api/photos/{shot}", headers=auth(token)).status_code == 204
    board = world.client.get(f"/api/records/{record_id}/progress", headers=auth(token)).json()
    assert board["requiredFilledCount"] == 0


def test_read_url_failure_keeps_contract_503_and_spares_records_without_photos(world: World):
    """BE-INT-02(현상 유지): thumbnail.url이 yaml required라 서명이 안 되면 사진이 든 응답은 503, 없으면 열림."""
    token, record_id = _ready(world)
    world.storage.sign_fail = True
    board_url = f"/api/records/{record_id}/progress"
    assert world.client.get(board_url, headers=auth(token)).status_code == 200
    assert world.client.get("/api/me/records", headers=auth(token)).status_code == 200
    world.storage.sign_fail = False
    assert upload(world.client, token, record_id, "ROOM").status_code == 201
    world.storage.sign_fail = True
    for url in (board_url, "/api/me/records"):
        r = world.client.get(url, headers=auth(token))
        assert (r.status_code, r.json()["code"]) == (503, "PHOTO_STORE_FAILED"), url


def test_detail_and_delete_draft_photo(world: World):
    """상세 기록 저장·지우기는 진행판 숫자를 바꾸고, 남의 사진은 403, 없는 사진은 404임."""
    token, record_id = _ready(world)
    other = login(world.client, "u2")["accessToken"]
    photo_no = upload(world.client, token, record_id).json()["photoNo"]
    d = world.client.put(
        f"/api/photos/{photo_no}/detail", headers=auth(token), json={"label": "SCRATCH", "text": "문 아래쪽"}
    )
    assert d.status_code == 200
    assert d.json()["label"] == "SCRATCH"
    assert world.client.put(f"/api/photos/{photo_no}/detail", headers=auth(other), json={}).status_code == 403
    assert world.client.put(f"/api/photos/{uuid.uuid4()}/detail", headers=auth(token), json={}).status_code == 404
    too_long = world.client.put(f"/api/photos/{photo_no}/detail", headers=auth(token), json={"text": "가" * 101})
    assert too_long.status_code == 400
    board = world.client.get(f"/api/records/{record_id}/progress", headers=auth(token)).json()
    assert board["requiredFilledCount"] == 1
    assert world.client.delete(f"/api/photos/{photo_no}", headers=auth(other)).status_code == 403
    assert world.client.delete(f"/api/photos/{photo_no}", headers=auth(token)).status_code == 204
    board = world.client.get(f"/api/records/{record_id}/progress", headers=auth(token)).json()
    assert board["requiredFilledCount"] == 0


def test_progress_board_and_final_check(world: World):
    """진행판은 필수 4곳 채움 수·부족 공간을 알리고, 최종확인은 마감 시각을 계산함."""
    token, record_id = _ready(world)
    board = world.client.get(f"/api/records/{record_id}/progress", headers=auth(token)).json()
    assert board["requiredTotal"] == 4
    assert board["missingRequired"] == ["ENTRANCE", "ROOM", "KITCHEN", "BATHROOM"]
    assert board["canConfirm"] is False
    assert board["moveInDayN"] == 2
    assert len(board["spaces"]) == 9
    fill_required(world.client, token, record_id)
    board = world.client.get(f"/api/records/{record_id}/progress", headers=auth(token)).json()
    assert board["canConfirm"] is True
    thumb = board["spaces"][0]["photos"][0]["thumbnail"]["url"]
    assert thumb.startswith("https://store.test/")
    check = world.client.get(f"/api/records/{record_id}/final-check", headers=auth(token)).json()
    assert check["photoCount"] == 4
    assert check["additionDeadline"] == "2026-12-17T00:00:00+09:00"
    assert check["canConfirm"] is True
    bad = world.client.get(f"/api/records/{record_id}/progress?phase=ADDITION", headers=auth(token))
    assert bad.status_code == 400
    assert hashlib.sha256(b"a").hexdigest()
