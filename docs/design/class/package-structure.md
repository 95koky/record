# 패키지 구조도 (클래스 설계)

- 단계: 설계 Phase 2 / Step 3-3 (클래스 설계) / 작성일: 2026-12-11 / 작성: 아키(소프트웨어 아키텍트)  
- 가이드: `{NPD_PLUGIN_DIR}/resources/guides/design/class-design.md`, `common-principles.md`,  
  `python-layered-architecture-guide.md`(§3·§4·§7), `python-comment-guide.md`(§6)  
- 설계 아키텍처 패턴: 두 서비스 모두 Layered Architecture (DIP) 고정(BACKEND_STACK = Python/FastAPI)  
- 산출물: `common-base.puml`, `record-service.puml`, `record-service-simple.puml`, `delivery-service.puml`,  
  `delivery-service-simple.puml`, 이 문서, `architecture-pattern-rationale.md`  
- MVP AI 없음, Phase 3 확장 자리(AI Pipeline 클래스·폴더는 만들지 않음)  
- 표현 원칙: 방증의 기록은 "퇴거 정산 때 꺼내 보는 기록"임. 지문값·잠금은 기록이 바뀌지 않았음을 보이는 보조 장치임

## 1. 저장소 전체 구조

```
record/                                   (저장소 루트)
├─ run_server.py                          서버 1개 실행 진입점. server.compose만 호출
├─ server/
│  └─ compose.py                          루트 조립 지점. 두 서비스를 한 프로세스에 묶는 유일한 파일
├─ record-service/
│  ├─ app/                                기록 서비스(REC) 코드
│  └─ tests/
└─ delivery-service/
   ├─ app/                                전달확인 서비스(DLV) 코드
   └─ tests/
```

## 2. record-service

