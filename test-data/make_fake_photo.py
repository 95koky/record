#!/usr/bin/env python3
"""가짜 사진 만들기: 단색 바탕에 글자만 있는 작은 JPEG(위치값 EXIF 없음). 사진 올리기 시험용.

사용법(Pillow가 든 record-service 가상환경으로 실행):
  record-service/.venv/bin/python test-data/make_fake_photo.py OUT.jpg [--label 현관] [--seed 1]
같은 --seed는 같은 파일(같은 지문값)을 만들고, 다른 --seed는 다른 파일을 만듦.
"""
import argparse
import hashlib
import pathlib

from PIL import Image, ImageDraw


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("out", type=pathlib.Path)
    ap.add_argument("--label", default="TEST PHOTO")
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()
    digest = hashlib.sha256(f"fake-photo-{args.seed}".encode()).digest()
    color = (digest[0] // 2 + 100, digest[1] // 2 + 100, digest[2] // 2 + 100)
    image = Image.new("RGB", (320, 240), color)
    ImageDraw.Draw(image).text((16, 16), f"{args.label} #{args.seed} (fake)", fill=(255, 255, 255))
    image.save(args.out, "JPEG", quality=70)  # exif를 넘기지 않으므로 위치값 없음
    print(args.out.resolve())


if __name__ == "__main__":
    main()
