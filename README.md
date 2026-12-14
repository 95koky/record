# 방증(房證)

> 새로 입주하는 임차인이 입주 때 방 상태를 빠짐없이 기록·보관하고, 집주인에게 알린 기록까지 남겨 두는 서비스.  
> 방증의 기록은 "퇴거 정산 때 꺼내 보는 기록"이며, 법적 증거력을 보장하지 않음

- 임차인은 휴대폰 앱(안드로이드)으로, 임대인은 링크를 연 뒤 카카오 로그인해서 웹으로 사용함
- 현재 상태: 개발 완료 단계의 시제품. **카카오 로그인·S3 사진 저장·실기기·APK 빌드는 아직 한 번도 확인하지 못함**  
  (자세한 내용은 [최종 개발 보고서](docs/develop/test/final-report.md))

## 주요 기능

- 임차인(혼자 시작, 무료)
  - 집 정보 입력 → 공간별(현관·방·주방·욕실 필수 4곳 + 선택 공간) 촬영·흠 이름표·메모 → 최종확인 → 확정(확정 뒤 수정 불가)
  - 입주 7일 안 추가 기록, 퇴거 예정일 알림, 퇴거 촬영, 입주 대 퇴거 나란히 비교
  - 집주인에게 보낼 링크와 메시지 초안, "보냈다고 남기기", 집주인 상태(열람·응답) 6단계 확인
- 임대인(상대방)
  - 링크 열기(로그인 전에는 동·호수 가림, 열람으로 세지 않음) → 카카오 로그인 → 기록 열람
  - "받아 보았어요"(동의한다는 뜻이 아님)와 "다른 의견"(글·사진) 남기기
- 기록은 쌓기만 하고 지우지 않으며, 확정한 기록은 고칠 수 없음

## 기술 스택

| 영역 | 기술 |
|------|------|
| 백엔드 | Python 3.15, FastAPI, SQLAlchemy 2.1(직접 SQL), psycopg 3, Alembic, uv(`uv.lock`), Pillow, boto3 |
| 프론트엔드 | React 19.3.1, Vite 8.4, TypeScript 7, react-router 8, TanStack Query, zustand |
| 앱 껍데기 | Capacitor 9(안드로이드) |
| 데이터베이스 | PostgreSQL 18(스키마 `rec`, `dlv`) |
| 시험 | pytest, Vitest, Playwright, axe-core, Prism(API 가짜 서버) |
| 컨테이너 | Docker Compose(PostgreSQL, Prism) |
| 캐시·메시지 큐·AI | 사용하지 않음 |

출처: [고수준 아키텍처](docs/design/high-level-architecture.md) 6장, [개발 계획서](docs/develop/dev-plan.md) 10-5

## 아키텍처

서비스 2개(record-service, delivery-service)를 `server/compose.py`가 서버 1개(포트 8000, `/api`)로 묶음.  
delivery-service는 record-service의 기록을 읽기만 함(같은 프로세스 안 함수 호출).

```mermaid
graph LR
    T["임차인 앱<br/>React + Capacitor, 3000"]
    L["임대인 웹<br/>React, 3001"]
    subgraph S["서버 1개 (포트 8000, /api)"]
        REC["record-service<br/>기록·촬영·확정·비교"]
        DLV["delivery-service<br/>링크·열람·응답·상태"]
    end
    DB[("PostgreSQL 18<br/>rec / dlv 스키마")]
    K["카카오 로그인(외부)"]
    S3["Amazon S3(외부)"]
    SL["Slack 웹훅(외부)"]
    T --> REC
    T --> DLV
    L --> DLV
    L --> REC
    DLV -->|"기록 읽기만"| REC
    REC --> DB
    DLV --> DB
    REC --> K
    REC --> S3
    DLV --> S3
    S --> SL
```

출처: [고수준 아키텍처](docs/design/high-level-architecture.md) 4.2.2·4.3을 다시 그리고, 프론트는 React로 바꿈(D-01).

- 외부 3곳(카카오·S3·Slack)은 모두 크리덴셜 미설정이라 실제 연동은 미검증임
- 임대인 웹과 서버 API는 같은 출처 아래에 두어야 로그인 쿠키가 동작함(개발에서는 Vite 프록시가 맞춤)

