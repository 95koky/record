# 외부 연동 목록

- 작성: 아키(소프트웨어 아키텍트) / 2026-12-11 / 설계 Phase 3 Step 3  
- 가이드: `{NPD_PLUGIN_DIR}/resources/guides/design/external-integration.md`  
- 입력: `high-level-architecture.md`(v1.1), `logical-architecture.md`, `sequence/outer/*.puml`(10개),  
  `sequence/inner/*.puml`(18개), `api/*.yaml`, `class/record-service.puml`·`class/delivery-service.puml`·  
  `class/package-structure.md`, `database/cache-db-design.md`, 프로젝트 `AGENTS.md`  
- `ai-service-design.md`(마법사, 병렬 작성): "MVP AI 기능 0개, LLM 호출·외부 AI 연동 없음" 결론을 따름.  
  Phase 3 후보 B(달라진 곳 표시 보조)의 Amazon Bedrock·외부 API 선택은 그 문서 `[확인 필요]` 그대로  
- 크리덴셜 값은 이 문서에 적지 않음. 이름·발급처·보관 위치만 적음

## 1. 요약

- 외부 연동 수: 4개 (필수 2, 선택 2)  
  - 서버 어댑터가 직접 부르는 연동 3개(EXT-01 ~ 03) + 서버 코드 없이 인프라에서 도는 연동 1개(EXT-04)  
- 배포·빌드용 크리덴셜: 4개(DEP-01 ~ 04, 3.2절). 런타임 연동과 섞지 않으려고 따로 둠  
- 제공자 선택 방식: 자동 진행(권장안 적용). 팀 결정이 필요한 항목은 권장안을 적고 `[확인 필요]` 표시  
- LLM·AI 부가 서비스: MVP 없음, Phase 3 도입 후보 시 재작성(`ai-service-design.md`와 다르면 그쪽 결론을 따름)  
- 캐시(Redis): MVP 없음(`cache-db-design.md`). 환경변수 `REDIS_*`는 Phase 3 도입 때만 둠

## 2. 외부 연동 목록

| ID | 분류 | 제공자 | 용도 | 호출 서비스 | 필수 여부 |
|----|------|--------|------|-------------|----------|
| EXT-01 | 인증 Provider | 카카오 로그인(Kakao Developers, OAuth 2.0) | 임차인 앱(웹 로그인 + 딥링크)·임대인 웹 로그인, 계정 구분 번호만 받음 (UFR-REC-010·020, UFR-DLV-040·050) | record-service(인가 코드 확인·웹 돌아오기), delivery-service(로그인 주소 만들기, 네트워크 호출 없음) | 필수 |
| EXT-02 | 스토리지·클라우드 | Amazon S3(서울, ap-northeast-2) | 사진 원본·작은 사본·이의 사진 저장, 읽기용 미리 서명 주소 600초 발급 (UFR-REC-070·140·220, UFR-DLV-050·060·070) | record-service, delivery-service | 필수 |
| EXT-03 | 메시징 | Slack(받는 웹훅 + Amazon Q Developer in chat applications) `[확인 필요]` | 올리기·확정·로그인 실패와 상태 확인 실패를 팀 메신저 1곳에 10분 안에 알림 (NFR-09) | record-service(AlertPort → MessengerAlertGateway), 인프라(SNS) | 선택 |
| EXT-04 | 스토리지·클라우드(운영 감시) | Amazon Route 53 상태 확인 + CloudWatch 경보 + SNS | 바깥에서 첫 화면·`/api/health`를 30초마다 부르고 이상이면 EXT-03으로 알림 (NFR-07) | 없음(서버 코드 미사용, 인프라 설정) | 선택 |

- 필수 판단: EXT-01이 없으면 로그인·기록 시작·임대인 열람이 막힘. EXT-02가 없으면 촬영·확정·열람이 막힘  
- 선택 판단: EXT-03·04가 없어도 사용자 흐름은 그대로 동작함(알림·감시만 빠짐). 시퀀스에서 알림은 비동기이며 실패해도 무시