```
record-service/
├─ app/
│  ├─ __init__.py
│  ├─ domain/                             순수 규칙. 표준 라이브러리만 import
│  │  ├─ models.py                        SpaceCode, SpaceStatus, ShotType, RecordPhase, HashMatch, DefectLabel,
│  │  │                                   NextScreen, Member, House, Record, SpaceEntry, Photo, Addition,
│  │  │                                   Confirmation, ProgressSummary, ConfirmCheck, PhotoPair, LoginState
│  │  ├─ auth_rules.py                    동의 확인, 다음 화면 판정, 돌아올 화면 값 해석·이동 경로 만들기
│  │  ├─ house_rules.py                   입주일 검사, 퇴거 알림 날짜(한 달 전·2주 전·당일)
│  │  ├─ capture_rules.py                 필수 4곳, 한 공간 5장, 해당 없음 허용, SHA-256 계산·대조, 줄글 100자
│  │  ├─ progress_rules.py                진행 숫자, 덧붙이기 마감(8일째 0시), 입주 n일째, 늦게 올라감 계산
│  │  ├─ confirm_rules.py                 확정 가능 검사, 추가 기록 검사
│  │  └─ compare_rules.py                 입주·퇴거 사진 짝짓기(판정 없음)
│  ├─ application/
│  │  ├─ models.py                        ErrorCode, RecordError, FieldError, ErrorResponse, PhotoReadUrl,
│  │  │                                   ServicePolicy, AccessTokenClaims, IssuedToken, StoredPhotoKeys,
│  │  │                                   IdempotencyScope, LandlordCallbackResult, ReadScope,
│  │  │                                   yaml 스키마 이름 그대로의 요청·응답 DTO 전부, 내부 계약 DTO
│  │  │                                   (ConfirmedRecordView, ConfirmedSpaceView, ConfirmedPhotoView,
│  │  │                                   ConfirmedAdditionView, RecordOwnerView)
│  │  ├─ ports.py                         IdentityProviderPort, MemberRepositoryPort, RecordRepositoryPort,
│  │  │                                   PhotoStoragePort, ClockPort, AuthTokenPort, AlertPort
│  │  ├─ services.py                      RecordServices(서비스 묶음)
│  │  ├─ auth_service.py                  AuthService
│  │  ├─ house_service.py                 HouseService
│  │  ├─ capture_service.py               CaptureService
│  │  ├─ progress_service.py              ProgressService
│  │  ├─ confirm_service.py               ConfirmService
│  │  ├─ addition_service.py              AdditionService
│  │  ├─ archive_service.py               ArchiveService
│  │  ├─ compare_service.py               CompareService
│  │  ├─ record_query_service.py          RecordQueryService(읽기 전용, 기록 읽기 포트 뒤쪽)
│  │  └─ health_service.py                HealthService
│  ├─ infrastructure/
│  │  ├─ settings.py                      Settings, load_settings(환경 변수)
│  │  ├─ kakao_identity_gateway.py        KakaoIdentityGateway → IdentityProviderPort
│  │  ├─ sql_member_repository.py         SqlMemberRepository → MemberRepositoryPort
│  │  ├─ sql_record_repository.py         SqlRecordRepository → RecordRepositoryPort
│  │  ├─ object_photo_storage.py          ObjectPhotoStorage → PhotoStoragePort(작은 사본 만들기 포함)
│  │  ├─ clocks.py                        KstClock, FixedClock → ClockPort
│  │  ├─ jwt_auth_token.py                JwtAuthToken → AuthTokenPort
│  │  └─ messenger_alert_gateway.py       MessengerAlertGateway → AlertPort
│  ├─ presentation/
│  │  ├─ api.py                           create_router, register_error_handlers, create_app(단독 시험용)
│  │  ├─ request_guard.py                 공통 검사 계층의 표현 몫(로그인, 같은 요청 키 형식, 파일 종류)
│  │  ├─ auth_router.py                   AuthRouter
│  │  ├─ house_router.py                  HouseRouter
│  │  ├─ capture_router.py                CaptureRouter
│  │  ├─ progress_router.py               ProgressRouter
│  │  ├─ confirm_router.py                ConfirmRouter
│  │  ├─ archive_router.py                ArchiveRouter
│  │  ├─ health_router.py                 HealthRouter
│  │  └─ record_read_adapter.py           RecordReadPortAdapter(내부 계약 창구, 읽기만)
│  └─ bootstrap.py                        create_services, create_record_read_adapter
└─ tests/
   ├─ fakes.py                            포트 모양의 가짜(호출 기록 calls 포함), 고정 시계
   ├─ test_domain_rules.py                필수 4곳·5장·지문값·8일째 0시·짝짓기 경계값
   ├─ test_auth_service.py                동의 누락 거절, 다음 화면, 돌아올 화면 값 위조 거절
   ├─ test_capture_service.py             중복 사진 번호, 불일치 재시도, 잠금 뒤 거절
   ├─ test_confirm_service.py             같은 요청 키, 동시 확정 1건, 실패 때 바뀐 것 없음
   ├─ test_addition_service.py            7일 마감, 핵심 지표 다시 세지 않음
   ├─ test_record_read_adapter.py         확정 전 None, 늦게 올라감·촬영 시각 미포함
   └─ test_presentation.py                create_app(가짜 서비스)로 경로·오류 코드 확인
```

## 3. delivery-service

