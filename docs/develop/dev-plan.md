# 종합 개발 계획서

- 작성: 홍길동/아키(소프트웨어 아키텍트) / 2026-12-11 / 개발 Phase 1 / Step 1-1 (종합 개발 계획 수립, 통합 리뷰)  
- 입력: 데브-백 초안 `docs/develop/draft/dev-plan-backend.md`, 데브-프론트 초안 `docs/develop/draft/dev-plan-frontend.md`,  
  설계서 `docs/design/` 전체, `docs/plan/design/userstory.md`, `AGENTS.md > ### develop`  
- 가이드: `{NPD_PLUGIN_DIR}/resources/guides/develop/dev-plan.md` (섹션 0 ~ 10 서식 준수)  
- 이 문서는 코드를 담지 않는 계획 문서임. 시크릿 값은 어디에도 적지 않고 이름만 기록함  
- 표현 원칙: 방증의 기록은 "퇴거 정산 때 꺼내 보는 기록"임. 법적 증거력을 보장하는 문구는 쓰지 않음

## 이 문서 읽는 법

- 이후 개발 에이전트는 원본 설계 문서(시퀀스·클래스 puml)를 읽지 않고 **이 문서와 계약 파일만** 씀  
  그래서 puml에만 있던 구현 규칙은 **부록 A(백엔드), 부록 B(프론트엔드)**에 옮겨 적음  
- 충돌 시 우선순위: ① API 명세 yaml 2개(`docs/design/api/`) ② 이 문서 ③ 설계서 본문 ④ 초안 2개  
- 용어 구분  
  - **개발 Phase 1 ~ 4**: 이 문서 6장의 작업 순서(환경 구성 → 병렬 개발 → 통합 → 테스트)  
  - **설계서 Phase 1 ~ 3**: `high-level-architecture.md` 14.1의 제품 로드맵(MVP → 확장 → 고도화)  
- 표기: `[확인 필요]` 근거 자료로 못 정함 / `[추정]` 측정 없이 어림한 값 / `[임의값]` 근거 없이 이 문서가 정한 제안값  
- 처음 나오는 IT 용어는 한 줄로 풀어 씀. 예: Mock(진짜 서버 대신 계약 파일대로 답해 주는 가짜 서버),  
  멱등 키(같은 요청을 두 번 보내도 한 번만 처리되게 하는 요청 번호)  
- 이 문서의 번호 체계: 결정 `D-nn`(7장), 사용자 판단 `U-nn`, 착수 확정 사항 `C-nn`, 설계서 보완 후보 `G-nn`

---

## 0. 개발 범위

- **선택된 개발 단계**: 설계서 14.1의 **Phase 1 MVP + Phase 2 확장 중 코드 항목** (사용자 결정 2026-12-11, `AGENTS.md`)  
  - Phase 1 MVP: 서버 저장소, 임차인 앱(APK), 임대인 웹. 마일스톤은 입주 촬영 → 확정 → 임대인 열람·응답 → 추가 →  
    퇴거 → 비교 한 바퀴(12-14), 발표 12-16  
  - Phase 2 중 개발 범위에 넣은 코드 항목: React 전환, 쓰기 Valet Key, 지우기 작업, Rate Limiting  
- **범위 요약**: 임차인이 혼자 시작해 입주 기록을 빠짐없이 찍고 확정하며, 임대인이 링크로 열람·확인·이의하고,  
  임차인이 추가 기록·퇴거 기록·입주 대 퇴거 비교까지 한 바퀴 도는 서버(서비스 2칸·배포 1개) + 임차인 앱 + 임대인 웹  
- **개발 확정 조건**: BACKEND_STACK=PYTHON, 프론트=React(+Vite)로 새로 만듦(설계서 ADR-011 대체, D-01),  
  TEST_MODE=AUTO(자동 진행·자동 테스트), 외부 연동 EXT-01 ~ 03 크리덴셜 미설정, AI 서비스 SKIP

### 0-1. 범위 안 항목과 처리 방식

| 구분 | 항목 | 처리 |
|------|------|------|
| Phase 1 | 서버 API 30개(공개 28 + 내부 2), 임차인 앱 18화면, 임대인 웹 5화면 | 6장 순서대로 개발 |
| Phase 2 코드 | React 전환 | 개발 (D-01). 12-12 저녁 점검에서 원안 복귀 조건 판정 |
| Phase 2 코드 | 쓰기 Valet Key | **설계 보완 필요(범위 후보 / 12-14 이후)**. 이번 작업 할당 없음 (D-06, U-04) |
| Phase 2 코드 | 지우기 작업(탈퇴·보관 기간 끝남) | **설계 보완 필요(범위 후보 / 12-14 이후)**. 이번 작업 할당 없음 (D-06, U-04) |
| Phase 2 코드 | Rate Limiting(요청 수 제한) | **설계 보완 필요(범위 후보 / 12-14 이후)**. 이번 작업 할당 없음 (D-06, U-04) |
| 외부 연동 | EXT-01 카카오, EXT-02 S3, EXT-03 Slack 웹훅 | 어댑터 코드는 실제 연동으로 완성, 실호출은 미검증 (10-6) |

- 세 항목을 "설계 보완 필요"로 둔 이유: 선택한 범위 문구에는 들어 있으나 설계서에 API·클래스·데이터 설계가 없음.  
  - 쓰기 Valet Key: ADR-007은 "쓰기는 서버 경유"로 확정, 도입은 NFR-01 실측 실패 시. 쓰기 주소 발급 창구가 yaml에 없음  
  - 지우기 작업·탈퇴: yaml에 탈퇴·지우기 창구 없음. 보관 기간(NFR-20)은 팀 결정 10번 대기, NFR-REC-060은 W 등급  
  - Rate Limiting: HLA 8.1.1·11.1은 WAF(인프라), `pattern-definition.md` 343행은 창구별 제한(코드)으로 위치가 갈림.  
    yaml에 429 응답이 없어 계약 변경이 필요  
  - 설계에 없는 것을 개발 계획에서 임의로 설계하면 "설계서에 없는 기능 추가"가 되므로 표시만 하고 사용자 판단(U-04)으로 올림

### 0-2. 제외 범위 (이번 개발에서 하지 않음)

| 구분 | 제외 항목 | 근거 |
|------|----------|------|
| 인프라 설정(배포 단계) | 다중 가용 영역 DB, 자동 확장, WAF, 인프라 코드화 마무리, ECS·RDS·CloudFront 구성, CI/CD | AGENTS.md `### develop` |
| 설계서 Phase 3 | SQS, AI 파이프라인 서비스, ElastiCache(Redis), 배포 2개 분리 | HLA 14.1, ADR-008 |
| AI | AI 서비스·LLM 호출·AI 화면 전부 (4장) | MVP AI 기능 0건 |
| PRD W 등급 | 알림톡·메일 알림(FR-34), 퇴거 비교 임대인 전송(FR-35), AI 비교(FR-36), 임대인 본인 확인(FR-37),  | userstory 6장 |
|  | 임차인 답글(FR-38), 공동 임차인(FR-39), 수익·사업자 기능(FR-40) |  |
| C 등급 | PDF 내보내기(UFR-REC-240, 프로토타입은 버튼만 있음) | 이번에 만들지 않음. 통상 손모 안내(C)는 정적 문구라 여유 때만 |
| 운영 정책 | 보관 기간·파기(NFR-20·REC-060), 서비스 종료 내려받기(NFR-26), 3년차 용량(NFR-16) | HLA 12.4 범위 밖 |
| 앱 장터 | 앱 스토어 출시. 안드로이드 설치 파일을 직접 보내 시험 | AGENTS.md 목표 |
| S 등급 | 퇴거 촬영의 입주 사진 겹쳐 보기(프로토타입 `outcamoff`) | 0-3 컷 라인 선언(2026-12-11, 사전 점검 P-01 판정에 따라 이동) |

### 0-3. 우선순위 컷 라인 (시간이 모자랄 때 뺄 순서)

- M(꼭) 27개 UFR이 한 바퀴의 필수. S·C는 M이 돈 뒤에만 착수. 12-14 마감 전에 뺄 순서는 아래와 같음  
  1. 통상 손모 안내(C) → PDF(C, 이미 제외) → 탈퇴 확인창 이후 동작(S, API 없음) → 퇴거 겹쳐 보기(S)  
  2. 2번째 전달(S) → 이의 사진(S) → 먼저 볼 곳 화면(S, 정적이라 마지막까지 유지 가능)  
  3. 못 올린 사진 대기열(HLA 결정이나 앱이 꺼진 뒤 재시도는 없음, 일반 재시도는 M이라 유지)  
- 열람 계정 풀기(UFR-DLV-110)와 새 링크 만들기(UFR-DLV-030)는 M 목록에 "S 제안"으로 올라 있어  
  빼려면 팀 결정이 필요함 (U-10)

### 0-4. 일정 기준

| 날짜 | 목표 | 근거 |
|------|------|------|
| 12-11 | 환경 구성(서버 뼈대·스키마·프론트 뼈대), 서버 1번 구역(회원·집), 임대인 웹 Mock 시작 | 6장 |
| 12-12 | 서버 촬영·확정·읽기 포트, 프론트 임대인 웹 + 임차인 T-01 ~ T-09(Mock), 신뢰 훼손 시험 자동화. 22:00 점검 | HLA 14.1 |
| 12-13 | 서버 링크·열람·응답·추가·퇴거·비교, 프론트 T-10 ~ T-18, 실서버 통합 | HLA 14.1 |
| 12-14 | 한 바퀴 통합 시험 완료(마감), 동시 20명 시험, 막힌 곳 정리 | AGENTS.md |
| 12-16 | 최종 발표 | AGENTS.md |

---

## 1. 마이크로서비스 목록

| 서비스명 | 설명 | 주요 API 수 | 의존 서비스 | 아키텍처 패턴 | 포트 |
|---------|------|------------|-----------|-------------|------|
| record-service (REC) | 회원·집·촬영·확정·추가·퇴거·비교, 기록 읽기 포트 제공 | 18개 (공개 16 + 내부 2) | 없음 | Layered (DIP) | 8000 |
| delivery-service (DLV) | 공유 링크·보냄 기록·임대인 열람·응답·상태 보기 | 12개 (공개 12) | record-service (읽기만) | Layered (DIP) | 8000 |

- 합계 30개(공개 28 + 내부 2). 서비스는 2개이고 **배포 단위는 컨테이너 이미지 1개**(ADR-001)이므로 포트 8000을 함께 씀  
  두 서비스는 코드·데이터 소유 경계(논리 경계)임  
- 조립 지점 `server/compose.py` + `run_server.py`는 서비스가 아님. 두 서비스를 한 FastAPI 앱(`/api` 접두어)에 묶는 코드임  
- 서비스 목록은 `logical-architecture.md`와 같음(검증 결과 참조). 임차인 앱·임대인 웹은 서비스가 아니라 프론트엔드 빌드 대상임(5장)

### 1-1. API 수 대조 (yaml 기준)

| 서비스 | 구역(x-controller) | 개수 | operationId |
|--------|-------------------|:---:|-------------|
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

- 합계: REC 2+2+4+2+2+3+1+2 = 18, DLV 4+2+4+2 = 12, 전체 30

---

## 2. 서비스 간 의존관계

```mermaid
graph LR
  APP[임차인 앱] -->|"HTTPS /api, Bearer"| REC[record-service]
  APP -->|"HTTPS /api, Bearer"| DLV[delivery-service]
  WEB[임대인 웹] -->|"HTTPS /api, 쿠키"| REC
  WEB -->|"HTTPS /api, 쿠키"| DLV
  DLV -->|"기록 읽기 포트, 읽기만, 함수 호출"| REC
  REC -->|"인가 코드 확인, 시간 제한"| KAKAO[("카카오 로그인 EXT-01")]
  REC -->|"사진 저장, 읽기 주소 서명"| S3[("Amazon S3 EXT-02")]
  DLV -->|"이의 사진 저장, 읽기 주소 서명"| S3
  REC -.->|"실패 알림, 비동기"| MSG[("Slack 웹훅 EXT-03")]
  REC -->|"rec_app"| DB[("PostgreSQL 18")]
  DLV -->|"dlv_app"| DB
```

| 출발 | 도착 | 방식 | 주고받는 것 | 근거 시퀀스 |
|------|------|------|-----------|------------|
| DLV | REC | 동기, 같은 프로세스 함수 호출(`RecordReaderPort`), 읽기만 | 확정 기록, 기록 주인 계정 번호, 집 주소 | outer/05, 06, 07, 08 |
| REC | 카카오 | 동기 HTTP, 시간 제한 | 인가 코드 → 계정 구분 번호 | outer/01, 06 |
| REC, DLV | S3 | 쓰기는 서버 경유, 읽기는 미리 서명한 주소(600초) | 사진 파일, 읽기 주소 | outer/03, 04, 06 ~ 10 |
| REC | Slack | 비동기, 실패해도 응답 무관, 재전송 없음 | 올리기·확정·로그인 실패 알림 | outer/01, 03, 04, 10 |
| 앱·웹 | REC, DLV | 동기 HTTPS REST | 30개 API | `api/*.yaml` |

- 의도적으로 없는 화살표: 기록 → 전달확인 호출, 전달확인 → 기록 쓰기, 서버 → 휴대폰·카카오톡 발송  
- DLV는 로그인 확인을 자체 `AccessTokenVerifierPort`로 함(토큰 서명 키 공유). 카카오 로그인 주소는 만들기만 하고 호출은 없음  
- 서비스 간 import 금지. DLV는 루트 조립 지점이 넘긴 함수 2개(`read_confirmed_call`, `read_owner_call`)만 씀  
- **개발 순서에 쓰는 의존**: DLV 개발·시험은 `RecordReaderPort` 가짜로 먼저 가능. 실제 통합만 REC 읽기 어댑터 완성 뒤

---

## 3. 백킹서비스 요구사항

| 백킹서비스 | 종류 | 용도 | 사용 서비스 |
|-----------|------|------|-----------|
| 데이터베이스 | PostgreSQL 18 (인스턴스 1개) | 트랜잭션 데이터, 트리거·부분 유일 인덱스·JSONB·배열 열 | REC, DLV |
| 객체 저장소 | Amazon S3 (비공개 버킷 1개, 접두사 `rec/`·`dlv/`) | 사진 원본·작은 사본·이의 사진. DB에는 키만 저장 | REC, DLV |
| 캐시 | 없음 | MVP 캐시 없음(`cache-db-design.md`). `REDIS_*` 변수도 두지 않음 | - |
| MQ | 없음 | 서비스 간 비동기 통신 없음. 알림은 서버 안 비동기 전송 1곳뿐 | - |
| 팀 메신저 | Slack 받는 웹훅 (권장안) | 실패 알림 1곳(NFR-09). 선택 연동. 로컬은 로그만 남기는 가짜 | REC |
| API Mock | Prism | 프론트가 서버 없이 yaml 계약대로 개발하는 가짜 서버 | 프론트 |

- DB 구성: 스키마 `rec`(7테이블)·`dlv`(6테이블), 접속 계정 `rec_app`·`dlv_app`, 서로 다른 스키마에 권한 없음  
- **MQ 필요 여부: 불필요.** 외부 시퀀스 10개에 서비스 간 비동기 호출이 없고 확정은 REC 한 곳의 한 트랜잭션임  
- 로컬 개발: Docker Compose `postgres:18`(이 맥에 Docker 29.10.1 있음 확인). S3는 S3 호환 로컬 컨테이너(제품은 착수 때 선택, C-10)  
- 같은 요청 키 결과·로그인 상태·링크 상태의 원본은 모두 PostgreSQL. 서버 세션 저장소 없음(토큰 서명 방식)

---

## 4. AI 서비스 범위

- **포함 여부: 제외 (SKIP)**  
- 엔드포인트: 없음 / 사용 모델: 없음  
- **2단계 검증**(파일 존재 + 내용 확인)

| 단계 | 확인 | 결과 |
|:---:|------|------|
| 1 | 파일 존재 | `docs/design/ai-service-design.md`(421줄)·`logical-architecture-ai.md`·`pattern-ai-evaluation.md` 존재.  |
|  |  | `docs/design/api/ai-*-api.yaml`은 없음(api 폴더에 yaml 2개뿐). AI 클래스 설계서·AI 시퀀스 없음 |
| 2 | 내용 확인 | `ai-service-design.md` 0장 결론: "MVP AI 기능 0개, LLM 호출·외부 AI 연동 없음", 서버 AI 서비스 후보는 |
|  |  | B(달라진 곳 표시 보조) 1개로 도입은 설계서 Phase 3. HLA 9.1.1 "MVP 없음", ADR-008 "캐시·큐·AI 없음", |
|  |  | userstory FR-36 = W, `external-integrations.md` "MVP 외부 AI 연동 없음"과 일치 |