## 3. 크리덴셜·환경변수

### 3.1 런타임 연동(EXT)

| ID | 필요 크리덴셜 | 환경변수 | 발급처 | 테스트 대체 수단 |
|----|--------------|----------|--------|-----------------|
| EXT-01 | REST API 키(= client_id), Client Secret, 등록한 돌아올 주소 | `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`(비밀), `KAKAO_WEB_REDIRECT_URI`, `KAKAO_APP_REDIRECT_URI`, `KAKAO_TIMEOUT_SECONDS` | https://developers.kakao.com/console/app (내 애플리케이션 → 앱 키, 카카오 로그인 → 보안·Redirect URI) | 단위 시험: `tests/fakes.py`의 IdentityProviderPort 가짜. 통합 시험: 팀 전용 개발 앱 1개를 따로 만들어 씀. 공식 샌드박스·테스트 앱 기능 유무 `[확인 필요]`. 요금 없음(기본 카카오 로그인, 계정 구분 번호만) `[확인 필요]` |
| EXT-02 | 접근 키 없음. ECS 작업 역할(IAM Role)로 SDK 기본 체인 사용. 로컬은 개인 AWS 프로필 | `PHOTO_BUCKET`, `AWS_REGION`(=ap-northeast-2), `READ_URL_TTL_SECONDS`(=600), 로컬만 `AWS_PROFILE` | https://console.aws.amazon.com/s3/ (버킷), https://console.aws.amazon.com/iam/ (작업 역할·개인 프로필) | 단위 시험: PhotoStoragePort 가짜. 통합 시험: 개발용 S3 버킷 또는 S3 호환 로컬 컨테이너(`AWS_ENDPOINT_URL_S3`로 주소 바꿈) `검토 필요`. 프리 티어 한도는 `[확인 필요]` |
| EXT-03 | 받는 웹훅 주소 1개(비밀로 취급), Slack 작업 공간 ↔ AWS 연결 승인 1회 | `MESSENGER_WEBHOOK_URL`(비밀). SNS 연결은 서버 환경변수 없음(인프라 설정) | https://api.slack.com/apps (Incoming Webhooks), https://console.aws.amazon.com/chatbot/ (Amazon Q Developer in chat applications) `[확인 필요]` | 무료 작업 공간의 시험 채널. 로컬은 MessengerAlertGateway 대신 로그만 남기는 가짜(AlertPort 가짜). 무료 요금제 한도 `[확인 필요]` |
| EXT-04 | 크리덴셜 없음(AWS 계정 안 설정). DEP-01 배포 역할로 만듦 | 해당 없음(서버가 읽지 않음, 인프라 설정) | https://console.aws.amazon.com/route53/ (상태 확인), https://console.aws.amazon.com/cloudwatch/ (경보), https://console.aws.amazon.com/sns/ | 일부러 `/api/health`를 실패시켜 경보·알림 도착을 실측(12.4 NFR-09). 상태 확인 요금 `[확인 필요]` |

- 같은 연동은 두 서비스가 같은 이름을 씀: `KAKAO_CLIENT_ID`·`KAKAO_WEB_REDIRECT_URI`·`PHOTO_BUCKET`·`READ_URL_TTL_SECONDS`  
  (record·delivery `Settings` 필드를 대문자로 바꾼 이름). 한 프로세스라 실제 주입은 1벌  
- `KAKAO_CLIENT_SECRET`·`KAKAO_APP_REDIRECT_URI`·`KAKAO_TIMEOUT_SECONDS`·`MESSENGER_WEBHOOK_URL`은 record-service만 읽음  
- 보관 위치(고급 설계 11.2.2): `KAKAO_CLIENT_SECRET`·`MESSENGER_WEBHOOK_URL`은 SSM Parameter Store SecureString →  
  ECS 작업 정의 `secrets`로 주입. 나머지는 작업 정의 일반 환경 변수  