```
delivery-service/
├─ app/
│  ├─ __init__.py
│  ├─ domain/
│  │  ├─ models.py                        SpaceCode, SpaceStatus, ShotType, DefectLabel, DraftKind, DeliveryChannel,
│  │  │                                   AccessStep, LoginEventKind, ResponseKind, LandlordStage, ViewDecision,
│  │  │                                   ShareLink, DeliveryLine, AccessStepLine, ViewSummary,
│  │  │                                   ResponseTargetValue, ResponseLine, DefectFact, MessageDraftText, StageResult
│  │  ├─ link_rules.py                    링크 값(32자 이상 임의 문자), 1회용 값, 돌아올 화면 값, 응답 뒤 막기
│  │  ├─ message_rules.py                 고정 문구 메시지 초안(흠 최대 10건 + "외 n건")
│  │  ├─ landing_rules.py                 동·호수 가리기, 자동 미리보기 접속 판정, 첫 화면 문안
│  │  ├─ view_rules.py                    열람 판정(폐기·본인·묶기·같은 계정·다른 계정)
│  │  ├─ stage_rules.py                   임대인 상태 6단계(볼 때 계산, 첫 열람 5일 뒤 응답 없음)
│  │  └─ response_rules.py                응답 종류 2개, 글 300자, 대상 검사
│  ├─ application/
│  │  ├─ models.py                        ErrorCode, DeliveryError, FieldError, ErrorResponse, PhotoReadUrl,
│  │  │                                   ServicePolicy, IdempotencyScope, ReadScope, LoginStartResult,
│  │  │                                   기록 읽기 결과 Snapshot 5개, yaml 스키마 이름 그대로의 요청·응답 DTO 전부
│  │  ├─ ports.py                         RecordReaderPort, DeliveryRepositoryPort, PhotoStoragePort, ClockPort,
│  │  │                                   AccessTokenVerifierPort, LoginUrlPort
│  │  ├─ services.py                      DeliveryServices(서비스 묶음)
│  │  ├─ member_auth_service.py           MemberAuthService
│  │  ├─ link_service.py                  LinkService
│  │  ├─ viewer_service.py                ViewerService
│  │  ├─ status_service.py                StatusService
│  │  └─ response_service.py              ResponseService
│  ├─ infrastructure/
│  │  ├─ settings.py                      Settings, load_settings
│  │  ├─ in_process_record_reader.py      InProcessRecordReader → RecordReaderPort(dict → Snapshot 번역)
│  │  ├─ sql_delivery_repository.py       SqlDeliveryRepository → DeliveryRepositoryPort
│  │  ├─ object_photo_storage.py          ObjectPhotoStorage → PhotoStoragePort(이의 사진)
│  │  ├─ clocks.py                        KstClock, FixedClock → ClockPort
│  │  ├─ jwt_access_token_verifier.py     JwtAccessTokenVerifier → AccessTokenVerifierPort
│  │  └─ kakao_login_url_builder.py       KakaoLoginUrlBuilder → LoginUrlPort
│  ├─ presentation/
│  │  ├─ api.py                           create_router, register_error_handlers, create_app(단독 시험용)
│  │  ├─ request_guard.py                 로그인, 같은 요청 키 형식, 파일 종류 검사
│  │  ├─ share_link_router.py             ShareLinkRouter
│  │  ├─ landlord_status_router.py        LandlordStatusRouter
│  │  ├─ landlord_access_router.py        LandlordAccessRouter
│  │  └─ landlord_response_router.py      LandlordResponseRouter
│  └─ bootstrap.py                        create_services(설정, 기록 읽기 호출 함수 2개)
└─ tests/
   ├─ fakes.py                            RecordReaderPort 가짜(주인·확정 여부 조절), 저장소 가짜, 고정 시계
   ├─ test_domain_rules.py                링크 값 길이, 6단계 경계(6일째 0시), 흠 10건 자르기
   ├─ test_link_service.py                403 → 409 순서, 동시 만들기 1개, 응답 뒤 새 링크·풀기 거절
   ├─ test_viewer_service.py              본인 미리 보기 0건, 동시 첫 열람 1개 묶기, 미리보기 접속 미집계
   ├─ test_response_service.py            OWNER_PREVIEW_ONLY·NOT_BOUND_ACCOUNT, 같은 요청 키 1줄
   ├─ test_status_service.py              주인 아님 거절, 열람 우선 표시
   └─ test_presentation.py                create_app(가짜 서비스)로 경로·오류 코드 확인
```

## 4. 서버 1개로 묶는 방법 (루트 조립 지점)

- 결정: `server/compose.py`가 두 서비스를 한 프로세스에 올리는 유일한 곳임  
  1. 기록 서비스 `bootstrap.create_services()` → `create_record_read_adapter()`  
  2. 어댑터의 `read_confirmed_record`, `read_record_owner`를 호출 함수로 전달확인 서비스  
     `bootstrap.create_services(read_confirmed_call=..., read_owner_call=...)`에 넘김  
  3. FastAPI 앱 1개를 만들고 두 서비스의 `create_router(services)`를 `include_router(prefix="/api")`로 붙임.  
     오류 변환은 두 서비스의 `register_error_handlers(app)`를 함께 부름(ErrorResponse 모양이 같음)  
  4. 하위 앱 2개를 같은 `/api`에 mount하지 않음. 앞쪽 앱이 `/api/...`를 모두 받아 뒤쪽이 404가 되기 때문임  
     (두 서비스 모두 `/records/{recordId}/...` 경로를 씀). `create_app`은 서비스 단독 시험용으로만 남김  
