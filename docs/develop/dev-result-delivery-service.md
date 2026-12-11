# delivery-service 개발 결과 (Phase 2 / Step 1, 트랙 B)

## 1. 구현한 창구 12개 (계약: docs/design/api/delivery-service-api.yaml)
접두어 `/api`. 경로·메서드 12쌍이 계약 파일과 같은지  
`tests/test_presentation.py`의 경로 비교 시험이 확인함.

| 창구 | 메서드·경로 | 인증 |
|------|-------------|------|
| getOrCreateShareLink | POST /records/{recordId}/share-link | 필요 |
| recordDelivery | POST /records/{recordId}/deliveries | 필요, Idempotency-Key |
| reissueShareLink | POST /records/{recordId}/share-link/reissue | 필요 |
| unbindLinkViewer | DELETE /records/{recordId}/share-link/bound-account | 필요 |
| getLandlordStatus | GET /records/{recordId}/landlord-status | 필요 |
| getOwnerPreview | GET /records/{recordId}/landlord-preview | 필요 |
| openShareLink | GET /links/{linkToken} | 없음 |
| startLandlordLogin | POST /links/{linkToken}/login-start | 없음 |
| recordLoginEvent | POST /links/{linkToken}/login-events | 없음 |
| viewSharedRecord | POST /links/{linkToken}/views | 필요 |
| uploadObjectionPhoto | POST /links/{linkToken}/objection-photos | 필요 |
| submitLandlordResponse | POST /links/{linkToken}/responses | 필요, Idempotency-Key |

로그인 정보는 `Authorization: Bearer`(앱)와 `bj_session` 쿠키(웹) 모두 받음. 오류 확인 순서는 401, 400, 404, 403, 409, 422.

## 2. 실제로 실행한 검증
- `pytest -q` (환경변수 로드): 64 passed. `-m db`만: 12 passed.  
- 환경변수 없이: 52 passed, 12 skipped. 건너뛴 12개는 DLV_DB_DSN이 없는 DB 시험이며 통과로 세지 않음.  
- `ruff check app tests`: All checks passed. `mypy`(app 36개 파일): no issues.  
- 금지 import(domain·application·presentation), 'infrastructure' 단어, TODO·FIXME·HACK·MOCK_ 검사: 모두 0건.  
- Alembic: DB_ADMIN_DSN으로 `alembic upgrade head` 적용, dlv 표 6개와 `dlv.alembic_version`(0001) 확인.  
- 처음부터 새로 만든 DB 검증: 임시 `postgres:18` 컨테이너(포트 55432)에 `db/init`을 붙여 기동했음.  
  관리자 계정으로 `alembic upgrade head` 적용 후 dlv_app 계정으로 DB 시험 12개 통과. 확인 뒤 컨테이너 중지.  
- 실제 PostgreSQL 통합 시험(dlv_app 계정, 12개):  
  - 사용 중 링크 유일 인덱스가 두 번째 사용 중 링크를 거절  
  - 응답 뒤 링크 폐기·계정 풀기를 트리거가 거절(`LANDLORD_ALREADY_RESPONDED:` 머리)  
  - 쌓기만 트리거(`APPEND_ONLY:`)는 표 주인 계정으로, 앱 계정은 고치기·지우기 권한 자체가 없음  
  - 동시에 처음 여는 두 계정 중 1개만 묶임  
  - 같은 요청 키 동시 4건에서 1줄만 쌓이고 오류 없음, 보관 기한 지난 키 교체  
  - 열람 합계가 링크·계정 교체 뒤에도 유지  
- 서버 기동(`run_api.py`, 포트 8002) 후 curl 결과:  
  - /health 200  
  - login-start 200 (쿠키 HttpOnly·Secure·SameSite=Lax·Path=/api/auth·Max-Age=600)  
  - login-events 204, 없는 링크 404, 로그인 없는 status 401  
  - 읽기 함수 없는 단독 실행의 openShareLink는 503  
  - 단계 줄 2건(LOGIN_CLICKED, LOGIN_CANCELLED)이 DB에 쌓인 것 확인  
  - 접속 기록에서 링크 값이 `{linkToken}`으로 가려짐(원본 값 0건)

## 3. 환경·구성 변경
- `db/init/21-dlv-tables.sql`, `22-dlv-grants.sql` 삭제. 스키마·역할·USAGE는 `20-dlv-schema-role.sql`에 유지.  
- 표·권한은 Alembic 0001로 이동. 기존 개발 DB의 dlv 표 6개·함수 2개는 관리자 계정으로 지우고 다시 만듦(볼륨 유지).  
- 새 환경변수 이름(값 없음): `KAKAO_AUTHORIZE_URL`, `S3_CONNECT_TIMEOUT_SECONDS`, `S3_READ_TIMEOUT_SECONDS`.  
  dev-plan 10-6 표 3과 `.env.example`에 추가.  
- 빈 문자열 `FIXED_NOW`·`AWS_PROFILE`·`AWS_ENDPOINT_URL_S3`는 값 없음으로 취급.  
  서버 기동 중 빈 AWS_PROFILE 때문에 boto3가 프로필을 못 찾던 문제를 발견해 고침.  
- 조립(bootstrap)이 빈 `AWS_PROFILE`·`AWS_ENDPOINT_URL_S3`를 프로세스 환경에서 지움.  
  프로세스 전체에 적용되므로 합친 앱에서는 기록 서비스에도 영향을 줌.

## 4. 하지 못한 것·가정
- 단독 실행에서는 기록 서비스 읽기 함수가 없어 읽기가 필요한 창구가 503 `DEPENDENCY_UNAVAILABLE`로 답함.  
  조립 앱에서 `create_services(read_confirmed_call, read_owner_call)`로 주입하며, 합친 상태의 통합 시험은 하지 않음.  
- `test/design-contract/delivery-service/*.spec.ts` 행위 계약 시험은 서버에 대해 실행하지 않음.  
  같은 기대를 pytest로 옮겨 확인했지만 팀의 계약 시험 묶음 자체를 통과한 것은 아님.  
- 운영에서 FIXED_NOW가 켜져 있으면 시작을 막는 검사는 구현하지 않음.  
- 응답 사진은 content-type으로만 415를 판단하고 실제 이미지 여부는 보지 않음.  
- 카카오 client_id·돌아올 주소가 비어 있으면 인가 주소의 해당 값도 빔(서버는 기동). 값이 채워진 뒤 확인 필요.  
- 동시 요청 경쟁은 저장소 수준(스레드 2 ~ 4개)만 시험함. 서비스·HTTP 수준 동시 시험은 하지 않음.  
- 서버 확인 뒤 `pkill -f run_api.py`로 내 서버를 멈췄음. 이 패턴은 같은 이름의 다른 프로세스도 끌 수 있어,  
  기록 서비스 트랙이 같은 스크립트로 서버를 띄워 둔 상태였다면 함께 꺼졌을 가능성을 배제하지 못함.

## 5. 외부 연동 미검증
- EXT-01 카카오 로그인: 인가 주소 조립만 구현(호출 없음). 주소 모양만 단위 시험.  
  실제 로그인 왕복은 미검증(크리덴셜 미설정).  
- EXT-02 Amazon S3: `ObjectPhotoStorage`에 실제 boto3 코드(저장, 읽기 주소 서명)를 구현.  
  읽기 주소 서명은 시험 안의 가짜 자격 증명으로 로컬 계산만 확인.  
  저장은 호출 내용을 담는 대역 클라이언트로 오류 번역만 확인. 실제 버킷 저장·읽기는 미검증.  
- EXT-03 Slack: 이 서비스는 사용하지 않음.