- `KAKAO_TIMEOUT_SECONDS` 값은 설계서에 없음 `[확인 필요]`(개발 착수 때 데브-백이 정함)  
- 임차인 앱 로그인은 인가 코드 교환 방식으로 확정(고급 설계 6.1.2). 앱용 돌아올 주소는 환경변수 `KAKAO_APP_REDIRECT_URI`로 두고  
  서버가 요청의 `redirectUri`와 같은지 확인함. 주소 모양(https 주소 → 딥링크)만 개발 단계에서 확정  
- 카카오 콘솔 사전 등록: 카카오 로그인 활성화, 웹 플랫폼 사이트 도메인, Redirect URI. 서비스 도메인 확정(DEP-03) 뒤에만 가능  
- 참고(외부 연동 아님, 서버 비밀값): `TOKEN_SIGNING_KEY`(JWT 서명 키), `DB_DSN`(rec_app·dlv_app 비밀번호 포함),  
  CloudFront → ALB 비밀 헤더 값. 팀이 직접 만들어 SSM에 둠. 로컬은 Docker Compose PostgreSQL 18

### 3.2 배포·빌드 크리덴셜(DEP)

| ID | 대상 | 필요 크리덴셜 | 이름(보관 위치) | 발급처 | 테스트 대체 수단 |
|----|------|--------------|-----------------|--------|-----------------|
| DEP-01 | AWS 계정(ECS·ECR·RDS·S3·CloudFront·ALB·ACM·Route 53·CloudWatch·SNS·CloudTrail·SSM·Secrets Manager) | 오래 가는 접근 키 없음. GitHub Actions가 OIDC로 빌리는 배포 역할 1개 | `AWS_DEPLOY_ROLE_ARN`(GitHub Actions 변수), `AWS_REGION` | https://console.aws.amazon.com/iam/ (OIDC 공급자 `token.actions.githubusercontent.com` + 역할) | 없음(실제 계정 1개, 시험 운영 환경 1개). 로컬은 Docker Compose |
| DEP-02 | RDS 관리자 비밀번호 | RDS 관리형 비밀값 1개 | Secrets Manager(RDS 관리형). 마이그레이션 작업에만 주입 | https://console.aws.amazon.com/secretsmanager/ | 로컬은 Docker Compose PostgreSQL 비밀번호 |
| DEP-03 | 서비스 도메인 + 인증서 2장 | 도메인 등록 계정, ACM 인증서(us-east-1 CloudFront용, 서울 ALB용) | 이름 미정 `[확인 필요]`. 권장안: Route 53 Domains로 등록 | https://console.aws.amazon.com/route53/domains/ , https://console.aws.amazon.com/acm/ | 없음. 도메인 확정 전에는 카카오 돌아올 주소를 등록할 수 없음(고급 설계 리스크) |
| DEP-04 | 안드로이드 APK 서명 키 | 키 저장소 파일·저장소 비밀번호·키 별칭·키 비밀번호 | GitHub Secrets(CI 사본): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. 원본은 팀 비밀번호 관리자 또는 SSM SecureString + 암호화 오프라인 사본 2곳 | 팀이 `keytool`로 직접 만듦(외부 발급처 없음) | 디버그 서명 키(로컬 빌드 전용). 참가자 배포용은 반드시 같은 키, 보관 담당 1명 `[확인 필요]` |

- DEP 이름(`AWS_DEPLOY_ROLE_ARN`, `ANDROID_*`)은 이 문서에서 정한 권장 이름임. CI 파이프라인 작성 때 바꾸면 이 표를 같이 고침

## 4. 제공자 선택 근거

