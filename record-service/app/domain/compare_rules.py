"""비교 규칙: 같은 공간·같은 사진 종류끼리 입주·퇴거 사진을 짝지음. 달라진 곳 판정은 하지 않음."""

from itertools import zip_longest

from .models import Photo, PhotoPair, ShotType, SpaceCode


def pair_photos(move_in: list[Photo], move_out: list[Photo]) -> list[PhotoPair]:
    """입주·퇴거 사진을 (공간, 사진 종류)별로 찍은 순서대로 짝지음.

    남는 사진은 짝 없이 한쪽만 담음. 공간 순서는 SpaceCode 선언 순서, 사진 종류는 전체 → 가까이 순서임.
    """
    pairs: list[PhotoPair] = []
    for space_code in SpaceCode:
        for shot_type in ShotType:
            ins = sorted(
                (p for p in move_in if p.space_code is space_code and p.shot_type is shot_type),
                key=lambda p: p.received_at,
            )
            outs = sorted(
                (p for p in move_out if p.space_code is space_code and p.shot_type is shot_type),
                key=lambda p: p.received_at,
            )
            for in_photo, out_photo in zip_longest(ins, outs):
                pairs.append(PhotoPair(space_code, shot_type, in_photo, out_photo))
    return pairs
