# 종합 개발 계획서 - 백엔드 영역 초안

- 작성: 데브-백(백엔드 개발자) / 2026-12-11 / 개발 Phase 1 / Step 1-1(개발 계획 수립)  
- 용도: `docs/develop/dev-plan.md` 통합 전 백엔드 담당 초안. 통합·최종 검수는 아키(소프트웨어 아키텍트)가 함  
- 가이드: `{NPD_PLUGIN_DIR}/resources/guides/develop/dev-plan.md`(backend-developer 담당 1 ~ 5번)  
- 담당 섹션: 1, 2, 3, 6(백엔드 부분), 8, 10-1, 10-2, 10-3, 10-5(백엔드 행), 10-6 + "불일치" 표 + "개발 착수 확정 사항" 표  
- 개발 범위(AGENTS.md `### develop`): Phase 1 MVP + Phase 2 중 코드 항목(쓰기 Valet Key, 지우기 작업, Rate Limiting,  
  React 전환). 인프라 설정(다중 가용 영역 DB, 자동 확장, WAF, 인프라 코드화)은 배포 단계라 제외  
- AI 서비스: SKIP(MVP AI 기능 0개, `logical-architecture.md` "AI 서비스 아키텍처"). 이 초안에 AI 항목 없음  
- 표현 원칙: 방증의 기록은 "퇴거 정산 때 꺼내 보는 기록"임. 법적 증거력을 보장하는 문구는 쓰지 않음  
- 이 문서는 코드를 담지 않는 계획 문서이며, 시크릿 값은 어디에도 적지 않음(이름만 기록)

## 근거 확인 요약 (번호 없음, 통합 때 섹션 0과 겹치지 않게 함)

| 확인 항목 | 방법 | 결과 |
|-----------|------|------|
| 서비스 목록 | `logical-architecture.md` 핵심 컴포넌트·서비스 책임 읽기 | 서비스 2개(REC, DLV), 배포 1개 |
| 기록 API 수 | `api/record-service-api.yaml`의 `paths` 아래 operationId를 awk로 셈 | 18개 = 공개 16 + 내부 계약 2 |
| 전달확인 API 수 | `api/delivery-service-api.yaml` 같은 방법 | 12개(전부 공개) |
| 시퀀스 의존 | `sequence/outer/*.puml` 10개에서 서비스 간 호출을 grep | 전달확인 → 기록 읽기 포트(읽기만) 1갈래 |
| 비동기 통신 | 같은 파일의 "비동기"·큐 표기 grep | MQ 없음. 팀 메신저 알림만 비동기 전송(응답 무관) |
| 캐시 | `database/cache-db-design.md` | MVP 캐시 없음(Redis 미구성) |
| ErrorCode 수 | 두 yaml과 `common-base.puml`의 enum을 셈 | 3곳 모두 27개(`package-structure.md`는 26개로 적음, 불일치 표 참조) |

- 표의 개수는 위 방법으로 직접 센 값임. 시퀀스 내용·SQL은 읽기만 했고 실행하지 않았음(실행 검증은 개발 단계 몫)

## 1. 마이크로서비스 목록

| 서비스명 | 설명 | 주요 API 수 | 의존 서비스 | 아키텍처 패턴 | 포트 |
|---------|------|------------|-----------|-------------|------|
| record-service (REC) | 회원·집·촬영·확정·추가·퇴거·비교, 기록 읽기 포트 제공 | 18개(공개 16, 내부 2) | 없음 | Layered (DIP) | 8000 |
| delivery-service (DLV) | 링크·보냄 기록·임대인 열람·응답·상태 보기 | 12개(공개 12) | record-service(읽기만) | Layered (DIP) | 8000 |

- 조립 지점 `server/compose.py` + `run_server.py`는 서비스가 아님. 두 서비스를 한 FastAPI 앱에 묶는 코드임(`high-level-architecture.md` 4.3.1)  
- 포트 근거: ALB가 작업의 8000 포트로 전달(`high-level-architecture.md` 7.2.2). 두 서비스가 라우터 1벌로 합쳐져 `/api` 접두어를 공유함  
- 배포 단위: 컨테이너 이미지 1개. 서비스 2개는 코드·데이터 소유 경계(논리 경계)임

### 1.1 API 수 대조(yaml 기준)

| 서비스 | 컨트롤러(x-controller) | 개수 | operationId |
|--------|----------------------|:---:|-------------|
| REC | AuthRouter | 2 | loginTenantWithKakao, handleLandlordKakaoCallback |
| REC | HouseRouter | 2 | createRecordWithHouseInfo, changeMoveOutDate |
| REC | CaptureRouter | 4 | setSpaceStatus, uploadPhoto, saveDefectDetail, deleteDraftPhoto |
| REC | ProgressRouter | 2 | getProgressBoard, getFinalCheck |
| REC | ConfirmRouter | 2 | confirmRecord, registerAddition |
| REC | ArchiveRouter | 3 | getMyRecords, issueOriginalReadUrl, getMoveInOutComparison |
| REC | HealthRouter | 1 | checkHealth |
| REC | RecordReadPortAdapter(내부) | 2 | readConfirmedRecord, readRecordOwner |
| DLV | ShareLinkRouter | 4 | getOrCreateShareLink, recordDelivery, reissueShareLink, unbindLinkViewer |
| DLV | LandlordStatusRouter | 2 | getLandlordStatus, getOwnerPreview |
| DLV | LandlordAccessRouter | 4 | openShareLink, startLandlordLogin, recordLoginEvent, viewSharedRecord |
| DLV | LandlordResponseRouter | 2 | uploadObjectionPhoto, submitLandlordResponse |

