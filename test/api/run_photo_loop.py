"""B3 사진 한 바퀴 시험(로컬 SeaweedFS). 입주 촬영 → 확정 → 모아 보기 → 임대인 열람 → 퇴거 촬영·확정 → 비교.
실행: record-service/.venv/bin/python test/api/run_photo_loop.py  (서버 8000, 저장소 8333이 켜져 있어야 함)
토큰·링크 값은 출력하지 않음.
"""
import hashlib, io, json, pathlib, sys, uuid, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import api, token, multipart  # noqa
from PIL import Image

results = []
def ck(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS" if ok else "FAIL"), name, "|", detail)

def jpeg(seed):
    img = Image.new("RGB", (1200, 900), (seed * 37 % 255, 90 + seed % 100, 200))
    for x in range(0, 1200, 60):
        for y in range(0, 900, 60):
            img.putpixel((x, y), (255, 255, 255))
    b = io.BytesIO(); img.save(b, "JPEG", quality=85); return b.getvalue()

def urls(obj, out):
    if isinstance(obj, dict):
        for v in obj.values(): urls(v, out)
    elif isinstance(obj, list):
        for v in obj: urls(v, out)
    elif isinstance(obj, str) and obj.startswith("http") and "8333" in obj:
        out.append(obj)
    return out

def fetch(u):
    try:
        with urllib.request.urlopen(u, timeout=10) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""

def all_open(us):
    codes = [fetch(u)[0] for u in us]
    return len(us) > 0 and all(c == 200 for c in codes), f"주소 {len(us)}개 중 {codes.count(200)}개 열림"

T = token("tenant-empty")
H = {"tok": T}
uploaded = {}

def upload(rec, space, status, shot, phase, seed):
    data = jpeg(seed); pno = str(uuid.uuid4())
    body, ctype = multipart({"photoNo": pno, "spaceCode": space, "spaceStatus": status, "shotType": shot,
                             "phase": phase, "clientHash": hashlib.sha256(data).hexdigest()},
                            ("p.jpg", "image/jpeg", data))
    r = api("POST", f"/records/{rec}/photos", raw=body, ctype=ctype, **H)
    uploaded[pno] = hashlib.sha256(data).hexdigest()
    return r, pno

# 1. 집 정보
r = api("POST", "/records", body={"address": "서울특별시 시험구 한바퀴로 1", "addressDetail": "101동 101호",
                                  "moveInDate": "2026-12-01", "moveOutDate": "2027-12-01"}, **H)
ck("집 정보 저장 201", r.status == 201, f"{r.status}")
rec = r.json["recordId"]

# 2. 입주 촬영: 현관·주방·욕실 흠 없음 1장, 방 흠 있음 전체+가까이
plan = [("ENTRANCE", "NO_DEFECT", ["WIDE"]), ("KITCHEN", "NO_DEFECT", ["WIDE"]),
        ("BATHROOM", "NO_DEFECT", ["WIDE"]), ("ROOM", "DEFECT", ["WIDE", "CLOSE"])]
seed = 1; first_pno = None
for space, status, shots in plan:
    r = api("PUT", f"/records/{rec}/spaces/{space}/status", body={"phase": "MOVE_IN", "status": status}, **H)
    ck(f"입주 {space} 상태 {status}", r.status == 200, f"{r.status} {r.code or ''}")
    for shot in shots:
        r, pno = upload(rec, space, status, shot, "MOVE_IN", seed); seed += 1
        first_pno = first_pno or pno
        ck(f"입주 {space} {shot} 올리기", r.status in (200, 201) and (r.json or {}).get("hashMatch") in (None, "MATCH"),
           f"{r.status} {r.code or ''} hashMatch={(r.json or {}).get('hashMatch')}")

# 3. 진행판: 사진 주소가 실제로 열리는지
r = api("GET", f"/records/{rec}/progress", **H)
ok, msg = all_open(urls(r.json, []))
ck("진행판 200 + 사진 주소 모두 열림", r.status == 200 and ok, f"{r.status} {msg}")

# 4. 원본 주소 → 지문값 일치
r = api("GET", f"/photos/{first_pno}/original-url", **H)
u = urls(r.json, [])
st, b = fetch(u[0]) if u else (None, b"")
ck("원본 내려받기 지문값 일치", st == 200 and hashlib.sha256(b).hexdigest() == uploaded[first_pno], f"{r.status} {st}")

# 5. 최종 확인 → 확정
r = api("GET", f"/records/{rec}/final-check", **H)
ck("최종 확인 200", r.status == 200, f"{r.status} {r.text[:200]}")
idem = str(uuid.uuid4())
r = api("POST", f"/records/{rec}/confirm", body={"phase": "MOVE_IN"}, idem=idem, **H)
ck("입주 확정", r.status in (200, 201), f"{r.status} {r.code or ''} {r.text[:200]}")
r2 = api("POST", f"/records/{rec}/confirm", body={"phase": "MOVE_IN"}, idem=idem, **H)
ck("같은 키 재요청은 첫 결과 재생", r2.status in (200, 201), f"{r2.status} {r2.text[:120]}")

# 6. 모아 보기
r = api("GET", "/me/records", **H)
ok, msg = all_open(urls(r.json, []))
ck("모아 보기 200 + 사진 주소 모두 열림", r.status == 200 and ok, f"{r.status} {msg}")

# 7. 임대인 열람
r = api("POST", f"/records/{rec}/share-link", body={"draftKind": "FIRST"}, **H)
ck("공유 링크 만들기", r.status in (200, 201), f"{r.status}")
link = str((r.json or {}).get("linkUrl", "")).rstrip("/").split("/")[-1]
r = api("GET", f"/links/{link}")
ck("링크 열기(로그인 전)", r.status == 200, f"{r.status}")
r = api("POST", f"/links/{link}/views", cookie=f"bj_session={token('landlord-b')}")
ok, msg = all_open(urls(r.json, []))
ck("임대인 열람 200 + 사진 주소 모두 열림", r.status == 200 and ok, f"{r.status} {r.code or ''} {msg}")
r = api("GET", f"/records/{rec}/landlord-status", **H)
ck("임차인 쪽 열람 상태", r.status == 200 and (r.json or {}).get("stage") == "VIEWED_AWAITING", f"{r.status} {(r.json or {}).get('stage')}")

# 8. 퇴거 촬영 → 확정
for space, status, shots in plan:
    api("PUT", f"/records/{rec}/spaces/{space}/status", body={"phase": "MOVE_OUT", "status": status}, **H)
    for shot in shots:
        r, _ = upload(rec, space, status, shot, "MOVE_OUT", seed); seed += 1
        ck(f"퇴거 {space} {shot} 올리기", r.status in (200, 201), f"{r.status} {r.code or ''}")
r = api("POST", f"/records/{rec}/confirm", body={"phase": "MOVE_OUT"}, idem=str(uuid.uuid4()), **H)
ck("퇴거 확정", r.status in (200, 201), f"{r.status} {r.code or ''} {r.text[:200]}")

# 9. 입주·퇴거 비교
r = api("GET", f"/records/{rec}/comparison", **H)
ok, msg = all_open(urls(r.json, []))
ck("입주·퇴거 비교 200 + 사진 주소 모두 열림", r.status == 200 and ok, f"{r.status} {r.code or ''} {msg}")

print("시험이 데이터를 바꿨으니 끝나면 python3 test-data/load.py 로 되돌릴 것")
print(f"\n합계 PASS {sum(o for _, o, _ in results)} / {len(results)}")
