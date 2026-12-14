# Compose 배포 결과서

> 실습용 배포(VM 1대, docker compose). 2026-12-14 수행.  
> 방증의 기록은 "퇴거 정산 때 꺼내 보는 기록"이며, 법적 증거력을 보장하지 않음

## 구성 환경

- VM: bangjeung (15.165.159.58, ubuntu, 8 vCPU / 약 31GB 메모리 / 디스크 28GB 중 약 23% 사용)
- 접속 주소: https://15-165-159-58.nip.io (사진 저장소: https://s3.15-165-159-58.nip.io)
- BACKEND_STACK: PYTHON, ACCESS_MODE: HTTPS (80 → 443 리다이렉트)
- 인증서: Let's Encrypt 1장(두 도메인 포함), 만료 2027-03-14, 갱신은 VM crontab(매주 월 03:00)
- 소스: 커밋 53cc75c(HTTPS 전환), VM 경로 `~/workspace/record`, 묶음 위치 `deployment/compose`
- 사진 저장소는 AWS S3가 아니라 VM 안의 SeaweedFS(S3 호환)

## 서비스 목록

| 서비스 | 유형 | 이미지 | 상태 | 비고 |
|--------|------|--------|------|------|
| postgres | 백킹 | postgres:18 | healthy | 데이터 볼륨, db/init 마운트 |
| seaweedfs | 백킹 | chrislusf/seaweedfs | healthy | 사진 저장소(S3 호환), 버킷 bangjeung-photos |
| migrate | 마이그레이션 | record/server:local | Exited (0) | 기록·전달확인 마이그레이션, 버킷·CORS 준비 |
| server | 백엔드 | record/server:local | healthy | 기록+전달확인 한 프로세스, 포트 8000 |
| landlord-web | 프론트엔드 | record/landlord-web:local | healthy | 임대인 웹 정적 제공 |
| gateway | 웹서버 | nginx:stable-alpine | Up | 80·443만 공개, 나머지는 호스트 포트 없음 |

## 수행 과정(요약)

1. 저장소 공개 상태에서 VM에 clone (커밋 cb2c6de)
2. 환경파일: 로컬 루트 .env의 카카오 2줄만 임시 파일로 옮겨 VM에서 `scripts/generate-env.sh --kakao-from`  
   실행, 임시 파일은 양쪽 모두 삭제. 나머지 비밀값(DB 비밀번호 3개, 토큰 서명 키, 저장소 키)은 VM에서 새로 생성
3. `docker compose config -q` → `build` → `up -d`: CONFIG_OK, migrate Exited (0), 상시 서비스 healthy
4. 시험 데이터 적재(`test-data/load.py --if-empty --compose-file ...`): 회원 9명·기록 7건·사진 정보 62건
5. HTTPS: certbot webroot 방식으로 두 도메인 한 장 발급 → `nginx/default.conf`를 HTTPS 설정으로 교체  
   (로컬 수정·커밋 53cc75c, VM `git pull`) → gateway 재기동 → `nginx -t` 성공 → 갱신 cron 등록

## 바깥 검증 결과 (로컬 PC에서 실행)

| 항목 | 기대 | 결과 |
|------|------|------|
| `curl -I https://15-165-159-58.nip.io/` | 200 | 200 |
| `http://15-165-159-58.nip.io/` | 301 | 301 (Location은 https) |
| `http://s3.15-165-159-58.nip.io/x` | 301 | 301 (Location은 https) |
| `/runtime-env.js` | 같은 출처(HOST 빈 값), 앱 돌아올 주소 | 일치 |
| `/api/health` | 200, photoStore UP | 200, database UP, photoStore UP |
| `/app/kakao-callback?code=x&state=y` | 200 | 200 |
| `/l/anything` | 200 (SPA) | 200 |
| `/api/docs`, `/api/openapi.json` | 404 | 404, 404 |
| s3 도메인 서명 없는 요청 | 403 | 403 |
| s3 CORS 사전 요청 (Origin https://localhost, PUT) | 허용 | 200, 허용 메서드 GET·PUT·HEAD |
| s3 CORS 사전 요청 (허용하지 않은 출처) | 거절 | 403 |
| 인증서 | Let's Encrypt, 두 도메인 | 발급자 Let's Encrypt, 주소 2개 포함 |
| 사진 1장 올리기(시험 임차인 토큰) | 201, 지문값 일치 | 201, hashMatch MATCH |
| 서버가 준 서명 주소(s3 도메인)를 로컬 PC에서 열기 | 200, 이미지 바이트 | 200, image/jpeg, 원본과 지문값 일치 |

- 서명 주소 시험은 시험 데이터를 바꾸므로 끝난 뒤 `load.py`로 되돌리고 저장소의 시험 사진 2개도 삭제함  
  (복구 후 회원 9명·기록 7건·사진 62건, 저장소 객체 0개)
- 시험 토큰은 VM의 서명 키로 VM에서 발급(값은 화면·파일에 남기지 않음)

## 가이드·계획과 다르게 한 점

- 서버 healthcheck는 /health가 200 또는 503이면 정상으로 봄. 인증서 발급 전에는 사진 저장소 바깥 주소가  
  닿지 않아 서버가 503이 되는데, 이때도 게이트웨이가 먼저 떠야 인증서를 받을 수 있기 때문임  
  (실제 확인: 인증서 전 `/api/health`는 photoStore DOWN, 전환 뒤 UP)
- `test/api/run_photo_loop.py`는 대상 주소가 localhost:8000과 로컬 .env 키, 주소 필터 "8333"으로 고정돼  
  배포 주소로 돌릴 수 없어 실행하지 않음(앱 소스·시험 코드는 고치지 않음). 대신 같은 흐름 일부  
  (기록 만들기 → 사진 올리기 → 서명 주소 열기)를 임시 스크립트로 배포 주소에 실행함
- 시험 데이터 복구 때 `--compose-file`을 빼면 개발용 compose를 가리켜 적재가 실패함(변경 없이 롤백됨). 반드시 지정

## 미확인·남은 위험

- 카카오 로그인(웹·앱), Slack 웹훅, 휴대폰 실기기 촬영·업로드, 휴대폰의 서명 주소 직접 PUT은 확인하지 못함
- 브라우저 화면(임대인 웹) 동작은 응답 코드와 index 응답까지만 확인함
- 저장소를 공개로 바꿔 clone했으므로 비공개 전환 뒤 VM `git pull`은 인증(배포 키 등)이 필요함
- 이미지 태그(chrislusf/seaweedfs 등)가 고정되지 않아 재빌드 시 버전이 바뀔 수 있음
- 인증서 갱신 cron은 등록만 했고 실제 갱신 실행은 확인하지 못함(만료 2027-03-14)
- 시험 데이터 계정 목록은 `docs/develop/test-data.md` 1장 참조

## 운영 명령 (VM의 ~/workspace/record/deployment/compose에서)

| 작업 | 명령 |
|------|------|
| 재배포 | `git pull` → `docker compose up -d --build` |
| 서비스 1개 재배포 | `docker compose up -d --build server` |
| 로그 | `docker compose logs -f --tail=100 server` |
| 설정 반영(nginx) | `docker compose exec gateway nginx -t && docker compose restart gateway` |
| 중지(데이터 보존) | `docker compose down` |
| 초기화(**데이터 삭제**) | `docker compose down -v` (사용자 확인 필수) |
