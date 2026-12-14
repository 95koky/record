"""C-7(D-13) 재시험. 실행: record-service/.venv/bin/python test/api/run_store_outage_order.py
C-7: 실제 저장소 장애 때 409·422가 503보다 먼저 나오는지. 저장소를 켠 채 5장을 채운 뒤 끄고 시험, 다시 켬."""
import hashlib, io, pathlib, subprocess, sys, time, uuid
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import api, token, multipart  # noqa
from PIL import Image

T = token("tenant-empty"); H = {"tok": T}
def jpeg(seed):
    b = io.BytesIO(); Image.new("RGB", (320, 240), (seed * 40 % 255, 100, 50)).save(b, "JPEG"); return b.getvalue()
def up(rec, space, seed):
    d = jpeg(seed)
    body, ct = multipart({"photoNo": str(uuid.uuid4()), "spaceCode": space, "spaceStatus": "NO_DEFECT", "shotType": "WIDE",
                          "phase": "MOVE_IN", "clientHash": hashlib.sha256(d).hexdigest()}, ("p.jpg", "image/jpeg", d))
    return api("POST", f"/records/{rec}/photos", raw=body, ctype=ct, **H)

rec = api("POST", "/records", body={"address": "서울특별시 시험구 장애로 7", "addressDetail": "",
                                    "moveInDate": "2026-12-10"}, **H).json["recordId"]
api("PUT", f"/records/{rec}/spaces/ENTRANCE/status", body={"phase": "MOVE_IN", "status": "NO_DEFECT"}, **H)
filled = [up(rec, "ENTRANCE", i).status for i in range(5)]
print("저장소 켠 채 현관 5장:", filled)

subprocess.run(["docker", "stop", "bangjeung-s3"], check=True, capture_output=True)
time.sleep(2)
try:
    r = api("GET", "/health"); print("health(저장소 끔):", r.status, r.text[:120])
    r = up(rec, "ENTRANCE", 99); print("6번째 사진(저장소 끔):", r.status, r.code)
    r = api("POST", f"/records/{rec}/confirm", body={"phase": "MOVE_IN"}, idem=str(uuid.uuid4()), **H)
    print("필수 공간 미충족 확정(저장소 끔):", r.status, r.code)
    r = up(rec, "ROOM", 98); print("새 사진 올리기(저장소 끔, 참고):", r.status, r.code)
finally:
    subprocess.run(["docker", "start", "bangjeung-s3"], check=True, capture_output=True)
    for _ in range(20):
        time.sleep(2)
        r = api("GET", "/health")
        if r.status == 200: break
    print("health(저장소 다시 켬):", r.status, r.text[:120])