- 두 서비스 모두 패키지 이름이 `app`이라 한 프로세스에서 이름이 겹침. 대응은 아래 2가지를 함께 지킴  
  - 서비스 안쪽 import는 상대 경로만 씀(`from ..application.ports import ...`)  
  - `compose.py`가 각 `app` 폴더를 다른 모듈 이름(`record_app`, `delivery_app`)으로 불러옴  
- 트레이드오프

| 선택지 | 장점 | 단점 | 판단 |
|-------|------|------|------|
| A. 루트 조립 지점 + 호출 함수 전달 | 전달확인이 기록 코드를 import하지 않음. Phase 2 분리 때 InProcessRecordReader만 HTTP 어댑터로 바꿈 | 모듈 이름 바꿔 부르기가 낯섦, 상대 import 규칙을 지켜야 함 | **채택** |
| B. 전달확인이 기록 패키지를 직접 import | 코드가 짧음 | 칸막이(NFR-17)가 코드에서 깨짐, 받기만 규칙을 구조로 못 지킴 | 기각 |
| C. 서비스마다 프로세스 2개 | 이름 겹침 없음 | 팀 결정 2번(배포 1개)과 어긋남, 기록 읽기가 원격 호출이 됨 | Phase 2 |

- 주고받는 칸 이름: 코드 안은 snake_case, JSON·폼 칸은 yaml 그대로 camelCase(`recordId`, `traceId`, `photoNo`).  
  pydantic `alias_generator=to_camel`, `populate_by_name=True`, 응답은 `by_alias=True`.  
  기록 읽기 창구 dict도 같은 camelCase JSON 모양으로 넘겨 Phase 2 HTTP 응답과 같게 둠  
- 칸막이 점검 명령(개발 단계): `grep -rn "record" delivery-service/app` 결과에 import 줄이 없어야 함

## 5. 이 단계에서 정한 것

### 5.1 이름 확정 (가칭 → 확정)

| 구분 | 앞 단계 가칭 | 확정 이름 | 근거 |
|------|-------------|----------|------|
| 포트 | AuthTokenPort(JwtTokenIssuer) | AuthTokenPort(JwtAuthToken) | 발급·확인 둘 다 하므로 Issuer 대신 |
| 포트 | RecordReaderPort(InProcessRecordReader) | 전달확인 `RecordReaderPort`(InProcessRecordReader), 기록 쪽 창구 `RecordReadPortAdapter` | 포트는 쓰는 쪽이 소유(가이드 §2). yaml x-controller 이름 유지 |
| 포트 | PhotoStoragePort(ObjectPhotoStorage) | 그대로 | 객체 저장 종류만 뜻함, 제품 미정 |
| 포트 | RecordRepositoryPort(SqlRecordRepository) 등 | 그대로 | 관계형 저장 종류만 뜻함, DB 제품 미정 |
| 새 포트 | - | AccessTokenVerifierPort(JwtAccessTokenVerifier) | 전달확인이 로그인 검사를 하려면 기록 코드 없이 토큰을 확인해야 함 |
| 새 포트 | - | LoginUrlPort(KakaoLoginUrlBuilder) | 카카오 주소 모양은 바깥 기술이라 domain이 아닌 어댑터에 둠 |
| 서비스 | HomeService, PhotoService, AddendumService | HouseService, CaptureService, AdditionService | yaml 태그·DTO 이름과 맞춤 |
| 서비스 | - | HealthService, MemberAuthService | 상태 확인 창구, 전달확인 로그인 확인 |

- 공통 검사 계층(Gatekeeper)은 별도 클래스가 아니라 `presentation/request_guard.py`(로그인·형식) +  
  서비스의 포트 조회(주인·잠금·묶인 계정)로 나눠 둠. 앞 단계 시퀀스의 설명과 같음

### 5.2 API 설계에서 넘어온 과제

- 403 / 409 검사 순서: 모든 창구 공통 401 → 400 → 404 → 403 → 409 → 422(`common-base.puml` 메모와 같은 문자열)  
  - 기록 주인이 아니면서 확정 전인 기록에 링크를 요청하면 **403 FORBIDDEN_NOT_OWNER**가 먼저임  
  - 이유: 주인이 아닌 사람에게 그 기록이 확정됐는지 알려 주지 않음  
  - 방법: `readConfirmedRecord`는 확정 전이면 없음이라 주인을 알 수 없음. 그래서 `getOrCreateShareLink`,  
    `getOwnerPreview`는 `readRecordOwner`를 먼저 부르고(403) → 확정 여부(409) → `readConfirmedRecord` 순  
  - 이 두 창구는 yaml에 404가 없어 "기록 없음"도 403으로 돌려줌(기록 유무를 알리지 않음)  
  - 시퀀스(inner/delivery-공유링크만들기) 대비 읽기 호출 1회가 늘어난 세부화이며 결정 변경이 아님  
