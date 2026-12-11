# 백킹서비스 설치 결과서

- 작성: 데브-백 / 2026-12-11 / develop Phase 1 Step 3  
- 가이드: `resources/guides/develop/backing-service-setup.md` (PostgreSQL 기본 제품이라 카테고리 가이드 불필요)

## 1. 설계서 분석 결과

| 확인 항목 | 판단 결과 | 근거 |
|----------|----------|------|
| DB 종류·구성 | PostgreSQL 18 단일 인스턴스, database `bangjeung` 1개 안에 스키마 `rec`·`dlv` 분리 | dev-plan 10-2, 두 스키마 설계서 |
| Cache | 사용 안 함 | 10-2 (캐시 설계서 MVP 캐시 없음) |
| MQ | 사용 안 함 | 10-2 (비동기는 Slack 알림 1곳뿐) |
| AI 서비스 | 없음(`ai` 프로파일 없음) | AGENTS.md |
| OpenAPI | `record-service-api.yaml`, `delivery-service-api.yaml` 2개 → Prism 2개 | docs/design/api |
| 객체 저장소(S3 호환 컨테이너) | 이번 단계에서 만들지 않음 `[확인 필요]` | 10-2 표 밖 추가·C-10. 이번 요청 범위(DB·Prism)에 없어 미구성 |

가이드와 다르게 한 점  
- 가이드 예시는 서비스별 database 분리지만, 설계(스키마 `rec`·`dlv`, 계정 `rec_app`·`dlv_app`)를 따라 database 1개 + 스키마 2개로 구성함  
- 가이드는 "테이블 생성 금지"지만, 이번 요청이 설계 DDL(1~5장)을 init으로 적용해 테이블 존재까지 확인하는 것이라 테이블도 init에 포함함.  
  **Phase 2/Step 1 Alembic은 이 테이블을 기준선(baseline)으로 인정(stamp)하거나, `db/init/11-`·`21-` 테이블 파일을 init에서 빼야 함.**  
  둘 다 하지 않으면 마이그레이션이 "이미 존재" 오류로 실패함

## 2. 생성한 파일

| 파일 | 설명 |
|------|------|
| `docker-compose.yml` | 프로젝트 이름 `bangjeung`, postgres(기본) + `mock` 프로파일(prism-record, prism-delivery) |
| `.env.example` | dev-plan 10-6 표의 변수 키 전부 + 백킹서비스 변수. 비밀은 빈 값. 루트 `.env`는 만들지 않음 |
| `db/init/01-role-passwords.sh` | `rec_app`·`dlv_app`을 환경변수 비밀번호로 생성(값 하드코딩 없음) |
| `db/init/10~12-rec-*.sql` | `record-service-schema.md` 1장(스키마·역할), 2~4장(테이블·인덱스·잠금 트리거), 5장(권한)을 그대로 추출 |
| `db/init/20~22-dlv-*.sql` | `delivery-service-schema.md` 같은 구성 |
| `.gitattributes` | `*.sh text eol=lf` |

- 6장(쓰기 문장)은 init에 넣지 않음. 동시 요청 경쟁 시험도 하지 않았음  
- init은 DB 볼륨이 비어 있을 때만 실행됨. 다시 적용하려면 `docker compose down -v` 후 기동  
- init `.sh`는 실행 권한(755)을 부여했음. 커밋 때 `git update-index --chmod=+x db/init/01-role-passwords.sh` 필요할 수 있음

## 3. 연결 정보

### PostgreSQL 18.7 (컨테이너 `bangjeung-postgres`)

| 항목 | 값 |
|------|---|
| Host / Port | `127.0.0.1` / 5432 (`DB_PORT`로 변경, 호스트 로컬 접속만 열어 둠) |
| Database | `bangjeung` (`DB_NAME`) |
| 관리자 | `record` (`DB_ADMIN_USER`, 비밀번호 `DB_ADMIN_PASSWORD`) |
| 기록 서비스 계정 | `rec_app` (스키마 `rec`만) |
| 전달확인 서비스 계정 | `dlv_app` (스키마 `dlv`만) |
| DSN 형식 | `postgresql://rec_app:<REC_APP_PASSWORD>@localhost:5432/bangjeung` (`REC_DB_DSN`), `dlv_app`은 `DLV_DB_DSN` |