- 따라서 AI 개발 에이전트는 호출하지 않음. 화면의 비교는 "나란히 놓기만"이며 달라진 곳 자동 표시는 만들지 않음  
- MVP가 남겨 둔 연결 자리 3개(사진은 키로만 주고받음, 짧은 기한 읽기 주소, 기록 읽기 포트)는 그대로 유지하면 됨  
---

## 5. 프론트엔드 범위

### 5-1. 빌드 대상과 프로토타입 경로

| 대상 | 사용자 | 배포 형태 | 진입 주소 | 비고 |
|------|-------|----------|----------|------|
| 임차인 앱 | 임차인 | React 빌드를 Capacitor로 감싼 안드로이드 APK | 앱 안 `https://localhost` | APK는 CI에서 빌드(이 맥에 JDK 없음) |
| 임대인 웹 | 임대인 | React 빌드(정적 파일) → S3 + CloudFront | `/l/{링크 값}` | Capacitor 코드 포함 금지(HLA 6.1.2) |

- 코드베이스 1개(`frontend/`), 빌드 진입점 2개(`VITE_TARGET=tenant|landlord`) (D-03)  
- 임차인 앱의 "집주인 화면으로 보기"(`getOwnerPreview`)는 임대인 웹과 같은 화면 부품을 씀(앱이 웹 부품을 가져다 쓰는 방향만 허용)  
- **프로토타입 경로(`{PROTOTYPE_DIR}`)**: `docs/plan/design/uiux/prototype-v2-fixed/` (하위 모든 파일 참조)  
  - 후보 3개: `prototype`, `prototype-v2`, `prototype-v2-fixed`. 판단 순서 결과는 아래와 같음(파일 수정 시각은 직접 `stat`으로 확인)

| 판단 순서 | 결과 |
|---------|------|
| 1. 이름에 `final`·`최종` 포함 | 해당 없음 |
| 2. 버전·차수 최대 | `prototype`(v1) 탈락. `prototype-v2`와 `-v2-fixed`는 같은 v2라 가려지지 않음 |
| 3. 최종 수정 시각 최신 | `-v2-fixed`: `index.html` 12-10 15:45, `app.js` 12-10 09:48 / `-v2`: `app.js` 12-09 17:32 |
| 4. 사용자 확인 | 불필요. `high-level-architecture.md` 6.1.2도 `prototype-v2-fixed`를 이름으로 지정해 일치 |

- 화면은 `prototype-v2-fixed/index.html`(한 파일 앱) 안의 화면 id(`A.jump('id')`)로 구분됨. 화면별 HTML 파일은 없음  
- 화면 계약은 `prototype-v2-fixed/CHANGES.md`·`app.js`가 기준. 같은 폴더 `README.md`에는 `prototype-v2` 시절 문구가 남아 있음  
- **임대인 웹 원본은 2벌**: `prototype-v2-fixed`의 임대인 화면 7줄과 `docs/plan/design/uiux/landlord-web/`(별도 폴더, 12-09 작성).  
  합치는 규칙은 D-04 (구조는 `landlord-web`, 항목·문구는 `prototype-v2-fixed`)  
- 설계서 `docs/design/frontend/*.md`(uiux-design·api-mapping)는 **존재하지 않음**(확인함). 아래 5-2 ~ 5-3 표는 프로토타입 코드와  
  API 명세로 만든 값이며, 5-6의 대조로 검증함

### 5-2. 임차인 앱 페이지

- 우선순위는 `userstory.md` 6장의 MoSCoW(M 꼭 / S 되도록 / C 여유). 같은 API는 `phase`(입주·추가·퇴거) 값만 바꿔 재사용함

| 페이지 | 프로토타입 화면 id | 주요 기능 | 연동 API(operationId) | 우선순위 |
|--------|------------------|----------|---------------------|:------:|
| T-01 로그인 | `welcome` | 카카오 웹 로그인, 딥링크 복귀, 동의 3칸 | loginTenantWithKakao | M |
| T-02 입주 정보 | `house` | 주소·동호수·입주일·퇴거 예정일 직접 입력 | createRecordWithHouseInfo | M |
| T-03 먼저 볼 곳 | `guide` | 정적 안내 6가지 | 없음 | S |
| T-04 진행판 | `home` `home3` `homenone` | 공간 목록, 다음 찍을 곳, 이어 하기 | getProgressBoard, getLandlordStatus | M |
| T-05 공간 촬영 | `camera` `camerakitchen` `camA` `camAsheet` | 촬영, 5장, 다시 찍기, 주방 없음 | uploadPhoto, deleteDraftPhoto | M |
| T-06 흠 있나요? | `spacecheck` `checkB` | 흠 있음·없음 한 번 고르기 | setSpaceStatus | M |
| T-07 상세 기록 | `detail` | 100자 글, 흠 이름표 6종 | saveDefectDetail | M |
| T-08 최종확인 | `review` `reviewnone` | 채운 곳·빠진 곳·해당 없음 확인 | getFinalCheck | M |
| T-09 확정 | `sealed` | 확정·잠금, 덧붙이기 마지막 날 | confirmRecord | M |
| T-10 메시지 보내기 | `message` | 링크·메시지 초안, OS 공유창, 보냈다고 남기기 | getOrCreateShareLink, recordDelivery | M |
| T-11 집주인 상태 | `status` `status2` | 보냄·열람·응답, 링크 고치기, 미리보기 | getLandlordStatus, getOwnerPreview | M |
| 〃 | 〃 | 새 링크 만들기·열람 계정 풀기 | reissueShareLink, unbindLinkViewer | M(S 제안) |
| T-12 기록 모아 보기 | `archive` `archivefresh` | 공간별 사진첩, 크게 보기 | getMyRecords, issueOriginalReadUrl | M |
| T-13 추가 기록 | `addrec` | 입주 7일 안 덧붙이기, 2번째 전달 | uploadPhoto, registerAddition | M(2번째 전달 S) |
| T-14 내 정보·설정 | `settings` | 퇴거 예정일·알림, 방침, 탈퇴 확인창, 로그아웃 | changeMoveOutDate | M(알림) S(그 외) |
| T-15 퇴거 알림 진입 | `notify` | 예약 알림을 누르면 퇴거 진행판으로(화면 아님) | 없음(휴대폰 알림) | M |
| T-16 퇴거 진행판 | `outhome` | 퇴거 체크리스트 | getProgressBoard | M |
| T-17 퇴거 촬영 | `outcam` 외 2개 | 입주 사진 보기, 퇴거 확정 | uploadPhoto, setSpaceStatus, confirmRecord | M(겹침 S) |
| T-18 입주·퇴거 비교 | `compare` `comparewear` | 같은 공간 나란히, 통상 손모 안내 | getMoveInOutComparison | M(손모 C) |

| 페이지 묶음 | 라우트 |
|------------|--------|
| T-01 ~ T-03 | `/welcome` · `/house` · `/guide` |
| T-04 ~ T-09 | `/record` · `/record/shoot/:space`(T-05·06) · `.../detail`(T-07) · `/record/review` · `/record/sealed` |
| T-10 ~ T-11 | `/share` · `/status` |
| T-12 ~ T-14 | `/archive` · `/archive/add` · `/settings` |
| T-16 ~ T-18 | `/moveout` · `/moveout/shoot/:space` · `/compare/:space` |

- T-06·T-16은 화면목록 15장에 없던 중간 화면임. PDF 내보내기(UFR-REC-240, C)는 만들지 않음(버튼은 "준비 중" 안내만)  
- T-14의 탈퇴·로그아웃·문의하기: API가 없어 탈퇴는 확인창까지만, 로그아웃은 앱의 토큰만 지움, 문의하기는 자리만 둠 (U-09)

### 5-3. 임대인 웹 페이지

| 페이지 | 프로토타입 화면 | 주요 기능 | 연동 API(operationId) | 우선순위 |
|--------|---------------|----------|---------------------|:------:|
| L-01 링크 첫 화면 | `link` `linkphone` | 로그인 전 6줄, 카카오 로그인 | openShareLink, startLandlordLogin, recordLoginEvent | M |
| L-02 열 수 없음 | `blocked` | 닫힌 링크·다른 계정 안내(L-01·L-03의 오류 상태) | 오류 LINK_BOUND_TO_OTHER_ACCOUNT, LINK_UNAVAILABLE | M |
| L-03 기록 열람 | `view` `viewnone` | 처음 기록·추가 기록 읽기, 사진 크게 보기 | viewSharedRecord | M |
| L-04 확인·다른 의견 | `respond` | 항목별 응답, 의견 글 300자·사진 붙이기 | submitLandlordResponse, uploadObjectionPhoto | M(의견 S) |
| L-05 응답 완료 | `answered` | 내 응답 다시 보기, 바꾸기(줄 그어 남김) | viewSharedRecord, submitLandlordResponse | M |

- 라우트: L-01 `/l/:linkToken` (서버 로그인 복귀 주소와 같음), L-03 ~ L-05 `/l/:linkToken/record` · `/respond` · `/done`  
- 로그인 뒤 서버가 `/l/{링크 값}?login=ok|fail`로 돌려보냄(`handleLandlordKakaoCallback`). 프론트는 이 주소만 받음.  
  `login=ok`이면 `viewSharedRecord` 호출 → 성공 시 `/record`, 403·404면 L-02 상태. 쿼리는 `replaceState`로 지움  
- 임대인 웹의 입력 계약: 로그인 전 첫 화면에는 **동·호수와 집 안 사진을 보이지 않음**(NFR-10). 집 주소는 가려서 보임

### 5-4. 프로토타입에 없지만 계약상 필요한 화면·상태 (신규)

| # | 필요한 것 | 근거 | 걸리는 페이지 |
|---|----------|------|-------------|
| N-01 | 만 14세 확인·수집 동의 체크 3칸 | `TenantLoginRequest.consent` 필수 | T-01 |
| N-02 | 사진 상태: 올리는 중·올라감·아직 안 올라감·지문 불일치("다시 찍어 주세요") | `hashMatch`, uiux 6.6 | T-04·05·12 |
| N-03 | 이어 하기: `nextScreen`(집 정보·진행판·모아 보기) 분기 | `TenantLoginResponse` | T-01 |
| N-04 | 확정 조건 미충족(422 `CONFIRM_REQUIREMENTS_UNMET`) 시 다시 찍을 공간 안내 | `confirmRecord` 422 | T-08·T-09 |
| N-05 | 덧붙이기 기간 없음·마감(`ADDITION_PERIOD_ENDED`) 안내 | `getFinalCheck` 등 | T-08·T-13 |
| N-06 | 로그인 실패·취소 화면(앱 401 `KAKAO_AUTH_FAILED`, 웹 `login=fail`) | API 오류 정의 | T-01·L-01 |
| N-07 | 인터넷 끊김·503·로그인 만료(401) 공통 안내 | API 공통 오류 | 전체 |
| N-08 | 응답 없음(`VIEWED_NO_RESPONSE`, 첫 열람 5일 뒤) 문구. 6단계 → 3칸 + 문구 매핑표 | `LandlordStage` | T-11 |
| N-09 | 퇴거 비교의 "입주 기록 없음"·추가 기록 칸 | `ComparisonPair.noMoveInRecord`, `additions` | T-18 |
| N-10 | 퇴거 기록 시작 버튼(알림을 끈 사람의 입구) | uiux 15장 #6 미해결 `[확인 필요]` | T-04·T-14 |

- 429(요청 수 제한) 응답은 yaml에 없으므로 화면에서 따로 처리하지 않음. 모르는 4xx·5xx는 N-07 공통 안내로 처리

### 5-5. 안내창(오버레이) 목록 — 프로토타입 `overlay()` 16개

| ID | 내용 | React 부품 | 연동 API |
|----|------|-----------|---------|
| O-01 | 확정 확인 시트 | Sheet | confirmRecord |
| O-02 | 공유하기 | OS 공유창(`@capacitor/share`), 자체 시트 없음 | 없음 |
| O-03 | "집주인에게 보내셨나요?" | Dialog | recordDelivery |
| O-04 | 링크에 문제가 있나요? | Sheet | reissueShareLink, unbindLinkViewer |
| O-05 | 카카오 로그인 시험 시트(웹) | 만들지 않음. 실제 카카오 화면으로 이동 | startLandlordLogin |
| O-06 | 응답 바꾸기 | Sheet(웹·앱 미리보기 공용) | submitLandlordResponse |
| O-07 | 사진 크게 보기(이름표·메모·보관 시각) | Sheet | issueOriginalReadUrl |
| O-08 | 퇴거 예정일 바꾸기 | Sheet | changeMoveOutDate |
| O-09 | 알림 허락 요청 | 앱 설명 한 줄 + OS 허락창 | 없음(로컬 알림) |
| O-10 | 개인정보 처리방침 요약 | Sheet(정적) | 없음 |
| O-11 | 탈퇴 두 번 확인 | Dialog | 없음(API 부재) |
| O-12 | 다른 의견 글·사진 | Sheet | uploadObjectionPhoto, submitLandlordResponse |
| O-13 | 퇴거 확정 시트 | Sheet | confirmRecord(MOVE_OUT) |
| O-14 | 입주 사진 크게 보기(퇴거 촬영) | Sheet | 없음(진행판 사진) |
| O-15 | 먼저 볼 곳 6가지 | Sheet(정적) | 없음 |
| O-16 | 통상 손모 안내 | Sheet(정적, C) | 없음 |

- 이 밖에 "확정하는 중" 로딩과 토스트 약 20곳. 로딩은 `confirmRecord`가 느릴 때를 위한 것이며 같은 멱등 키로 버튼 연타를 막음

### 5-6. 프로토타입 ↔ 계약 대조 결과 (처리 결정)

- 프로토타입 화면 id 37줄(앱 30 + 임대인 7)은 모두 위 5-2 ~ 5-3의 페이지 또는 상태에 대응함.  
  `camA`·`checkB`는 T-05·T-06과 같은 렌더러(채택안 표시용), `notify`는 화면이 아니라 잠금 화면 모형, `home3`·`homenone`·  
  `reviewnone`·`viewnone` 등은 같은 페이지의 데이터 상태임. `R.outpreview`는 `CHANGES.md`에 따라 만들지 않음  
- 아래 어긋남은 **계약(yaml)을 이김**을 원칙으로 처리함