- `allOf` 옆 `nullable`: yaml(OpenAPI 3.0.3)은 `allOf: [$ref] + nullable: true`로 적고, pydantic DTO는  
  `label: DefectLabel | None = None`으로 둠. FastAPI가 내놓는 문서(OpenAPI 3.1)에는 `anyOf [DefectLabel, null]`로  
  보이며 뜻은 같음. 화면은 null을 "이름표 없음"으로 처리함(`common-base.puml` 메모)

### 5.3 한 번에 저장하는 처리

- 확정·추가 기록·새 링크·보냄·응답은 "업무 저장 + 같은 요청 키 결과"를 한 트랜잭션으로 남겨야 함  
- 포트 2개로 나누면 트랜잭션을 함께 묶을 수 없으므로 저장 포트의 메서드 1개 안에서 처리함  
  (`confirm_atomically`, `register_addition_atomically`, `reissue_link_atomically`,  
  `append_delivery`, `append_response`).  
  같은 요청 키 전용 포트는 따로 두지 않음

## 6. 통합 검증 결과

- 검증 방법: yaml의 operationId·x-controller·스키마 이름을 스크립트로 puml과 대조, 나머지는 손으로 대조  
- PlantUML 문법 검사: **도구 실행 실패**. `check-plantuml.sh`가 "Error: Failed to create PlantUML container"로 끝남  
  (Docker 꺼짐, java 런타임 없음. 임의 설치·외부 서버 사용 안 함). 대신 손 점검(아래 6.4)만 함

### 6.1 API ↔ 클래스 일치

| 점검 항목 | 결과 | 근거 |
|----------|:---:|------|
| 기록 operationId 18개(공개 16 + 내부 2)가 경로 함수·어댑터 메서드로 있음 | 통과 | 스크립트 대조, 누락 0 |
| 전달확인 operationId 12개가 경로 함수로 있음 | 통과 | 스크립트 대조, 누락 0 |
| simple.puml 매핑 메모에 모든 operationId가 있음 | 통과 | 기록 18, 전달확인 12 |
| x-controller 이름이 Router·어댑터 클래스 이름과 같음 | 통과 | AuthRouter 등 기록 8개, 전달확인 4개 |
| yaml 스키마 이름이 DTO 이름과 같음 | 통과(예외 3) | ErrorCode는 enum으로 둠. 전달확인은 RecordPhase·HashMatch를 쓰지 않아 두지 않음. 업로드 요청은 아래 |
| multipart 업로드 요청 | 정리함 | 기록 PhotoUploadRequest는 폼 값 + 파일 내용 DTO, 전달확인 ObjectionPhotoUploadRequest는 경로 함수의 UploadFile 인자로 받음 |
| 경로 함수에 API 밖 공개 함수 없음 | 통과 | 비공개(`_`) 함수만 추가 |

### 6.2 시퀀스 ↔ 클래스 일치

| 점검 항목 | 결과 | 비고 |
|----------|:---:|------|
| 내부 시퀀스 18개의 서비스 → 포트 호출이 서비스 메서드·포트 메서드로 있음 | 통과 | 확정·추가·링크 고치기의 "한 번에 저장"은 저장 포트 메서드 1개로 |
| 시퀀스 참여자 이름과 클래스 이름 차이 | 기록함 | HomeRouter → HouseRouter, PhotoRouter → CaptureRouter, RecordRouter → Progress·Confirm·ArchiveRouter, LinkRouter → ShareLinkRouter, ViewerRouter → LandlordAccessRouter, StatusRouter → LandlordStatusRouter, ResponseRouter → LandlordResponseRouter, HomeService → HouseService, PhotoService → CaptureService, AddendumService → AdditionService, JwtTokenIssuer → JwtAuthToken. yaml 이름을 따름 |
| `setSpaceStatus` 내부 시퀀스 | 없음 표시 | outer/03에 구간만 있음. CaptureService.set_space_status로 설계, 내부 시퀀스 보완은 다음 손질 때 |
| `checkHealth` 내부 시퀀스 | 없음 표시 | outer/10만 있음. HealthService가 저장 포트·사진 포트의 ping만 부름 |
| 세부화(결정 변경 아님) | 3건 | ① 링크 만들기·미리 보기에 readRecordOwner 먼저(5.2) ② 응답 남기기 거절 경로에서만 readRecordOwner(OWNER_PREVIEW_ONLY 판정) ③ 카카오 이동 주소를 LoginUrlPort로 |

