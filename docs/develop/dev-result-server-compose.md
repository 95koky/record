# 서버 1개 조립 결과 (server/compose.py)

> 작성: 데브-백 / 2026-12-11 / develop Phase 3 · 백엔드 통합  
> 근거: dev-plan.md 부록 A-7(조립 규칙), C-17(포트 8000, `/api` 접두), 운영 시험용 우회 검사(HLA 11.1.2)

## 1. 만든 것

| 경로 | 내용 |
|------|------|
| `server/compose.py` | 조립 지점. 두 서비스의 `create_router`를 `/api` 접두로 앱 1개에 붙임. `/health` 별칭, CORS, 오류 처리기, 운영 안전 검사 |
| `server/service_loader.py` | 두 서비스의 `app` 패키지를 `record_app`, `delivery_app` 이름으로 불러옴(A-7의 5번 방식) |
| `server/settings.py` | 조립 지점이 읽는 환경변수(`APP_ENV`, `FIXED_NOW`, `CORS_ALLOWED_ORIGINS`, `LOG_LEVEL`, `SERVER_PORT`, `SERVER_HOST`)와 빈 AWS 변수 정리 |
| `run_server.py` | uvicorn 실행(`server.compose:create_app`, 포트는 `SERVER_PORT` 기본 8000) |
| `server/.run/server.run.xml` | `run-backend.py`가 인식하는 실행 프로파일(이름 `server`, 포트 8000) |
| `server/tests/` | 조립 시험 33건(DB 없음 21 + 실제 PostgreSQL 12) |
| `server/pyproject.toml` | pytest·ruff·mypy 설정만 담음(의존 패키지는 두 서비스와 같아 `record-service/.venv`를 같이 씀) |

서비스 소스(`record-service/`, `delivery-service/`)는 한 줄도 고치지 않음.

## 2. 설계 결정

- 이름 겹침: `importlib.util.spec_from_file_location(alias, app/__init__.py, submodule_search_locations=[app])`로 불러와
  `sys.modules`에 먼저 등록함. 서비스 안쪽 import가 전부 상대 경로라 그대로 풀림. 원래 이름 `app`은 등록되지 않음(시험으로 확인).  
- 연결: `record bootstrap.create_services()`와 `create_record_read_adapter()`를 만들고, 어댑터의
  `read_confirmed_record`, `read_record_owner`를 `delivery bootstrap.create_services(read_confirmed_call=...,  
  read_owner_call=...)`에 넘김.  
  기록 서비스 구현체가 2벌 만들어지지만(서비스 묶음용, 읽기 어댑터용) 연결은 요청 때 맺으므로 비용은 DB 접속 설정 객체 2개 수준임.  
- 앱 1개: 하위 앱을 mount하지 않고 라우터만 `include_router(prefix="/api")`로 붙임(부록 A-7의 4번).
- 오류 처리기: 두 서비스의 `register_error_handlers`를 모두 부름. 서비스 오류(`RecordError`, `DeliveryError`)는 종류가 달라 겹치지 않음.
  입력 검사(`RequestValidationError`)와 예상 밖 오류(`Exception`) 처리기는 나중에 등록한 쪽이 이김 → 기록 서비스 것이 이기도록 전달확인을 먼저 등록함.  
  두 서비스 경로에서 400 `VALIDATION_FAILED` 본문(`code`, `fieldErrors[{field, reason}]`, `traceId`)이 같은 모양임을 시험함.  
- 로그 규칙: 전달확인 단독 앱만 하던 `uvicorn.access` 링크 값 가리기 필터(`LinkTokenMaskFilter`)를 조립 쪽에서 붙임. 실제 서버 로그에서
  `/api/links/{linkToken}`로 가려진 것을 확인함(원본 링크 값 0줄).  
