"""방증 API 시험 공용 도구(표준 라이브러리만 사용, 비밀값 없음).

- 토큰은 test-data/make_token.py의 함수를 불러와 프로세스 안에서만 만들고, 출력·증거 파일에는 `<TOKEN:별칭>`으로 가림.
- 링크 값은 증거에 `<LINK:별칭>`으로 가림.
- 결과는 check()로 쌓고 finish()가 test/api/out/<이름>.json·.log로 남김.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import http.client
import importlib.util
import json
import pathlib
import re
import subprocess
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "test" / "api" / "out"
OUT.mkdir(parents=True, exist_ok=True)
HOST = "localhost"
PORT = 8000

_spec = importlib.util.spec_from_file_location("make_token", ROOT / "test-data" / "make_token.py")
mt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mt)  # type: ignore[union-attr]

ACCOUNTS = {a["alias"]: a["memberId"] for a in json.loads((ROOT / "test-data/accounts.json").read_text())["accounts"]}
P = "00000000-0000-4000-8000-"


def rid(n: int) -> str:
    """기록 번호 R-0n."""
    return f"{P}{200 + n:012d}"


def pid(n: int) -> str:
    return f"{P}{n:012d}"


# 링크 값: seed-link-NNNN- 뒤에 a를 붙여 40자
def link_value(num: str) -> str:
    base = f"seed-link-{num}-"
    return base + "a" * (40 - len(base))


LINKS = {"L02": link_value("0002"), "L03": link_value("0003"), "L04": link_value("0004"),
         "L04old": link_value("0041"), "L05": link_value("0005"), "L06": link_value("0006")}
_MASK = {v: f"<LINK:{k}>" for k, v in LINKS.items()}

_TOKENS: dict[str, str] = {}


def token(alias: str, ttl: int | None = None) -> str:
    key = mt.read_env("TOKEN_SIGNING_KEY")
    member = ACCOUNTS.get(alias, alias)
    now = int(time.time())
    t = mt.sign_hs256({"sub": member, "iat": now, "exp": now + (ttl if ttl is not None else int(mt.read_env("TOKEN_TTL_SECONDS") or 3600))}, key)
    _TOKENS[t] = f"<TOKEN:{alias}>"
    return t


def forged(kind: str, alias: str = "tenant-confirmed") -> str:
    """결함 있는 토큰: tampered(서명 변조) / expired(만료) / alg_none / wrong_key / no_exp / garbage."""
    member = ACCOUNTS[alias]
    now = int(time.time())
    key = mt.read_env("TOKEN_SIGNING_KEY")
    b = mt.b64url
    if kind == "expired":
        t = mt.sign_hs256({"sub": member, "iat": now - 7200, "exp": now - 3600}, key)
    elif kind == "tampered":
        good = mt.sign_hs256({"sub": member, "iat": now, "exp": now + 3600}, key)
        h, body, s = good.split(".")
        other = json.loads(base64.urlsafe_b64decode(body + "=="))
        other["sub"] = ACCOUNTS["tenant-other"]  # 다른 회원으로 바꾸고 서명은 그대로
        t = f"{h}.{b(json.dumps(other, separators=(',', ':')).encode())}.{s}"
    elif kind == "alg_none":
        t = f"{b(json.dumps({'alg': 'none', 'typ': 'JWT'}).encode())}.{b(json.dumps({'sub': member, 'iat': now, 'exp': now + 3600}).encode())}."
    elif kind == "wrong_key":
        t = mt.sign_hs256({"sub": member, "iat": now, "exp": now + 3600}, "not-the-real-key-" + "x" * 20)
    elif kind == "no_exp":
        t = mt.sign_hs256({"sub": member, "iat": now}, key)
    elif kind == "unknown_member":
        t = mt.sign_hs256({"sub": "00000000-0000-4000-8000-0000000009ff", "iat": now, "exp": now + 3600}, key)
    elif kind == "garbage":
        t = "not.a.jwt"
    else:
        raise ValueError(kind)
    _TOKENS[t] = f"<TOKEN:forged-{kind}>"
    return t


def mask(s: str) -> str:
    s = re.sub(r"X-Amz-Signature=[0-9a-f]+", "X-Amz-Signature=<SIG>", s)
    s = re.sub(r"X-Amz-Credential=[^&\"]+", "X-Amz-Credential=<CRED>", s)
    for k, v in _TOKENS.items():
        s = s.replace(k, v)
    for k, v in _MASK.items():
        s = s.replace(k, v)
    return s


class R:
    def __init__(self, status: int, headers: list[tuple[str, str]], body: bytes, ms: float):
        self.status = status
        self.headers = headers
        self.body = body
        self.ms = ms

    @property
    def text(self) -> str:
        return self.body.decode("utf-8", "replace")

    @property
    def json(self):
        try:
            return json.loads(self.body)
        except Exception:
            return None

    @property
    def code(self) -> str | None:
        j = self.json
        return j.get("code") if isinstance(j, dict) else None

    def header(self, name: str) -> str | None:
        for k, v in self.headers:
            if k.lower() == name.lower():
                return v
        return None

    def cookies(self) -> list[str]:
        return [v for k, v in self.headers if k.lower() == "set-cookie"]


def call(method: str, path: str, *, tok: str | None = None, cookie: str | None = None, body=None,
         raw: bytes | None = None, headers: dict | None = None, idem: str | None = None, ctype: str | None = None,
         timeout: float = 20) -> R:
    h = {"Accept": "application/json"}
    if tok:
        h["Authorization"] = f"Bearer {tok}"
    if cookie:
        h["Cookie"] = cookie
    if idem:
        h["Idempotency-Key"] = idem
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    if raw is not None:
        data = raw
        if ctype:
            h["Content-Type"] = ctype
    if headers:
        h.update(headers)
    conn = http.client.HTTPConnection(HOST, PORT, timeout=timeout)
    t0 = time.time()
    conn.request(method, path if path.startswith("/") else "/api/" + path, body=data, headers=h)
    resp = conn.getresponse()
    b = resp.read()
    r = R(resp.status, resp.getheaders(), b, (time.time() - t0) * 1000)
    conn.close()
    return r


def api(method, path, **kw) -> R:
    return call(method, "/api" + path, **kw)


def multipart(fields: dict[str, str], file: tuple[str, str, bytes] | None = None) -> tuple[bytes, str]:
    boundary = "----bjtest" + uuid.uuid4().hex
    parts = []
    for k, v in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    if file:
        name, ctype, content = file
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\nContent-Type: {ctype}\r\n\r\n'.encode() + content + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def fake_jpeg(seed: int = 1, exif_gps: bool = False) -> bytes:
    """가짜 사진(작은 JPEG). exif_gps=True면 위치값 EXIF를 넣음. Pillow는 record-service 가상환경에 있음."""
    from PIL import Image  # 가상환경 파이썬으로 실행할 때만 사용
    import io
    img = Image.new("RGB", (64, 48), (seed * 7 % 255, 120, 200))
    buf = io.BytesIO()
    if exif_gps:
        exif = Image.Exif()
        gps = exif.get_ifd(0x8825)
        gps[1] = "N"
        gps[2] = (37.0, 30.0, 0.0)
        gps[3] = "E"
        gps[4] = (127.0, 2.0, 0.0)
        img.save(buf, "JPEG", exif=exif)
    else:
        img.save(buf, "JPEG")
    return buf.getvalue()


def sha256(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def load_seed() -> None:
    subprocess.run([sys.executable, str(ROOT / "test-data/load.py")], cwd=ROOT, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def psql(sql: str) -> str:
    """읽기 전용 확인용. DB 컨테이너 안에서 psql 실행(비밀번호는 컨테이너 환경변수 사용)."""
    cmd = ["docker", "exec", "bangjeung-postgres", "sh", "-c",
           'psql -U "$POSTGRES_USER" -d "${POSTGRES_DB:-bangjeung}" -At -c "$0"', sql]
    p = subprocess.run(cmd, capture_output=True, text=True)
    return (p.stdout + p.stderr).strip()


class Suite:
    def __init__(self, name: str):
        self.name = name
        self.results: list[dict] = []
        self.log: list[str] = []

    def note(self, s: str) -> None:
        self.log.append(s)

    def rec(self, label: str, r: R, extra: str = "") -> None:
        body = mask(r.text)
        if len(body) > 600:
            body = body[:600] + "...(생략)"
        self.log.append(f"    -> {label}: {r.status} {body} {extra}".rstrip())

    def check(self, tc: str, name: str, ok: bool | None, evidence: str, expect: str = "", sev: str = "") -> None:
        """ok: True=PASS, False=FAIL, None=미검증, "obs"=계약에 정의 없는 관찰(건수에 안 셈)."""
        status = "PASS" if ok is True else "FAIL" if ok is False else "관찰" if ok == "obs" else "미검증"
        ev = mask(evidence)
        self.results.append({"tc": tc, "name": name, "status": status, "expect": expect, "evidence": ev, "sev": sev})
        line = f"[{status}] {tc} {name} | 기대: {expect} | 실제: {ev}"
        self.log.append(line)
        print(line)

    def finish(self) -> None:
        (OUT / f"{self.name}.json").write_text(json.dumps(self.results, ensure_ascii=False, indent=1))
        (OUT / f"{self.name}.log").write_text("\n".join(self.log) + "\n")
        c = {"PASS": 0, "FAIL": 0, "미검증": 0, "관찰": 0}
        for r in self.results:
            c[r["status"]] += 1
        print(f"=== {self.name}: {c}")


def short(r: R) -> str:
    j = r.json
    if isinstance(j, dict) and "code" in j:
        return f"{r.status} {j['code']}"
    return f"{r.status}"
