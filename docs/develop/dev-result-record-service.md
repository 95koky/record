# record-service 개발 결과 (Phase 2 / Step 1, 트랙 A)

## 1. 구현한 창구 18개 (계약: docs/design/api/record-service-api.yaml)
공개 16개는 접두어 `/api`. 내부 계약 2개는 HTTP 경로가 아니라 같은 프로세스 함수 호출임.  
`tests/test_contract_paths.py`가 공개 16개의 (메서드, 경로, operationId)가 yaml과 같은지 비교함.  
오류 확인 순서는 401, 400, 404, 403, 409, 422(로그인은 `Depends`라 본문 검사보다 먼저 나감).

| operationId | 메서드·경로 | 인증 |
|-------------|-------------|------|
| loginTenantWithKakao | POST /auth/kakao/app-login | 없음 |
| handleLandlordKakaoCallback | GET /auth/kakao/web-callback | 없음(302) |
| createRecordWithHouseInfo | POST /records | 필요 |
| changeMoveOutDate | PATCH /records/{recordId}/move-out-date | 필요 |
| setSpaceStatus | PUT /records/{recordId}/spaces/{spaceCode}/status | 필요 |
| uploadPhoto | POST /records/{recordId}/photos (multipart) | 필요 |
| saveDefectDetail | PUT /photos/{photoNo}/detail | 필요 |
| deleteDraftPhoto | DELETE /photos/{photoNo} | 필요 |
| getProgressBoard | GET /records/{recordId}/progress | 필요 |
| getFinalCheck | GET /records/{recordId}/final-check | 필요 |
| confirmRecord | POST /records/{recordId}/confirm | 필요, Idempotency-Key |
| registerAddition | POST /records/{recordId}/additions | 필요, Idempotency-Key |
| getMyRecords | GET /me/records | 필요 |
| issueOriginalReadUrl | GET /photos/{photoNo}/original-url | 필요 |
| getMoveInOutComparison | GET /records/{recordId}/comparison | 필요 |
| checkHealth | GET /health (`/api/health`와 `/health` 둘 다) | 없음, 503이면 실패 항목 포함 |
| readConfirmedRecord (내부) | `create_record_read_adapter().read_confirmed_record(record_id, scope)` | 함수 호출 |
| readRecordOwner (내부) | `create_record_read_adapter().read_record_owner(record_id)` | 함수 호출 |

- 로그인 정보는 `Authorization: Bearer`(앱)와 `bj_session` 쿠키(웹) 모두 받음. JWT(HS256), 클레임 `sub`·`iat`·`exp`  
- 내부 계약 응답은 `{"status": 200|404, "body": camelCase JSON}`. 확정 전은 404 `RECORD_NOT_CONFIRMED`, 주인 없음은 404 `RESOURCE_NOT_FOUND`  
- 범위는 Phase 1 MVP임. Phase 2 코드 항목(Valet Key 정식화, 지움 작업, 요청 횟수 제한)은 만들지 않음

## 2. 실제로 실행한 검증
실행 위치 `record-service/`, 환경변수는 루트 `.env`를 읽어 실행함.

| 명령 | 결과 |
|------|------|
| `pytest -q` (`.env` 로드, 실제 PostgreSQL 18 포함) | 73 passed |
| `pytest -q` (환경변수 없이) | 64 passed, 9 skipped(실제 DB 시험 9건은 DSN이 없으면 건너뜀) |
| `ruff check .` / `ruff format --check .` | All checks passed / 68 files already formatted |
| `mypy` (app 48개 파일) | Success: no issues found |
| 금지 import 점검 `grep -rnE "^(from\|import) (psycopg\|sqlalchemy\|redis\|httpx\|requests\|jwt\|boto3\|botocore\|PIL)" app/application app/domain` | 결과 없음 |
| `grep -rn "infrastructure" app/presentation app/application app/domain` | `ports.py` 머리 설명 문장 1건뿐(import 아님) |
| `grep -rnE "TODO\|FIXME\|HACK\|MOCK_\|SAMPLE_\|FAKE_" app alembic` | 결과 없음 |

시험 구성(파일별 건수): 어댑터 10, 촬영 9, 확정·추가·비교 9, 회원·집 8, 실제 DB 9, 도메인 규칙 6, 상태확인 4,  
임대인 돌아오기 4, 설정 4, 계약 경로 1, 칸막이 2, 모델 2, 기록 읽기 포트 2.

실제 PostgreSQL 시험(`tests/test_sql_repositories.py`)이 확인한 것:
- 사진 시도 번호 증가, 같은 번호 중복 처리, 공간당 5장 상한  
- 8개 동시 올리기에서 정확히 5건 성공·3건 거절(기록 행 잠금)  
- 확정 뒤 올리기·공간 상태·지우기·상세 저장이 `RECORD_LOCKED`로 거절, 서비스를 거치지 않은 직접 UPDATE도 트리거가 거절  
- 필수 공간 모자람은 확정 안에서 되돌림(아무것도 잠그지 않음)  
- 5개 동시 확정에서 성공 1건, 나머지 None, 확정 줄 1건  
- 추가 기록 묶기·재묶기 거절, 같은 사진 번호의 "일치" 줄 유일 인덱스가 직접 INSERT를 거절  
- 시험이 만든 데이터는 관리자 계정으로 지웠고, 끝난 뒤 `rec` 표 7개의 건수가 모두 0임을 확인함