| # | 어긋난 곳 | 처리 결정 |
|---|----------|----------|
| A-01 | 흠 이름표: 프로토타입 7개 / `DefectLabel` 6개 | 6개로 구현, 나머지는 "기타" + 글. 변경은 U-08 |
| A-02 | 탈퇴: 확인창만 있고 API 없음 | 확인창까지만, 호출 없음. 컷 라인 |
| A-03 | 로그아웃: 버튼만 | 앱 토큰만 지움(서버 무효화 없음) |
| A-04 | 문의하기: 연락 수단 미정(uiux 15 #10) | 자리만 둠 |
| A-05 | 주소 검색 버튼: 주소 검색 연동 없음(주소는 문자열) | 직접 입력 칸으로 대체 |
| A-06 | 선택 공간: 프로토타입은 창문 1개, `SpaceCode` 선택 5개 | 진행판에 5개 모두 노출 `[확인 필요]` 도그냥 |
| A-07 | 필수 공간: `landlord-web` 3곳, `-v2-fixed`·API·화면목록 4곳 | 4곳(현관·방·주방·욕실) 기준 |
| A-08 | 링크 주소: 프로토타입 `bangjeung.kr/r/{값}`, 서버 `/l/{링크 값}` | `/l/:linkToken` 라우트, 도메인은 U-06 |
| A-09 | 집주인 상태: 프로토타입 3칸, API 6단계 | 6단계 → 3칸 + 문구 매핑표(N-08) |
| A-10 | 응답 대상: 프로토타입 "남은 곳 모두", API `ResponseTarget`(ALL·ITEM) | "남은 곳 모두"는 ALL 1건으로 보냄 `[확인 필요]` 데브-백 |
| A-11 | 이의 사진 "촬영 날짜" 표시: 요청은 `file`뿐 | 날짜는 파일에 남은 값만 쓰고 앞에서 만들지 않음 `[확인 필요]` |
| A-12 | 응답 도착 알림: 서버 알림 없음 | 앱을 열 때·당겨서 새로고침 때 조회 |
| A-13 | 색 기준: `style-guide.md` 청록 `#1F5F7A` vs `app.css` 남색 `#1D3A6E` | 프로토타입 값(남색) 기준 |

- API 30개 중 프론트가 부르지 않는 것 4개: `handleLandlordKakaoCallback`(카카오가 부르는 302), `checkHealth`(운영 감시),  
  `readConfirmedRecord`·`readRecordOwner`(서버 내부 계약). 프론트 호출 26개(REC 14 + DLV 12). `recordLoginEvent`는 화면 없이 뒤에서 호출

---

## 6. 개발 순서 (Phase별)

- 담당: 백엔드 개발 에이전트(데브-백), 프론트엔드 개발 에이전트(데브-프론트). AI는 SKIP  
- 병렬 개발의 약속: 양쪽 모두 **yaml 계약과 Mock만 믿고** 진행하고, 서버가 준비되는 대로 Phase 3에서 바꿔 끼움

### Phase 1: 환경 구성 (12-11)

- 백엔드  
  - 저장소 뼈대: `record-service/`, `delivery-service/`, `server/compose.py`, `run_server.py` (패키지 구조는 부록 A-1)  
  - 서비스별 `pyproject.toml` + 잠금 파일, pytest 서비스별 따로 실행 (C-04)  
  - 공통 규약(ErrorCode 27개, ErrorResponse, PhotoReadUrl 등)을 각 서비스 `application/models.py`에 **같은 정의로 복제**(import 공유 금지)  
  - `infrastructure/settings.py`와 `.env.example`(이름만), `bootstrap.py`와 `server/compose.py` 조립 뼈대  
  - 칸막이 검사 1건: DLV 소스가 `record` 안쪽을 import하면 실패하는 pytest(AST 검사) (C-07)  
- 프론트엔드  
  - `frontend/` 신설: Vite + React + TypeScript, 포트 3000(임차인), 3001(임대인) (D-03)  
  - 두 yaml에서 API 타입 생성(`openapi-typescript`), `/api` 개발 프록시(→ `localhost:8000`), Prism Mock 실행 스크립트  
  - 공통 부품: 색·글자 토큰(`app.css` 변수), Icon, Button, Chip, Sheet, Dialog, Toast, AppBar  
  - Capacitor 안드로이드 프로젝트 생성. 웹 빌드·`cap sync`까지만 이 맥에서 확인(JDK 없음 → APK는 CI, U-13)  
  - 임대인 빌드에 Capacitor import가 0건인지 검사하는 확인 단계  
- AI: SKIP  
- 백킹서비스  
  - Docker Compose: `postgres:18`, S3 호환 컨테이너(C-10). 환경변수는 `.env.example`만 저장소에 둠  
  - 설계서 스키마 SQL(`record-service-schema.md`, `delivery-service-schema.md`)을 Alembic `op.execute`로 적용 (C-05)  
  - `rec_app`·`dlv_app` 계정으로 접속 시험: `dlv_app`이 `rec` 테이블을 SELECT하면 거절, 확정 뒤 UPDATE 거절,  
    응답 뒤 링크 고치기 거절(트리거)

### Phase 2: API 계약 기반 병렬 개발 (12-11 ~ 12-13)

- 백엔드: **트랙 A record-service, 트랙 B delivery-service 병렬**. DLV는 `RecordReaderPort` 가짜로 시작, REC 읽기 어댑터 완성 뒤 실제 연결

| 순서 | REC 구역 | operationId | 이유 |
|:---:|---------|-------------|------|
| 1 | 회원 | loginTenantWithKakao, handleLandlordKakaoCallback | 모든 API의 로그인 정보 발급. 카카오는 가짜 어댑터로 시험 |
| 2 | 집 | createRecordWithHouseInfo, changeMoveOutDate | 기록 행이 있어야 촬영 가능 |
| 3 | 촬영 | setSpaceStatus, uploadPhoto, saveDefectDetail, deleteDraftPhoto | 5장 상한·지문값·위치값 거절·기록 행 잠금(ADR-014) |
| 4 | 진행·확정 | getProgressBoard, getFinalCheck, confirmRecord | 확정·잠금 한 트랜잭션, 같은 요청 키 |
| 5 | 읽기 포트 | readConfirmedRecord, readRecordOwner | DLV 통합의 선행 조건. 4번 바로 뒤에 둠 |
| 6 | 추가·보관 | registerAddition, getMyRecords, issueOriginalReadUrl | 7일 마감은 시계 포트로 계산 |
| 7 | 퇴거·비교 | getMoveInOutComparison | 퇴거 촬영·확정은 uploadPhoto·confirmRecord가 맡음 |
| 8 | 운영 | checkHealth | DB·S3 연결만 가볍게 확인 |

| 순서 | DLV 구역 | operationId | 이유 |
|:---:|---------|-------------|------|
| 1 | 링크 | getOrCreateShareLink, recordDelivery | 읽기 포트 가짜로 시작. 403 → 409 검사 순서(부록 A-4) |
| 2 | 임대인 열람 | openShareLink, startLandlordLogin, recordLoginEvent | 로그인 전 횟수만 셈(열람으로 치지 않음) |
| 3 | 열람 기록 | viewSharedRecord | 처음 로그인한 계정 1개에 링크 묶기(조건부 갱신) |
| 4 | 응답 | uploadObjectionPhoto, submitLandlordResponse | 쌓기만. 같은 요청 키 1줄 |
| 5 | 임차인 쪽 | getLandlordStatus, getOwnerPreview | 6단계는 저장하지 않고 볼 때 계산 |
| 6 | 링크 고치기 | reissueShareLink, unbindLinkViewer | 응답 뒤 거절(트리거 2겹) |

- 프론트엔드 페이지 개발 순서 (12-14 한 바퀴에 필요한 것 먼저, 서버 없이 Mock으로 진행)

| 순서 | 페이지·작업 | 이유 | 규모 `[추정]` |
|:---:|-----------|------|:----------:|
| 1 | 공통 부품·API 클라이언트·라우터 뼈대 | 모든 화면이 기댐 | M |
| 2 | L-01 ~ L-05 임대인 웹(Mock) | 서버·카카오 없이 완성 가능. 한 바퀴의 반대편 | M |
| 3 | T-01·T-02(+N-01·N-03) 로그인·입주 정보 | 모든 기록의 시작 | M |
| 4 | T-05·T-06·T-07 촬영·흠·상세 + 사진 처리 + N-02 | 핵심 가치(빠짐없이). 가장 큼 | L |
| 5 | T-04·T-08·T-09 진행판·최종확인·확정 | 핵심 지표(확정 수)가 여기서 생김 | M |
| 6 | T-10·T-11 보내기·집주인 상태 | "알렸다는 것까지" 연결부 | M |
| 7 | T-12·T-13 모아 보기·추가 기록 | 추가 기록 사진은 4번 부품 재사용 | M |
| 8 | T-14·T-15 설정·퇴거 알림 예약 | 알림(M)은 4·5번 뒤 | M |
| 9 | T-16·T-17·T-18 퇴거 진행판·촬영·비교 | 한 바퀴 끝. 4번 부품 재사용 | M |
| 10 | S·C 항목(0-3 컷 라인) | 시간이 남을 때만 | - |

- AI: SKIP  
- **점검 관문**  
  - G1 (12-12 12:00, 조기 경고): 공통 부품 + L-01 ~ L-05가 Mock으로 도는가. 안 돌면 즉시 클로니에게 보고  
  - G2 (12-12 22:00, 판정): L-01 ~ L-05와 T-01 ~ T-09가 Mock으로 끝까지 도는가. **미달이면 ADR-011 원안 복귀를 사용자에게 묻는다** (D-01, U-01)

### Phase 3: 통합 연동 (12-13 ~ 12-14)

- 백엔드: `server/compose.py`로 REC·DLV를 한 앱에 묶고 실제 `InProcessRecordReader` ↔ `RecordReadPortAdapter` 연결.  
  통합 시험 3단계(record 단독 → delivery 단독 → compose 조립)를 로컬 PostgreSQL 18 위에서 실행.  
  Swagger(`/docs`, `/openapi.json`)와 yaml 불일치 점검, CORS 허용 출처 설정  
- 프론트엔드: Mock → 실서버 전환(`VITE_API_BASE_URL`만 교체). 앱은 `Authorization: Bearer`, 웹은 쿠키(같은 출처 프록시).  
  사진 올리기 실측(NFR-01 5초), 읽기 주소 600초 만료 뒤 같은 조회 재호출, CORS(`https://localhost`) 확인  
- 외부 연동: 카카오·S3·Slack은 크리덴셜 미설정이라 **어댑터 코드와 가짜 기반 시험까지 완성, 실호출은 미검증**으로 남김  
- AI 연동: 해당 없음  
- 한 바퀴 통합 시나리오(12-14 마감선): 입주 정보 → 촬영 → 확정 → 링크 → 임대인 열람·응답 → 추가 기록 → 퇴거 → 비교

### Phase 4: 테스트 및 QA

- 테스트 시나리오는 9장(유저스토리 Must Have 27개 전체 커버)  
- 백엔드: 단위(도메인 경계값·같은 요청 키·잠금 뒤 거절), DB 시험(`postgres:18` 컨테이너: 트리거, 기록 행 잠금 경쟁,  
  동시 재시도 500 아님, 동시 첫 로그인 1명, 동시 첫 열람 1개 묶기), 신뢰 훼손 시험(12-12 자동화)  
- 프론트엔드: Vitest + Testing Library, Playwright E2E(임대인 웹 한 바퀴 Mock) + 접근성(axe). 접근성 기준 NFR-06:  
  글자 200% 확대, 누르는 칸 44px, 글자 대비 4.5:1  
- 실기기(삼성) 시험 항목(위치값 0건·앱 서버 지문값 일치·딥링크·알림)은 이 맥에서 APK를 못 만들어 **CI APK가 생기기 전까지 미검증**  
- 시험 데이터는 가짜 사진·가짜 계정만 사용(NFR-14)

### 일정 위험 (정직한 평가)

| # | 위험 | 영향 | 완화 |
|---|------|:---:|------|
| R1 | React 전면 재작성이 3일에 안 들어갈 수 있음(화면 23, 안내창 16, 호출 26개 `[추정]`) | 높음 | 마크업·CSS 재사용, 컷 라인, G1·G2 |
| R2 | 시스템 카메라 호출 방식은 촬영 화면 위 안내 글·겹쳐 보기를 못 올림 | 중간 | M 항목은 충족(D-02). 겹침은 S라 제외 |
| R3 | 카카오 앱 돌아올 주소·도메인 미정으로 T-01 실연동이 막힘 | 높음 | Mock 로그인으로 진행, 도메인은 U-06 |
| R4 | 이 맥에서 APK를 못 만들어 실기기 확인이 CI에 묶임 | 중간 | PC 브라우저 확인 + 첫 CI APK 이후 실기기 |
| R5 | 임대인 웹 원본 두 벌(3곳 vs 4곳) 어긋남으로 재작업 | 중간 | D-04 규칙으로 12-11 확정 |
| R6 | 프론트·백엔드 담당 인원·시간이 입력에 없음 | - | 위 일정표는 에이전트 병렬 2트랙 기준의 어림값 |
| R7 | 원안 복귀(ADR-011)도 API 26개 연결과 사진 처리가 필요해 2일이 빠듯함 `[추정]` | 중간 | G1에서 조기 경고해 복귀 비용을 낮춤 |
---

## 7. 아키텍처 결정사항 (ADR 요약)

- 설계서 `high-level-architecture.md` 13.1의 ADR-001 ~ 015는 그대로 승계함. 아래는 **개발 단계에서 새로 정하거나 바꾼 결정**임  
- 번호는 이 문서 안의 `D-nn`. 설계서 ADR에 반영(개정)하는 일은 사용자 승인 뒤 별도로 함 (U-15)

| ID | 결정 | 선택지 | 결정 사유(요약) | 영향 범위 |
|----|------|--------|---------------|----------|
| D-01 | 프론트 프레임워크 | A) React+Vite+TS 새로 만듦 / B) ADR-011 원안 | 사용자 결정 2026-12-11. G2 점검 | 프론트 전체, HLA 6.1.2·14 |
| D-02 | 촬영 방식 | A) 인앱 `getUserMedia` / B) `Camera.getPhoto` | B 기본(설계서 값, M 충족). A는 여력 때 | T-05·T-17 |
| D-03 | 프론트 코드 구조 | 가) 1프로젝트 2진입점 / 나) 워크스페이스 2앱 / 다) 임대인만 정적 | 가) 채택. 다)는 후퇴안 | 프론트, CI |
| D-04 | 임대인 웹 원본 합치기 | 구조 `landlord-web`, 문구 `v2-fixed` | 3곳 옛 판 회피. 계약은 4곳 | L-01 ~ L-05 |
| D-05 | DB 접속 변수 | `DB_DSN` 1개 / `REC_DB_DSN`+`DLV_DB_DSN` | 한 프로세스에서 계정이 2개 | REC, DLV, 마이그레이션 |
| D-06 | Phase 2 코드 3항목 | 임의 설계 / 설계 보완 뒤 착수 | 설계 부재. 임의 설계 금지 | 범위, U-04 |
| D-07 | GTM(분석 스크립트) | 넣음 / 임대인 웹·앱 제외 | 링크 값 외부 전송 방지 | L-01 ~ L-05, 앱 |
| D-08 | 계약 우선 처리 | 문서 문구 / yaml 계약 | ErrorCode 27, 흠 이름표 6, 429 없음 | 전체 |
| D-09 | DB 접근 방식 | ORM 매핑 / SQLAlchemy Core `text()` | 설계서가 직접 SQL을 확정 | REC, DLV |
| D-10 | 내부 계약 2개 노출 | HTTP 경로 / 함수 호출 전용 | 패키지 구조 4장. 라우트 생성 안 함 | REC, DLV |
| D-11 | 인증 구성 | HS256 공유 키 + 앱 Bearer·웹 쿠키 | HLA 11.2.1 승계. 분리 배포 때 RS256 | REC, DLV |
| D-12 | 언어·프레임워크 | Python 3.15 / 3.14 | 3.15.2로 라이브러리 설치 확인함 | 백엔드 |
| D-13 | 의존성 도구 | uv / pip-tools | HLA 6.1.1. 이 맥에는 uv 미설치 | 백엔드 |
| D-14 | 마이그레이션 | Alembic `op.execute` / 번호 붙인 SQL | 운영과 같은 경로, 설계서 SQL 그대로 | 백엔드, 배포 |
| D-15 | API Mock | Prism 사용 / 안 씀 | 프론트 병렬 개발 필수 | 프론트 |
| D-16 | 프론트 상태·API | TanStack Query+Zustand, yaml 타입 생성 | 계약 어긋남을 컴파일에서 잡음 | 프론트 |
| D-17 | 앱 토큰 보관 | Preferences / 암호화 저장소 | MVP 수용, 암호화는 후속 | T-01 |
| D-18 | 퇴거 알림 | 로컬 알림 4건 예약·변경 시 재예약 | UFR-REC-190, 서버 발송 없음 | T-14·T-15 |
| D-19 | 앱 카카오 로그인 | 앱이 인가 주소 조립 + 중간 페이지 복귀 | HLA 6.1.2 승계. API 추가 없음 | T-01, EXT-01 |
| D-20 | 테스트 도구 | pytest, Vitest, Playwright, axe | TEST_MODE=AUTO | 전체 |

### 7-1. 주요 결정 상세 (근거·대안·영향)