- 합계: REC 2+2+4+2+2+3+1+2 = 18, DLV 4+2+4+2 = 12, 전체 30개(공개 28 + 내부 2). `package-structure.md` 6.1과 일치

## 2. 서비스 간 의존관계

```mermaid
graph LR
  APP[임차인 앱] -->|HTTPS /api, Bearer| REC[record-service]
  WEB[임대인 웹] -->|HTTPS /api, 쿠키| REC
  APP -->|HTTPS /api, Bearer| DLV[delivery-service]
  WEB -->|HTTPS /api, 쿠키| DLV
  DLV -->|기록 읽기 포트, 읽기만, 같은 프로세스 함수 호출| REC
  REC -->|인가 코드 확인, 시간 제한| KAKAO[(카카오 로그인 EXT-01)]
  REC -->|사진 저장, 읽기 주소 서명| S3[(Amazon S3 EXT-02)]
  DLV -->|이의 사진 저장, 읽기 주소 서명| S3
  REC -.->|실패 알림, 비동기| MSG[(Slack 웹훅 EXT-03)]
  REC -->|rec_app| DB[(PostgreSQL 18)]
  DLV -->|dlv_app| DB
```

| 출발 | 도착 | 방식 | 주고받는 것 | 근거 시퀀스 |
|------|------|------|-----------|------------|
| DLV | REC | 동기, 같은 프로세스 함수 호출(`RecordReaderPort`), 읽기만 | 확정 기록(사진 키·시각·흠), 기록 주인 계정 번호, 집 주소 | outer/05, 06, 07, 08 |
| REC | 카카오 | 동기 HTTP, 시간 제한(`KAKAO_TIMEOUT_SECONDS`) | 인가 코드 → 계정 구분 번호 | outer/01, 06 |
| REC, DLV | S3 | 동기(쓰기는 서버 경유, 읽기는 미리 서명 주소 600초) | 사진 파일, 읽기 주소 | outer/03, 04, 06 ~ 10 |
| REC | Slack | 비동기, 실패해도 응답 무관, 재전송 없음 | 올리기·확정·로그인 실패 알림 | outer/01, 03, 04, 10 |
| 임차인 앱·임대인 웹 | REC, DLV | 동기 HTTPS REST | 30개 API | `api/*.yaml` |

- 의도적으로 없는 화살표: 기록 → 전달확인(확정은 링크를 만들지 않음), 전달확인 → 기록 쓰기, 서버 → 휴대폰·카카오톡 발송  
- DLV는 로그인 확인을 자체 `AccessTokenVerifierPort`로 하고(토큰 서명 키 공유), 카카오 로그인 주소는 만들기만 하며 네트워크 호출은 없음  
- 서비스 간 import 금지. DLV는 REC 안쪽 코드를 가져오지 않고, 루트 조립 지점이 넘긴 함수 2개(`read_confirmed_call`, `read_owner_call`)만 씀  
- 개발 순서 결정에 쓰는 의존: DLV 개발·시험은 `RecordReaderPort` 가짜로 먼저 가능. 실제 통합만 REC 읽기 어댑터 완성 뒤임

## 3. 백킹서비스 요구사항

| 백킹서비스 | 종류 | 용도 | 사용 서비스 |
|-----------|------|------|-----------|
| 데이터베이스 | PostgreSQL 18(인스턴스 1개) | 트랜잭션 데이터(트리거·부분 유일 인덱스·JSONB) | REC, DLV |
| 객체 저장소 | Amazon S3(비공개 버킷 1개, 접두사 `rec/`·`dlv/`) | 사진 원본·작은 사본·이의 사진(DB에는 키만) | REC, DLV |
| 캐시 | 없음(Phase 3에 Redis 후보, DB 번호만 예약) | MVP 미구성. `REDIS_*` 변수도 두지 않음 | - |
| MQ | 없음(Phase 3 AI 비교 도입 때 SQS 후보) | 서비스 간 비동기 통신이 없음 | - |
| 팀 메신저 | Slack 받는 웹훅(권장안, `[확인 필요]`) | 실패 알림 1곳(NFR-09). 선택 연동 | REC |

- DB 구성: 스키마 `rec`(7테이블, REC 전용)·`dlv`(6테이블, DLV 전용), 접속 계정 `rec_app`·`dlv_app`, 서로 권한 없음  
- 비동기 통신(MQ) 필요 여부: **불필요**. 근거: 외부 시퀀스 10개에 서비스 간 비동기 호출이 없고,  
  확정은 REC 한 곳의 한 트랜잭션임  
- 로컬 개발: Docker Compose `postgres:18`. S3는 개인 AWS 프로필 또는 S3 호환 로컬 컨테이너(사용 여부 `[확인 필요]`, 확정 사항 표 참조)  
- 같은 요청 키 결과·로그인 상태·링크 상태는 모두 PostgreSQL이 원본임. 서버 세션 저장소 없음(토큰 서명 방식)

## 6. 개발 순서 (Phase별) - 백엔드 부분

### Phase 1: 환경 구성

- 백엔드  
  - 저장소 뼈대: `record-service/`, `delivery-service/`, `server/compose.py`, `run_server.py`  
  - 두 서비스 `app/` 계층 트리는 `package-structure.md`를 따름  
  - 서비스별 `pyproject.toml`과 잠금 파일(uv 또는 pip-tools, 확정 사항 표), pytest를 서비스별로 따로 실행하는 구성  
  - 공통 규약(`common-base.puml`)을 각 서비스 `application/models.py`에 같은 정의로 직접 둠(import 공유 금지)  
  - `infrastructure/settings.py`와 `.env.example`(이름만), `bootstrap.py`와 `server/compose.py` 조립 뼈대  
  - 칸막이 검사: DLV 코드가 REC 안쪽을 import하면 실패하는 시험 1건(CI 연결은 배포 단계 협의)  