### 6.3 서비스 간 포트 계약

| 점검 항목 | 결과 | 근거 |
|----------|:---:|------|
| 서비스 사이 화살표는 전달확인 → 기록 읽기 하나뿐 | 통과 | RecordReaderPort → InProcessRecordReader → (루트 조립) → RecordReadPortAdapter |
| 기록 → 전달확인 호출 없음 | 통과 | 기록 서비스 클래스에 전달확인 포트·클래스 없음. 확정은 링크를 만들지 않음 |
| 읽기 포트에 쓰기 메서드 없음 | 통과 | read_confirmed, read_owner 2개뿐 |
| 서비스 간 import 없음 | 통과(설계) | 전달확인은 자기 Snapshot DTO를 씀. 실제 import 점검은 개발 단계 명령으로 |
| 공통 규약 같은 정의 | 통과 | ErrorCode 26개, ErrorResponse, PhotoReadUrl, 고정 값 목록을 두 파일에 같게 복제 |
| 로그인 정보 | 통과 | 발급은 기록(AuthTokenPort)만, 확인은 두 서비스 각자 포트. 모양은 common-base AccessTokenClaims |

### 6.4 python-layered-architecture-guide.md §7 설계 수준 점검

| 점검 항목 | 기록 | 전달확인 |
|----------|:---:|:---:|
| 포트가 application/ports.py(application 패키지)에 있음 | 통과 | 통과 |
| application·domain → infrastructure·외부 기술 의존 관계 없음 | 통과 | 통과 |
| presentation → infrastructure 어댑터 직접 의존 없음(bootstrap 경유) | 통과 | 통과 |
| 서비스 생성자 인자가 포트 타입만(+ 정책 값 묶음 ServicePolicy) | 통과 | 통과 |
| 포트 메서드에 `{abstract}` + 계약 메모(입력 전제·반환값·예외·부수효과) | 통과(포트 7개) | 통과(포트 6개) |
| 어댑터가 포트에 실현 관계(`..|>`)를 가짐 | 통과(8개) | 통과(7개) |
| 구현체 생성은 bootstrap에서만 | 통과 | 통과(InProcessRecordReader는 루트 조립이 넘긴 함수로 bootstrap이 생성) |
| Java 전용 표기 미사용(ResponseEntity, com 패키지, JPA 엔티티) | 통과 | 통과 |
| ORM 설정 코드 미포함 | 통과 | 통과 |
| `!theme mono`, `!include` 미사용, `__init__` 미사용 | 통과 | 통과 |
| 루트 조립이 라우터 1벌로 묶임(경로 겹침 없음) | 통과(설계) | 통과(설계) |

- 손 점검 방법(스크립트): 시작·끝 표시, 중괄호 짝, 메모 열고 닫기, 관계선 양끝 클래스가 정의됐는지,  
  같은 이름 클래스 중복, 주석 줄 120자 이내. 5개 파일 모두 문제 없음  
- 손 점검으로 못 보는 것: PlantUML이 실제로 그림을 만드는지(렌더링). Docker를 켠 뒤 위 명령으로 다시 검사해야 함

## 7. 남은 확인

- `[확인 필요]` PlantUML 실제 문법 검사: Docker를 켠 PC에서 `check-plantuml.sh`로 5개 파일 다시 검사  
- `[확인 필요]` `setSpaceStatus` 내부 시퀀스 1장 보완 여부(클래스는 이미 반영)  
- 물리 설계로 넘김: DB 제품, 기록·전달확인 데이터를 한 DB 스키마 2개로 둘지,  
  사진 저장소 제품과 작은 사본 만드는 위치  
- MVP AI 없음, Phase 3 확장 자리(AI 서비스는 기록 읽기 포트만 쓰는 별도 Python/FastAPI 서비스로 붙임)