## 프로젝트 구조

```text
record-service/    기록 서비스(app/, alembic/, tests/)
delivery-service/  전달확인 서비스(app/, alembic/, tests/)
server/            두 서비스를 서버 1개로 조립(compose.py, tests/)
run_server.py      서버 1개 실행(포트 SERVER_PORT, 기본 8000)
frontend/          임차인 앱·임대인 웹(React), Capacitor 설정, android/
db/init/           PostgreSQL 초기화(스키마·계정)
test-data/         시험 데이터 적재(load.py)·시험 토큰(make_token.py)
test/api/          API 시험 스크립트
e2e/               브라우저 시험(Playwright)
tools/             실행·환경 도구
docs/              기획·설계·개발·시험 문서
```

## 시작하기

### 로컬 수행

#### 사전 요구사항

- Python 3.15 이상(서비스의 `pyproject.toml`이 `>=3.15` 요구)
- Node.js 22(프론트 개발·시험). 안드로이드 껍데기(Capacitor CLI)를 다룰 때만 Node 24 이상
- Docker & Docker Compose
- openssl(`tools/make-local-env.sh`가 사용)
- 서비스별 가상환경: `record-service/.venv`, `delivery-service/.venv`가 있어야 함.  
  각 서비스에 `pyproject.toml`과 `uv.lock`이 있고 `run-backend.py`가 `.venv`의 Python을 씀.  
  uv가 없으면 먼저 설치함(`brew install uv` 또는 `pip install uv`). 새로 받은 저장소에서 아래로 만들고 시험함(2026-12-14):  
  `(cd record-service && uv sync --frozen --all-extras)` 와 `(cd delivery-service && uv sync --frozen --all-extras)`  
  `--all-extras`가 있어야 시험 도구(pytest 등)가 설치됨
- `server/tests`와 `run_server.py`도 `record-service/.venv`를 같이 씀(두 서비스의 의존 패키지가 같음)

#### 환경변수

```bash
# .env 생성(이미 있으면 덮어쓰지 않음). DB 비밀번호 3개와 로그인 서명 키를 무작위로 채움
tools/make-local-env.sh

# 외부 연동 값(카카오·S3·Slack)은 비워 둠. 필요한 이름은 .env.example 참고
```

- `.env`는 서버가 자동으로 읽지 않음. 서버·마이그레이션·시험 전에 셸에 올려야 함:  
  `set -a; . ./.env; set +a`
- `.env`는 커밋하지 않음(`.gitignore` 처리됨). 값은 이 문서에 적지 않음

환경변수 이름(값은 `.env.example` 참고)

| 구분 | 이름 |
|------|------|
| PostgreSQL | `DB_ADMIN_USER`, `DB_ADMIN_PASSWORD`, `DB_NAME`, `DB_PORT`, `REC_APP_PASSWORD`, `DLV_APP_PASSWORD` |
| 서버가 읽는 접속 정보 | `REC_DB_DSN`, `DLV_DB_DSN`, `DB_ADMIN_DSN`(마이그레이션용) |
| 서버 공통 | `TOKEN_SIGNING_KEY`, `TOKEN_TTL_SECONDS`, `LATE_UPLOAD_THRESHOLD_MINUTES`, `IDEMPOTENCY_RETENTION_HOURS`, |
|  | `LINK_BASE_URL`, `FIXED_NOW`(시험 전용 고정 시계, 운영은 비움), `CORS_ALLOWED_ORIGINS`, `APP_ENV`, `LOG_LEVEL`, `SERVER_PORT` |
| 카카오 로그인(미설정) | `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `KAKAO_WEB_REDIRECT_URI`, `KAKAO_APP_REDIRECT_URI`, `KAKAO_TIMEOUT_SECONDS`, |
|  | `KAKAO_AUTHORIZE_URL`, `KAKAO_TOKEN_URL`, `KAKAO_USER_URL` |
| 사진 저장소 S3(미설정) | `PHOTO_BUCKET`, `AWS_REGION`, `READ_URL_TTL_SECONDS`, `AWS_PROFILE`, `AWS_ENDPOINT_URL_S3`, `S3_CONNECT_TIMEOUT_SECONDS`, |
|  | `S3_READ_TIMEOUT_SECONDS`, `PHOTO_KEY_PREFIX`, `THUMBNAIL_MAX_EDGE` |
| Slack 웹훅(미설정) | `MESSENGER_WEBHOOK_URL`, `MESSENGER_TIMEOUT_SECONDS` |
| 임대인 고지 | `LANDLORD_POLICY_VERSION` |
| 프론트엔드(공개값) | `API_MODE`(mock 또는 server), `API_ORIGIN`, `FRONTEND_PORT`, `LANDLORD_FRONTEND_PORT` |
| Prism(mock 프로파일) | `PRISM_RECORD_PORT`, `PRISM_DELIVERY_PORT` |

- 사진 저장소 설정(`PHOTO_BUCKET` 등)이 비어 있으면 사진이 들어간 조회(진행판·모아 보기·비교·임대인 열람)가 503이 되고  
  `/api/health`는 DOWN으로 보고함(알려진 동작, BE-INT-02). 실제 S3 없이 화면을 보려면 서명용 로컬 값을 셸에만 주어야 하며,  
  이때도 사진 파일은 없어 사진 칸은 "불러오지 못했어요"로 보임
- 시험 전용 고정 시계(`FIXED_NOW`)는 `APP_ENV=production`에서 서버가 시작을 거절함

#### 실행

```bash
# 1. 백킹서비스 기동(PostgreSQL 18). 루트의 .env를 compose가 읽음
docker compose up -d
# (선택) API 가짜 서버 Prism 2개: docker compose --profile mock up -d