비밀번호는 이 문서에 적지 않음.

### Prism Mock (mock 프로파일, `stoplight/prism:5` = 5.15.10 확인)

| 컨테이너 | yaml | 호스트 포트 |
|---------|------|-----------|
| `bangjeung-prism-record` | record-service-api.yaml | 4010 |
| `bangjeung-prism-delivery` | delivery-service-api.yaml | 4011 |

## 4. 기동 방법

```bash
cp .env.example .env     # 비밀 칸 채우기. 로컬 임시 비밀번호: openssl rand -hex 16 (값에 $ 금지)
docker compose up -d                        # PostgreSQL
docker compose --profile mock up -d         # + Prism 2개
```

**compose 명령(`ps`·`down`·mock만 기동 포함)은 전부 위 비밀번호 3개(`DB_ADMIN_PASSWORD`, `REC_APP_PASSWORD`, `DLV_APP_PASSWORD`)가 필요함(없으면 즉시 오류).**  
현재 떠 있는 DB의 비밀번호는 임시 env 파일에만 있음. 값을 잃으면 `docker compose down -v` 후 새 `.env`로 다시 기동(데이터 초기화됨).  
이번 검증은 루트 `.env` 없이 임시 폴더의 env 파일을 `--env-file`로 주입해 실행함(비밀번호는 `openssl rand -hex 16`으로 생성, 저장소에 없음).

## 5. 검증 결과 (실제 실행)

### 5-1. 기동 상태

```
bangjeung-postgres         Up 2 minutes (healthy)   127.0.0.1:5432->5432/tcp
bangjeung-prism-delivery   Up                       127.0.0.1:4011->4010/tcp
bangjeung-prism-record     Up                       127.0.0.1:4010->4010/tcp
```

### 5-2. 스키마·테이블·계정 (psql 조회)

- 스키마: `rec`, `dlv` 존재  
- 테이블 13개: `rec` 7개(addition, confirmation, idempotency_result, member, photo, record, space_entry),  
  `dlv` 6개(access_step_line, delivery_line, idempotency_result, response_line, share_link, view_summary)  
- 일반(비내부) 트리거 9개, 인덱스 31개(`pg_indexes`, 두 스키마 합계)  
- 역할: `rec_app`(login, 슈퍼유저 아님), `dlv_app`(login, 슈퍼유저 아님)  
- `has_schema_privilege`: rec_app→dlv = f, dlv_app→rec = f, rec_app→rec = t

### 5-3. 칸막이 (비밀번호 인증, 컨테이너 네트워크 TCP로 접속)

```
rec_app  -> select count(*) from rec.record      : 0   (성공)
rec_app  -> select count(*) from dlv.share_link  : ERROR: permission denied for schema dlv
dlv_app  -> select count(*) from dlv.share_link  : 0   (성공)
dlv_app  -> select count(*) from rec.record      : ERROR: permission denied for schema rec
잘못된 비밀번호(rec_app)                           : FATAL: password authentication failed for user "rec_app"
```

환경변수로 주입한 비밀번호가 실제 계정에 적용된 것도 이 결과로 확인됨.

### 5-4. Prism 응답

```
GET 4010 /health         -> 200 {"status":"UP","checks":{"database":"UP","photoStore":"UP"},...}
GET 4010 /me/records     -> 200 {"records":[{"recordId":"3f2b8c1e-...","address":"서울시 관악구 봉천로 123",...
GET 4010 /me/records (Authorization 없음) -> 401 {"code":"UNAUTHENTICATED",...}
POST 4010 /records {} (Bearer) -> 400 {"code":"VALIDATION_FAILED",...}   (yaml에 정의된 예시 응답)
GET 4011 /links/abc      -> 422 (경로 값 형식 검증 실패, 아래 5-5 참고)
GET 4011 /records/{id}/share-link -> 405 (yaml에 GET 없음, POST만 있음. 경로는 인식됨)
```