- 빈 AWS 변수: 두 서비스 bootstrap이 각자 `AWS_PROFILE`·`AWS_ENDPOINT_URL_S3`를 지우던 것을 합친 앱에서 한 번만 하도록
  `settings.clear_blank_aws_variables()`에 모아 조립 시작 때 1회 부름(값이 있으면 건드리지 않음, 시험 2건). 각 서비스 bootstrap의 정리 코드는  
  그대로 두었고, 조립 뒤에는 지울 것이 없어 아무 일도 하지 않음.  
- 운영 안전 검사: `APP_ENV`가 `production`(대소문자·공백 무시)이고 `FIXED_NOW`에 값이 있으면 `UnsafeConfigurationError`로 앱 생성을 거절함.
  서비스를 만들기 전에 검사하므로 첫 요청이 아니라 서버 시작 때 걸림. 전달확인 서비스는 `APP_ENV`를 보지 않아 이 검사가 그쪽의 유일한 방어선임.  
  (dev-plan 확정 사항: `APP_ENV` 기본 `local`, `production`에서 시작 거절)

## 3. 실행 결과

### 3-1. 조립 시험 (`record-service/.venv`, 루트에서 `python -m pytest server`)

```text
33 passed, 1 warning in 7.32s
```

- DB 없음 21건: 별칭 패키지 로딩·원래 이름 `app` 미등록, 서비스 소스 간 import 금지(AST), 운영 + `FIXED_NOW` 거절(3가지 표기) 및 다른 조합 5가지 시작 허용,
  안전 검사가 서비스 조립보다 먼저 도는지, 빈 AWS 변수 정리, 두 yaml과 경로·메서드·operationId 일치(28건), `/docs`·`/openapi.json`, CORS 허용·거절,  
  두 서비스 보호 창구 401, 입력 검사 오류 본문 모양.  
- 실제 PostgreSQL 12건(`pytest.mark.db`, 루트 `.env` 접속 정보 필요): 
  - 1단계 기록 단독: 내 기록 모아 보기(R-02), 남의 기록 403, 전달확인 경로 없음(404).
  - 2단계 전달확인 단독: `/health` UP·로그인 검사·없는 링크 404는 단독으로 동작, 기록 읽기가 필요한 창구(링크 열기, 링크 만들기)는 503 `DEPENDENCY_UNAVAILABLE`.
  - 3단계 조립: 확정 기록 링크 만들기(R-02, 기존 링크 반환) → 링크 열기 → 임대인 열람(landlord-a 200, landlord-b 403 `LINK_BOUND_TO_OTHER_ACCOUNT`)
    → 임차인 쪽 상태에서 열람 수·다른 계정 시도 수가 1씩 늘어난 것 확인. 임차인 미리보기, 남의 기록 403, 미확정 기록 409 `RECORD_NOT_CONFIRMED`.  
    같은 요청이 2단계에서는 503, 3단계에서는 200 → 단독 실행의 503이 조립 뒤에 사라짐.  
- 두 서비스 기존 시험: 접속 정보 없이 실행해 기록 64 passed·9 skipped, 전달확인 52 passed·12 skipped. 건너뛴 시험은 DB 시험이며
  합계(73, 64)는 이전 보고와 같음. 이번에는 DB 포함 전체를 다시 돌리지 않음.  
- `ruff check`·`ruff format`·`mypy`(server/) 통과.

시험 데이터 주의: `mutates_seed` 표시가 붙은 시험(링크 열기, 임대인 열람 2건)은 `dlv.access_step_line`, `dlv.view_summary`의 열람 수에 줄을 더 쌓음  
(append-only라 지울 수 없음). 시험·curl 확인 뒤에 `python3 test-data/load.py`를 다시 실행해 시드 기대값(access_step_line 15, view_summary  
4)으로 되돌렸고,  
되돌린 뒤 건수 15를 확인함.

### 3-2. 서버를 실제로 띄워 curl 확인

`python3 .../run-backend.py --config-dir . server`로 기동(PID 34922, 내가 띄운 PID로만 `kill`, 종료 뒤 8000 포트 비어 있음 확인).  
시험 토큰은 `test-data/make_token.py`로 만든 것을 씀. 사진 주소 서명용 값은 로컬 서명만 되는 임의 값을 환경변수로 줌(실제 S3 호출 없음).