# 2. 데이터베이스 표 만들기(마이그레이션). DB_ADMIN_DSN이 필요하므로 .env를 셸에 올린 뒤 실행
set -a; . ./.env; set +a
(cd record-service && .venv/bin/alembic upgrade head)
(cd delivery-service && .venv/bin/alembic upgrade head)

# 3. 서버 기동(서버 1개, 포트 8000). 같은 셸에서 .env가 올라가 있어야 함
python3 tools/run-backend.py --config-dir . server

# 4. 테스트 데이터 적재(로컬 전용, 다시 실행하면 초기 상태로 복원). 마이그레이션 뒤에 실행
python3 test-data/load.py

# 5. 프론트엔드 설치와 기동
(cd frontend && npm install)
python3 tools/run-frontend.py start --background   # 임차인 앱(3000)
python3 tools/run-frontend.py status               # 상태 확인
```

주의
- `python3 tools/run-backend.py --config-dir . --delay 5`(이름 없이 전체 기동)는 서버 1개(8000)와  
  서비스 단독 실행(record 8001, delivery 8002)을 함께 띄움. 보통은 위처럼 `server`만 기동함
- 프론트엔드는 `.env`의 `API_MODE`를 따름. 예시 값은 `mock`(Prism을 바라봄)이므로 실제 서버(8000)를 쓰려면  
  `.env`의 `API_MODE=server`로 바꾸거나 아래 명령을 씀(`tools/run-frontend.py`는 임차인 앱 하나만 띄움)

```bash
cd frontend
npm run dev:server             # 임차인 앱 3000, 실제 서버 연결
npm run dev:landlord:server    # 임대인 웹 3001, 실제 서버 연결
```

- 임대인 링크는 `http://localhost:3001/l/{링크 값}` 모양임. 로그인 없이 연 첫 화면은 동·호수가 가려짐

#### 중지

```bash
# 프론트엔드 중지
python3 tools/run-frontend.py stop

# 백엔드 서비스 중지
python3 tools/run-backend.py --stop

# 백킹서비스 중지
docker compose down
```

#### 테스트 계정 (로컬 전용)

카카오 로그인만 있어 비밀번호가 없음. 시험 환경에서는 `test-data/make_token.py`가 만든 시험 토큰으로 로그인한 것으로 침.  
(서버에 로그인 우회를 두지 않음. 토큰은 시험 환경 서명 키로만 만들며 운영에서 쓰지 않음)

```bash
python3 test-data/make_token.py --list                  # 별칭 목록
python3 test-data/make_token.py tenant-confirmed        # 임차인 앱용 토큰(브라우저 저장소에 넣음)
python3 test-data/make_token.py landlord-a --cookie     # 임대인 웹용 쿠키(bj_session)
```