| ID | 선택 제공자 | 대안 | 선택 근거 |
|----|------------|------|----------|
| EXT-01 | 카카오 로그인 | 네이버 로그인, 구글 로그인, 자체 계정 | 프로젝트 `AGENTS.md`·PRD가 카카오 로그인을 정함(임대인은 링크 + 카카오 로그인). 국내 사용자 대부분이 계정 보유, 비밀번호 보관 없음(고급 설계 ADR, Federated Identity). 대안 비교 없이 기존 결정 승계 |
| EXT-02 | Amazon S3 | Cloudflare R2, Supabase Storage | CLOUD=AWS 고정, 고급 설계 ADR-007(쓰기 서버 경유, 읽기 미리 서명 주소). 이전 판 보관·CloudTrail 열람 기록(NFR-08·12·25)을 같은 계정에서 처리. 게이트웨이 엔드포인트로 서버 → S3 무료 |
| EXT-03 | Slack 받는 웹훅 + Amazon Q Developer in chat applications `[확인 필요]` | Discord 웹훅, 이메일(SNS 이메일 구독), 카카오톡 | 팀 메신저 종류는 팀 결정 미정(고급 설계 8.4.2, ADR-010). Slack이면 상태 확인 알림을 SNS에서 Lambda 없이 바로 보냄(ADR-010 두 갈래 중 단순한 쪽). Discord면 SNS → Lambda 1개 → 웹훅이 추가됨. 카카오톡은 개인 채팅방 웹훅이 없어 서버 알림에 맞지 않음 `[확인 필요]`. 팀이 다른 메신저를 고르면 `MESSENGER_WEBHOOK_URL` 이름은 그대로 두고 EXT-03 제공자·SNS 경로만 고침 |
| EXT-04 | Route 53 상태 확인 | UptimeRobot 등 외부 감시 SaaS, CloudWatch Synthetics | 고급 설계 8.4.2·Health Endpoint Monitoring 패턴에서 정함. AWS 안에서 끝나 별도 계정·키가 없음. 상태 확인 지표 경보 리전(us-east-1 여부)은 `[확인 필요]` |
| DEP-03 | Route 53 Domains(권장안) | 국내 도메인 등록 업체(가비아 등) + Route 53 호스팅 영역 | 도메인 자체가 미정 `[확인 필요]`. 같은 계정에서 등록·DNS·ACM 검증을 한 번에 처리해 8회차 일정 위험이 가장 적음. 국내 업체에서 사면 네임서버 위임 1단계가 추가됨 |

## 5. 실패 시 동작

| ID | 타임아웃 | 폴백 | 관련 시퀀스 |
|----|---------|------|------------|
| EXT-01 | `KAKAO_TIMEOUT_SECONDS`(값 `[확인 필요]`). Circuit Breaker는 MVP 미적용(Phase 2) | 확인 실패·시간 초과면 로그인 실패 응답("로그인해야 기록을 시작할 수 있어요" 등 다시 시도 안내) + 로그인 실패 알림(EXT-03, 비동기). 기록 데이터는 바뀌지 않음 | `outer/01`, `outer/06`, `inner/record-임차인로그인`, `inner/record-임대인로그인연결`, `inner/delivery-링크열기와로그인단계` |
| EXT-02 | SDK 기본값 `[확인 필요]` | 저장 실패면 실패 응답, 앱이 아직 못 올린 사진을 기기 안 대기열에 두고 다시 올림 + 올리기 실패 알림. 확정 중 실패면 확정하지 않고 실패 알림. 읽기 주소는 서버 안 서명이라 S3 장애와 무관하게 발급되나 열기는 실패할 수 있음(임대인 웹은 같은 조회를 다시 부름) | `outer/03`, `outer/04`, `outer/10`, `inner/record-사진받기`, `inner/record-기록확정`, `inner/delivery-응답남기기` |
| EXT-03 | 짧은 시간 제한 `[확인 필요]` | 비동기 전송, 실패해도 무시(사용자 응답에 영향 없음). 재전송 없음. 알림이 빠지면 CloudWatch Logs에서 실패 기록 확인 | `outer/01`·`03`·`04`·`10`, `inner/record-임차인로그인`, `inner/record-임대인로그인연결`, `inner/record-사진받기`, `inner/record-기록확정` |
| EXT-04 | 30초 간격 호출(고급 설계 8.4.2) | 감시 자체가 멈추면 대체 수단 없음(MVP 수용). 팀이 시험 기간에 CloudWatch 대시보드를 직접 봄 | `outer/10` |