**D-01 React 전환 (설계서 ADR-011 대체) 과 원안 복귀 조건**  
- 결정: 프론트는 React 19 + Vite 8 + TypeScript 7로 새로 만듦. 설계서 ADR-011("8회차까지 기존 HTML·CSS·JS 프로토타입에 API 호출을 붙이고  
  Capacitor로 감쌈, React 전환은 Phase 2 판단")은 **이 개발에서 대체**됨. Capacitor로 감싸기와 사진 처리의 "웹 Canvas 확정"은 유지  
- 근거: 사용자 결정(2026-12-11, `AGENTS.md > PLATFORM=REACT`). ADR-011이 미룬 이유("3일 안에 화면 틀을 바꿀 시간이 없다")는 그대로 유효 → 위험 R1  
- 복귀 조건(G2, 12-12 22:00 판정). 아래 중 **하나라도** 충족하면 클로니가 사용자에게 원안 복귀를 묻는다  
  1. L-01 ~ L-05 임대인 웹이 Mock 위에서 끝까지(링크 → 로그인 복귀 → 열람 → 응답 → 완료) 돌지 않음  
  2. T-05(촬영 + 사진 처리 5단계)가 미완이거나 실기기 대신 PC 브라우저에서도 5장 올리기가 안 됨  
  3. 공통 부품·라우터가 미완이라 T-10(보내기) 착수가 12-13 오전을 넘김  
- 복귀하면: 프로토타입 HTML/JS에 API 호출을 붙임. React 산출물 중 API 클라이언트·타입 생성·사진 처리(축소·EXIF·지문값)는 그대로 가져감.  
  복귀는 사용자 승인 뒤에만 함. 중간 후퇴안은 D-03의 "다)"(임대인 웹만 정적 파일)  
- 영향: 프론트 전체. 설계서 연쇄 수정 후보(G-02): HLA 6.1.2 표, 13.1 ADR-011 상태, 14.1 Phase 2 "React 전환 판단", 14.2 기능 마이그레이션, 10장 CI 경로

**D-02 촬영 방식 (설계서 `Camera.getPhoto` 대 인앱 카메라)**  
- 결정: **설계서 값 `Camera.getPhoto`(source=Camera, saveToGallery=false, 2560)를 기본으로 구현**하고, 촬영은 `CapturePort` 뒤에 두어 인앱  
  카메라(`getUserMedia`) 구현으로 바꿀 수 있게 함. 인앱 카메라는 실기기에서 확인된 뒤 여력이 있을 때만 교체  
- 근거  
  - M 항목은 시스템 카메라 호출로 충족됨: 사진첩 고르기 없음(UFR-REC-070, 팀 결정 9번), 카메라 권한 직전 한 줄 안내(앱 화면에서 가능),  
    퇴거 때 입주 사진 먼저 보여 주기(UFR-REC-200 조각①, 호출 전 화면 O-14). 반투명 겹쳐 찍기(조각②)는 S 제안이라 제외 가능  
  - `capturedAt`은 yaml에서 선택 칸(`PhotoUploadRequest` required에 없음)이라 EXIF 시각을 못 읽어도 계약을 어기지 않음  
  - 이 맥에는 JDK가 없어(`java -version` 실패 확인) APK를 로컬에서 못 만듦 → 12-11에 실기기 스파이크를 할 수 없음. 확인 못 하는 방식을 기본으로 삼지 않음  
- 대안과 단점: 인앱 카메라는 촬영 화면 위에 안내 글·겹침을 올릴 수 있고 PC 브라우저 시연도 되지만, 안드로이드 웹뷰 카메라 권한 동작이  
  미확인이고 EXIF 촬영 시각이 없음(`capturedAt`은 기기 시계 또는 생략)  
- 주의: PC 브라우저 개발 빌드의 `Camera`는 파일 선택으로 대체되어 사진첩 선택이 가능함. 개발 편의용이며 **임차인 배포는 APK만** (HLA 6.1.2 "정상 사용자 실수 막기" 한계와 같음)  
- 영향: T-05·T-17, 사진 처리 코드(축소·EXIF 읽기·지문값은 설계서 순서 그대로). 서버 영향 없음

**D-03 임대인 웹 코드베이스 구조**  
- 결정: 가) `frontend/` 한 프로젝트에 진입점 2개(`VITE_TARGET`). 화면 부품·API 타입·토큰을 앱과 공유(앱의 "집주인 화면으로 보기" 재사용).  
  임대인 번들에서 Capacitor import 0건을 빌드 검사로 막음  
- 대안: 나) 워크스페이스 2앱 + 공용 패키지(경계는 분명하나 2인·3일에 설정 비용이 큼), 다) 임대인 웹만 기존 `landlord.js`에 API 호출을 붙인 정적 파일  
- 후퇴안: 가)가 G1·G2에서 막히면 임대인 웹만 다)로 돌림(단점: 문구 두 벌, yaml 타입 없음, 현재 파일이 필수 3곳 옛 판이라 어차피 고쳐야 함)

**D-04 임대인 웹 원본 두 개 합치기**  
- 결정: **레이아웃·부품 구조는 `landlord-web/`**, **항목·문구·분기(필수 4곳, "주방 없음", 전화번호 로그인 안내)는 `prototype-v2-fixed`** 기준.  
  둘이 충돌하면 API yaml → `화면목록.md` 순으로 따름  
- 근거: `landlord-web`은 12-09 작성이라 12-10 수정(필수 4곳)이 반영되지 않음. 설계서 6.1.2는 "같은 프로토타입의 임대인 화면"이라 적어 `prototype-v2-fixed`를 가리킴  
- 확인 필요: 서비스 기획자(도그냥)의 최종본 확인 (U-03). 기본값은 위 규칙대로 진행

**D-05 DB 접속 환경변수 분리 (`REC_DB_DSN` / `DLV_DB_DSN`)**  
- 결정: 두 서비스가 서로 다른 DB 계정(`rec_app`, `dlv_app`)을 한 프로세스에서 쓰므로 환경변수를 2개로 나눔  
  (`external-integrations.md` 3.1의 `DB_DSN` 1개는 같은 이름 충돌). 각 서비스 `Settings.db_dsn` 필드 이름은 그대로 두고,  
  `record-service/.../settings.py`는 `REC_DB_DSN`, `delivery-service/.../settings.py`는 `DLV_DB_DSN`을 읽음(클래스 설계 변경 없음)  
- 마이그레이션 접속 변수(`DB_ADMIN_DSN`, `REC_APP_PASSWORD`, `DLV_APP_PASSWORD`)는 마이그레이션 작업에만 주입하고 서버에는 넣지 않음.  
  이름은 `[임의값]`(설계서에 없음, DEP-02 관리자 비밀번호와 같은 계열)  
- 영향: REC, DLV, 마이그레이션, 10-6. `external-integrations.md` 3.1 문구 정정은 G-01

**D-06 Phase 2 코드 항목 (쓰기 Valet Key · 지우기 작업 · Rate Limiting)**  
- 결정: 개발 범위로 선언돼 있으나 설계(API·클래스·데이터)가 없어 **"설계 보완 필요(범위 후보 / 12-14 이후)"로 표시하고 이번 작업에 할당하지 않음**.  
  임의로 설계하지 않음. 사용자 판단 U-04로 올림  
- 보완이 필요한 것(G-04 ~ G-06): 쓰기 주소 발급·확인 창구와 클래스·시퀀스(FR-05·NFR-24 유지 확인 포함), 탈퇴·보관 기간 끝남 지우기의 API·데이터·보관 기간 결정(팀 결정 10번),  
  요청 수 제한의 위치(코드 대 WAF)·대상 창구·429 응답 계약  
- 프론트 영향: 쓰기 Valet Key가 생기면 `PhotoUploader` 포트 뒤 구현만 교체(`uploadPhoto` 호출부). 429는 계약이 생긴 뒤 처리

**D-07 GTM(Google Tag Manager, 사이트 방문 분석용 외부 스크립트)**  
- 결정: **임대인 웹 `/l/*` 화면과 임차인 앱에는 넣지 않음.** 랜딩(Netlify)은 개발 범위 밖이라 그대로 둠  
- 근거: 임대인 웹 주소 `/l/{링크 값}`에 링크 값이 들어 있어, 분석 스크립트가 켜지면 페이지 주소가 외부(Google)로 전송되어 링크 값이 남음.  
  HLA 8.4.1은 링크 토큰을 로그에 남기지 않기로 하고, 12.4 "링크 토큰 로그"(NFR-10)는 토큰 문자열 0건을 검증 항목으로 둠.  
  `external-integrations.md` 7장도 임대인 웹에서 빼거나 주소를 가린 뒤 보내도록 권고함(그 문서는 주소를 `/links/{linkToken}`으로 적었으나 화면 주소는  
  yaml 기준 `/l/{링크 값}`임. 결론은 같음)  
- 핵심 지표는 서버 DB 집계로 구함(NFR-DLV-030)이라 GTM이 없어도 지표가 깨지지 않음  
- 대안: 주소의 링크 값을 가린 뒤 보내기(추가 작업, 설계에 없음)는 하지 않음. 팀이 남기기로 하면 U-05

**D-08 계약 우선으로 정리한 어긋남**  
- ErrorCode는 **27개**: `record-service-api.yaml` 27, `delivery-service-api.yaml` 27, `common-base.puml` 27을 직접 세어 확인함.  
  `package-structure.md` 6.4의 "26개"는 문구 오류(G-03). 구현·테스트는 27개 기준  
- 흠 이름표(`DefectLabel`)는 6개(STAIN, SCRATCH, MOLD, NOT_WORKING, SMELL, OTHER). 프로토타입의 7개 중 없는 것은 "기타" + 글 100자.  
  "물 샘"을 추가하려면 두 yaml, 도메인 enum, DB CHECK 제약(`ck_photo_label`, `ck_addition_label`) 3곳을 함께 바꿔야 함 (U-08, 기본값 변경 없음)  
- 429는 yaml에 없으므로 프론트는 처리하지 않음  
- 앱용 카카오 인가 주소 발급 API는 **추가하지 않음**: HLA 6.1.2가 이미 "앱이 `@capacitor/browser`로 카카오 웹 로그인 → 딥링크 복귀 → 인가 코드를 서버에 전달"로 확정함.  
  설계 부재가 아니라 앱이 주소를 조립하는 방식임 (D-19)

**D-19 앱 카카오 로그인 흐름**  
- 앱이 카카오 앱 키(공개값 `VITE_KAKAO_CLIENT_ID`)·돌아올 주소·`state`로 카카오 인가 주소를 조립해 `@capacitor/browser`로 염  
- 카카오가 `KAKAO_APP_REDIRECT_URI`(서비스 도메인의 https 중간 페이지)로 돌려보내면, 그 페이지가 앱 딥링크로 넘김 → `appUrlOpen` 이벤트 1회만 처리  
  → `loginTenantWithKakao(authorizationCode, redirectUri, consent)` 호출. 서버는 요청의 `redirectUri`가 설정값과 완전히 같을 때만 교환  
- 남은 확인: 서비스 도메인(U-06), 카카오 콘솔이 허용하는 돌아올 주소 형식 `[확인 필요]`. 둘 다 확정 전에는 Mock 로그인으로 개발

---

## 8. 서비스별 입력 파일 매핑

경로 기준: API 명세는 `docs/design/api/`, DB 설계는 `docs/design/database/`, 패키지 구조는 `docs/design/class/package-structure.md`

| 서비스 | API 명세 | DB 설계 | 패키지 구조(절) | 행위 계약 테스트 |
|--------|---------|---------|---------------|----------------|
| record-service | record-service-api.yaml | record-service.md | #2 | test/design-contract/record-service/ |
| delivery-service | delivery-service-api.yaml | delivery-service.md | #3 | test/design-contract/delivery-service/ |

- DB 설계 보조(스키마 SQL, 개발에서 실제 적용): `record-service-schema.md`, `delivery-service-schema.md`. ERD는 `*-erd.puml`  
- 두 서비스를 묶는 규칙: `package-structure.md` #4(루트 조립 지점). 공통 규약 정의는 이 문서 부록 A-2(원본은 `common-base.puml`)  
- **행위 계약 테스트 폴더 `test/design-contract/`는 현재 저장소에 없음**(확인함). 후속 Step에서 설계서로부터 만들 산출물이라 경로만 확정함.  
  이 문서 9장 TC가 그 테스트의 시나리오 기준임

| 프론트 대상 | API 명세 | 화면 입력 | 비고 |
|------------|---------|----------|------|
| 임차인 앱 | 두 yaml 전체(26개 호출) | `prototype-v2-fixed/`, `uiux.md`, `화면목록.md` | 이 문서 5-2 |
| 임대인 웹 | delivery yaml, handleLandlordKakaoCallback | `landlord-web/`, `prototype-v2-fixed/` | 5-3, D-04 |

- 입력 우선순위(요약): 이 문서 + yaml 2개 + 위 표의 파일. 시퀀스·클래스 puml은 읽지 않아도 되도록 부록 A·B에 옮겨 둠(모르는 점은 클로니에게 질문)

---

## 9. 테스트 시나리오 (유저스토리 기반)

- 유저스토리 Must Have UFR 27개 전부와 M 등급 비기능 스토리를 커버함(9-2 대조표). S·C 항목은 마지막에 따로 둠  
- 시험 데이터는 가짜 사진·가짜 계정만 씀(NFR-14). 외부 연동은 가짜(포트 가짜)로 시험함

### 9-1. 시나리오 목록