| 별칭 | 역할 | 용도 |
|------|------|------|
| tenant-draft | 임차인(입주 미확정) | 진행판, 사진 5장 상한, 빠진 필수 공간(욕실) |
| tenant-confirmed | 임차인(입주 확정) | 추가 기록, 모아 보기, 링크 열람 대기 5일째 |
| tenant-moveout | 임차인(퇴거 확정) | 입주 대 퇴거 나란히 비교 |
| tenant-moving-out | 임차인(퇴거 촬영 중) | 퇴거 진행판·촬영, 퇴거 알림 날짜 |
| tenant-boundary | 임차인(덧붙이기 경계) | 입주 7일째(열림)·8일째(닫힘) |
| tenant-empty | 임차인(기록 없음) | 빈 화면, 처음 집 정보 입력 |
| tenant-other | 다른 임차인 | 남의 기록 접근 거절(403) 시험 |
| landlord-a | 임대인 | 링크 L-02·L-03·L-04에 묶인 계정(열람·응답) |
| landlord-b | 다른 임대인 | "다른 카카오 계정" 막힘 시험 |

상세: [테스트 데이터 명세](docs/develop/test-data.md). 시험으로 바뀐 데이터는 `python3 test-data/load.py`로 복원함.

#### 시험 실행

```bash
# 서버 시험(.env를 셸에 올린 뒤. DB 시험은 DB와 마이그레이션이 필요하고, 없으면 건너뜀)
set -a; . ./.env; set +a
(cd record-service && .venv/bin/python -m pytest -q)
(cd delivery-service && .venv/bin/python -m pytest -q)
record-service/.venv/bin/python -m pytest server/tests -q   # server/tests는 record-service의 가상환경으로 실행

# 프론트엔드 시험
(cd frontend && npx tsc --noEmit && npx vitest run)
(cd frontend && npm run build)

# 브라우저 시험(서버 8000, 임차인 3000, 임대인 3001이 떠 있어야 함. 시험 후 test-data/load.py로 시드 복원)
e2e/run-all.sh
```

#### 안드로이드 앱 껍데기(Capacitor)

- `frontend/capacitor.config.ts`와 `frontend/android/`가 있음. appId `kr.bangjeung.app`과 딥링크 `bangjeung://kakao-callback`은  
  확정값이 아닌 **가정값**임
- Capacitor 9 CLI는 Node 24 이상이 필요함. 웹 번들 동기화까지만 확인했고 **APK는 빌드하지 않음**(이 맥에 JDK 없음)
- APK 빌드 절차와 CI 입력은 [안드로이드 껍데기 결과](docs/develop/dev-result-android-shell.md) 4장 참고

## API 엔드포인트 요약

모든 경로 앞에 `/api`가 붙음. 상세는 [docs/design/api/](docs/design/api/).

### record-service ([명세](docs/design/api/record-service-api.yaml))

| Method | Path | 설명 |
|--------|------|------|
| POST | /records | 입주 정보 저장(기록 시작) |
| POST | /records/{recordId}/photos | 사진 올리기(서버 경유·지문값 대조) |
| GET | /records/{recordId}/progress | 진행판 조회(이어 하기 포함) |
| POST | /records/{recordId}/confirm | 기록 확정·잠금(입주·퇴거 공통) |
| GET | /records/{recordId}/comparison | 입주·퇴거 나란히 비교 |

그 밖에 카카오 로그인(`/auth/kakao/app-login`, `/auth/kakao/web-callback`), 추가 기록, 모아 보기(`/me/records`),  
상태 확인(`/health`) 등 공개 16개와 내부 계약 2개가 있음.

### delivery-service ([명세](docs/design/api/delivery-service-api.yaml))

| Method | Path | 설명 |
|--------|------|------|
| POST | /records/{recordId}/share-link | 공유 링크와 메시지 초안 가져오기 |
| GET | /records/{recordId}/landlord-status | 임대인 상태 보기(6단계) |
| GET | /links/{linkToken} | 링크 열기(로그인 전 첫 화면) |
| POST | /links/{linkToken}/views | 기록 열람(열람 기록과 링크 계정 묶기) |
| POST | /links/{linkToken}/responses | 확인·이의 남기기(쌓기만) |

