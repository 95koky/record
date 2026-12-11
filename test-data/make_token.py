#!/usr/bin/env python3
"""시험용 로그인 토큰 발급(HS256, 클레임 sub·iat·exp). 서버에 로그인 우회를 두지 않고 도구가 토큰을 직접 만듦(U-12).

사용법:
  python3 test-data/make_token.py tenant-confirmed          # 별칭(accounts.json)
  python3 test-data/make_token.py 00000000-0000-4000-8000-000000000102
  python3 test-data/make_token.py --list                    # 별칭 목록
  python3 test-data/make_token.py landlord-a --header       # 'Authorization: Bearer ...' 한 줄
  python3 test-data/make_token.py landlord-a --cookie       # 'bj_session=...' 한 줄(임대인 웹 쿠키)

서명 키(TOKEN_SIGNING_KEY)와 만료(TOKEN_TTL_SECONDS)는 환경변수 또는 루트 .env에서 읽고, 키 값은 출력하지 않음.
.env에 FIXED_NOW가 있으면 서비스 시계와 맞추려고 그 시각을 발급 시각(iat)으로 씀. 표준 라이브러리만 사용함.
운영 환경 토큰 발급용이 아님: 시험 환경의 키로만 쓸 것.
"""
import argparse
import base64
import hashlib
import hmac
import json
import os
import pathlib
import re
import sys
import time
import uuid
from datetime import datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
ACCOUNTS = ROOT / "test-data" / "accounts.json"
ENV_FILE = ROOT / ".env"


def read_env(name: str) -> str:
    """환경변수 우선, 없으면 .env에서 읽음. 값을 화면에 내보내지 않음."""
    if os.environ.get(name):
        return os.environ[name]
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            m = re.match(rf"^\s*{name}\s*=\s*(.*?)\s*$", line)
            if m:
                return m.group(1).strip("'\"")
    return ""


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def sign_hs256(claims: dict, key: str) -> str:
    head = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body = b64url(json.dumps(claims, separators=(",", ":")).encode())
    sig = hmac.new(key.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest()
    return f"{head}.{body}.{b64url(sig)}"


def main() -> None:
    accounts = {a["alias"]: a for a in json.loads(ACCOUNTS.read_text(encoding="utf-8"))["accounts"]}
    ap = argparse.ArgumentParser(description="시험용 로그인 토큰 발급")
    ap.add_argument("who", nargs="?", help="별칭 또는 회원 번호(UUID)")
    ap.add_argument("--list", action="store_true", help="별칭 목록 출력")
    ap.add_argument("--header", action="store_true", help="Authorization 헤더 한 줄로 출력")
    ap.add_argument("--cookie", action="store_true", help="bj_session 쿠키 한 줄로 출력")
    ap.add_argument("--ttl", type=int, help="만료까지 초(기본: TOKEN_TTL_SECONDS)")
    args = ap.parse_args()
    if args.list:
        for alias, a in accounts.items():
            print(f"{alias:<18}{a['memberId']}  {a['role']}")
        return
    if not args.who:
        ap.error("별칭 또는 회원 번호가 필요함(--list로 목록 확인)")
    member_id = accounts[args.who]["memberId"] if args.who in accounts else args.who
    try:
        uuid.UUID(member_id)
    except ValueError:
        sys.exit(f"알 수 없는 별칭이거나 UUID 형식이 아님: {args.who}")
    key = read_env("TOKEN_SIGNING_KEY")
    if not key:
        sys.exit("TOKEN_SIGNING_KEY가 없음(.env 또는 환경변수에 설정)")
    ttl = args.ttl or int(read_env("TOKEN_TTL_SECONDS") or "3600")
    fixed = read_env("FIXED_NOW")
    issued = int(datetime.fromisoformat(fixed).timestamp()) if fixed else int(time.time())
    token = sign_hs256({"sub": member_id, "iat": issued, "exp": issued + ttl}, key)
    if args.header:
        print(f"Authorization: Bearer {token}")
    elif args.cookie:
        print(f"bj_session={token}")
    else:
        print(token)


if __name__ == "__main__":
    main()