| TC-ID | 유저스토리 | 시나리오 | 검증 포인트 | 관련 시퀀스 |
|-------|-----------|---------|-----------|-----------|
| TC-01 | UFR-REC-010 | 앱이 인가 코드를 보내 로그인 | 회원 1명 생성, 토큰 발급, nextScreen 반환 | record-임차인로그인 |
| TC-02 | UFR-REC-010, NFR-REC-050 | 동의 누락·14세 미만·카카오 실패 | 400 CONSENT_REQUIRED·UNDER_AGE_14, 401, 503 | record-임차인로그인 |
| TC-03 | UFR-REC-020 | 임대인이 로그인 뒤 링크 화면으로 복귀 | `bj_session` 쿠키, `?login=ok`/`fail`, 위조 state 거절 | record-임대인로그인연결 |
| TC-04 | UFR-REC-030 | 집 정보 입력(동·호수·입주일·퇴거 예정일) | 기록 1건 생성, 알림 날짜 3개, 입주 확정 뒤 변경 거절 | record-집정보저장 |
| TC-05 | UFR-REC-040 | 다시 로그인 | 기록 없음→집 정보, 초안→진행판, 확정→모아 보기 | record-임차인로그인 |
| TC-06 | UFR-REC-060 | 공간 상태 고르기 | 해당 없음은 선택 공간·주방만, 현관·방·욕실은 422 SPACE_STATUS_NOT_ALLOWED | outer/03-입주촬영 |
| TC-07 | UFR-REC-070 | 사진 1장 올리기 | 201, 원본 보존·작은 사본 생성, 받은 시각 기록 | record-사진받기 |
| TC-08 | UFR-REC-070, NFR-REC-030 | 한 공간 6번째 사진 | 409 SPACE_PHOTO_LIMIT_EXCEEDED, 동시 3건 경쟁 시 5장 | record-사진받기 |
| TC-09 | UFR-REC-070, NFR-REC-030 | 위치값(GPS) 든 파일 직접 올리기 | 422 PHOTO_HAS_LOCATION, 저장 0건 | record-사진받기 |
| TC-10 | UFR-REC-070 | 사진이 아닌 파일·로그인 없음 | 415 UNSUPPORTED_FILE_TYPE, 401 | record-사진받기 |
| TC-11 | UFR-REC-070 | 같은 `photoNo` 재시도(전파 약함) | 1장으로 셈, 500 아님, 동시 재시도 안전 | record-사진받기 |
| TC-12 | UFR-REC-080 | 지문값 일치·불일치 | MATCH만 셈, MISMATCH는 다시 찍기 안내 | record-사진받기 |
| TC-13 | UFR-REC-090 | 상세 기록(이름표·글) | 글 100자 경계, 확정 뒤 거절 RECORD_LOCKED | record-상세기록저장과사진지우기 |
| TC-14 | UFR-REC-100 | 진행판 | 채운 곳 숫자, 빠진 필수 공간 권하기 | record-진행판과최종확인조회 |
| TC-15 | UFR-REC-120 | 앱을 껐다 켜고 재로그인 | 초안 사진·상태 그대로 이어 하기 | record-진행판과최종확인조회 |
| TC-16 | UFR-REC-130 | 최종확인 | 채운 곳·빠진 곳·해당 없음 목록, canConfirm | record-진행판과최종확인조회 |
| TC-17 | UFR-REC-140, NFR-REC-020 | 입주 기록 확정 | 확정 1건, 사진 전부 잠금, 지문값 목록 저장 | record-기록확정 |
| TC-18 | UFR-REC-140 | 같은 멱등 키로 확정 재시도 | 같은 결과 반환, 확정 1건, 다른 키 동시 확정도 1건 | record-기록확정 |
| TC-19 | UFR-REC-140 | 필수 공간 미충족 확정 | 422 CONFIRM_REQUIREMENTS_UNMET, 아무것도 안 바뀜 | record-기록확정 |
| TC-20 | UFR-REC-140, NFR-REC-020 | 확정 뒤 수정·삭제 시도 | 서비스 409 + DB 트리거 거절(직접 UPDATE·DELETE 포함) | record-기록확정 |
| TC-21 | UFR-REC-140, NFR-REC-020 | 올리기와 확정 동시 요청 | 확정 뒤 잠기지 않은 MATCH 사진 0건 | record-기록확정 |
| TC-22 | UFR-REC-150 | 입주 7일 안 추가 기록 | 추가 기록 1건 쌓임, 핵심 지표 다시 안 셈 | record-추가기록등록 |
| TC-23 | UFR-REC-150 | 8일째 0시 경계(23:59:59 / 00:00:00 KST) | 직전 허용, 직후 422 ADDITION_PERIOD_ENDED | record-추가기록등록 |
| TC-24 | UFR-REC-160 | 기록 모아 보기·원본 크게 보기 | 공간별 목록, 읽기 주소 600초, 남의 기록 403 | record-기록모아보기 |
| TC-25 | UFR-REC-190, NFR-REC-090 | 퇴거 알림 날짜·예약 | 서버 날짜 3개(달력 기준 한 달 전·14일 전·당일) | outer/02-입주정보입력과퇴거알림 |
| TC-25b | UFR-REC-190, NFR-REC-090 | (앱) 로컬 알림 4건 예약, 앱 열 때 전부 지우고 재예약 | 고정 번호로 중복 없음, 지난 날짜 제외. 실기기 미검증 | 위와 같음 |
| TC-26 | UFR-REC-200 | 퇴거 촬영 | phase=MOVE_OUT 올리기, 입주 사진 먼저 보기 | outer/09-기록모아보기와퇴거비교 |
| TC-27 | UFR-REC-210 | 퇴거 기록 확정 | 퇴거 체크리스트(4곳) 기준 검사, 확정 1건·잠금, 같은 키 재시도 같은 결과 | record-기록확정 |
| TC-28 | UFR-REC-220 | 입주·퇴거 나란히 비교 | 같은 공간 짝짓기(판정 없음), 입주 기록 없음 표시 | record-나란히비교 |
| TC-29 | UFR-DLV-010 | 공유 링크·메시지 초안 | 32자 이상 임의 링크, 재호출 시 같은 링크, 흠 10건 + "외 n건" | delivery-공유링크만들기 |
| TC-30 | UFR-DLV-020 | 보냈다고 남기기 | 보냄 줄 1개, 같은 멱등 키 1줄, 확정 전 409 | delivery-보냄기록 |
| TC-31 | UFR-DLV-030, NFR-DLV-010 | 새 링크 만들기 | 이전 링크 100% 거절, 응답 뒤 거절, 주인 아님 403 | delivery-링크고치기 |
| TC-32 | UFR-DLV-040, NFR-DLV-030 | 로그인 전 링크 열기 | 동·호수·집 사진 노출 0건, 열람 수 0, 미리보기 접속 미집계 | delivery-링크열기와로그인단계 |
| TC-33 | UFR-DLV-050 | 처음 로그인한 계정으로 링크 묶기 | 열람 1건 기록, 그 계정에 링크 묶임 | delivery-열람기록과계정묶기 |
| TC-34 | UFR-DLV-050, NFR-DLV-010 | 다른 계정 열람 | 403 LINK_BOUND_TO_OTHER_ACCOUNT 100%, 시도만 기록 | delivery-열람기록과계정묶기 |
| TC-35 | UFR-DLV-050 | 두 계정이 동시에 첫 열람 | 묶임 1개만 성공 | delivery-열람기록과계정묶기 |
| TC-36 | UFR-DLV-060 | 확인·이의 남기기·응답 바꾸기 | 응답 줄 쌓기만(지우기 없음), 같은 키 1줄 | delivery-응답남기기 |
| TC-37 | UFR-DLV-090 | 임대인 상태 6단계 | 보냄·열람·응답, 첫 열람 5일 뒤 응답 없음(경계 포함) | delivery-임대인상태조회 |
| TC-38 | UFR-DLV-100, NFR-DLV-030 | 집주인 화면으로 보기 | 열람 수 변화 0, 응답 시도는 403 OWNER_PREVIEW_ONLY | delivery-열람기록과계정묶기 |
| TC-39 | UFR-DLV-110, NFR-DLV-010 | 열람 계정 풀기 | 풀린 계정 거절, 응답 뒤 거절 409, 기록은 지우지 않음 | delivery-링크고치기 |
| TC-40 | NFR-REC-040 | 상태 확인·실패 알림 | `/api/health`가 DB·S3 확인, 알림 전송 실패가 응답에 영향 없음 | outer/10-운영상태확인과실패알림 |
| TC-41 | NFR-REC-010 | 사진 올리기 5초·확정 3초 | NFR-01·03 실측(12-13 배포 뒤). 동시 20명 유지 | outer/03-입주촬영 |
| TC-42 | NFR-DLV-020 | 화면·메시지 문구 점검 | 법적 증거력 보장·불안 키우는 문구 0건 | delivery-공유링크만들기 |
| TC-43 | 공통(NFR-REC-020·030) | 오류 검사 순서와 다른 사람 기록 접근 | 401→400→404→403→409→422, 남의 기록 403 | 모든 inner |
| TC-44 | 공통(NFR-REC-080) | 서비스 칸막이 | DLV가 REC 안쪽 import 시 실패, `dlv_app`의 `rec` SELECT 거절 | 부록 A-4 |
| TC-45 | 공통(NFR-REC-050) | 로그 점검 | 토큰·링크 값·주소·카카오 응답 원문 0건, 운영에서 시험 우회 켜짐 거절 | HLA 11.2.2 |
| TC-46 | 통합 | 한 바퀴 | 입주 → 확정 → 링크 → 열람·응답 → 추가 → 퇴거 → 비교 끝까지 성공 | outer/01 ~ 09 |
| TC-47 | 프론트(NFR-06) | 임대인 웹·앱 접근성 | 글자 200%, 누르는 칸 44px, 대비 4.5:1 | 5장 |
| TC-48 | S 등급 | 지우고 다시 찍기(REC-110), 퇴거 예정일 변경(REC-170) | 확정 전만 허용, 알림 날짜 재계산 | record-상세기록저장과사진지우기 |
| TC-49 | S 등급 | 다른 의견 글·사진(DLV-070), 2번째 전달(DLV-080) | 300자·사진 저장, 추가 기록 2번째 메시지 | delivery-응답남기기 |

### 9-2. Must Have 커버리지 대조 (UFR 27개)

| UFR | TC | UFR | TC | UFR | TC |
|-----|----|-----|----|-----|----|
| REC-010 | 01, 02 | REC-150 | 22, 23 | DLV-020 | 30 |
| REC-020 | 03 | REC-160 | 24 | DLV-030 | 31 |
| REC-030 | 04 | REC-190 | 25 | DLV-040 | 32 |
| REC-040 | 05 | REC-200 | 26 | DLV-050 | 33, 34, 35 |
| REC-060 | 06 | REC-210 | 27 | DLV-060 | 36 |
| REC-070 | 07 ~ 11 | REC-220 | 28 | DLV-090 | 37 |
| REC-080 | 12 | DLV-010 | 29 | DLV-100 | 38 |
| REC-090 | 13 | REC-100 | 14 | DLV-110 | 39 |
| REC-120 | 15 | REC-130 | 16 | REC-140 | 17 ~ 21 |

- 위 표는 UFR 27개(REC 18 + DLV 9)를 한 번씩 포함함. M 등급 비기능 스토리(NFR) 대조: NFR-REC-010→TC-41,  
  NFR-REC-020→TC-17·20·21, NFR-REC-030→TC-08·09·10, NFR-REC-040→TC-40, NFR-REC-050→TC-02·45, NFR-REC-090→TC-25b,  
  NFR-DLV-010→TC-31·34·39, NFR-DLV-020→TC-42, NFR-DLV-030→TC-32·38  
- NFR-REC-020·030에 해당하는 경쟁·잠금 시험(TC-08·21)은 PostgreSQL 실제 컨테이너(스레드 N개 동시 호출)에서 12-12에 자동화함  
---

## 10. 환경 구성 정보 (Step 2 가이드용)

### 10-1. 공통 모듈 구성

| 컴포넌트 | 위치 (서비스별) | 설명 |
|----------|----------------|------|
| 공통 응답·오류 모델 | `{service-name}/app/application/models.py` | ErrorCode 27개, ErrorResponse, PhotoReadUrl 등(pydantic) |
| 계층 오류 | `{service-name}/app/application/models.py` | REC `RecordError`, DLV `DeliveryError`(같은 모양) |
| 예외 처리기 | `{service-name}/app/presentation/api.py` | `register_error_handlers`가 예외를 공통 오류 응답으로 변환 |
| 요청 검사 | `{service-name}/app/presentation/request_guard.py` | 로그인, 같은 요청 키 형식, 파일 종류(공통 검사 계층의 표현 몫) |
| 설정 | `{service-name}/app/infrastructure/settings.py` | `Settings`, `load_settings()`. 환경 변수 읽기는 이 파일에서만 |
| 조립 | `{service-name}/app/bootstrap.py`, `server/compose.py` | 구현체 생성·주입은 여기서만. 루트 조립이 라우터를 `/api`에 붙임 |
| ORM 공통 필드 | 해당 없음 | D-09: ORM 매핑을 쓰지 않음. 테이블마다 시각 열이 다르고 업무 시각은 서비스 시계 값을 넣음(DB `now()` 금지) |

> 공통 모듈(`common/`)은 없음. 공통 규약은 `common-base.puml`을 부록 A-2에 옮긴 것이며,  
> 각 서비스가 자기 `application/models.py`에 **같은 정의를 직접 둠**(서비스 간 import 금지). 주고받는 JSON 칸은 camelCase  
> (pydantic `alias_generator=to_camel`, `populate_by_name=True`, 응답은 `by_alias=True`)

### 10-2. 백킹서비스 요구사항

| 백킹서비스 | 필요 여부 | 판단 근거 | 설정 정보 |
|-----------|----------|----------|----------|
| PostgreSQL | O | REC 7테이블, DLV 6테이블 | 스키마 `rec`·`dlv`, 포트 5432(로컬 `postgres:18`) |
| Redis | X | 캐시 설계서가 MVP 캐시 없음으로 확정 | 해당 없음 |
| MQ (RabbitMQ/Kafka) | X | 서비스 간 비동기 통신 없음, 긴 작업 없음 | 해당 없음 |
| Prism Mock | O | 프론트 병렬 개발용(D-15). 로컬 실행이라 SwaggerHub 계정 불필요 | `api/*-service-api.yaml` 2개 |
| 객체 저장소(S3) | O (표 밖 추가) | 사진 저장·읽기 주소 서명 | 버킷 1개, `ap-northeast-2`. 로컬은 S3 호환 컨테이너(C-10) |

- Prism 구성: yaml마다 1개씩 2개 실행(포트 4010·4011 `[임의값]`). 개발 프록시가 경로 규칙으로 두 Mock에 나눠 보냄(DLV 경로 목록은 부록 B-1).  
  Prism의 서버 경로 접두(`/api`) 처리는 착수 때 확인 `[확인 필요]`. yaml의 SwaggerHub Mock 주소는 쓰지 않음  
- 외부 시퀀스의 비동기 통신 분석 결과: 비동기는 REC → Slack 알림 1곳뿐(응답 무관, 재전송 없음)이라 MQ가 필요 없음

### 10-3. 보안 구성

| 항목 | 설정 | 근거 |
|------|------|------|
| 인증 방식 | 카카오 로그인 확인 뒤 서비스 자체 JWT 발급. 서버 세션 저장소 없음 | HLA 11.2.1 |
| 토큰 서명 | HS256 키 1개(`TOKEN_SIGNING_KEY`)를 두 서비스가 공유. 배포를 나누면 RS256 | HLA 11.2.1 |
| 토큰 전달 | 앱: `Authorization: Bearer`. 임대인 웹: `bj_session` 쿠키(HttpOnly, Secure, SameSite=Lax, Path=/api) | yaml 인증 절 |
| 보안 구성 요소 | `AuthTokenPort`(REC), `AccessTokenVerifierPort`(DLV), `request_guard.py`의 JWT 검증, CORS 미들웨어 | 클래스 설계서 |
| 권한 모델 | 역할이 아닌 데이터 기반 판단(기록 주인인가, 링크에 묶인 계정인가). 계정 종류는 저장하지 않음 | `record-service.md` 3.1 |
| CORS | `CORS_ALLOWED_ORIGINS`로만 주입. 앱 `https://localhost`. 허용 헤더 `Authorization`·`Idempotency-Key` | HLA 6.1.2 |
| 로그 규칙 | 토큰·링크 값·주소·카카오 응답 원문을 로그에 남기지 않음. `/links/{linkToken}` 경로는 값 자리를 가려서 기록 | HLA 8.4.1, 11.2.2 |
| 시험용 우회 | 시험용 로그인 우회·시계 바꿔 끼우기(`FIXED_NOW`)는 운영 설정에서 시작할 때 검사해 켜져 있으면 요청 거절 | HLA 11.1.2 |

보호 대상 API(yaml 전역 `security: bearerAuth 또는 cookieAuth`, 창구별 `security: []`는 인증 제외):

| 구분 | 서비스 | operationId | 개수 |
|------|--------|-------------|:---:|
| 인증 제외 | REC | loginTenantWithKakao, handleLandlordKakaoCallback, checkHealth | 3 |
| 인증 제외(내부 계약) | REC | readConfirmedRecord, readRecordOwner (함수 호출 전용, D-10) | 2 |
| 인증 제외 | DLV | openShareLink, startLandlordLogin, recordLoginEvent (링크 값으로 접근, 열람으로 치지 않음) | 3 |
| 로그인 필요 | REC | 위 5개를 뺀 나머지 | 13 |
| 로그인 필요 | DLV | 나머지 | 9 |

- 합계 검산: REC 3 + 2 + 13 = 18, DLV 3 + 9 = 12. 로그인 필요 22개, 인증 제외 8개  
- 요청마다 서버가 다시 검사: 로그인(401), 기록 주인(403), 링크에 묶인 계정(403), 잠금·확정 전·응답 뒤(409)  
- 임대인 웹: `viewSharedRecord`는 로그인 계정을 링크에 묶거나 묶인 계정과 비교, `uploadObjectionPhoto`·`submitLandlordResponse`는 묶인 계정만 가능

### 10-4. AI 서비스 구조 (해당 시)

| 항목 | 값 | 근거 |
|------|------|------|
| 주요 클래스 | 해당 없음 (AI SKIP) | `ai-service-design.md` 0장, 4장 2단계 검증 |
| 의존성 방향 | 해당 없음 | - |
| LLM 제공자 | 해당 없음 | MVP AI 기능 0건 |
| 포트 | 해당 없음 | HLA 9.1.1 |

### 10-5. 기술스택 정보

| 영역 | 항목 | 값 | 근거 |
|------|------|------|------|
| 백엔드 | Python 버전 | 3.15 (막히면 3.14). 가이드 예시 3.11+ 대신 설계값 사용 | HLA 6.1.1, ADR-012 |
| 백엔드 | 프레임워크 | FastAPI (착수 시점 최신 안정판, 두 서비스 같은 판) | HLA 6.1.1 |
| 백엔드 | 실행 모델 | 창구 함수는 동기 `def`, uvicorn 워커 1개 고정(`--proxy-headers`) | HLA 6.1.1, 12.1.2 |
| 백엔드 | DB 접근 | SQLAlchemy 2.1(동기, Core `text()`) + psycopg 3 + Alembic. ORM 매핑 없음(D-09) | HLA 6.1.1 |
| 백엔드 | 연결 풀 | 엔진 2개 각 pool_size 5 + max_overflow 5, `pool_pre_ping` 켬 | HLA 12.1.2 |
| 백엔드 | 의존성 관리 | `pyproject.toml` + 잠금 파일. uv (D-13) | HLA 6.1.1 |
| 백엔드 | 이미지 처리 | Pillow(`draft()`+`thumbnail()` 작은 사본, EXIF GPS 검사) | HLA 6.1.1 |
| 백엔드 | 외부 클라이언트 | boto3(S3), HTTP 클라이언트(카카오·Slack), JWT 라이브러리. 모두 포트 뒤 어댑터에만 둠 | HLA 6.1.1 |
| 백엔드 | 시험 | pytest(서비스별 따로), 포트 가짜, DB 시험은 `postgres:18` 컨테이너 | HLA 6.3 |
| 프론트엔드 | Node.js | 22.x LTS (이 맥 v22.23.5 확인. 가이드 예시 20.x는 쓰지 않음) | `[임의값]` HLA에 판 기재 없음 |
| 프론트엔드 | 프레임워크 | React 19.3.1 | `AGENTS.md` PLATFORM=REACT, D-01 |
| 프론트엔드 | 빌드·언어 | Vite 8.4.2 + `@vitejs/plugin-react` 6.3.1, TypeScript 7.0.2 | `npm view` 조회 2026-12-11 |
| 프론트엔드 | 라우팅·상태 | `react-router` 8.5.4, `@tanstack/react-query` 5.108.7, `zustand` 5.1.0 | D-16 |
| 프론트엔드 | API 타입 | `openapi-typescript` 7.13.0 (두 yaml에서 생성) | D-16 |
| 프론트엔드 | 모바일 셸 | Capacitor `core`·`cli`·`android` 9.1.1 | HLA 6.1.2 |
| 프론트엔드 | Capacitor 플러그인 | `app` `browser` `share` `preferences` 9.0.2 | D-17·18 |
| 프론트엔드 | Capacitor 플러그인 | `local-notifications` `filesystem` 9.0.0 | D-18 |
| 프론트엔드 | Capacitor 카메라 | `camera` 9.0.1 | D-02 |
| 프론트엔드 | 시험 | `vitest` 5.1.2, `@testing-library/react` 16.3.3, `@playwright/test` 1.66.0 | D-20 |
| 프론트엔드 | 접근성 시험 | `@axe-core/playwright` 4.14.1 | D-20 |
| 프론트엔드 | API Mock | `@stoplight/prism-cli` 5.16.0 | D-15 |
| 프론트엔드 | 개발 포트 | 임차인 3000 (`FRONTEND_PORT`), 임대인 3001 `[임의값]` | `AGENTS.md` |
| 프론트엔드 | 안드로이드 빌드 | CI(ubuntu 러너)에서 APK. 이 맥에는 JDK 없음 | HLA 10장 |
| AI | Python | 해당 없음 | AI SKIP |
| AI | 프레임워크 | 해당 없음 | AI SKIP |

