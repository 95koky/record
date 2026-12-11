#!/usr/bin/env python3
"""테스트 데이터 적재·초기화.

로컬 초기화:   python3 test-data/load.py [--service NAME]
배포(첫 배포): python3 test-data/load.py --if-empty --compose-file deployment/compose/docker-compose.yml
건수만 보기:   python3 test-data/load.py --counts

DB 컨테이너 안에서 psql을 실행하므로 로컬에 DB 클라이언트·비밀번호가 필요 없음(접속 정보는 컨테이너 환경변수).
시드 파일은 `-- db:`·`-- check-table:` 헤더를 가져야 하며 파일마다 단일 트랜잭션으로 실행됨(실패하면 그 파일은 롤백).
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEED_DIR = ROOT / "test-data" / "seed"
ACCOUNTS = ROOT / "test-data" / "accounts.json"
PSQL = 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$1" '  # 컨테이너 환경변수 사용

# 서비스 스키마별 건수 조회(마이그레이션 이력 표 제외). 표마다 count(*)를 돌려 줌
COUNT_SQL = (
    "SELECT table_schema || '.' || table_name, "
    "(xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), "
    "false, true, '')))[1]::text "
    "FROM information_schema.tables WHERE table_schema IN ('rec', 'dlv') AND table_type = 'BASE TABLE' "
    "AND table_name <> 'alembic_version' ORDER BY 1"
)


def header(path: pathlib.Path, key: str) -> str:
    m = re.search(rf"^-- {key}:\s*(\S+)", path.read_text(encoding="utf-8"), re.M)
    if not m:
        sys.exit(f"{path.name}: '-- {key}:' 헤더 없음")
    return m.group(1)


def psql(base, db, args, sql=None):
    cmd = base + ["sh", "-c", PSQL + args, "_", db]
    return subprocess.run(cmd, input=sql, cwd=ROOT, capture_output=sql is None, text=sql is None)


def print_counts(base, db):
    r = psql(base, db, f'-At -F " " -c "{COUNT_SQL}"')
    if r.returncode != 0:
        sys.exit(f"건수 조회 실패\n{r.stderr}")
    for line in r.stdout.strip().splitlines():
        name, count = line.split(" ")
        print(f"  {name:<28}{count:>5}")


def check_accounts(base, db):
    """accounts.json의 회원 번호가 모두 rec.member에 있는지 확인함(시험 토큰 발급 도구와 시드의 번호 일치)."""
    ids = [a["memberId"] for a in json.loads(ACCOUNTS.read_text(encoding="utf-8"))["accounts"]]
    quoted = ",".join(f"'{i}'" for i in ids)
    r = psql(base, db, f'-Atc "SELECT count(*) FROM rec.member WHERE member_id IN ({quoted})"')
    found = int(r.stdout.strip()) if r.returncode == 0 else -1
    if found != len(ids):
        sys.exit(f"accounts.json 회원 {len(ids)}명 중 {found}명만 rec.member에 있음 (시드와 번호 불일치)")
    print(f"계정 확인: accounts.json {len(ids)}명 모두 rec.member에 있음")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--service", help="파일명에 포함된 이름만 적재")
    ap.add_argument("--if-empty", action="store_true", help="check-table에 데이터가 있으면 건너뜀 (배포용)")
    ap.add_argument("--compose-file", help="compose 파일 경로 (기본: 루트 docker-compose.yml)")
    ap.add_argument("--db-service", default="postgres", help="DB compose 서비스명")
    ap.add_argument("--counts", action="store_true", help="적재하지 않고 표별 건수만 출력")
    args = ap.parse_args()
    base = ["docker", "compose"]
    if args.compose_file:
        base += ["-f", str(pathlib.Path(args.compose_file).resolve())]
    base += ["exec", "-T", args.db_service]
    files = sorted(f for f in SEED_DIR.glob("*.sql") if not args.service or args.service in f.name)
    if not files:
        sys.exit("적재할 시드 파일이 없음")
    db_name = header(files[0], "db")
    if args.counts:
        print_counts(base, db_name)
        sys.exit(0)
    for f in files:
        db, table = header(f, "db"), header(f, "check-table")
        if args.if_empty:
            r = psql(base, db, f'-Atc "SELECT EXISTS (SELECT 1 FROM {table})"')
            if r.returncode != 0:
                sys.exit(f"{f.name}: {table} 조회 실패 (앱 기동·마이그레이션 후 재시도)\n{r.stderr}")
            if r.stdout.strip() == "t":
                print(f"건너뜀(데이터 있음): {f.name}")
                continue
        if psql(base, db, "-1 -f -", f.read_bytes()).returncode != 0:
            sys.exit(f"적재 실패: {f.name} (변경 없이 롤백됨)")
        print(f"적재 완료: {f.name}")
    if not args.if_empty or any(True for _ in files):
        print_counts(base, db_name)
        if ACCOUNTS.exists() and not args.service:
            check_accounts(base, db_name)