- Prism은 yaml의 `security`를 검사함. 인증이 필요한 경로는 `Authorization: Bearer x` 같은 헤더가 없으면 401임  
- `GET 4011 /records/{uuid}/landlord-status` (Bearer) -> 200 `{"recordId":"3f2b8c1e-...","stage":"NOT_SENT",...}`  
- `GET 4011 /links/abc`의 422는 `linkToken` 형식 검증 실패이며, 형식에 맞는 토큰으로 200은 시험하지 않았음

### 5-5. `/api` 접두 처리 (dev-plan "Prism의 /api 접두 처리 미확인" 해소)

| 요청 | 결과 |
|------|------|
| 4010 `/health`, `/me/records` | 200 |
| 4010 `/api/health`, `/api/me/records` | **404 NO_PATH_MATCHED** |
| 4011 `/links/abc`, `/records/{id}/share-link` | 경로 인식(422·405) |
| 4011 `/api/links/abc`, `/api/records/{id}/share-link` | **404 NO_PATH_MATCHED** |

**결론: Prism은 `/api` 접두를 처리하지 않고 yaml의 경로(`/records` 등)만 인식함.**  
프론트 개발 프록시가 `/api/...`를 받으면 **`/api`를 떼고** 4010·4011로 넘겨야 함(예: Vite `proxy`의 `rewrite: p => p.replace(/^\/api/, '')`).  
어느 경로를 4010·4011 중 어디로 보낼지는 dev-plan 부록 B-1의 DLV 경로 목록을 따름.  
참고: Prism 시작 로그에 `inproc://` 서버(내부 읽기 포트 2개)에 대한 경고는 나오지 않았고, `/internal/record-read/...` 경로가 일반 경로로 노출됨(프론트가 쓰지 않는 경로).

## 6. 시행착오·주의

- Prism 기본 실행(`--multiprocess`)은 이 이미지(5.15.10)에서 `TypeError: ... 'isPrimary'`로 즉시 종료됨.  
  `--multiprocess=false`를 command에 넣어 해결함(`docker-compose.yml` 반영)  
- Prism 이미지는 amd64만 제공해 Apple 실리콘에서 에뮬레이션됨. 시작에 10~30초 걸려 직후 요청은 빈 응답이 올 수 있음. `platform: linux/amd64`를 명시함  
- 이미지 태그는 `stoplight/prism:5`(실제 5.15.10). dev-plan 10-5의 npm `@stoplight/prism-cli` 5.16.0과 다름 `[확인 필요]`. 동작에는 영향 없었음  
- PostgreSQL 18 이미지는 데이터 폴더를 버전별 하위 폴더로 쓰므로 볼륨을 `/var/lib/postgresql`에 마운트함(기동 정상)  
- Prism 응답의 CORS: `Origin` 헤더가 없으면 `Access-Control-Allow-Origin: *`, `Origin: http://localhost:3001`을 보내면 그 값을 그대로 돌려줌(`Allow-Credentials: true`).  
  `Allow-Headers: *`가 쿠키 포함 요청에서 브라우저에 통하는지는 확인하지 못함 `[확인 필요]`. 기본은 같은 출처 프록시(C-14) 사용

## 7. 확인하지 못한 것

- 6장 쓰기 SQL, 동시 요청 경쟁 시험 7종, 트리거(잠금·쌓기만 규칙)의 실제 거부 동작(테이블·트리거 존재만 확인함, 위반 시도는 하지 않음)  
- Prism 4011의 200 응답 경로 확인  
- 로컬 S3 호환 컨테이너(C-10), 카카오·S3·Slack 실호출  
- Alembic 마이그레이션과 init 테이블의 충돌 처리(1장 참고, Phase 2/Step 1)  
- 사용자의 기존 컨테이너(mariadb, plantuml, mermaid-cli)는 건드리지 않았고 계속 실행 중임

## 8. 연결 확인 체크리스트

- [x] PostgreSQL: healthy, 스키마·테이블·계정 조회 확인
- [x] 칸막이: rec_app↔dlv_app 교차 접근 거부 확인
- [x] Prism Mock 2개: 응답 확인
- [x] Redis·MQ: 설계상 불필요
- [ ] S3 호환 컨테이너: 미구성