- 프론트엔드: 프론트 담당 초안에서 작성  
- AI: SKIP  
- 백킹서비스  
  - Docker Compose `postgres:18` 기동  
  - 설계서 스키마 SQL(`record-service-schema.md`, `delivery-service-schema.md`)을 마이그레이션으로 적용  
  - 마이그레이션 경로는 운영과 같게 둠(Alembic `op.execute` 또는 번호 붙인 SQL, 확정 사항 표)  
  - `rec_app`·`dlv_app` 계정으로 접속해 `dlv_app`이 `rec` 테이블을 SELECT하면 거절되는 시험 1건  
  - 첫 마이그레이션에서 두 스키마 SQL 실행 확인과 트리거 시험(확정 뒤 UPDATE 거절, 응답 뒤 링크 고치기 거절)

### Phase 2: API 계약 기반 병렬 개발

- 백엔드 서비스 개발 순서(의존관계 기준)  
  - 병렬 트랙 A: record-service, 병렬 트랙 B: delivery-service. DLV는 `RecordReaderPort` 가짜로 시작하고 REC 읽기 어댑터 완성 뒤 실제 연결  
  - 읽기 어댑터(내부 2개)는 트랙 A에서 확정(4번) 바로 다음 5번으로 두어 트랙 B 통합을 앞당김  
- record-service 내부 순서(유저스토리 한 바퀴 기준, `high-level-architecture.md` 14.1 일정 12-12 ~ 12-13과 맞춤)

| 순서 | 구역 | operationId | 이유 |
|:---:|------|-------------|------|
| 1 | 회원 | loginTenantWithKakao, handleLandlordKakaoCallback | 모든 API의 로그인 정보 발급. 카카오 어댑터는 가짜로 시험, 실호출은 크리덴셜 설정 뒤 |
| 2 | 집 | createRecordWithHouseInfo, changeMoveOutDate | 기록(record 행)이 있어야 촬영 가능 |
| 3 | 촬영 | setSpaceStatus, uploadPhoto, saveDefectDetail, deleteDraftPhoto | 5장 상한·지문값·위치값 거절·기록 행 잠금(ADR-014) 핵심 |
| 4 | 진행·확정 | getProgressBoard, getFinalCheck, confirmRecord | 확정·잠금 한 트랜잭션, 같은 요청 키 |
| 5 | 읽기 포트 | readConfirmedRecord, readRecordOwner | DLV 통합의 선행 조건 |
| 6 | 추가·보관 | registerAddition, getMyRecords, issueOriginalReadUrl | 7일 마감은 시계 포트로 계산 |
| 7 | 퇴거·비교 | getMoveInOutComparison | 퇴거 촬영·확정은 uploadPhoto(UFR-REC-200)·confirmRecord(UFR-REC-210)가 맡음 |
| 8 | 운영 | checkHealth | DB·S3 연결만 가볍게 확인 |

- delivery-service 내부 순서

| 순서 | 구역 | operationId | 이유 |
|:---:|------|-------------|------|
| 1 | 링크 | getOrCreateShareLink, recordDelivery | 읽기 포트 가짜로 시작. 403 → 409 검사 순서(`package-structure.md` 5.2) |
| 2 | 임대인 열람 | openShareLink, startLandlordLogin, recordLoginEvent | 로그인 전 횟수만 셈(열람으로 치지 않음) |
| 3 | 열람 기록 | viewSharedRecord | 처음 로그인한 계정 1개에 링크 묶기(조건부 갱신) |
| 4 | 응답 | uploadObjectionPhoto, submitLandlordResponse | 쌓기만. 같은 요청 키 1줄 |
| 5 | 임차인 쪽 | getLandlordStatus, getOwnerPreview | 6단계는 저장하지 않고 볼 때 계산 |
| 6 | 링크 고치기 | reissueShareLink, unbindLinkViewer | 응답 뒤 거절(트리거 2겹) |

- Phase 2 확장 중 백엔드 코드 항목: **설계서에 창구·클래스 설계가 없음**. 그대로 계획에 넣지 않고 불일치 표 3·4번으로 올림  
  - 쓰기 Valet Key, 지우기 작업(탈퇴·보관 기간 끝남), Rate Limiting은 설계 보완이 선행돼야 착수 가능  
- 프론트엔드: 프론트 담당 초안에서 작성. AI: SKIP

### Phase 3: 통합 연동

- 백엔드: 루트 조립(`server/compose.py`)으로 REC·DLV를 한 앱에 묶고, 실제 `InProcessRecordReader` ↔ `RecordReadPortAdapter` 연결  
- 외부 연동 실호출: 카카오·S3·Slack은 크리덴셜이 미설정이라 어댑터 코드와 가짜 기반 시험까지만 완성하고 실호출은 미검증으로 남김  
- 로컬 PostgreSQL 18 위 통합 시험 3단계: record 단독 → delivery 단독 → `server/compose.py` 조립 시험(`high-level-architecture.md` 6.3)  
- 프론트 실제 API 연동 지원: Swagger 문서(`/docs`, `/openapi.json`)와 yaml 불일치 점검, CORS 허용 출처 설정  
- 백엔드-AI 연동: 해당 없음

### Phase 4: 테스트 및 QA - 백엔드 부분