| 요청 | 결과 |
|------|------|
| `GET /health` | 503 `{"status":"DOWN","checks":{"database":"UP","photoStore":"DOWN"}}` (사진 저장소 미설정이라 예상된 값) |
| `GET /api/me/records` (tenant-confirmed) | 200, R-02 1건 |
| `POST /api/records/{R-02}/share-link` | 200, 시드 링크(L-02) 반환 + 메시지 초안 |
| `GET /api/links/{L-02}` | 200, 가려진 주소 안내 |
| `POST /api/links/{L-02}/views` (landlord-a, `bj_session` 쿠키) | 200, `mode: LANDLORD` |
| `GET /api/records/{R-02}/landlord-status` | 200, `VIEWED_AWAITING` |
| `GET /docs`, `GET /openapi.json` | 200, 200 |
| openapi(실서버) vs 두 yaml | 경로·메서드 28 대 28, 차이 0(내부 계약 `/internal/record-read/*` 2개는 HTTP 경로가 아니라 제외) |
| CORS preflight | `https://localhost`, `http://localhost:3000`, `http://localhost:3001` 허용(`authorization`, `idempotency-key` 헤더 포함). `https://evil.example`는 허용 헤더 없음 |
| `APP_ENV=production FIXED_NOW=... python run_server.py` | `UnsafeConfigurationError`로 시작 거절(트레이스백 확인, 종료 코드 1) |

## 4. 못 한 것 · 알아 둘 것

- 사진 저장소(S3)·카카오·Slack은 크리덴셜이 없어 실호출하지 않음. 사진 올리기·카카오 로그인·실제 이미지 열기는 미검증.
  사진 주소 만들기는 로컬 서명이라 임의 키로 성공했지만, 실제 버킷에서 열리는지는 확인하지 않음.  
- `/health`는 사진 저장소 연결 확인(`head_bucket`)을 포함하므로 S3 설정 전에는 503임(DB는 UP). ALB 상태 확인은 `PHOTO_BUCKET`·실제 키가 들어간 뒤에야 200이 됨.
  기동만 확인하는 가벼운 경로가 필요하면 정할 일이며 이번에는 기록 서비스의 기존 동작을 그대로 노출함.  
- `/health` 별칭은 `/api/health`와 operationId가 겹쳐서 문서(openapi)에서만 숨김(동작은 함).
- 시험 중 `/health` 호출(오프라인 시험 1건, curl 1건)은 사진 저장소 `head_bucket`을 실제로 AWS에 보냄(임의 키라 실패해 DOWN이 됨).
  "DB 없음" 시험이지만 이 1건은 바깥 네트워크를 씀.  
- 동시 요청 경쟁 시험(C-09), 6장 쓰기 문장 시험은 이번 범위가 아님(dev-plan대로 별도).
- 실행 프로파일의 작업 폴더는 `record-service`(그 `.venv`를 찾기 위함)이고 스크립트는 루트 `run_server.py`임. `run-backend.py`가 SDK_HOME의
  `$PROJECT_DIR$`를 펼치지 않기 때문임. `run-backend.py --config-dir . --delay 5` 전체 기동은 서비스 단독 프로파일(8001, 8002)도 함께 띄움.  
  전체 기동에는 이번 조립 프로파일(8000)만 쓰고 단독 프로파일은 따로 돌리는 것이 맞는지는 `run-backend.py` 쪽 정리가 필요함(이번에는 건드리지 않음).  
- `.env`는 자동으로 읽히지 않음. `run-backend.py`는 `${VAR}`를 OS 환경변수에서 펼치므로 `set -a; . ./.env; set +a` 뒤에 실행해야 함.
- 단톡방 보고 3회(설계 시작, 조립 시험 통과, 서버 curl 확인).