## 6. 대조 결과

### 6.1 시퀀스 외부 참여자 ↔ 목록

시퀀스 28개 파일(외부 10 + 내부 18)의 `(E)` 참여자와, 표시 없이 선언된 바깥 시스템(외부 시퀀스의  
`사진 저장소(비공개)`)을 grep으로 모아 대조함. 사진 읽기 주소만 쓰는 파일도 EXT-02에 넣음.

| 시퀀스 참여자 | 나온 파일 | 판정 | 대응 |
|--------------|----------|------|------|
| 카카오 로그인(E) | outer 01·06, inner record-임차인로그인·record-임대인로그인연결 | 외부 연동 | EXT-01 |
| 사진 저장소(E) / 사진 저장소(비공개) | outer 03·04·06·07·08·09·10, inner record-사진받기·record-기록확정·delivery-응답남기기 | 외부 연동 | EXT-02 |
| 팀 메신저(E) | outer 01·03·04·10, inner record-임차인로그인·record-임대인로그인연결·record-사진받기·record-기록확정 | 외부 연동 | EXT-03 |
| 바깥 확인 도구(E) | outer 10 | 외부 연동 | EXT-04 |
| 휴대폰 공유하기(카카오톡·문자)(E) | outer 05·08 | 제외 | 휴대폰 OS 공유창. 서버 연동·키 없음(고급 설계 1.2) |
| 기록 데이터(E), 전달확인 데이터(E) | inner 전반 | 제외 | 프로젝트 DB(RDS, 로컬은 Docker Compose). 가이드 제외 범위 |
| 기록 서비스(E) | inner delivery-* | 제외 | 프로젝트 내부 서비스 간 호출(기록 읽기 포트, 같은 프로세스) |

- 읽기 주소만 발급하는 내부 시퀀스(record-기록모아보기·record-나란히비교·record-진행판과최종확인조회·  
  delivery-열람기록과계정묶기·delivery-임대인상태조회)는 PhotoStoragePort만 나오고 S3 참여자는 없음. 서버 안 서명이라  
  네트워크 호출은 없으나 같은 버킷·환경변수를 쓰므로 EXT-02로 묶음  
- 시퀀스에 없는 고급 설계 1.2 항목 "휴대폰 알림"(앱이 휴대폰에 예약)은 서버 연동·키가 없어 제외  
- `ai-service-design.md` 교차 확인: AI 호출 흐름·AI 어댑터 없음(MVP 0개). 추가 EXT 없음  
- 결과: 외부 연동 참여자 4종 = EXT 4개, 누락 0, 남는 항목 0

### 6.2 어댑터 클래스 ↔ 목록

| 어댑터(포트) | 서비스 | 대응 |
|-------------|--------|------|
| KakaoIdentityGateway(IdentityProviderPort) | record | EXT-01 |
| KakaoLoginUrlBuilder(LoginUrlPort) | delivery | EXT-01(주소만 만듦, 호출 없음) |
| ObjectPhotoStorage(PhotoStoragePort) | record, delivery | EXT-02 |
| MessengerAlertGateway(AlertPort) | record | EXT-03 |
| (어댑터 없음) | 인프라 | EXT-04 |

- 그 밖 어댑터(SqlRecordRepository·SqlDeliveryRepository·SqlMemberRepository·JwtTokenIssuer·JwtAccessTokenVerifier·  
  InProcessRecordReader·KstClock)는 DB·내부 서명·내부 호출이라 외부 연동 아님