- 단위 시험: 도메인 규칙 경계값(필수 4곳·5장·8일째 0시·6일째 0시·지문값·흠 10건 자르기), 같은 요청 키, 잠금 뒤 거절, 링크 묶기·풀기·폐기 거절  
- DB 시험(postgres:18 컨테이너): 트리거 거절, 기록 행 잠금 경쟁, 같은 사진 번호 동시 재시도(500이 아님), 동시 첫 로그인 1명 생성, 동시 첫 열람 1개 묶기  
- 신뢰 훼손 시험 자동화(12-12 일정): 확정 뒤 수정·삭제 시도, 위치값 든 파일 직접 올리기 422, 남의 기록 접근 403  
- 시험 데이터는 가짜 사진·가짜 계정만 사용(NFR-14)

## 8. 서비스별 입력 파일 매핑

| 서비스 | API 명세 | DB 설계 | 패키지 구조(절) | 계약 테스트 |
|--------|---------|---------|-----------|------------|
| record-service | `record-service-api.yaml` | `record-service.md` | #2 record-service | `record-service/` |
| delivery-service | `delivery-service-api.yaml` | `delivery-service.md` | #3 delivery-service | `delivery-service/` |

- 경로 기준: API 명세는 `docs/design/api/`, DB 설계는 `docs/design/database/` 아래 파일임  
- 패키지 구조는 `docs/design/class/package-structure.md`의 절 번호임  
- 계약 테스트(행위 계약 테스트)는 저장소 루트 `test/design-contract/` 아래 서비스 폴더임  
- DB 설계 보조: `database/*-schema.md`(스키마 SQL), `database/*-erd.puml`  
- 클래스 보조 입력: `class/common-base.puml`, `class/record-service.puml`, `class/delivery-service.puml`,  
  `class/*-simple.puml`  
- 흐름 보조 입력: `sequence/inner/*.puml`(기록 11개, 전달확인 7개), `sequence/outer/*.puml`(10개)  
- 그 밖: `class/architecture-pattern-rationale.md`, `database/cache-db-design.md`, `external-integrations.md`  
- 행위 계약 테스트 경로(`test/design-contract/`)는 현재 저장소에 없음. 가이드상 후속 Step에서 생성할 산출물이라 경로만 기록함

## 10. 환경 구성 정보 - 백엔드 부분

### 10-1. 공통 모듈 구성

| 컴포넌트 | 위치 (서비스별) | 설명 |
|----------|----------------|------|
| 공통 응답·오류 모델 | `{service-name}/app/application/models.py` | ErrorCode 27개, ErrorResponse, PhotoReadUrl 등 규약 |
| 계층 공통 오류 | `{service-name}/app/application/models.py` | REC `RecordError`, DLV `DeliveryError`(같은 모양) |
| 예외 처리기 | `{service-name}/app/presentation/api.py` | `register_error_handlers`가 오류를 공통 응답으로 변환 |
| 요청 검사 | `{service-name}/app/presentation/request_guard.py` | 공통 검사 계층의 표현 몫(로그인, 같은 요청 키 형식, 파일 종류) |
| 설정 | `{service-name}/app/infrastructure/settings.py` | `Settings`, `load_settings()`. 환경 변수 로딩은 이 파일에서만 |
| 조립 | `{service-name}/app/bootstrap.py`, `server/compose.py` | 구현체 생성·주입은 여기서만. 루트 조립이 라우터 1벌을 `/api`에 붙임 |
| ORM 공통 필드 | 해당 없음(설계서에 공통 필드 규약 없음) | 테이블마다 시각 열이 다름(`created_at` 등). 업무 시각은 서비스 시계 값을 넣음(DB `now()` 안 씀) |

- 공통 응답 모델 구성: ErrorCode 27개, FieldError, ErrorResponse(`code`, `message`, `fieldErrors`, `details`, `traceId`),  
  PhotoReadUrl, ServicePolicy, AccessTokenClaims, IdempotencyScope, yaml 스키마 이름 그대로의 요청·응답 DTO  
- 오류 검사 순서(모든 창구 공통): 401 → 400 → 404 → 403 → 409 → 422

> 공통 모듈(`common/`)은 없음.
> 직접 정의함(서비스 간 import 금지). JSON 칸은 camelCase(pydantic `alias_generator=to_camel`, 응답 `by_alias=True`)임

### 10-2. 백킹서비스 요구사항

| 백킹서비스 | 필요 여부 | 판단 근거 | 설정 정보 |
|-----------|----------|----------|----------|
| PostgreSQL | O | REC 7테이블, DLV 6테이블 사용 | 스키마 `rec`·`dlv`, 포트 5432(로컬 `postgres:18`) |
| Redis | X | 캐시 설계서가 MVP 캐시 없음으로 확정 | 해당 없음(Phase 3 예약표만 있음) |
| MQ (RabbitMQ/Kafka) | X | 서비스 간 비동기 통신 없음, 긴 작업 없음 | 해당 없음 |
| Prism Mock | `[확인 필요]` | 프론트 병렬 개발용. 판단은 통합 담당 | `api/record-service-api.yaml`, `api/delivery-service-api.yaml` |
| 객체 저장소(S3) | O(표 밖 추가) | 사진 저장·읽기 주소 서명 | 버킷 1개(`PHOTO_BUCKET`), `ap-northeast-2` |

### 10-3. 보안 구성