- 프론트 판은 2026-12-11에 `npm view`로 직접 조회해 초안 값과 일치함을 확인함(React·Vite·TypeScript·Capacitor·플러그인·Prism 등 전부).  
  서로 간 호환(예: `react-router` 8.x, TypeScript 7.x, Vite 8.x)은 설치 때 확인 `[확인 필요]`. 설치 뒤 `package-lock.json`으로 고정  
- 백엔드 판은 설계서에 번호가 없음. 이 맥의 Python 3.15.2에서 임시 가상환경에 설치가 성공함(fastapi 0.167.0, SQLAlchemy 2.1.10, psycopg 3.3.10  
  binary, Pillow 13.0.0, PyJWT 2.15.1, boto3 1.44.23, alembic 1.20.1, uvicorn 0.56.0, pytest 9.2.0).  
  import 성공까지만 확인했고 실제 동작은 미검증임.  
  착수 때 잠금 파일에 고정

### 10-6. 외부 연동·환경 변수

크리덴셜 상태는 `AGENTS.md > ### develop > 외부 연동` 값을 옮김(실제 값은 기록하지 않음). **1) 외부 연동**

| 환경변수 | 용도 | 사용 서비스 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|-------------|--------------|---------------|
| `KAKAO_CLIENT_ID` | 카카오 REST API 키(client_id) | REC, DLV | EXT-01 | 미설정 |
| `KAKAO_CLIENT_SECRET`(비밀) | 카카오 Client Secret, 인가 코드 교환용 | REC | EXT-01 | 미설정 |
| `KAKAO_WEB_REDIRECT_URI` | 임대인 웹 로그인 돌아올 주소(web-callback) | REC, DLV | EXT-01 | 미설정 |
| `KAKAO_APP_REDIRECT_URI` | 임차인 앱 로그인 돌아올 주소. 요청 `redirectUri`와 같을 때만 교환 | REC | EXT-01 | 미설정 |
| `KAKAO_TIMEOUT_SECONDS` | 카카오 호출 시간 제한(C-01 5.0 `[임의값]`) | REC | EXT-01 | 미설정(값은 로컬 구성) |
| `PHOTO_BUCKET` | 사진 버킷 이름(`rec/`·`dlv/` 접두사) | REC, DLV | EXT-02 | 미설정 |
| `AWS_REGION` | S3 리전 `ap-northeast-2` | REC, DLV | EXT-02 | 미설정 |
| `READ_URL_TTL_SECONDS` | 사진 읽기 주소 기한(600) | REC, DLV | EXT-02 | 미설정 |
| `AWS_PROFILE` | 로컬 전용 개인 AWS 프로필(운영은 작업 역할이라 키 없음) | REC, DLV | EXT-02 | 미설정 |
| `AWS_ENDPOINT_URL_S3` | 로컬 S3 호환 컨테이너를 쓸 때만 주소를 바꿈 | REC, DLV | EXT-02 | 미설정 |
| `MESSENGER_WEBHOOK_URL`(비밀) | 팀 메신저 받는 웹훅 주소. 실패 알림 전송 | REC | EXT-03 | 미설정 |

- EXT-04(Route 53 상태 확인 + CloudWatch + SNS)는 서버가 읽는 환경변수가 없는 인프라 설정이라 개발 범위 밖(해당 없음)  
- DEP-01 ~ 04(배포·빌드 크리덴셜), CloudFront → ALB 비밀 헤더 값은 배포 단계 범위라 이 표에 넣지 않음  
- 로컬 S3 호환 컨테이너를 쓸 때만 로컬 전용 더미 접근 값(`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` 이름)을 컨테이너 설정에 둠.  
  진짜 자격 증명이 아니며 운영에는 설정하지 않음(작업 역할 사용)

**2) 백킹서비스·서버 비밀값 (외부 연동 아님)**

| 환경변수 | 용도 | 사용 서비스 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|-------------|--------------|---------------|
| `REC_DB_DSN`(비밀) | `rec_app` 계정 PostgreSQL 접속 정보 (D-05) | REC | - | 로컬 구성 |
| `DLV_DB_DSN`(비밀) | `dlv_app` 계정 PostgreSQL 접속 정보 (D-05) | DLV | - | 로컬 구성 |
| `TOKEN_SIGNING_KEY`(비밀) | 서비스 로그인 정보(JWT) 서명·검증 키. 두 서비스가 같은 값 | REC, DLV | - | 로컬 구성 |
| `DB_ADMIN_DSN`(비밀, 이름 `[임의값]`) | 스키마·역할 생성용 관리자 접속 | 마이그레이션 작업 | - | 로컬 구성 |
| `REC_APP_PASSWORD`, `DLV_APP_PASSWORD`(비밀, 이름 `[임의값]`) | 마이그레이션이 역할 비밀번호를 설정할 때 주입 | 마이그레이션 작업 | - | 로컬 구성 |

**3) 서비스 `Settings` 필드에서 도출한 변수 (`external-integrations.md` 3.1에 없는 것 포함)**

| 환경변수 | 용도 | 사용 서비스 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|-------------|--------------|---------------|
| `TOKEN_TTL_SECONDS` | 로그인 정보 유효 시간(yaml 예시 2592000 = 30일 `[가정]`) | REC | - | 로컬 구성 |
| `LATE_UPLOAD_THRESHOLD_MINUTES` | "늦게 올라감" 표시 기준(10분 `[가정]`) | REC | - | 로컬 구성 |
| `IDEMPOTENCY_RETENTION_HOURS` | 같은 요청 키 결과 보관 시간(24 이상) | REC, DLV | - | 로컬 구성 |
| `LINK_BASE_URL` | 공유 링크 앞부분 주소(메시지 초안용, 도메인 미정 U-06) | DLV | - | 로컬 구성 |
| `FIXED_NOW` | 시험용 고정 시계. 운영에서 켜져 있으면 시작 때 검사해 요청 거절 | REC, DLV | - | 로컬 구성(시험 전용) |
| `CORS_ALLOWED_ORIGINS` | 허용 출처 목록(개발 가이드 필수). 앱 `https://localhost` | REC, DLV(조립 앱 1개) | - | 로컬 구성 |
| `LOG_LEVEL` | 로그 수준(기본 INFO). 백엔드 골격 단계에서 추가 | REC, DLV | - | 로컬 구성 |
| `APP_ENV` | 실행 환경 구분(`local` 기본). `production`에서 `FIXED_NOW`가 켜져 있으면 시작을 거절 | REC | - | 로컬 구성 |
| `PHOTO_KEY_PREFIX` | 사진 저장 키 접두사(`rec/`, 서비스별 구분) | REC | - | 로컬 구성 |
| `THUMBNAIL_MAX_EDGE` | 화면용 작은 사본의 긴 변 픽셀(480 `[임의값]`) | REC | - | 로컬 구성 |
| `S3_CONNECT_TIMEOUT_SECONDS`, `S3_READ_TIMEOUT_SECONDS` | S3 호출 연결·읽기 시간 제한(3.0, 10.0, C-11) | REC, DLV | - | 로컬 구성 |
| `MESSENGER_TIMEOUT_SECONDS` | 실패 알림 웹훅 호출 시간 제한(3.0, C-11) | REC | - | 로컬 구성 |
| `KAKAO_TOKEN_URL`, `KAKAO_USER_URL` | 카카오 토큰 교환·사용자 확인 주소(기본값은 카카오 공개 주소) | REC | EXT-01 | 로컬 구성 |
| `LANDLORD_POLICY_VERSION` | 임대인 웹 로그인으로 만든 회원의 고지 판 번호(`landlord-web-v1` `[임의값]`) | REC | - | 로컬 구성 |
| `KAKAO_AUTHORIZE_URL` | 카카오 인가 주소(기본 `https://kauth.kakao.com/oauth/authorize`). 주소만 조립하고 호출하지 않음 | DLV | EXT-01 | 로컬 구성 |
| `S3_CONNECT_TIMEOUT_SECONDS` | S3 연결 시간 제한(기본 3.0, C-11) | DLV | EXT-02 | 로컬 구성 |
| `S3_READ_TIMEOUT_SECONDS` | S3 읽기 시간 제한(기본 10.0, C-11) | DLV | EXT-02 | 로컬 구성 |
| `SERVER_PORT` | 서버 포트(기본 8000). `run_api.py`가 직접 읽음. 두 서비스 단독 실행용 | REC, DLV | - | 로컬 구성 |

**4) 프론트엔드 변수 (값은 기록하지 않음, `.env.example`에 이름만)**

| 환경변수 | 용도 | 사용 대상 | 외부 연동 ID | 크리덴셜 상태 |
|----------|------|----------|--------------|---------------|
| `VITE_TARGET` | 빌드 진입점(`tenant` 또는 `landlord`) | 프론트 | - | 로컬 구성 |
| `VITE_API_BASE_URL` | API 주소(Mock·로컬 서버·운영 전환용) | 프론트 | - | 로컬 구성 |
| `VITE_KAKAO_CLIENT_ID` | 앱이 카카오 인가 주소를 조립할 때 쓰는 공개 앱 키 | 임차인 앱 | EXT-01 | 미설정 |
| `VITE_KAKAO_APP_REDIRECT_URI` | 앱 로그인 돌아올 주소(서버 `KAKAO_APP_REDIRECT_URI`와 같은 값) | 임차인 앱 | EXT-01 | 미설정 |

- `.env.example`에는 변수 이름과 비밀이 아닌 기본값만 둠. 비밀값은 설계서·코드·로그·이 문서에 적지 않음

---

## 부록 A. 백엔드 구현 계약 요약 (설계 puml을 읽지 않아도 되도록 옮긴 것)

원본: `class/package-structure.md`, `class/common-base.puml`, `class/record-service.puml`, `class/delivery-service.puml`,  
`database/*-schema.md`.  
이 부록과 yaml이 어긋나면 yaml이 이김.

### A-1. 저장소·패키지 구조

```
record/                           (저장소 루트)
├─ run_server.py                  서버 1개 실행 진입점. server.compose만 호출
├─ server/compose.py              루트 조립 지점(두 서비스를 한 프로세스에 묶는 유일한 파일)
├─ record-service/app/            domain / application / infrastructure / presentation / bootstrap.py
├─ record-service/tests/
├─ delivery-service/app/          같은 4계층 + bootstrap.py
└─ delivery-service/tests/
```

- 의존 방향: presentation → application → domain, infrastructure → application(포트 구현). domain은 표준 라이브러리만 import  
- record-service 파일  
  - domain: `models` `auth_rules` `house_rules` `capture_rules` `progress_rules` `confirm_rules` `compare_rules`  
  - application: `models` `ports` `services` `auth_service` `house_service` `capture_service` `progress_service`  
    `confirm_service` `addition_service` `archive_service` `compare_service` `record_query_service` `health_service`  
  - infrastructure: `settings` `kakao_identity_gateway` `sql_member_repository` `sql_record_repository`  
    `object_photo_storage` `clocks` `jwt_auth_token` `messenger_alert_gateway`  
  - presentation: `api` `request_guard` `auth_router` `house_router` `capture_router` `progress_router`  
    `confirm_router` `archive_router` `health_router` `record_read_adapter`  
- delivery-service 파일  
  - domain: `models` `link_rules` `message_rules` `landing_rules` `view_rules` `stage_rules` `response_rules`  
  - application: `models` `ports` `services` `member_auth_service` `link_service` `viewer_service` `status_service`  
    `response_service`  
  - infrastructure: `settings` `in_process_record_reader` `sql_delivery_repository` `object_photo_storage` `clocks`  
    `jwt_access_token_verifier` `kakao_login_url_builder`  
  - presentation: `api` `request_guard` `share_link_router` `landlord_status_router` `landlord_access_router`  
    `landlord_response_router`  
- 시험 파일(서비스별 `tests/`): `fakes.py`(포트 가짜·고정 시계), `test_domain_rules.py`, 서비스별 `test_*_service.py`,  
  `test_presentation.py`, REC `test_record_read_adapter.py`

### A-2. 공통 규약 (두 서비스 `application/models.py`에 같은 정의로 복제)

- ErrorCode 27개와 HTTP 상태

| 상태 | 코드 |
|:---:|------|
| 400 | VALIDATION_FAILED, IDEMPOTENCY_KEY_REQUIRED, CONSENT_REQUIRED, UNDER_AGE_14 |
| 401 | UNAUTHENTICATED, KAKAO_AUTH_FAILED |
| 403 | FORBIDDEN_NOT_OWNER, LINK_BOUND_TO_OTHER_ACCOUNT, NOT_BOUND_ACCOUNT, OWNER_PREVIEW_ONLY |
| 404 | RESOURCE_NOT_FOUND, LINK_UNAVAILABLE (RECORD_NOT_CONFIRMED는 내부 계약에서만 404) |
| 409 | RECORD_LOCKED, SPACE_PHOTO_LIMIT_EXCEEDED, RECORD_NOT_CONFIRMED, MOVE_OUT_NOT_CONFIRMED |
| 409 | LANDLORD_ALREADY_RESPONDED |
| 415 | UNSUPPORTED_FILE_TYPE |
| 422 | IDEMPOTENCY_KEY_REUSED, PHOTO_HAS_LOCATION, SPACE_STATUS_NOT_ALLOWED, CONFIRM_REQUIREMENTS_UNMET |
| 422 | ADDITION_PERIOD_ENDED |
| 500 | INTERNAL_ERROR |
| 503 | IDP_UNAVAILABLE, PHOTO_STORE_FAILED, DEPENDENCY_UNAVAILABLE |

- ErrorResponse: `code`, `message`, `fieldErrors`, `details`, `traceId`  
- 열거 값: SpaceCode 9개(필수 ENTRANCE·ROOM·KITCHEN·BATHROOM, 선택 WINDOW·OTHER_ROOM·BALCONY·CLOSET·APPLIANCE),  
  SpaceStatus(DEFECT·NO_DEFECT·NOT_APPLICABLE), ShotType(WIDE·CLOSE), RecordPhase(MOVE_IN·ADDITION·MOVE_OUT),  
  HashMatch(MATCH·MISMATCH), DefectLabel 6개, NextScreen(HOUSE_INFO·PROGRESS_BOARD·RECORD_LIST), ReadScope(SUMMARY·FULL)  
- DLV 전용 열거 값: DraftKind(FIRST·SECOND), DeliveryChannel(KAKAOTALK·SMS·OTHER), AccessStep 7종, LoginEventKind 3종,  
  ResponseKind(ACKNOWLEDGED·OBJECTION), LandlordStage 6종(NOT_SENT·SENT_NOT_VIEWED·VIEWED_AWAITING·  
  VIEWED_NO_RESPONSE·ACKNOWLEDGED·OBJECTED)  
- 멱등 키: `Idempotency-Key` 헤더(UUID v4). 범위 (회원 번호, operationId, 키). 같은 키 + 같은 본문이면 첫 결과를 `replayed: true`로 반환,  
  같은 키 + 다른 본문이면 422 `IDEMPOTENCY_KEY_REUSED`. 보관은 24시간 이상. 사진 올리기는 헤더 대신 앱이 붙인 `photoNo`(UUID)가 같은 역할  
- 오류 검사 순서(모든 창구 공통): **401 → 400 → 404 → 403 → 409 → 422**  
- 계정 번호는 요청 본문에 싣지 않고 로그인 정보에서 꺼냄. 시각은 서비스 시계(한국 시간, ClockPort) 값만 씀

### A-3. 포트(인터페이스)와 메서드

**record-service** (`application/ports.py`)