그 밖에 보냈다고 남기기, 새 링크 만들기, 열람 계정 풀기, 집주인 화면으로 보기, 로그인 시작·사건, 이의 사진 등 공개 12개가 있음.

## 테스트 결과

2026-12-11 기준. 모든 수치는 [최종 개발 보고서](docs/develop/test/final-report.md)에서 옮겼고, **미검증은 통과로 세지 않음**.

| 항목 | 결과 |
|------|------|
| 서버 단위·통합 시험 | record 93, delivery 78, server 38건 통과 |
| 프론트엔드 단위 시험 | 156건 통과 |
| API 시험(재시험) | PASS 364 / FAIL 3 / 미검증 15 |
| 프로토타입 커버리지 | 화면 35/35. 기능 엄격 76.6%·참고 92.2%(수정 전 값, 수정 뒤 다시 계산하지 않음). 판정 미통과(수정 전) |
| 브라우저 시험(최신 회귀) | 27건 중 26 통과, 1 실패(TC-42 콘솔 한 줄). 전체 통과로 보지 않음 |
| PO 제품 검증(1회차) | 조건부 통과. Major 1건(안드로이드 프로젝트 없음)은 이후 해소, APK는 미빌드 |
| SP 제품 검증(1회차) | 조건부 통과. Major 1건(비교 화면 집주인 응답 줄)은 최소안으로 반영, 정식 계약은 설계 보완 대기 |

**상세 보고서**: [Final Report](docs/develop/test/final-report.md)

### Known Issues

| # | 심각도 | 설명 |
|---|--------|------|
| 1 | 미검증 | 카카오 로그인, S3 사진 올리기, 확정, 한 바퀴 전체를 실제로 돌려 보지 못함(크리덴셜 없음) |
| 2 | 미검증 | 실기기(촬영·알림·공유·딥링크)와 APK 빌드. CI(JDK 21, Node 24)가 필요함 |
| 3 | Minor | 브라우저 시험 TC-42가 사진 칸의 S3 요청 차단 문구를 오류로 셈(크리덴셜이 생기면 사라질 것으로 판단, 대조는 안 함) |
| 4 | Minor | 새로고침 뒤 `/record/review`·촬영 화면을 직접 열면 0곳으로 보임(초안 저장소가 메모리) |
| 5 | Minor | API 시험 FAIL 3건: 입주일 하한 없음(1900-01-01 저장), 없는 기록 접근이 404가 아니라 403(계약에 404 없음) |
| 6 | Minor | 로그인 사건 호출 제한(Rate Limiting) 없음. 설계가 없어 만들지 않음 |
| 7 | Minor | 문의하기 연락 창구 미정(누르면 안내 문구만 나옴) |

### Known Improvements

| # | 관점 | 설명 |
|---|------|------|
| 1 | SP | 비교 화면의 "입주 때 집주인 응답"을 정식 계약 필드로 반영(현재는 집주인 상태 조회로 만든 최소안, G-10) |
| 2 | PO | 핵심 지표 정의("모든 공간")와 구현(필수 4곳 + 선택은 확인 체크)을 맞춤 |
| 3 | PO | 사진 보관 기간·탈퇴 시 삭제 정책을 정하고 동의 문구에 반영 |
| 4 | PO | 링크가 처음 연 카카오 계정 1개에 묶여, 중개사·가족이 먼저 열면 집주인이 막힘. 안내와 관찰 필요 |
| 5 | PO | 임대인 웹과 서버를 같은 출처 아래 배포하고 카카오 돌아올 주소를 서버 주소로 등록 |
| 6 | 설계 | 쓰기 Valet Key, 지우기 작업, Rate Limiting은 설계 보완 뒤 개발 |

> 상세 테스트 레포트: [docs/develop/test/](docs/develop/test/)

## 문서

- [개발 계획서](docs/develop/dev-plan.md), [API 시험 결과](docs/develop/api-test-result.md), [테스트 데이터](docs/develop/test-data.md)
- [고수준 아키텍처](docs/design/high-level-architecture.md), [API 명세](docs/design/api/),  
  [외부 연동](docs/design/external-integrations.md)

## 라이선스

This project is proprietary and confidential.