| 항목 | 설정 | 근거 |
|------|------|------|
| 인증 방식 | 카카오 로그인 확인 뒤 서비스 자체 JWT 발급. 서버 세션 저장소 없음 | HLA 11.2.1 |
| 토큰 서명 | HS256 키 1개(`TOKEN_SIGNING_KEY`)를 두 서비스가 공유. 배포를 2개로 나누면 RS256으로 변경(Phase 2) | 같은 문서 11.2.1 |
| 토큰 전달 | 앱: `Authorization: Bearer`. 임대인 웹: `bj_session` 쿠키(HttpOnly, Secure, SameSite=Lax) | yaml 인증 절 |
| 보안 구성 요소 | `AuthTokenPort`, `AccessTokenVerifierPort`, `request_guard.py`(JWT 검증), CORS 미들웨어 | 클래스 설계서 5.1 |
| 권한 모델 | 역할 기반이 아닌 데이터 기반 판단(기록 주인인가, 링크에 묶인 계정인가). 계정 종류는 저장하지 않음 | `database/record-service.md` 3.1 |
| CORS | 허용 출처는 `CORS_ALLOWED_ORIGINS`로만 주입. 앱 `https://localhost`, 허용 헤더 2개 | HLA 6.1.2 |
| 로그 규칙 | 로그에 토큰·링크 토큰·주소 미기록 | `high-level-architecture.md` 11.2.2 |

보호 대상 API(yaml 전역 `security: bearerAuth 또는 cookieAuth`, 창구별 `security: []`는 인증 제외):

| 구분 | 서비스 | operationId | 개수 |
|------|--------|-------------|:---:|
| 인증 제외(`security: []`) | REC | loginTenantWithKakao, handleLandlordKakaoCallback, checkHealth | 3 |
| 인증 제외(`security: []`) | REC 내부 계약 | readConfirmedRecord, readRecordOwner(앞단이 넘기지 않는 경로, 함수 호출 전용) | 2 |
| 인증 제외(`security: []`) | DLV | openShareLink, startLandlordLogin, recordLoginEvent(링크 값으로 접근, 열람으로 치지 않음) | 3 |
| 로그인 필요(전역 설정) | REC | 위 5개를 뺀 나머지 | 13 |
| 로그인 필요(전역 설정) | DLV | 나머지 | 9 |

- 합계 검산: REC 3 + 2 + 13 = 18, DLV 3 + 9 = 12. 로그인 필요 22개, 제외 8개  
- 보호 대상 요청마다 서버가 다시 검사: 로그인(401), 기록 주인(403), 링크 묶인 계정(403), 잠금·확정 전·응답 뒤(409)  
- 임대인 웹: `views`는 로그인 계정을 링크에 묶거나 묶인 계정과 비교, `objection-photos`·`responses`는 묶인 계정만 가능(yaml 설명 기준)  
- 시험용 로그인 우회·시계 바꿔 끼우기(`FIXED_NOW`)는 운영 설정에서 시작 때 검사해 켜져 있으면 요청 거절(위험 표 `high-level-architecture.md` 11.1.2)

### 10-5. 기술스택 정보 - 백엔드

| 영역 | 항목 | 값 | 근거 |
|------|------|------|------|
| 백엔드 | Python 버전 | 3.15(막히면 3.14로 내림). 가이드 예시의 3.11+가 아니라 설계값을 씀 | HLA 6.1.1, ADR-012 |
| 백엔드 | 프레임워크 | FastAPI(착수 시점 최신 안정판, 두 서비스 같은 판) | HLA 6.1.1 |
| 백엔드 | 실행 모델 | 창구 함수는 동기 `def`, ASGI 서버 uvicorn 워커 1개 고정(`--proxy-headers`) | HLA 6.1.1, 12.1.2 |
| 백엔드 | DB 접근 | SQLAlchemy 2.1 동기 + psycopg 3, 스키마는 설계서 SQL을 마이그레이션으로 실행 | HLA 6.1.1 |
| 백엔드 | 연결 풀 | 엔진 2개 각 pool_size 5 + max_overflow 5, `pool_pre_ping` 켬 | HLA 12.1.2 |
| 백엔드 | 의존성 관리 | `pyproject.toml` + 잠금 파일(uv 또는 pip-tools 중 하나, 확정 전) | HLA 6.1.1 |
| 백엔드 | 이미지 처리 | Pillow(`draft()`+`thumbnail()` 작은 사본, EXIF GPS 검사) | HLA 6.1.1 |
| 백엔드 | 외부 SDK·클라이언트 | boto3(S3, 미리 서명 주소), HTTP 클라이언트(카카오·Slack), JWT 라이브러리. 모두 포트 뒤 어댑터에만 둠 | HLA 6.1.1 |
| 백엔드 | 시험 | pytest(서비스별 따로), 포트 가짜, DB 시험은 `postgres:18` 컨테이너 | HLA 6.3 |
| 백엔드 | 코딩 표준 | 파이썬 주석 작성 가이드(명사체 docstring), Layered Architecture(DIP) 개발 가이드 | HLA 6.3 |

- 라이브러리 구체 판(JWT·Pillow·psycopg·boto3)은 설계서에 번호가 없음. 착수 때 3.15 wheel 지원을 확인해 기록함(확정 사항 표)  
- 프론트엔드·AI 행은 각 담당 초안에서 채움

### 10-6. 외부 연동·환경 변수

크리덴셜 상태는 `AGENTS.md > ### develop > 외부 연동` 값(Phase 0 / Step 4)을 옮김. 실제 값은 기록하지 않음.

**1) external-integrations.md 3.1 기준(개발 범위 내 EXT-01 ~ 03)**