| 포트 | 메서드 |
|------|--------|
| IdentityProviderPort | `exchange_app_code(authorization_code, redirect_uri)`, `exchange_web_code(code)` → 계정 구분 번호 |
| MemberRepositoryPort | `find_by_kakao_account`, `create` |
| RecordRepositoryPort(기록) | `create_record`, `find_record`, `find_records_by_owner`, `update_move_out` |
| RecordRepositoryPort(공간) | `find_space_entries`, `save_space_status` |
| RecordRepositoryPort(사진) | `find_photo`, `find_photos`, `count_counted_photos`, `save_photo`, `save_photo_detail`, |
| RecordRepositoryPort(사진) | `mark_photo_deleted` |
| RecordRepositoryPort(확정) | `find_idempotent_result`, `find_confirmation`, **`confirm_atomically`**, |
| RecordRepositoryPort(확정) | **`register_addition_atomically`**, `ping` |
| PhotoStoragePort | `save_photo(record_id, photo_no, content, content_type)` → 원본·작은 사본 키, `find_missing`,  |
| PhotoStoragePort | `issue_read_url(key, ttl)`, `ping` |
| ClockPort | `now()` (구현 `KstClock`, 시험용 `FixedClock`) |
| AuthTokenPort | `issue(member_id)`, `verify(token)` (구현 `JwtAuthToken`) |
| AlertPort | `notify_failure(kind, trace_id, summary)` (구현 `MessengerAlertGateway`) |

**delivery-service** (`application/ports.py`)

| 포트 | 메서드 |
|------|--------|
| RecordReaderPort | `read_confirmed(record_id, scope)`, `read_owner(record_id)` (구현 `InProcessRecordReader`, 읽기만) |
| DeliveryRepositoryPort(링크) | `find_active_link_by_record`, `find_link_by_token`, `save_link_if_absent`, |
| DeliveryRepositoryPort(링크) | **`reissue_link_atomically`** |
| DeliveryRepositoryPort(열람) | `unbind_viewer_if_no_response`, `bind_viewer_if_unbound`, `upsert_view`,  |
| DeliveryRepositoryPort(열람) | `append_access_step` |
| DeliveryRepositoryPort(보냄·응답) | `find_idempotent_result`, **`append_delivery`**, **`append_response`**, |
| DeliveryRepositoryPort(보냄·응답) | `has_responses`, `find_deliveries` |
| DeliveryRepositoryPort(조회) | `find_view_summary`, `find_responses`, `find_other_account_attempts` |
| PhotoStoragePort | `save_objection_photo(link_id, content, content_type)`, `issue_read_url(key, ttl)` |
| ClockPort | `now()` |
| AccessTokenVerifierPort | `verify(token)` → 회원 번호 (구현 `JwtAccessTokenVerifier`) |
| LoginUrlPort | `build_authorize_url(state)` (구현 `KakaoLoginUrlBuilder`, 주소만 만들고 호출 없음) |

- **한 트랜잭션 규칙**: 확정·추가 기록·새 링크·보냄·응답은 "업무 저장 + 같은 요청 키 결과"를 저장 포트 메서드 1개 안에서 함께 저장함  
  (굵은 글씨 5개 메서드). 같은 요청 키 전용 포트는 따로 두지 않음

### A-4. 서비스 클래스와 창구(라우터)

| 서비스 | 서비스 클래스: 메서드 | 창구 클래스(operationId 순서) |
|--------|---------------------|---------------------------|
| REC | AuthService: login_tenant, handle_landlord_callback, authenticate | AuthRouter(2) |
| REC | HouseService: create_record, change_move_out_date | HouseRouter(2) |
| REC | CaptureService: set_space_status, upload_photo, save_defect_detail, delete_draft_photo | CaptureRouter(4) |
| REC | ProgressService: get_progress_board, get_final_check | ProgressRouter(2) |
| REC | ConfirmService: confirm_record / AdditionService: register_addition | ConfirmRouter(2) |
| REC | ArchiveService: get_my_records, issue_original_read_url / CompareService: get_comparison | ArchiveRouter(3) |
| REC | RecordQueryService: read_confirmed_record, read_record_owner | RecordReadPortAdapter(2) |
| REC | HealthService: check | HealthRouter(1) |
| DLV | MemberAuthService: authenticate | (요청 검사용) |
| DLV | LinkService: get_or_create_share_link, record_delivery, reissue_share_link | ShareLinkRouter(4) |
| DLV | LinkService: unbind_link_viewer | ShareLinkRouter(위 4개 중 마지막) |
| DLV | ViewerService: open_share_link, start_landlord_login, | LandlordAccessRouter(4) |
| DLV | ViewerService: record_login_event, view_shared_record | LandlordAccessRouter(위와 같음) |
| DLV | ViewerService: get_owner_preview | LandlordStatusRouter(미리보기) |
| DLV | StatusService: get_landlord_status | LandlordStatusRouter(2): 상태는 StatusService, 미리보기는 ViewerService |
| DLV | ResponseService: upload_objection_photo, submit_landlord_response | LandlordResponseRouter(2) |

- DLV `getOrCreateShareLink`·`getOwnerPreview`는 순서를 지킴: `read_owner` → 403(주인 아님, 기록 유무도 알리지 않음) → 확정 여부 409 →  
  `read_confirmed` (이 두 창구는 yaml에 404가 없어 "기록 없음"도 403으로 돌려줌)  
- 서비스 클래스는 포트·`ServicePolicy`를 생성자로 받음. REC `ServicePolicy`: read_url_ttl_seconds, late_upload_threshold_minutes,  
  idempotency_retention_hours. DLV: read_url_ttl_seconds, link_base_url, idempotency_retention_hours

### A-5. 도메인 규칙 상수

| 규칙 | 값 | 비고 |
|------|----|------|
| 필수 공간 | 4곳(현관·방·주방·욕실) | "주방 없음"은 주방에만. 해당 없음은 선택 공간과 주방만 가능 |
| 공간당 사진 | 최대 5장(지문값 불일치·지운 사진은 빼고 셈) | 상한은 기록 행 잠금 아래서 판정(ADR-014) |
| 상세 글 | 100자 | 이름표 1개 선택 |
| 사진 | 긴 변 2,560px, 2MB 안팎 JPEG, 위치값(EXIF GPS) 없음, 지문값 SHA-256 16진수 64자 | 서버가 받은 파일로 다시 계산해 대조 |
| 덧붙이기 | 입주 확정 후 7일. 마감은 8일째 0시(KST) | 시계 포트로 계산. 핵심 지표를 다시 세지 않음 |
| 응답 없음 | 첫 열람 5일 뒤 표시(6일째 0시 경계) | 저장하지 않고 볼 때 계산 |
| 메시지 초안 | 흠 최대 10건 + "외 n건", 고정 문구, 집 주소·동·호수 포함 | 임차인 이름·사진은 넣지 않음 |
| 링크 값 | 추측 불가 임의 문자 32자 이상, 기록당 활성 링크 1개 | 로그인 전 화면에 동·호수·집 사진 노출 0건 |
| 응답 | 종류 2개(확인·이의), 의견 글 300자, 대상 ALL·ITEM, 줄 쌓기만 | 응답 뒤에는 새 링크 만들기·계정 풀기 거절 |
| 퇴거 알림 날짜 | 달력 기준 한 달 전(없는 날이면 그 달 마지막 날), 14일 전, 당일 | 서버는 날짜만 저장, 앱이 4건(+덧붙이기 마지막 날) 예약 |
| 읽기 주소 기한 | 600초 | 만료 뒤 같은 조회를 다시 부름 |
| 입주 확정 뒤 | 집 정보·입주일 변경 거절, 사진·확정·응답은 쌓기만 | DB 트리거가 2번째 겹 |

### A-6. 데이터(PostgreSQL 18) 요약

- 스키마 `rec`: member, record, space_entry, photo, addition, confirmation, idempotency_result(7개).  
  스키마 `dlv`: share_link, delivery_line, access_step_line, view_summary, response_line, idempotency_result(6개)  
- 접속 계정 `rec_app`(rec만), `dlv_app`(dlv만). 서비스 간 조인 없음. 테이블 주인은 마이그레이션 관리자 계정이며 앱 계정은 주인이 아님  
- 트리거(안전망, 1차 검사는 서비스가 함): REC `tg_record_guard` `tg_space_entry_guard` `tg_photo_guard`  
  `tg_confirmation_append_only` `tg_addition_append_only`, DLV `tg_delivery_line_append_only`  
  `tg_access_step_line_append_only` `tg_response_line_append_only` `tg_share_link_guard`  
  `tg_response_line_append_only` `tg_share_link_guard`  
- 트리거 오류 메시지 머리: `RECORD_LOCKED:`, `APPEND_ONLY:`, `LANDLORD_ALREADY_RESPONDED:` → 저장소가 서비스 오류로 번역  
  (reissue는 None, unbind는 False를 돌려주는 포트 계약)  
- 잠금 순서(ADR-014): 사진 저장·확정·추가 기록 등록은 먼저 `SELECT record_id FROM rec.record WHERE record_id = :id FOR UPDATE`로 기록 행을 잠가  
  차례로 처리하고 파일 저장은 잠금 밖에서 함. DLV는 링크 줄을 `FOR UPDATE`(링크 고치기·풀기), `FOR SHARE`(응답 남기기)로 잠금(채택은 C-09 시험 뒤 확정)  
- 같은 `photoNo` 다시 올리기: 올리기 시도 1회 = 1줄, "일치" 1줄만 유효. `attempt_no` 동시 충돌이 500이 아니어야 함  
- 쓰기 SQL 원문은 `record-service-schema.md` 6장(6.1 ~ 6.5), `delivery-service-schema.md` 6장(6.1 ~ 6.6)에 있음

### A-7. 조립 규칙 (`server/compose.py`)

1. 기록 서비스 `bootstrap.create_services()` → `create_record_read_adapter()`  
2. 어댑터의 `read_confirmed_record`, `read_record_owner`를 호출 함수로 전달확인  
   `bootstrap.create_services(read_confirmed_call=..., read_owner_call=...)`에 넘김  
3. FastAPI 앱 1개에 두 서비스의 `create_router(services)`를 `include_router(prefix="/api")`로 붙이고  
   `register_error_handlers(app)`를 둘 다 부름  
4. 하위 앱 2개를 같은 `/api`에 mount하지 않음(뒤쪽이 404가 됨). `create_app`은 서비스 단독 시험용  
5. 두 서비스 패키지 이름이 모두 `app`이라 이름이 겹침: 서비스 안 import는 상대 경로만 쓰고, `compose.py`가 각 `app` 폴더를 `record_app`, `delivery_app`  
   이름으로 불러옴  
6. 칸막이 점검: `delivery-service/app` 소스에 `record` 안쪽 import가 없어야 함(pytest + AST 검사 1건)

### A-8. Settings 필드

- REC: db_dsn(`REC_DB_DSN`), photo_bucket, kakao_client_id, kakao_client_secret, kakao_web_redirect_uri,  
  kakao_app_redirect_uri, kakao_timeout_seconds, token_signing_key, token_ttl_seconds, read_url_ttl_seconds,  
  late_upload_threshold_minutes, idempotency_retention_hours, messenger_webhook_url, fixed_now  
  kakao_timeout_seconds, token_signing_key, token_ttl_seconds, read_url_ttl_seconds, late_upload_threshold_minutes,  
  idempotency_retention_hours, messenger_webhook_url, fixed_now  
- DLV: db_dsn(`DLV_DB_DSN`), photo_bucket, token_signing_key, kakao_client_id, kakao_web_redirect_uri,  
  read_url_ttl_seconds, link_base_url, idempotency_retention_hours, fixed_now  
  idempotency_retention_hours, fixed_now  
- `load_settings()`는 환경 변수를 읽는 유일한 곳. 시간 제한은 외부 호출 어댑터(카카오·S3·Slack)마다 명시(수치는 C-01·C-11)

---

## 부록 B. 프론트엔드 구현 계약 요약

### B-1. API 호출 규칙

- 앱: `Authorization: Bearer {accessToken}`. 임대인 웹: `bj_session` 쿠키(같은 출처). 모든 경로는 `/api` 아래  
- 쓰기 요청(`confirmRecord`, `registerAddition`, `recordDelivery`, `reissueShareLink`, `unbindLinkViewer`,  
  `submitLandlordResponse` 등)은  
  사용자 동작 1번에 `Idempotency-Key` UUID 1개를 만들고, 재시도에는 같은 값을 다시 씀. `uploadPhoto`는 `photoNo`(UUID)가 같은 역할  
- GET만 자동 재시도, POST는 같은 키로 수동 재시도. 오류는 `ErrorResponse.code`로 분기  
- 개발 프록시에서 DLV로 보내는 경로: `/records/{id}/share-link`(+`/reissue`, `/bound-account`), `/records/{id}/deliveries`,  
  `/records/{id}/landlord-status`, `/records/{id}/landlord-preview`, `/links/{token}/**`. 나머지는 REC

### B-2. 사진 처리 5단계 (순서 고정, HLA 6.1.2)

1. `Camera.getPhoto`(width·height 2560, `saveToGallery: false`, `CameraSource.Camera`) — D-02  
2. 돌려받은 EXIF에서 `DateTimeOriginal`을 먼저 읽고(없으면 생략), 한국 시간 `+09:00`를 붙여 `capturedAt`으로 보냄(선택 칸)  
3. `createImageBitmap` + Canvas `toBlob`(JPEG)로 2MB 안팎까지 품질을 1 ~ 2회 낮춤. Canvas를 거치면 위치값이 빠짐  
4. 같은 Blob으로 SHA-256 계산(`crypto.subtle`) → `clientHash`(16진수 64자)  
5. 같은 Blob을 그대로 FormData에 실어 올림(지문값 계산 뒤 다시 인코딩 금지). 확인 필요: `imageOrientation`으로 두 번 회전되지 않는지(실기기)

- 못 올린 사진: `Directory.Data`에 파일·대기열 보관, 앱이 켜져 있는 동안 자동 재시도, 지문 불일치는 "다시 찍어 주세요". 구현은 컷 라인 뒤쪽(0-3)

### B-3. 로그인 흐름

- 임차인: 로그인 화면에서 동의 3칸 확인 → 카카오 인가 주소 조립(D-19) → 브라우저 → 중간 페이지 → 딥링크(`appUrlOpen` 1회 처리) →  
  `loginTenantWithKakao` → 토큰 보관(Preferences, D-17) → `nextScreen`으로 이동. 만료(`expiresIn`)·401이면 로그인 화면으로  
- 임대인: `/l/{링크 값}` → `openShareLink`(로그인 전 6줄) → 로그인 버튼 → `startLandlordLogin`의 `authorizeUrl`로 이동 → 카카오 → 서버  
  `web-callback` → `/l/{링크 값}?login=ok|fail` 복귀. `fail`이면 `recordLoginEvent`. `ok`이면 `viewSharedRecord`

### B-4. 오류 코드 → 화면 처리 (주요)

| 코드 | 화면 처리 |
|------|----------|
| UNAUTHENTICATED | 로그인 화면으로(초안은 그대로 두고 로그인 뒤 이어 하기) |
| CONSENT_REQUIRED, UNDER_AGE_14, KAKAO_AUTH_FAILED, IDP_UNAVAILABLE | T-01 안내 + 다시 시도 |
| RECORD_LOCKED | "확정된 기록은 바꿀 수 없어요" 안내, 수정 버튼 없음 |
| SPACE_PHOTO_LIMIT_EXCEEDED, UNSUPPORTED_FILE_TYPE, PHOTO_HAS_LOCATION, PHOTO_STORE_FAILED | T-05 안내, 다시 올리기 |
| CONFIRM_REQUIREMENTS_UNMET | N-04: `details.spacesToReupload` 공간으로 안내 |
| ADDITION_PERIOD_ENDED | N-05 |
| LINK_UNAVAILABLE, LINK_BOUND_TO_OTHER_ACCOUNT | L-02 열 수 없음 |
| LANDLORD_ALREADY_RESPONDED, OWNER_PREVIEW_ONLY, NOT_BOUND_ACCOUNT | 해당 동작 막힘 안내 |
| 503·네트워크 끊김·모르는 코드 | N-07 공통 안내 + 다시 시도 |

### B-5. 퇴거 알림

- 로컬 알림을 4건 예약: 한 달 전, 2주 전, 퇴거 당일("짐 뺀 뒤 찍기"), 덧붙이기 마지막 날. 앞의 3건 날짜는 서버가 준 `moveOutAlertDates`,  
  마지막 날은 `getFinalCheck`·`confirmRecord`의 `additionDeadline`  
- 앱을 열 때·로그인 직후마다 예약을 전부 지우고 앞으로 올 것만 다시 예약(날짜마다 고정 번호). 한 달이 안 남았으면 2주 전만 예약.  
  개발용 "며칠 앞당기기" 설정은 운영 빌드에서 끔. 서버는 알림을 보내지 않음. 권한은 처음 쓰는 순간에만 묻고 직전에 한 줄 안내

### B-6. 실서버 연동에서 확인된 차이 (2026-12-11, 상세: `docs/develop/test/integration-issues.md`)

