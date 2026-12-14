"""도메인 규칙 시험(순수 규칙, 외부 의존 없음)."""

from datetime import date, datetime

from app.domain import auth_rules, capture_rules, house_rules, progress_rules
from app.domain.models import KST, HashMatch, NextScreen, Photo, RecordPhase, ShotType, SpaceCode, SpaceStatus


def _photo(
    space: SpaceCode = SpaceCode.ROOM,
    match: HashMatch = HashMatch.MATCH,
    deleted: bool = False,
    n: int = 1,
    attempt: int = 1,
) -> Photo:
    t = datetime(2026, 12, 10, 9, 0, tzinfo=KST)
    return Photo(
        f"p{n}",
        attempt,
        "r",
        RecordPhase.MOVE_IN,
        space,
        SpaceStatus.NO_DEFECT,
        ShotType.WIDE,
        "o",
        "t",
        t,
        None,
        "h",
        "h",
        match,
        deleted=deleted,
    )


def test_alert_dates_clamp_to_month_end():
    """퇴거 한 달 전은 말일로 맞춤."""
    assert house_rules.move_out_alert_dates(date(2028, 3, 31))[0] == date(2028, 2, 29)
    assert house_rules.move_out_alert_dates(date(2027, 3, 31))[0] == date(2027, 2, 28)
    assert house_rules.move_out_alert_dates(None) == []


def test_move_in_lower_bound_is_two_years_back_with_boundary_allowed():
    """입주일은 오늘의 2년 전 같은 날부터 받음(경계일 포함). 2월 29일이면 2월 28일로 맞춤."""
    assert house_rules.earliest_move_in_date(date(2026, 12, 11)) == date(2024, 12, 11)
    assert house_rules.earliest_move_in_date(date(2028, 2, 29)) == date(2026, 2, 28)
    assert not house_rules.is_too_old_move_in(date(2024, 12, 11), date(2026, 12, 11))
    assert house_rules.is_too_old_move_in(date(2024, 12, 10), date(2026, 12, 11))
    assert house_rules.is_too_old_move_in(date(1900, 1, 1), date(2026, 12, 11))


def test_status_allowed_rules():
    """필수 공간은 해당 없음 불가, 부엌은 가능(주방 없음)."""
    assert not capture_rules.status_allowed(SpaceCode.ROOM, SpaceStatus.NOT_APPLICABLE)
    assert capture_rules.status_allowed(SpaceCode.KITCHEN, SpaceStatus.NOT_APPLICABLE)
    assert capture_rules.status_allowed(SpaceCode.BALCONY, SpaceStatus.NOT_APPLICABLE)


def test_counted_and_latest_attempt():
    """지운 사진·불일치는 세지 않고, 같은 번호는 마지막 시도만 봄."""
    assert capture_rules.is_counted(_photo())
    assert not capture_rules.is_counted(_photo(deleted=True))
    assert not capture_rules.is_counted(_photo(match=HashMatch.MISMATCH))
    attempts = [_photo(match=HashMatch.MISMATCH, attempt=1), _photo(attempt=2)]
    assert [p.attempt_no for p in capture_rules.latest_attempts(attempts)] == [2]


def test_is_filled_follows_prototype_rule():
    """BE-INT-03: 해당 없음은 사진 없이 채움, 흠 없음은 사진 1장 이상, 흠 있음은 전체+가까이 둘 다 있어야 채움."""
    wide, close = _photo(), _photo()
    close = Photo(**{**close.__dict__, "shot_type": ShotType.CLOSE})
    assert capture_rules.is_filled(SpaceStatus.NOT_APPLICABLE, [])
    assert not capture_rules.is_filled(SpaceStatus.NO_DEFECT, [])
    assert capture_rules.is_filled(SpaceStatus.NO_DEFECT, [wide])
    assert capture_rules.is_filled(SpaceStatus.NO_DEFECT, [close])
    assert not capture_rules.is_filled(SpaceStatus.DEFECT, [])
    assert not capture_rules.is_filled(SpaceStatus.DEFECT, [wide])
    assert not capture_rules.is_filled(SpaceStatus.DEFECT, [close])
    assert not capture_rules.is_filled(SpaceStatus.DEFECT, [wide, wide])
    assert capture_rules.is_filled(SpaceStatus.DEFECT, [wide, close])
    assert not capture_rules.is_filled(None, [wide, close])  # 상태를 정하지 않으면 사진이 있어도 채우지 않은 것