| 환경변수 | 용도 | 사용 서비스 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|-------------|--------------|---------------|
| `KAKAO_CLIENT_ID` | 카카오 REST API 키(client_id) | record-service, delivery-service | EXT-01 | 미설정 |
| `KAKAO_CLIENT_SECRET`(비밀) | 카카오 Client Secret. 인가 코드 교환용 | record-service | EXT-01 | 미설정 |
| `KAKAO_WEB_REDIRECT_URI` | 임대인 웹 로그인 돌아올 주소(web-callback 경로) | record-service, delivery-service | EXT-01 | 미설정 |
| `KAKAO_APP_REDIRECT_URI` | 임차인 앱 로그인 돌아올 주소. 요청의 `redirectUri`와 같을 때만 교환 | record-service | EXT-01 | 미설정 |
| `KAKAO_TIMEOUT_SECONDS` | 카카오 호출 시간 제한(값은 확정 사항 표) | record-service | EXT-01 | 미설정(값 미정) |
| `PHOTO_BUCKET` | 사진 버킷 이름(`rec/`·`dlv/` 접두사) | record-service, delivery-service | EXT-02 | 미설정 |
| `AWS_REGION` | S3 리전(`ap-northeast-2`) | record-service, delivery-service | EXT-02 | 미설정 |
| `READ_URL_TTL_SECONDS` | 사진 읽기 주소 기한(600) | record-service, delivery-service | EXT-02 | 미설정 |
| `AWS_PROFILE` | 로컬 전용 개인 AWS 프로필(운영은 작업 역할이라 키 없음) | record-service, delivery-service | EXT-02 | 미설정 |
| `AWS_ENDPOINT_URL_S3` | 로컬 S3 호환 컨테이너를 쓸 때만 주소 바꿈(사용 여부 미정) | record-service, delivery-service | EXT-02 | 미설정 |
| `MESSENGER_WEBHOOK_URL`(비밀) | 팀 메신저 받는 웹훅 주소. 실패 알림 전송 | record-service | EXT-03 | 미설정 |

- EXT-04(Route 53 상태 확인 + CloudWatch + SNS)는 서버가 읽는 환경변수가 없는 인프라 설정이라 개발 범위 밖(해당 없음)임  
- DEP-01 ~ 04(배포·빌드 크리덴셜)는 배포 단계 범위라 이 표에 넣지 않음  
- CloudFront → ALB 비밀 헤더 값: ALB 규칙이 확인하는 값이라 서버가 읽지 않음. 배포 단계 몫(ADR-013)이라 표에서 뺌

**2) 서버 비밀값·백킹서비스 변수(외부 연동 아님)**

| 환경변수 | 용도 | 사용 서비스 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|-------------|--------------|---------------|
| `TOKEN_SIGNING_KEY`(비밀) | 서비스 로그인 정보(JWT) 서명·검증 키. 두 서비스가 같은 값 사용 | record-service, delivery-service | - | 로컬 구성 |
| `DB_DSN`(비밀, 이름 확정 필요) | PostgreSQL 접속 정보(계정별 비밀번호 포함) | record-service, delivery-service | - | 로컬 구성 |

**3) 두 서비스 `Settings` 필드에서 도출한 변수(external-integrations.md 3.1에는 없음)**

| 환경변수 | 용도 | 사용 서비스 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|-------------|--------------|---------------|
| `TOKEN_TTL_SECONDS` | 로그인 정보 유효 시간 | record-service | - | 로컬 구성 |
| `LATE_UPLOAD_THRESHOLD_MINUTES` | "늦게 올라감" 표시 기준 분 | record-service | - | 로컬 구성 |
| `IDEMPOTENCY_RETENTION_HOURS` | 같은 요청 키 결과 보관 시간(24 이상) | record-service, delivery-service | - | 로컬 구성 |
| `LINK_BASE_URL` | 공유 링크 앞부분 주소(메시지 초안용, 도메인 미정) | delivery-service | - | 로컬 구성 |
| `FIXED_NOW` | 시험용 고정 시계. 운영에서 켜져 있으면 시작 때 검사해 요청 거절 | record-service, delivery-service | - | 로컬 구성(시험 전용) |
| `CORS_ALLOWED_ORIGINS` | 허용 출처 목록. 개발 가이드가 필수로 정함 | 두 서비스(조립 앱 1개) | - | 로컬 구성 |
| `DB 마이그레이션 접속 정보`(이름 미정, 비밀) | 스키마·역할 생성용 관리자 접속과 `rec_app`·`dlv_app` 비밀번호 주입 | 마이그레이션 작업 | - | 로컬 구성 |

- 2) 3)의 이름 중 `DB_DSN` 하나는 두 서비스가 서로 다른 계정을 써서 그대로는 한 프로세스에 둘 수 없음(불일치 표 1번)  
- `.env.example`에는 변수 이름과 비밀이 아닌 기본값만 둠. 비밀값 실제 값은 설계서·코드·로그·이 문서에 적지 않음

## 불일치 표 (설계서끼리 어긋난 곳, 임의 해결하지 않음)

| 번호 | 항목 | 어긋난 내용 요약 | 개발 영향 |
|:---:|------|----------------|----------|
| 1 | DB 접속 환경변수 | 외부 연동 3.1은 `DB_DSN` 1개, 클래스 `Settings`는 서비스마다 `db_dsn`(계정 서로 다름) | 같은 이름 충돌 |
| 2 | 프론트 플랫폼 | AGENTS.md는 React 새로 만들기, 설계서 ADR-011은 HTML/JS + Capacitor | CORS 출처·쿠키 출처 |
| 3 | Phase 2 코드 항목 | 쓰기 Valet Key·지우기 작업을 범위에 넣었으나 API·클래스 설계가 없음 | 설계 없이 착수 불가 |
| 4 | Rate Limiting 위치 | HLA는 WAF(인프라), 패턴 정의서는 창구별 요청 수 제한 | 코드·인프라 경계 모호 |
| 5 | ErrorCode 개수 | `package-structure.md`는 26개, `common-base.puml`·yaml 2개는 27개 | 모델 누락 위험 |
| 6 | 의존성 도구 | 개발 가이드 예시는 poetry/pip, HLA는 uv 또는 pip-tools | 잠금 파일 형식 |
| 7 | 환경변수 목록 범위 | 외부 연동 3.1에 `Settings` 필드 일부와 `CORS_ALLOWED_ORIGINS`가 빠짐 | 설정 누락 위험 |
| 8 | ORM 사용 방식 | 개발 가이드는 `orm_models.py`, 패키지 구조에는 없고 설계서는 직접 SQL | 저장소 구현 방식 |
| 9 | 내부 계약 2개 노출 | yaml은 `/internal/...` 경로, 패키지 구조는 함수 호출로만 넘김 | 라우트 생성 여부 |

