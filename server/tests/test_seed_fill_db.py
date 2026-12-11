"""시드(docs/develop/test-data.md)가 새 채움 기준에서 기대값과 같은지 확인함.

기준: 해당 없음은 사진 없이, 흠 없음은 사진 1장, 흠 있음은 전체+가까이 사진.

실제 PostgreSQL과 `python3 test-data/load.py` 적재가 필요함. 읽기만 함.
"""

import pytest
from conftest import RECORD_DRAFT
from fastapi.testclient import TestClient

from server import compose
from server.settings import ServerSettings

pytestmark = pytest.mark.db

RECORD_MOVING_OUT = "00000000-0000-4000-8000-000000000204"  # R-04, 입주 확정 + 퇴거 초안


@pytest.fixture
def server(db_env):
    return TestClient(compose.create_app(ServerSettings(cors_allowed_origins="https://localhost")))


def _space(board: dict, code: str) -> dict:
    return next(s for s in board["spaces"] if s["spaceCode"] == code)


def test_seed_draft_progress_follows_fill_rule(server, token_for):
    board = server.get(
        f"/api/records/{RECORD_DRAFT}/progress", headers={"Authorization": f"Bearer {token_for('tenant-draft')}"}
    ).json()
    assert board["requiredFilledCount"] == 3
    assert board["missingRequired"] == ["BATHROOM"]
    assert board["canConfirm"] is False
    assert _space(board, "ROOM")["filled"] is True  # 흠 있음 + 전체·가까이
    assert _space(board, "OTHER_ROOM")["filled"] is True  # 흠 있음 + 전체·가까이(시드에서 가까이 사진을 더함)
    assert _space(board, "KITCHEN")["filled"] is True  # 해당 없음
    assert _space(board, "BATHROOM")["filled"] is False  # 흠 있음인데 사진 없음


def test_seed_moveout_draft_room_is_filled_with_wide_and_close(server, token_for):
    board = server.get(
        f"/api/records/{RECORD_MOVING_OUT}/progress?phase=MOVE_OUT",
        headers={"Authorization": f"Bearer {token_for('tenant-moving-out')}"},
    ).json()
    assert _space(board, "ENTRANCE")["filled"] is True
    assert _space(board, "ROOM")["filled"] is True
    assert board["requiredFilledCount"] == 2
    assert board["missingRequired"] == ["KITCHEN", "BATHROOM"]