- 5장 상한은 시점(입주·추가·퇴거)과 공간별로 따로 셈(추가는 이전 덧붙이기 포함). `label` 칸 없이 상세를 저장하면 이름표 지움으로 저장됨(`text`도 덮어씀)
- 집 정보 `addressDetail`은 서버가 빈 값을 거절함(BE-INT-01). 화면은 "없음" 입력 안내. 앱을 다시 열면 `GET /me/records`에서 확정 전 기록을 찾아 초안을 잇는다

---

## 사용자 판단 필요 항목

- 에이전트가 정하지 않고 사용자(또는 지정 담당)에게 올리는 항목임. "미결정 시 기본값"은 답이 없으면 그대로 진행하는 값이며,  
  근거 없는 임의값이면 `[임의값]`으로 표시함. 표의 질문은 줄여 썼고 전체 문장은 표 아래 "질문 상세"에 있음

| 번호 | 질문(요약) | 권장안 | 미결정 시 기본값 |
|:---:|-----------|--------|----------------|
| U-01 | G2 점검 미달 시 ADR-011 원안으로 복귀? | 미달이면 복귀 승인 | React 유지, 임대인 웹만 정적 후퇴 |
| U-02 | 시스템 카메라로 "앱 안 카메라" 요건 충족 인정? | 예 | 예 |
| U-03 | 임대인 웹 합치기 규칙(D-04) 확인 | 규칙대로 확정 | 규칙대로 진행 |
| U-04 | Phase 2 코드 3항목을 어떻게? | 범위 유지, 12-14 이후 + 설계 보완 먼저 | 이번 작업 할당 없음 |
| U-05 | GTM을 임대인 웹·앱에서 제외? | 제외 | 제외 |
| U-06 | 서비스 도메인·카카오 앱 등록을 12-11 중 확정? | 도메인 확정 후 콘솔 등록 | Mock 로그인, 실호출 미검증 |
| U-07 | 팀 메신저는 Slack? | Slack | Slack 코드 완성, 로컬은 로그 가짜 |
| U-08 | 흠 이름표에 "물 샘" 추가? | 추가 안 함 | 6개 유지, "기타" + 글 |
| U-09 | API 없는 화면은 안내만 두고 호출 안 만듦? | 예 | 예 |
| U-10 | M이 막히면 계정 풀기·새 링크를 미룰 수 있나? | 미루지 않음, 12-13 18:00 재판단 | 구현 유지 |
| U-11 | 임대인 회원 `privacy_agreed_at` 값은? | 로그인 완료 시각, 문안은 도메인 전문가 확인 | 로그인 완료 시각 `[임의값]` |
| U-12 | 동시 20명 시험의 로그인 방법(팀 결정 9번)은? | 서버 우회 없음, 도구가 시험 토큰 생성 | 우회 없음 |
| U-13 | 이 맥에 JDK·안드로이드 SDK를 설치해 APK 로컬 빌드? | 설치 안 함, CI 사용 | 설치 안 함 |
| U-14 | 임대인 이의 사진에도 위치값 거절·제거 적용? | 이번엔 적용 안 함 | 적용 안 함 |
| U-15 | 설계서 개정(G-01 ~ 03, 08)을 개발 끝난 뒤 일괄? | 끝난 뒤 일괄 | 끝난 뒤 일괄 |
| U-16 | 인앱 카메라 전환(D-02 A안)을 한 바퀴 이후 별도 작업? | 이후, 실기기 확인 뒤 | 하지 않음 |

### 질문 상세

- U-01: 12-12 22:00 점검(G2)에서 복귀 조건(D-01) 중 하나라도 충족하면, ADR-011 원안(프로토타입에 API 호출 붙이기 + Capacitor)으로 돌아갈지 묻는 것임.  
  복귀 승인 전에는 React를 계속함. 기본값은 사용자 결정(React)을 뒤집지 않는 쪽임  
- U-02: D-02대로 `Camera.getPhoto`를 기본으로 두면 촬영 화면 위 안내 글·겹쳐 보기(UFR-REC-200 조각②, S)를 이번에 만들 수 없음.  
  M 항목(사진첩 선택 없음, 권한 직전 안내, 퇴거 때 입주 사진 먼저 보기)은 충족됨  
- U-04: 쓰기 Valet Key·지우기 작업·Rate Limiting은 범위로 선언돼 있으나 설계가 없음. 선택지는 ① 설계 보완 뒤 12-14 이후 개발,  
  ② 범위 선언에서 빼기, ③ 이번 개발 중에 아키가 설계 보완을 추가. 권장은 ①(범위는 유지, 보완 G-04 ~ G-06이 먼저)  
- U-06: 서비스 도메인이 없으면 카카오 콘솔에 돌아올 주소를 등록할 수 없고 `LINK_BASE_URL` 실제 값도 정할 수 없음(DEP-03, 외부 연동 8장)  
- U-11: `privacy_agreed_at`이 NOT NULL이라 임대인 웹 로그인으로 처음 만들어지는 회원도 값이 필요함. 임차인용·임대인용 고지 문안은 따로 둠(NFR-19)  
- U-12: 서명 키(`TOKEN_SIGNING_KEY`)는 시험 환경 값이며, 시험 도구가 가짜 회원의 토큰을 직접 만들어 20명 시험을 함. 운영 거절 규칙(시험 우회 켜짐 → 거절)은 유지  
- U-13: 설치는 사용자 승인이 필요한 작업이라 에이전트가 하지 않음. 설치하지 않으면 실기기 시험(위치값 0건·딥링크·알림)은 CI APK 이후로 미룸

---

## 개발 착수 확정 사항 최종값

- 상태: **확정** = 설계서·사용자 결정에 근거가 있음 / `[임의값]` = 근거 없이 이 문서가 정한 제안값 / **보류** = 외부 확인이 필요함

| 번호 | 항목 | 최종값 | 상태 |
|:---:|------|--------|------|
| C-01 | `KAKAO_TIMEOUT_SECONDS` | 호출 1회당 5.0초 | `[임의값]` |
| C-02 | 앱 로그인 돌아올 주소 모양 | 서비스 도메인 https 중간 페이지 → 앱 딥링크 | **보류**(U-06) |
| C-03 | 동시 요청 경쟁 시험 | `postgres:18` 위 스레드 시험 7종 | 확정 |
| C-04 | 의존성 도구 | uv(미설치 확인, `pip install uv`). 막히면 pip-tools | 확정 |
| C-05 | 마이그레이션 | Alembic `op.execute`로 설계서 SQL 그대로 | 확정 |
| C-06 | 쓰기 문장 검증 | `rec_app`·`dlv_app`으로 REC 6.1 ~ 6.5, DLV 6.1 ~ 6.6 실행 | 확정(미검증 항목) |
| C-07 | 칸막이 import 검사 | pytest + AST 검사 1건 | 확정 |
| C-08 | 내부 계약 2개 | 함수 호출 전용, 라우트 없음 | 확정 |
| C-09 | DLV 링크 줄 잠금 | 풀기·고치기 `FOR UPDATE`, 응답 `FOR SHARE` | **보류**(시험) |
| C-10 | S3 시험 방식 | 단위 가짜, 통합 S3 호환 컨테이너 | 확정(제품 미정) |
| C-11 | 외부 호출 시간 제한 | S3 연결 3초·읽기 10초, Slack 3초 | `[임의값]` |
| C-12 | 시험용 로그인 우회 | 만들지 않음 | 확정 |
| C-13 | 라이브러리 판 | Python 3.15, 착수 때 잠금. 문제 시 3.14 | 확정 |
| C-14 | 로컬 쿠키 출처 | 개발 프록시로 `/api` 같은 출처 | 확정(검증 필요) |
| C-15 | DB 환경변수 이름 | `REC_DB_DSN`, `DLV_DB_DSN` | 확정 |
| C-15b | 마이그레이션 변수 이름 | `DB_ADMIN_DSN`, `REC_APP_PASSWORD`, `DLV_APP_PASSWORD` | `[임의값]` |
| C-16 | 임대인 `privacy_agreed_at` | 임대인 로그인 완료 시각 | `[임의값]` |
| C-17 | 포트 | 서버 8000, 임차인 3000 | 확정 |
| C-17b | 임대인 개발·Prism 포트 | 3001, 4010, 4011 | `[임의값]` |
| C-18 | Node.js | 22.x LTS | `[임의값]` |
| C-19 | 퇴거 로컬 알림 | 4건, 앱 열 때 전부 지우고 재예약 | 확정 |
| C-20 | 촬영 방식 | `Camera.getPhoto` 기본, `CapturePort`로 교체 가능 | 확정(U-02 대기) |
| C-21 | GTM | 임대인 웹·앱 제외 | 확정(U-05 대기) |

### 확정 사항 상세

- C-01: 설계서에 수치 근거가 없는 임의값임. 토큰 교환·사용자 확인에 각각 적용, 초과하면 503 `IDP_UNAVAILABLE`과 다시 시도 안내.  
  실호출 검증은 크리덴셜 설정 뒤  
- C-02: 서버는 요청의 `redirectUri`가 `KAKAO_APP_REDIRECT_URI`와 완전히 같을 때만 교환함. 카카오 콘솔이 허용하는 형식은 미확인 `[확인 필요]`  
- C-03: 대상 7종 = 4장 있는 공간에 3건 동시 올리기→5장, 올리기 대 확정, 같은 `photoNo` 동시 재시도(500 아님),  
  다른 키 동시 확정 1건, 동시 첫 로그인 회원 1명, 동시 첫 열람 링크 묶기 1개, 링크 동시 만들기 1개. 12-12 신뢰 훼손 시험으로 자동화  
- C-06: 스키마 SQL은 설계 단계에서 `postgres:18`로 검증됐으나 6장 쓰기 문장 실행은 미검증임(AGENTS.md design).  
  점검 포인트: REC 6.2 첫 시도 INSERT, 6.3 사진 잠금 순서와 트리거, 6.5 `DELETE` 권한  
- C-09: DLV 6.4·6.6의 `FOR UPDATE`/`FOR SHARE` 채택은 C-06 실행 때 결정함(제안: 채택)  
- C-10: 로컬 S3 호환 컨테이너 사용 여부는 설계서에 "검토 필요"로 남았음. 크리덴셜이 없으므로 실제 S3 호출은 미검증으로 남음  
- C-11: S3·Slack의 시간 제한 값은 설계서에 없음. 어댑터 생성 때 명시하고 `Settings`에 둠  
- C-14: 임대인 웹 쿠키는 Path=/api, SameSite=Lax라 포트가 다르면 따라오지 않음. 프록시로 출처를 하나로 맞춤.  
  `Secure` 쿠키의 `localhost` 저장은 브라우저별로 첫 시험에서 확인  
- C-17: 서버 8000은 HLA 7.2.2(ALB가 작업 8000 포트로 전달), 임차인 3000은 `AGENTS.md`의 FRONTEND_PORT

---

## 설계서 보완 후보 (이번 개발에서 설계서는 고치지 않음)

| 번호 | 대상 | 내용 | 비고 |
|:---:|------|------|------|
| G-01 | `external-integrations.md` 3.1 | `DB_DSN` → `REC_DB_DSN`·`DLV_DB_DSN`, 누락 변수 추가 | D-05 |
| G-02 | HLA 6.1.2·13.1·14.1·14.2·10장 | ADR-011을 "대체됨"으로, React 반영 | D-01, U-15 |
| G-03 | `class/package-structure.md` 6.4 | "ErrorCode 26개" → 27개 | D-08 |
| G-04 | 쓰기 Valet Key | 쓰기 주소 발급·확인 API·클래스·시퀀스 설계 | D-06 |
| G-05 | 지우기 작업·탈퇴 | API·데이터·보관 기간 결정(팀 결정 10번) | D-06 |
| G-06 | Rate Limiting | 위치(코드 대 WAF), 대상 창구, 429 계약 | D-06 |
| G-07 | `docs/design/frontend/` | 프론트 설계서 부재. 이 문서 5장이 임시 대신함 | 5-1 |
| G-08 | `external-integrations.md` 7장 | 화면 주소 `/l/{링크 값}`과 API 경로 구분 표기 | D-07 |
| G-09 | 개발 가이드 10-1 | ORM 공통 필드 예시는 이 프로젝트에 해당 없음 | D-09 |
| G-11 | `docs/design/api/record-service-api.yaml` 공간 상태·사진 올리기 | 사용자 확정(2026-12-14)으로 두 창구에 404 응답을 추가하고 `moveInDate` 설명에 "오늘부터 2년 전까지"를 적음. 설계서 본문 개정은 개발 뒤 일괄 | D-05·D-09 |
| G-10 | `docs/design/api/record-service-api.yaml` 비교 API | `ComparisonPair`에 "입주 때 집주인 응답" 필드가 없어 프로토타입 비교 화면의 해당 줄을 못 만듦. 설계 보완 필요(12-14 이후). 2026-12-11 최소안 구현됨(집주인 상태 조회 결과로 공간별 줄 표시, 계약 변경 없음). 공간별 줄 정식 반영과 비교 응답 필드는 설계 보완 | 사전 점검 P-03 |

---

## 검증 결과

검증 결과는 "확인한 것"과 "확인하지 못한 것"으로 구분해 기록함.

### 확인한 것 (이번 단계에서 실제로 실행·대조함)

- API 개수: record yaml operationId 18개·경로-메서드 18쌍, delivery yaml 12개·12쌍(grep으로 셈)  
  `docs/design/api/`에 yaml은 2개뿐이며 AI yaml 없음  
- ErrorCode 개수: record yaml 27, delivery yaml 27, `common-base.puml` 27을 직접 셈  
  package-structure 6.4의 "26개"는 오기(D-08, G-03)  
- 서비스 간 호출: 외부 시퀀스에서 `dlv -> rec` 호출 6줄, REC → DLV 호출 0줄. 내부 시퀀스에서 REC가 DLV를 부르는 곳 없음(전달확인 언급 3건은 모두 주석)  
- 설계 환경 변수 대조: `record-service.puml`·`delivery-service.puml`의 `Settings` 필드 23개가 10-6 표에 모두 있음(스크립트로 대조)  
- 필수(M) 사용자 스토리 27건이 9-2 표에 모두 있음(스크립트 대조), 시험 케이스 TC 49개 번호 존재 확인  
- 프로토타입 폴더 수정 시각을 `stat`으로 비교해 `prototype-v2-fixed`가 최신임을 확인(5-1)  
- 도구 판: 이 맥 Python 3.15.2, Node v22.23.5, Docker 29.10.1 확인. 임시 가상환경에 백엔드 라이브러리 설치와 import 성공(arm64).  
  프론트 라이브러리 판은 `npm view`로 조회(설치·빌드는 하지 않음). JDK는 없음(`java -version` 실패), `uv`도 미설치  
- 2장 Mermaid 구성도: `check-mermaid.sh`(mermaid-cli 컨테이너)로 문법 통과 확인  
- 문서 형식: 한 줄 120자 이하와 문장 끝 공백 2칸을 스크립트로 검사·정리함(표·제목·코드 블록 제외). 비밀 값은 이름만 적음  
- 초안 폴더 `docs/develop/draft/`는 삭제하지 않음. 설계 폴더 파일은 수정하지 않음(읽기만)

### 확인하지 못한 것 (개발·후속 단계에서 검증)

- 카카오 콘솔이 https 중간 페이지 돌아올 주소를 허용하는지, 카카오·S3·Slack 실호출(크리덴셜 미설정)  
- 실기기 동작: 시스템 카메라 사진의 위치값 제거, EXIF 촬영 시각, 딥링크 복귀, 로컬 알림, `imageOrientation` 이중 회전  
- Prism이 `/api` 서버 경로 접두를 처리하는 방식, `Secure` 쿠키의 `localhost` 저장  
- 6장 쓰기 SQL 실행과 동시 요청 경쟁 시험 7종(C-03, C-06). 스키마 SQL 자체는 설계 단계에서 검증됨  
- 프론트 라이브러리 간 호환(react-router 8, TypeScript 7, Vite 8 등)과 Python 3.15 위 라이브러리의 실제 동작  
- `logical-architecture.md` 전체는 끝까지 대조하지 못했고 서비스 구성은 백엔드 초안·클래스 설계서·시퀀스 대조로 확인함  
- 이 문서의 시간 추정(R1, R7)은 측정하지 않은 `[추정]`임  
- 5-4·5-5의 새 상태·안내창 개수는 프로토타입 `app.js`·`index.html`을 읽고 센 값이며 화면 단위 구현 때 재확인 필요

## 변경 이력

| 날짜 | 변경 | 작성 |
|------|------|------|
| 2026-12-11 | 최초 작성. 백엔드·프론트 초안 통합, 설계서·계약 대조, 충돌 7건 결정, U-01 ~ U-16 | 홍길동/아키 |