### 불일치 상세와 제안(확정 아님)

- 1번 DB 접속 환경변수  
  - 문서 A: `external-integrations.md` 3.1 참고 줄의 `DB_DSN`(rec_app·dlv_app 비밀번호 포함) 1개  
  - 문서 B: `record-service.puml`, `delivery-service.puml`의 `Settings.db_dsn` 각 1개. 한 프로세스에서 계정 2개를 씀  
  - 제안: `REC_DB_DSN`, `DLV_DB_DSN` 2개로 나누고 외부 연동 문서도 같이 고침. 아키 확인 필요  
- 2번 프론트 플랫폼  
  - 문서 A: `AGENTS.md > develop` PLATFORM=REACT(2026-12-11 사용자 선택, Capacitor 감싸기는 유지)  
  - 문서 B: `high-level-architecture.md` ADR-011·6.1.2는 프로토타입 HTML/JS + Capacitor, React는 Phase 2 판단  
  - 제안: 사용자 선택을 따라 CORS에 `https://localhost`와 React 개발 서버 출처(3000)를 함께 허용하는 설정으로 계획.  
    ADR-011 개정 여부는 통합 담당이 확인  
- 3번 Phase 2 코드 항목  
  - 문서 A: `AGENTS.md > develop`이 쓰기 Valet Key·지우기 작업·Rate Limiting을 개발 범위로 정함  
  - 문서 B: yaml 30개 API에 쓰기 주소 발급·탈퇴·지우기 창구가 없음. 보관 기간(NFR-20)은 팀 결정 10번 대기  
  - 대조 결과: yaml `x-user-story`에 걸리지 않은 UFR은 REC-050(S), 180(S), 230(C), 240(C) 4건뿐이고 M 등급은 전부 걸림  
  - 제안: 6장에 창구를 넣지 않고 설계 보완(API·클래스·데이터) 뒤 착수로 표기. 임의로 만들면 설계서에 없는 기능 추가가 됨  
- 4번 Rate Limiting 위치  
  - 문서 A: `high-level-architecture.md` 8.1.1·11.1은 CloudFront WAF 관리형 규칙(인프라, 배포 단계)  
  - 문서 B: `pattern-definition.md` 343행은 링크 열기·로그인·올리기 창구에 요청 수 제한  
  - 제안: 코드 몫은 미들웨어 후보로만 두고 설계 보완 뒤 착수. 인프라 WAF는 배포 단계. 아키 확인 필요  
- 5번 ErrorCode 개수: 구현은 27개(yaml이 계약). 설계서 문구 정정은 아키 판단  
- 6번 의존성 도구: 설계서 값(uv 또는 pip-tools) 중 하나로 확정(확정 사항 14번)  
- 7번 환경변수 목록 범위  
  - 3.1에 없는 변수: `TOKEN_TTL_SECONDS`, `LATE_UPLOAD_THRESHOLD_MINUTES`, `IDEMPOTENCY_RETENTION_HOURS`,  
    `LINK_BASE_URL`, `FIXED_NOW`(이상 `Settings` 필드), `CORS_ALLOWED_ORIGINS`(개발 가이드 필수)  
  - 조치: 10-6 표 3)에 출처를 밝혀 넣음. 외부 연동 문서 보완은 아키 판단  
- 8번 ORM 사용 방식  
  - 문서 A: 개발 가이드가 ORM 매핑 파일과 Alembic을 전제로 함  
  - 문서 B: `package-structure.md`에 `orm_models.py`가 없고, 저장소는 `connection_factory` 기반, 쓰기 문장은 직접 SQL  
  - 제안: 설계서 SQL을 그대로 쓰는 SQLAlchemy Core(`text`) 기반으로 계획. 확정 사항 표에 올림  
- 9번 내부 계약 2개 노출  
  - 문서 A: yaml `/internal/record-read/...` 경로(앞단이 넘기지 않는 경로)  
  - 문서 B: `package-structure.md` 4는 어댑터 함수를 호출 함수로 DLV에 넘김(HTTP 라우트 언급 없음)  
  - 제안: 함수 호출 전용으로 구현하고 yaml 계약은 어댑터 시험으로 검증. 라우트는 만들지 않음  

## 개발 착수 확정 사항

설계 단계에서 "개발 단계에서 확정"으로 남긴 항목과, 이 초안을 쓰며 추가로 찾은 항목임. 제안값은 확정이 아님.