### 6.3 완료 체크리스트

- [x] 입력 산출물 전체를 검토해 외부 시스템 식별(6.1·6.2 대조)  
- [x] 모든 EXT 항목에 환경변수와 발급처 기재(EXT-04는 "해당 없음(인프라 설정)"과 근거)  
- [x] "제공자 선택 필요" 0건. 단 EXT-03 제공자와 DEP-03 등록처는 권장안 적용 + `[확인 필요]`  
- [x] 필수 항목(EXT-01·02)의 테스트 대체 수단 명시  
- [x] 외부 연동 있음(4개) → "외부 연동 없음" 기록 해당 없음

## 7. 검토 필요(설계서에 없는 연동)

| 항목 | 발견 위치 | 내용 | 권장 조치 |
|------|----------|------|----------|
| Google Tag Manager(`GTM-NXPQ3SHG`) | `docs/plan/design/uiux/landlord-web/site/index.html`, `docs/plan/design/uiux/prototype-v2-fixed/index.html`, `docs/plan/design/landing/site/index.html` (커밋 88fc2ff) | 설계서 어디에도 없는 외부 분석 연동. MVP 임대인 웹·임차인 앱이 이 프로토타입 화면을 재사용함(ADR-011) | 랜딩(Netlify)은 유지 가능. 임대인 웹은 `/links/{linkToken}` 주소가 분석 도구로 넘어가 토큰이 남을 수 있어 고급 설계 8.4.1 "토큰 미기록" 원칙과 충돌함. MVP 임대인 웹·앱에서는 빼거나, 남기려면 주소에서 토큰을 가린 뒤 보내도록 팀 결정 필요 `[확인 필요]`. 컨테이너 ID는 비밀값이 아니며 서버 환경변수 없음 |
| Netlify | 고급 설계 하이브리드 구성 | 랜딩·기존 프로토타입 호스팅. MVP 서버와 연동 없음 | 외부 연동 목록에서 제외. 랜딩 이전 여부는 ADR-006 `[확인 필요]` 그대로 |

## 8. 확정 못 한 항목

| 항목 | 상태 | 결정 주체·시점 |
|------|------|---------------|
| 팀 메신저 종류(EXT-03) | 권장안 Slack 적용, `[확인 필요]` | 팀, 개발 Phase 0 전 |
| 서비스 도메인·등록처(DEP-03) | 미정, 권장안 Route 53 Domains | 팀, 카카오 콘솔 등록 전(가장 먼저) |
| `KAKAO_TIMEOUT_SECONDS` 값 | 설계서에 값 없음 | 데브-백, 개발 착수 때 |
| 임차인 앱 돌아올 주소 모양 | 환경변수 `KAKAO_APP_REDIRECT_URI`는 확정, 주소 모양만 개발 단계에서 확정 | 데브-백·데브-프론트, 개발 착수 때 |
| 카카오 테스트 앱 기능 유무·요금 | 미확인 | 개발 Phase 0에서 콘솔 확인 |
| S3·Route 53 상태 확인·Slack 무료 한도·요금 | 미확인 | 개발 Phase 0에서 확인 |
| S3 호환 로컬 컨테이너 사용 여부 | `검토 필요` | 데브-백, 통합 시험 구성 때 |
| APK 서명 키 보관 담당 1명 | 미정 | 팀 |
| GTM 처리(7장) | 팀 결정 필요 | 피오·데브-프론트 |

## 변경 이력

| 버전 | 날짜 | 작성자 | 내용 |
|------|------|--------|------|
| v1.0 | 2026-12-11 | 아키 | 초기 작성. 외부 연동 4개(EXT-01 ~ 04) + 배포 크리덴셜 4개(DEP-01 ~ 04), 시퀀스·어댑터 대조 |