def test_hash_match_is_case_insensitive():
    """지문값 대조는 대소문자를 가리지 않음."""
    digest = capture_rules.sha256_hex(b"abc")
    assert capture_rules.decide_hash_match(digest.upper(), digest) is HashMatch.MATCH
    assert capture_rules.decide_hash_match("0" * 64, digest) is HashMatch.MISMATCH


def test_addition_window_boundaries():
    """덧붙이기는 입주일+7일 0시(한국 시간) 직전까지, 몇째 날은 입주일이 1일째임."""
    move_in = date(2026, 12, 10)
    assert progress_rules.addition_deadline(move_in) == datetime(2026, 12, 17, 0, 0, tzinfo=KST)
    assert progress_rules.is_addition_open(move_in, datetime(2026, 12, 16, 23, 59, tzinfo=KST))
    assert not progress_rules.is_addition_open(move_in, datetime(2026, 12, 17, 0, 0, tzinfo=KST))
    assert progress_rules.move_in_day_n(move_in, date(2026, 12, 10)) == 1
    assert progress_rules.move_in_day_n(move_in, date(2026, 12, 16)) == 7


def test_consent_and_next_screen_and_state_parsing():
    """동의 검사 순서, 다음 화면, 임대인 state 모양 검사."""
    assert auth_rules.check_consent(False, False) is auth_rules.ConsentIssue.UNDER_AGE
    assert auth_rules.check_consent(False, True) is auth_rules.ConsentIssue.NO_CONSENT
    assert auth_rules.check_consent(True, True) is auth_rules.ConsentIssue.OK
    assert auth_rules.decide_next_screen(True, False) is NextScreen.PROGRESS_BOARD
    assert auth_rules.decide_next_screen(False, True) is NextScreen.RECORD_LIST
    assert auth_rules.decide_next_screen(False, False) is NextScreen.HOUSE_INFO
    token, nonce = "a" * 32, "b" * 16
    assert auth_rules.parse_landlord_state(f"{token}.{nonce}") == auth_rules.LandlordState(token, nonce)
    assert auth_rules.parse_landlord_state("https://evil.example") is None
    assert auth_rules.parse_landlord_state(f"{'a' * 31}.{nonce}") is None
    assert auth_rules.landlord_redirect_path(token, True) == f"/l/{token}?login=ok"
    assert auth_rules.landlord_redirect_path(token, False) == f"/l/{token}?login=fail"


def _state(code: SpaceCode, status: SpaceStatus, shots: list[ShotType]):
    from app.domain.models import SpaceState

    photos = tuple(
        Photo(
            f"{code.value}{i}",
            1,
            "r",
            RecordPhase.MOVE_IN,
            code,
            status,
            shot,
            "o",
            "t",
            datetime(2026, 12, 10, 9, 0, tzinfo=KST),
            None,
            "h",
            "h",
            HashMatch.MATCH,
        )
        for i, shot in enumerate(shots)
    )
    return SpaceState(code, True, status, bool(photos), photos)


def test_흠_건수는_흠_있음_공간의_가까이_사진_수():
    states = [
        _state(SpaceCode.ENTRANCE, SpaceStatus.NO_DEFECT, [ShotType.WIDE, ShotType.CLOSE]),
        _state(SpaceCode.ROOM, SpaceStatus.DEFECT, [ShotType.WIDE, ShotType.CLOSE, ShotType.CLOSE]),
        _state(SpaceCode.WINDOW, SpaceStatus.DEFECT, [ShotType.WIDE]),
        _state(SpaceCode.CLOSET, SpaceStatus.NOT_APPLICABLE, []),
    ]
    assert progress_rules.defect_count(states) == 3