| 번호 | 항목 | 설계서 상태 | 제안 요약 |
|:---:|------|------------|----------|
| 1 | `KAKAO_TIMEOUT_SECONDS` 값 | 값 없음 | 호출 1회당 5.0초 |
| 2 | 앱 redirect 주소 모양 | 변수만 확정 | https 주소 → 앱 딥링크 |
| 3 | 동시 요청 경쟁 시험 | 12.4 표에만 있음 | postgres:18 위 스레드 시험 7종 |
| 4 | 6장 쓰기 문장 검증 | 실행 미검증 | 두 계정으로 11개 문장 실행 |
| 5 | DB 환경변수 이름 | 불일치 1번 | `REC_DB_DSN`, `DLV_DB_DSN` |
| 6 | 마이그레이션 방식 | 두 방식 중 택일 | Alembic `op.execute` |
| 7 | 임대인 회원 `privacy_agreed_at` | 확인 필요 | 임대인 로그인 완료 시각 |
| 8 | 칸막이 import 검사 방법 | 방법 미정 | pytest + AST 검사 |
| 9 | 내부 계약 노출 | 불일치 9번 | 함수 호출 전용 |
| 10 | S3 시험 방식 | 검토 필요 | 통합 시험은 S3 호환 컨테이너 |
| 11 | EXT-02·03 시간 제한 | 값 없음 | 어댑터마다 명시 |
| 12 | 시험용 로그인 우회 | 팀 결정 9번 미정 | 결정 전에는 만들지 않음 |
| 13 | 의존 라이브러리 판 | 3.15 지원 확인 필요 | 착수 때 설치 시험, 막히면 3.14 |
| 14 | 의존성 도구 | 불일치 6번 | uv |
| 15 | 로컬 개발 쿠키 출처 | 미정 | 개발 서버 프록시로 같은 출처 |
| 16 | 서비스 도메인·카카오 콘솔 | 도메인 미정 | 환경변수로 받고 도메인 전 개발 |

### 확정 사항 상세

- 1번 `KAKAO_TIMEOUT_SECONDS`  
  - 설계서에 수치 근거가 없음. 제안은 임의 값이며 호출 1회당 5.0초(토큰 교환·사용자 확인 각각 적용)  
  - 초과하면 `IDP_UNAVAILABLE` 503과 다시 시도 안내. 실호출 검증은 크리덴셜 설정 뒤  
- 2번 앱 redirect 주소 모양  
  - 제안: `https://{서비스 도메인}/auth/app-callback` 형태의 https 주소에서 앱 딥링크로 넘기는 방식  
  - 서버는 요청 `redirectUri`가 `KAKAO_APP_REDIRECT_URI`와 완전히 같을 때만 교환  
  - 남은 확인: 서비스 도메인 미정(DEP-03), 카카오 콘솔 등록 가능 형식 `[확인 필요]`, 프론트와 합의  
- 3번 동시 요청 경쟁 시험(12-12 신뢰 훼손 시험 일정, 결과 로그를 완료 보고에 첨부)  
  - 방법: `postgres:18` 컨테이너, 별도 연결을 쓰는 스레드 N개가 동시에 호출  
  - 대상: 4장 공간에 올리기 3건 → 5장, 올리기 대 확정, 같은 사진 번호 동시 재시도(500 아님),  
    다른 키 동시 확정 1건, 동시 첫 로그인 회원 1명, 동시 첫 열람 링크 묶기 1개, 링크 동시 만들기 1개  
- 4번 6장 쓰기 문장 검증  
  - 현재: 스키마 SQL은 `postgres:18`로 검증됨(AGENTS.md design). 쓰기 문장 실행은 미검증  
  - 방법: 첫 마이그레이션 뒤 `rec_app`·`dlv_app`으로 REC 6.1 ~ 6.5, DLV 6.1 ~ 6.6을 실제 실행  
  - 점검 포인트: REC 6.2 첫 시도 INSERT, 6.3 사진 잠금 순서와 트리거, 6.5 `DELETE` 권한  
  - DLV 6.4·6.6의 `FOR UPDATE`/`FOR SHARE` 채택도 이때 결정(제안: 채택)  
- 5번·14번·9번: 해당 불일치 번호의 제안을 따름. 아키 확인 후 확정  
- 6번 마이그레이션 방식  
  - 제안: Alembic `op.execute`로 설계서 SQL을 그대로 실행. 역할 비밀번호는 환경변수에서 읽어 마이그레이션 작업에서만 설정  
  - 남은 확인: 관리자 접속 정보 변수 이름(10-6 표 3) 마지막 행)  
- 7번 `privacy_agreed_at`: NOT NULL 열이라 임대인 웹 로그인으로 처음 만들어지는 회원도 값이 필요. 팀 확인 필요  
- 8번 칸막이 검사: `delivery-service/app` 소스를 AST로 읽어 `record` 관련 import가 있으면 실패하는 pytest 1건.  
  CI 연결은 배포 단계에서 협의  
- 10번 S3 시험: 단위 시험은 `PhotoStoragePort` 가짜, 통합 시험은 `AWS_ENDPOINT_URL_S3`로 로컬 컨테이너(종류는 착수 때 선택).  
  크리덴셜 미설정이라 실제 S3 호출은 미검증으로 남음  
- 11번 시간 제한: S3 읽기·쓰기, Slack 모두 어댑터 생성 때 명시. 수치는 착수 때 정해 `Settings`에 둠  
- 12번 시험용 로그인 우회: 필요해지면 시험 전용 어댑터로 두고 운영 설정 검사에서 켜져 있으면 요청 거절(NFR-11)  
- 13번 라이브러리 판: Pillow·psycopg·JWT·boto3의 3.15 wheel 지원 확인. `max_connections` 확인은 배포 단계  
- 15번 로컬 쿠키: 임대인 웹 쿠키는 Path=/api, SameSite=Lax라 포트가 다르면 따라오지 않음. 프론트 담당과 합의  
- 16번 서비스 도메인: 확정 전에는 카카오 실호출·`LINK_BASE_URL` 실제 값 설정이 불가능함  

## 변경 이력

| 버전 | 날짜 | 작성자 | 내용 |
|------|------|--------|------|
| v0.1 | 2026-12-11 | 데브-백 | 백엔드 영역 초안 작성(섹션 1·2·3·6·8·10-1 ~ 10-3·10-5·10-6, 불일치 9건, 확정 사항 16건) |