서버 기동·호출 확인(`run_api.py`, 포트 8010, 내가 띄운 PID로만 종료):
- `GET /api/health` → 503 `{"status":"DOWN","checks":{"database":"UP","photoStore":"DOWN"}}`.  
  `PHOTO_BUCKET`이 비어 있어 사진 저장소가 DOWN인 것이 정상 동작임(실제 상태 그대로 보고)  
- 시험용 회원 1명을 만들고 만든 JWT로 `POST /api/records` 201, `GET /api/me/records` 200, `GET .../progress` 200,  
  `GET .../final-check` 200, `POST .../confirm` 422(필수 4곳 빠짐, `spacesToReupload` 포함), 토큰 없이 `GET /api/me/records` 401,  
  가짜 파일 올리기 415, `GET /api/auth/kakao/web-callback` 302. 확인 뒤 시험 회원·기록은 지움

## 3. 환경·구성 변경
- 표 생성은 Alembic으로 이전함. `db/init/11-rec-tables.sql`, `12-rec-grants.sql` 삭제. `10-rec-schema-role.sql`(스키마·역할)과 `01-role-passwords.sh`는 유지  
- `record-service/alembic/versions/0001_create_rec_tables.py`: 설계서 SQL(표 7개·인덱스·트리거·함수·권한).  
  이력 표는 `rec.alembic_version`(DLV의 표와 겹치지 않게), 관리자 접속 `DB_ADMIN_DSN`, 드라이버 `postgresql+psycopg`.  
  적용 명령: `set -a; source ../.env; set +a; .venv/bin/alembic upgrade head` (실행 위치 `record-service/`).  
  기존 `rec` 표는 `docker compose down -v` 없이 `DROP`한 뒤 마이그레이션으로 다시 만들어 확인함  
- 새 환경변수(이름만): `APP_ENV`, `PHOTO_KEY_PREFIX`, `THUMBNAIL_MAX_EDGE`, `MESSENGER_TIMEOUT_SECONDS`, `KAKAO_TOKEN_URL`,  
  `KAKAO_USER_URL`, `LANDLORD_POLICY_VERSION`(`.env.example`과 `dev-plan.md` 10-6 표 3에 추가). `S3_*_TIMEOUT_SECONDS`는 이미 있었음  
- 선택 설정을 빈 문자열로 둔 `.env`(`FIXED_NOW=`, `AWS_PROFILE=` 등)는 값 없음으로 읽음. 빈 카카오·S3 설정은 시작을 막지 않고  
  호출 때 503(`IDP_UNAVAILABLE`, `PHOTO_STORE_FAILED`)으로 알림  
- 패키지 구조: `docs/develop/dev/record-service-package-structure.md`

## 4. 하지 못한 것·가정
- **HEIC 미지원**: 계약은 HEIC를 허용하지만 사진 검사기(Pillow)가 HEIC를 열지 못해 415로 거절함. 앱이 올리기 전에 JPEG로 줄여 보내는 흐름(yaml 설명)에서는 영향 없음.  
  HEIC 직접 수용이 필요하면 `pillow-heif` 추가가 필요함 `[확인 필요]`  
- **"채움" 정의(2026-12-11 변경)**: 해당 없음은 사진 없이 채움, 흠 없음은 채운 사진 1장 이상, 흠 있음은 전체·가까이 사진이 모두 있어야 채움.  
  프로토타입 기준에 맞춤. 상세는 `dev-result-be-integration-fix.md`  
- **없는 기록의 403**: yaml에 404가 없는 `uploadPhoto`, `setSpaceStatus`는 없는 기록도 403 `FORBIDDEN_NOT_OWNER`로 응답함(기록 유무를 알리지 않음, 전달확인 트랙과 같은 선례).  
  나머지 창구는 404 `RESOURCE_NOT_FOUND`  
- 저장소 저장 뒤 DB 저장이 실패하면 사진 저장소에 쓴 파일이 남을 수 있음(고아 파일). 정리 작업은 Phase 2 지움 작업 범위로 둠  
- 같은 요청 키의 결과 보관 시간(`IDEMPOTENCY_RETENTION_HOURS`)은 정책 값만 읽고, 만료된 키를 지우는 작업은 만들지 않음(Phase 2)  
- 실제 브라우저·앱·카카오·S3·Slack 연결 시험은 하지 못함(아래 5절)  
- 동시 요청 경쟁 시험은 저장소 단위(실제 DB)에서만 했고, HTTP 서버를 여러 개 띄운 부하 시험은 하지 않음

## 5. 외부 연동 미검증
어댑터 코드는 실제 연동 코드로 완성함. 시험은 가짜 전송(`httpx.MockTransport`, botocore `Stubber`)으로 요청 모양·오류 변환을 확인했고,  
실제 호출은 크리덴셜 미설정이라 하지 못함.

| ID | 어댑터 | 상태 |
|----|--------|------|
| EXT-01 | `KakaoIdentityGateway`(토큰 교환 → 사용자 확인) | 미검증(크리덴셜 미설정) |
| EXT-02 | `ObjectPhotoStorage`(boto3 put/head/presign, 작은 사본 생성) | 미검증(크리덴셜 미설정, `PHOTO_BUCKET` 비어 있음) |
| EXT-03 | `MessengerAlertGateway`(웹훅 POST, 비동기, 실패 무시) | 미검증(크리덴셜 미설정) |

- 웹훅 주소가 없으면 알림은 전송하지 않고 서버 기록에만 남김  
- 카카오 4xx는 `KAKAO_AUTH_FAILED`, 시간 초과·5xx는 `IDP_UNAVAILABLE`로 바꾸고 둘 다 실패 알림을 보냄
