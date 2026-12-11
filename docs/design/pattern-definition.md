# 아키텍처 패턴 정의서

- 단계: 설계 Phase 1 / Step 1 (아키텍처 패턴 선정) / 작성일: 2026-12-11 / 작성: 아키(소프트웨어 아키텍트)  
- 가이드: `{NPD_PLUGIN_DIR}/resources/guides/design/architecture-patterns.md`, `common-principles.md`  
- 입력: `AGENTS.md`, `docs/plan/design/PRD.md`(v1.7), `userstory.md`, `uiux/uiux.md`, `docs/plan/define/MVP정의.md`,  
  `docs/plan/think/핵심솔루션.md`, `docs/plan/think/es/마이크로서비스정의.md`와 `.puml` 10개,  
  `{NPD_PLUGIN_DIR}/resources/references/Cloud Design Patterns(개요).md`(42개 패턴)  
- 설계 조건: BACKEND_STACK = Python/FastAPI, 서비스 안쪽 구조는 Layered Architecture (DIP) 고정, CLOUD = AWS  
- 기준 값: PRD v1.7을 따름(덧붙이기 7일, 필수 4곳: 현관·방·주방·욕실, 퇴거 알림 한 달 전·2주 전).  
  `마이크로서비스정의.md`의 5일·필수 3곳은 v1.6 이전 값이라 쓰지 않음  
- 표현 원칙: 방증의 기록은 "퇴거 정산 때 꺼내 보는 기록"임. 이 문서의 지문값·잠금은 기록이 바뀌지 않았음을 보이는  
  보조 장치이며, 법적 효력이나 결과를 약속하지 않음  
- 점수 근거: 모든 점수는 아키의 판단이며 실측이 아님. 시간 어림값은 `[가정]`으로 적음

## 요구사항 분석 결과

### 기능적/비기능적 요구사항 상세 분석

서비스 2개(논리 경계), 서버 배포 1개(팀 결정 2번 확정, PRD NFR-17). 화면 묶음은 임차인 앱(안드로이드 설치 파일)과  
임대인 웹 2개이며 같은 서버 창구를 부름.

| 서비스 | 핵심 기능 요구사항 | 근거 |
|--------|------------------|------|
| 기록 서비스(REC) | 카카오 로그인(임차인·임대인 공통 연결), 집 정보, 앱 카메라 사진 올리기, 지문값 대조, 한 공간 5장 상한 | UFR-REC-010 ~ 080 |
| 기록 서비스(REC) | 체크리스트 진행판, 확정 전 초안 계정 보관, 확정·잠금(한 번에 처리, 두 번 눌러도 1건) | UFR-REC-090 ~ 140 |
| 기록 서비스(REC) | 7일 추가 기록, 모아 보기, 퇴거 알림 날짜 저장, 퇴거 촬영·확정, 나란히 비교 | UFR-REC-150 ~ 240 |
| 전달확인 서비스(DLV) | 공유 링크(32자 이상 임의 문자)·메시지 초안, 링크 계정 묶기·풀기·새 링크, 열람 기록 | UFR-DLV-010 ~ 050, 110 |
| 전달확인 서비스(DLV) | 확인·이의(쌓기만, 지우기 없음), 다른 의견 사진, 임대인 상태 6단계(볼 때 계산) | UFR-DLV-060 ~ 100 |

| 구분 | 비기능 요구사항 (PRD 값) | 아키텍처에 주는 뜻 |
|------|------------------------|------------------|
| 성능 | 2MB 사진 1장 LTE 5초 이내(NFR-01), 첫 화면 3초(NFR-02), 확정 30장 3초(NFR-03) | 사진은 확정 전에 올려 두고 확정 때는 지문값만 대조 |
| 규모 | 동시 20명 실측 1회, 50명은 설계 목표(NFR-15). 3년차 약 3.4TB(NFR-16) | 서버 1대로 충분. 사진은 큰 파일 전용 저장소 |
| 가용성 | 5분마다 바깥 확인, 하루 실패 15분 이하(NFR-07). 사진·확정 기록 손실 0건(NFR-08) | 상태 확인 창구, 저장소 이전 판 보관, DB 하루 1회 백업 |
| 운영 알림 | 올리기·확정·로그인 실패를 10분 안에 팀 메신저 1곳으로(NFR-09) | 오류 기록 1곳 + 알림 1가지 |
| 보안 | 링크 묶기·폐기·풀기 거절 100%(NFR-10), 기록 주인 확인(NFR-11), 확정 잠금 2겹(NFR-12) | 요청마다 서버가 상태·주인·묶인 계정을 다시 검사 |
| 시각 | 모든 시각은 서비스 시계(한국 시간), 시험 때 시계 바꿔 끼우기(NFR-13) | 시계를 포트로 두고 주입 |
| 사진 받기 | 로그인 안 한 올리기 거절, 5장 넘으면 거절, 지문값 대조 100%(NFR-24) | 올리기 경로에 서버 검사가 반드시 있어야 함 |
| 개인정보 | 카카오에서 계정 구분 번호만, 위치값 0건(NFR-18), 운영자 사진 열람 기록(NFR-25) | 사진 저장소는 비공개, 읽기는 짧은 기한 주소로 |
| 확장 | 서비스 2칸, 서버 1덩어리, 칸막이 유지(NFR-17) | 나중에 배포 2개로 나눌 수 있게 의존 방향 고정 |

### 기술적 도전과제 식별

| 번호 | 도전과제 | 출처 |
|:---:|---------|------|
| C1 | 일정: 2인 팀, 오늘(12-11) 기준 v1.0 한 바퀴 마감(12-14)까지 3일. 서버 코드 저장소는 아직 없음 | PRD 11장, userstory 7장 |
| C2 | 사진 받기 신뢰: 서버가 받은 시각·지문값을 남기고, 앱 지문값과 대조, 5장 상한·로그인 검사 | FR-05·06, NFR-24 |
| C3 | 확정 잠금과 덧붙이기만 허용: 확정 기록 수정·삭제 거절 2겹, 확정은 한 번에 처리 | NFR-12, ES 04·06 |
| C4 | 외부 로그인 위임: 카카오 로그인을 앱 연결·웹 연결 2갈래로 쓰고 계정 구분 번호만 받음 | FR-02·18, NFR-18 |
| C5 | 링크 접근 통제: 고정 링크, 처음 로그인한 계정 1개에 묶기, 풀기·새 링크, 응답 뒤 막기 | NFR-10, 팀 결정 16·20번 |
| C6 | "받기만" 경계: 전달확인은 기록을 읽기만 하고 바꾸지 않음. 배포 1개 안에서 구조로 지킴 | ES 4.4, NFR-17 |
| C7 | 사진 저장·읽기: 2MB 원본 보존, 화면용 사본, 비공개 저장, 임대인 웹에서 빠르게 보기 | FR-05, NFR-08·16 |
| C8 | 운영 최소 장치: 바깥 상태 확인, 실패 알림, 백업·복구 1회 실증 | NFR-07·08·09 |
| C9 | 시간 규칙: 7일 마감·응답 없음 5일을 저장하지 않고 요청 때 계산, 시계 바꿔 끼우기 | NFR-13 |

- 이벤트 스토밍 분석 요약: 분산 트랜잭션 없음(확정은 기록 서비스 한 곳에서 한 번에 처리).  
  서비스 사이 흐름은 전달확인 → 기록 "조회" 한 방향뿐이며 이벤트 발행·구독 관계는 MVP에 없음(ES 4.4).  
  읽기·쓰기 비율은 시험 규모에서 의미 있는 차이가 없음 → CQRS·Saga 필요성 낮음

## 패턴 후보 스크리닝

### 카테고리-도전과제 매핑

| 도전과제 | 관련 카테고리 | 후보 패턴 |
|----------|-------------|----------|
| C1 일정 | 운영, 핵심업무 집중 | Compute Resource Consolidation, Static Content Hosting |
| C2 사진 받기 신뢰 | 안정성, 보안 | Retry, Valet Key, Rate Limiting |
| C3 확정 잠금 | 안정성(변경 기록) | Event Sourcing |
| C4 외부 로그인 | 보안, 안정성, 안정적 현대화 | Federated Identity, Circuit Breaker, Anti-Corruption Layer |
| C5 링크 접근 통제 | 보안, 안정성 | Gatekeeper, Rate Limiting |
| C6 "받기만" 경계 | 안정적 현대화, 핵심업무 집중 | Anti-Corruption Layer, Backends for Frontends |
| C7 사진 저장·읽기 | 보안, 읽기 최적화, 효율적 분산처리 | Valet Key, Cache-Aside, Queue-Based Load Leveling |
| C8 운영 최소 장치 | 운영, 핵심업무 집중 | Health Endpoint Monitoring, External Configuration Store, Gateway Offloading |
| C9 시간 규칙 | 운영 | External Configuration Store |

### 스크리닝 결과

- 후보 패턴 수: 42개 → 16개 (가이드 범위 10 ~ 15개를 1개 넘김. 사진 쓰기·읽기와 앱·웹 분리 질문을 따로 보려고 남김)  
- 제외된 카테고리  
  - DB 성능개선(Sharding): 3년차 누적 5.7만 건 수준이라 저장소 나누기 불필요  
  - 안정적 현대화 중 Strangler Fig: 옮겨 올 옛 시스템이 없음  
- 카테고리 안에서 뺀 패턴과 이유  
  - Index Table(NoSQL 전용), Materialized View(임대인 상태는 저장하지 않고 볼 때 계산하기로 확정, FR-25)  
  - CQRS·Saga·Compensating Transaction·Choreography·Publisher-Subscriber: 분산 트랜잭션·이벤트 구독 없음  
    (Publisher-Subscriber는 배포를 2개로 나눌 때 다시 봄, Phase 2)  
  - Pipes and Filters·Scheduler Agent Supervisor·Leader Election·Priority Queue·Sequential Convoy·Competing Consumers·  
    Claim Check·Asynchronous Request-Reply: 긴 작업·메시지 흐름이 없음. 알림은 휴대폰이 스스로 울림(서버 발송 없음)  
  - Gateway Routing·Gateway Aggregation: 서버 1개라 나눠 보낼 곳이 없음  
  - Sidecar·Ambassador: 컨테이너 묶음 운영(쿠버네티스 등)을 MVP에서 쓰지 않음  
  - Throttling·Bulkhead: 동시 20명 규모에서 효과 없음  
  - Geodes·Deployment Stamps·Edge Workload Configuration: 국내 단일 지역, 단일 사용자군

## 패턴 선정 매트릭스 (평가표)

### 적용 가중치: MVP/스타트업 프로파일

기능 적합성 35% / 성능 효과 10% / 운영 용이성 25% / 확장성 5% / 보안 적합성 10% / 비용 효율성 15%

- 채점 척도: 가이드 2.3 rubric(1 ~ 10점, 9 ~ 10 탁월 / 7 ~ 8 우수 / 5 ~ 6 보통 / 3 ~ 4 미흡 / 1 ~ 2 부적합)  
- 운영 용이성은 "2인 팀이 12-14까지 붙여 운영할 수 있는가"로, 비용 효율성은 "만드는 시간 대비 효과"로 읽음  
- 총점은 스크립트로 계산함(점수 × 가중치 합). 채택 선: 7.0 이상 MVP, 6.0 ~ 6.99 Phase 2, 6.0 미만 Phase 3 또는 채택 안 함

| 패턴 | 기능 35% | 성능 10% | 운영 25% | 확장 5% | 보안 10% | 비용 15% | 총점 | 판정 |
|------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Federated Identity | 10 | 6 | 8 | 7 | 9 | 9 | **8.70** | MVP |
| Compute Resource Consolidation | 9 | 6 | 10 | 5 | 6 | 10 | **8.60** | MVP |
| Anti-Corruption Layer | 9 | 5 | 8 | 8 | 8 | 9 | **8.20** | MVP |
| Static Content Hosting | 7 | 8 | 9 | 8 | 7 | 9 | **7.95** | MVP |
| Gatekeeper (앱 안 검사 계층) | 9 | 5 | 7 | 6 | 10 | 8 | **7.90** | MVP |
| Health Endpoint Monitoring | 7 | 5 | 10 | 6 | 6 | 10 | **7.85** | MVP |
| Valet Key (읽기 한정) | 8 | 8 | 7 | 8 | 9 | 8 | **7.85** | MVP |
| Retry | 9 | 6 | 7 | 6 | 6 | 9 | **7.75** | MVP |
| Gateway Offloading | 7 | 5 | 8 | 6 | 8 | 7 | **7.10** | MVP |
| External Configuration Store | 6 | 4 | 7 | 6 | 7 | 8 | **6.45** | Phase 2 |
| Rate Limiting | 5 | 4 | 7 | 6 | 8 | 7 | **6.05** | Phase 2 |
| Circuit Breaker | 4 | 5 | 6 | 6 | 5 | 6 | **5.10** | Phase 2 |
| Queue-Based Load Leveling | 4 | 7 | 4 | 9 | 5 | 5 | **4.80** | Phase 3 |
| Cache-Aside | 3 | 8 | 5 | 7 | 5 | 5 | **4.70** | Phase 3 |
| Backends for Frontends | 5 | 5 | 3 | 7 | 6 | 3 | **4.40** | 채택 안 함 |
| Event Sourcing | 5 | 3 | 2 | 6 | 7 | 3 | **4.00** | 채택 안 함 |

계산 예시 (가이드 2.4 형식, 상위 2개)

- Federated Identity: 10×0.35=3.50 + 6×0.10=0.60 + 8×0.25=2.00 + 7×0.05=0.35 + 9×0.10=0.90 + 9×0.15=1.35 = 8.70  
- Compute Resource Consolidation: 9×0.35=3.15 + 6×0.10=0.60 + 10×0.25=2.50 + 5×0.05=0.25 + 6×0.10=0.60 +  
  10×0.15=1.50 = 8.60

### 선정 근거 및 이유

| 패턴 | 점수 근거 (높은 칸·낮은 칸 중심) |
|------|------------------------------|
| Federated Identity | 기능 10: 카카오 로그인이 필수 기능 2 그 자체. 비밀번호 보관이 없어 보안 9. 운영 8: 앱·웹 등록 2벌과 심사 확인이 남음 |
| Compute Resource Consolidation | 팀 결정 2번(서비스 2칸, 배포 1개)을 패턴 이름으로 옮긴 것. 운영·비용 10. 확장 5: 칸막이를 지켜야 나중에 나눌 수 있음 |
| Anti-Corruption Layer | 카카오 응답 → 우리 계정 번호, 기록 → 전달확인 읽기 창구를 번역층으로 둠. Python DIP 포트·어댑터와 같은 모양이라 추가 비용 작음 |
| Static Content Hosting | 임대인 웹은 화면 파일만 올리면 됨. 지금 프로토타입도 정적 배포 중(`deploy/`). 기능 7: 임대인 화면 한쪽만 맡음 |
| Gatekeeper | 별도 서버가 아니라 표현 계층의 공통 검사(로그인·기록 주인·링크 묶인 계정·잠금 상태)로 줄여 씀. 보안 10, 운영 7 |
| Health Endpoint Monitoring | NFR-07 "5분마다 첫 화면 열어 보기"의 대상. 상태 창구 1개라 운영·비용 10. 기능 7: 운영 요구만 맡음 |
| Valet Key (읽기 한정) | 사진 저장소를 비공개로 두고 짧은 기한 주소로만 보여 줌. 서버가 사진을 대신 내려 주지 않아 성능 8. 쓰기는 아래 트레이드오프 참고. 덧붙임: AI 작업자도 같은 주소 방식 재사용 가능 |
| Retry | 지문값 불일치 때 자동 한 번 더 올리기(FR-06), 연결 회복 뒤 자동 올리기(FR-05)가 요구사항 그대로. 확정은 두 번 눌러도 1건(같은 요청 키). 덧붙임: AI 재시도에도 재사용 |
| Gateway Offloading | https 종료를 앞단(부하 분산기 또는 리버스 프록시)에 맡김(NFR-14). 앱 코드에서 인증서를 다루지 않음. 기능 7 |
| External Configuration Store | 설정 중앙 저장소는 2인 팀에 과함. MVP는 환경 변수로 충분(시계 바꿔 끼우기 스위치 포함). 운영자가 늘면 도입 |
| Rate Limiting | 링크 32자 이상이라 추측 공격 위험이 낮고, 5장 상한은 업무 규칙으로 이미 막음. 공개 운영 때 도입 |
| Circuit Breaker | 외부 의존이 카카오 하나뿐이고 실패 때 "다시 시도" 안내가 요구사항. 시간 제한(timeout)만으로 충분 |
| Queue-Based Load Leveling | 화면용 사본 만들기를 큐로 빼면 확장성 9지만 2인 팀 3일에 운영 부담 큼. AI 비교 도입 때 다시 봄 |
| Cache-Aside | 동시 20명 규모에서 효과 없음. 확정 사진은 바뀌지 않아 캐시 일관성 문제는 작으므로 접속이 늘면 쉽게 붙일 수 있음 |
| Backends for Frontends | 앱용·웹용 서버를 나누면 같은 기록 데이터의 주인이 둘이 됨(ES 4.5에서 이미 기각). 라우터 경로 구분으로 대신함 |
| Event Sourcing | 확정 잠금·응답 쌓기는 "수정 금지 테이블 + 덧붙이기만"으로 충분. 상태를 사건 재생으로 만드는 방식은 운영 2점 |

### 서비스 안쪽 구조 (클라우드 패턴과 별개)

- 설계 아키텍처 패턴은 Layered Architecture (DIP) 고정(`python-layered-architecture-guide.md` §3·§4)  
- 서비스 2개를 같은 코드 저장소·같은 배포 안의 패키지 2개(`record`, `delivery`)로 두고,  
  각 패키지가 domain / application / infrastructure / presentation 계층을 가짐  
- 칸막이 규칙: `delivery`는 `record`의 안쪽 코드를 직접 가져오지 않고, `record`가 내놓는 읽기 전용 포트만 씀  
  (Anti-Corruption Layer 적용 지점). 다이어그램과 설명은 포트 이름 기준으로 적음(`python-comment-guide.md` §8)  
- 주요 포트(이름은 클래스 설계 단계에서 확정): 신원 제공자 포트(카카오), 사진 저장 포트, 시계 포트, 기록 읽기 포트  
- 사진 키 참조 규칙: DB와 서비스 사이 주고받는 값에는 사진 파일이 아니라 저장소 키만 실음. 이유는 원본 불변(NFR-12)과  
  DB 크기 관리이며, 메시지 흐름이 없는 MVP에서는 Claim Check 패턴이 아니라 데이터 규칙으로만 둠(채점 대상 아님).  
  덧붙임: 이 규칙을 지키면 나중에 AI 작업자도 키만 받아 사진을 읽을 수 있음(마법사 `pattern-ai-evaluation.md` 8장)

## 패턴 조합 검증

### 시너지 분석

| 조합 | 시너지 효과 |
|------|------------|
| Federated Identity + Gatekeeper | 카카오가 "누구인지"를 확인하고, 앱 안 검사 계층이 "이 기록·링크에 손댈 수 있는지"를 매 요청 다시 검사 |
| Compute Resource Consolidation + Anti-Corruption Layer | 한 덩어리로 배포하되 읽기 포트로 칸막이를 지켜, 배포 2개로 나눌 때 포트 구현만 원격 호출로 바꿈 |
| Valet Key(읽기) + Gatekeeper | 사진 주소는 검사 계층을 통과한 요청에만, 짧은 기한으로 발급. 링크 묶인 계정 밖으로 사진이 새지 않음 |
| Retry + 같은 요청 키(멱등) | 확정·올리기를 다시 보내도 1건만 남음. 자동 다시 올리기가 중복 사진을 만들지 않음 |
| Static Content Hosting + Gateway Offloading | 임대인 웹 화면 파일과 서버 창구가 같은 https 앞단 뒤에 놓여 인증서·도메인 관리가 1곳 |
| Health Endpoint Monitoring + 실패 알림(NFR-09) | 바깥 확인 실패와 앱 안 오류를 같은 팀 메신저 1곳으로 모음 |

### 충돌 분석

| 조합 | 충돌 원인 | 대응 방안 |
|------|----------|----------|
| Valet Key(쓰기) + 서버 지문값 계산(FR-05, NFR-24) | 앱이 저장소에 바로 올리면 서버가 받은 파일로 지문값을 계산하고 5장·로그인 검사를 하는 흐름이 둘로 쪼개짐 | MVP는 올리기를 서버 경유로 둠. 쓰기 쪽 Valet Key는 Phase 2에서 검증 뒤 도입 |
| Retry + 확정 잠금 | 확정 요청을 다시 보내면 잠금이 두 번 걸리거나 오류로 보일 수 있음 | 확정 요청에 같은 요청 키를 실어 두 번째는 첫 결과를 그대로 돌려줌 |
| Static Content Hosting + 카카오 웹 로그인 돌아올 주소 | 화면 주소와 서버 주소가 다르면 돌아올 주소 등록·쿠키 범위가 꼬임 | 같은 도메인 아래 경로로 나눔(화면 `/`, 서버 `/api`). 물리 설계에서 확정 |
| Compute Resource Consolidation + 사진 올리기 집중 | 사진 올리기(2MB × 여러 장)가 임대인 열람 응답을 늦출 수 있음 | 동시 20명 실측(NFR-15)으로 확인. 문제가 보이면 Phase 2의 쓰기 Valet Key로 옮김 |

- 최종 조합 판단: 충돌 4건 모두 대응이 있고, 대응 중 새 장치를 요구하는 것은 없음. MVP 조합 9개 유지

## 트레이드오프 분석

| 패턴 | 얻는 것 | 잃는 것 | 수용 근거 |
|------|---------|---------|----------|
| Federated Identity | 비밀번호 보관 없음, 임차인·임대인 같은 로그인 | 카카오 장애 때 로그인 불가, 카톡 없는 임대인 이탈 | 필수 기능 2. 전화번호 로그인 버튼은 누른 수만 셈(팀 결정 22번) |
| Compute Resource Consolidation | 배포·로그·설정 1벌, 서비스 사이 호출 실패 없음 | 한 곳이 느려지면 전체가 느려짐, 칸막이를 코드 검사로 지켜야 함 | 2인 팀·3일. 팀 결정 2번 확정 |
| Anti-Corruption Layer | 카카오 응답 모양이 바뀌어도 안쪽이 안 바뀜, 나중에 배포 분리 쉬움 | 포트·어댑터 파일이 늘어남 | Python 표준 구조가 이미 같은 모양이라 추가 비용 작음 |
| Static Content Hosting | 서버 부담 없음, 배포 단순 | 화면이 서버 시간을 따로 모름(시각 표시는 서버 값만 씀) | 임대인 웹은 설치 없는 화면이라 정적 배포가 맞음 |
| Gatekeeper (앱 안) | 링크 묶기·폐기·응답 뒤 막기·주인 확인을 한 곳에서 검사 | 별도 서버 Gatekeeper보다 격리가 약함 | NFR-10·11 거절 100%가 목표. 별도 서버는 일정상 불가 |
| Health Endpoint Monitoring | 바깥 확인 도구가 볼 곳이 생김 | 상태 창구가 DB까지 볼지 정해야 함 | NFR-07. DB·저장소 연결만 가볍게 확인 |
| Valet Key (읽기) | 사진이 서버를 거치지 않아 임대인 화면이 빠름, 저장소는 비공개 유지 | 주소가 기한 안에 다른 사람에게 넘어가면 그동안은 열림 | 기한을 짧게(분 단위, 값은 API 설계에서) 두고 검사 통과 뒤에만 발급 |
| Retry | 연결이 나쁜 입주 날에도 사진이 결국 올라감 | 중복 요청 처리 규칙이 필요 | FR-05·06 요구 그대로. 같은 요청 키로 중복 막음 |
| Gateway Offloading | 앱 코드에서 인증서 관리 제거 | 앞단 장치 1개 추가 | NFR-14 https 필수. AWS 관리형 인증서로 비용 작음 |

사진 올리기 방식 비교 (MVP 결정의 핵심 트레이드오프)

| 선택지 | 장점 | 단점 | 판단 |
|-------|------|------|------|
| A. 서버 경유 올리기 | 서버가 받은 파일로 지문값 계산·받은 시각 기록·5장·로그인 검사를 한 요청에서 끝냄(FR-05, NFR-24 그대로) | 사진이 서버를 한 번 지나 서버 부담. 2MB × 동시 20명은 감당 범위로 봄 `[가정]` | **MVP 채택** |
| B. 저장소 바로 올리기(Valet Key 쓰기) | 서버 부담 없음, 큰 규모에 유리 | 올릴 주소 받기 → 올리기 → 서버 확인 3단계. 지문값을 저장소가 대조하므로 "서버가 받은 파일로 계산"을 다시 정의해야 하고, 확인 요청 누락 때 고아 파일이 생김 | Phase 2. 3단계 흐름이 FR-05·NFR-24를 모두 지키는지 시험 뒤 |

- B안에서 저장소의 SHA-256 대조 기능으로 지문값 불일치를 막을 수 있는지는 이번에 확인하지 않음 `[확인 필요]`

## 서비스별 패턴 적용 매핑

| 서비스 | 적용 패턴 | 적용 이유 | 관련 유저스토리 |
|--------|----------|----------|---------------|
| 공통(배포 1개) | Compute Resource Consolidation, Gateway Offloading, Health Endpoint Monitoring | 서버 1덩어리, https 앞단, 바깥 상태 확인 | NFR-REC-040, NFR-REC-080 |
| 기록(REC) 회원 구역 | Federated Identity, Anti-Corruption Layer | 카카오 로그인 앱·웹 2갈래, 계정 구분 번호만 번역해 저장 | UFR-REC-010, 020, 180, NFR-REC-050 |
| 기록(REC) 집·촬영 | Retry, Gatekeeper | 자동 다시 올리기, 로그인·5장·지문값 검사 | UFR-REC-030 ~ 120, NFR-REC-010, 030 |
| 기록(REC) 확정·추가·퇴거 | Gatekeeper, Retry(같은 요청 키) | 주인·잠금 재검사, 확정 두 번 눌러도 1건, 7일 마감은 시계 포트로 계산 | UFR-REC-130 ~ 150, 170, 190 ~ 240, NFR-REC-020, 060, 090 |
| 기록(REC) 보기 | Valet Key(읽기) | 모아 보기·비교 화면의 사진을 짧은 기한 주소로 | UFR-REC-160, 220, NFR-REC-070 |
| 전달확인(DLV) 링크 | Gatekeeper, Anti-Corruption Layer | 링크 묶기·폐기·풀기·응답 뒤 막기 검사, 기록은 읽기 포트로만 | UFR-DLV-010 ~ 030, 050, 080, 110, NFR-DLV-010 |
| 전달확인(DLV) 임대인 웹 | Static Content Hosting, Federated Identity, Valet Key(읽기) | 설치 없는 화면, 카카오 웹 로그인, 사진 짧은 기한 주소 | UFR-DLV-040, 060, 070, 100, NFR-DLV-020, 030 |
| 전달확인(DLV) 상태 | Gatekeeper | 기록 주인만 상태 조회, 6단계는 볼 때 계산 | UFR-DLV-090 |

- 유저스토리 47개(UFR 35 + NFR 12)가 위 표에 모두 한 번 이상 들어감  
- UFR-REC-230(통상 손모 안내)·240(PDF 내보내기)은 C 등급이라 위 행의 공통 검사(Gatekeeper)만 받고 전용 패턴은 없음  
  (240은 PDF를 만들면 화면용 사본과 같은 저장 포트를 씀)

## 서비스별 패턴 적용 설계 (Mermaid)

### MVP 전체 구조

```mermaid
graph TB
    subgraph Client["사용자 화면"]
        TenantApp["임차인 앱<br/>안드로이드 설치 파일<br/>앱 카메라, 사진 줄이기, 위치값 빼기<br/>(Retry: 자동 다시 올리기)"]
        LandlordWeb["임대인 웹<br/>(Static Content Hosting)"]
    end

    subgraph Edge["https 앞단 (Gateway Offloading)"]
        TLS["https 종료<br/>화면 경로 / , 서버 경로 /api"]
    end

    subgraph Server["방증 서버 1개 (Compute Resource Consolidation)"]
        Guard["공통 검사 계층 (Gatekeeper)<br/>로그인, 기록 주인, 링크 묶인 계정, 잠금 상태"]
        Health["상태 확인 창구<br/>(Health Endpoint Monitoring)"]
        subgraph REC["기록 서비스 record"]
            RecApp["회원, 집, 촬영, 확정, 추가, 퇴거, 비교"]
        end
        subgraph DLV["전달확인 서비스 delivery"]
            DlvApp["링크, 메시지 초안, 열람, 응답, 상태"]
        end
        ReadPort["기록 읽기 포트<br/>(Anti-Corruption Layer, 읽기만)"]
        IdPort["신원 제공자 포트<br/>(Anti-Corruption Layer)"]
    end

    Kakao["카카오 로그인<br/>(Federated Identity)"]
    DB[("관계형 DB<br/>하루 1회 백업")]
    S3[("사진 저장소 비공개<br/>이전 판 보관")]
    Monitor["바깥 확인 도구<br/>5분마다"]
    Messenger["팀 메신저<br/>실패 알림"]

    TenantApp --> TLS
    LandlordWeb --> TLS
    TLS --> Guard
    Guard --> RecApp
    Guard --> DlvApp
    DlvApp --> ReadPort
    ReadPort --> RecApp
    RecApp --> IdPort
    IdPort --> Kakao
    RecApp --> DB
    DlvApp --> DB
    RecApp -- "서버 경유 올리기<br/>지문값 계산" --> S3
    RecApp -. "짧은 기한 읽기 주소 발급<br/>(Valet Key)" .-> TenantApp
    DlvApp -. "짧은 기한 읽기 주소 발급<br/>(Valet Key)" .-> LandlordWeb
    TenantApp -. "사진 읽기" .-> S3
    LandlordWeb -. "사진 읽기" .-> S3
    Monitor --> Health
    Monitor --> Messenger
    Server -- "올리기·확정·로그인 실패" --> Messenger
```

- 서버 종류(컴퓨팅 서비스), DB 제품, 앞단 장치 종류는 물리 아키텍처 단계에서 정함. 이 그림은 패턴의 위치만 보임  
- 퇴거·확인 알림은 앱이 휴대폰에 예약하므로 서버 쪽 알림 발송 장치가 그림에 없음(팀 결정 3번)

### 칸막이와 의존 방향 (Layered DIP)

```mermaid
graph LR
    subgraph delivery["delivery 패키지"]
        DP["presentation"] --> DA["application"]
        DA --> DD["domain"]
        DI["infrastructure"] --> DA
    end
    subgraph record["record 패키지"]
        RP["presentation"] --> RA["application"]
        RA --> RD["domain"]
        RI["infrastructure"] --> RA
        RRead["기록 읽기 포트<br/>공개 창구"]
    end
    DA -- "읽기만" --> RRead
    RRead --> RA
```

- `delivery`가 `record`에 닿는 길은 기록 읽기 포트 하나뿐임. 쓰기 길이 없어 "받기만" 규칙을 구조로 지킴  
- 배포를 2개로 나누는 날(Phase 2) 이 포트의 구현만 원격 호출 어댑터로 바꿈

## Phase별 구현 로드맵

```mermaid
flowchart LR
    P1["Phase 1 MVP<br/>v1.0 한 바퀴 12-14<br/>패턴 9개, 대부분 설정 수준"]
    P2["Phase 2 확장<br/>v1.1 시범 운영 2027 상반기 가설<br/>쓰기 Valet Key, Rate Limiting,<br/>Circuit Breaker, 설정 저장소,<br/>필요 시 배포 2개 + 발행·구독"]
    P3["Phase 3 고도화<br/>v1.x AI 판단 이후, v2 사업 시범<br/>Queue-Based Load Leveling,<br/>Cache-Aside, AI 파이프라인 서비스"]
    P1 -- "시험 숫자와 실측<br/>동시 20명, 사진 올리기 5초" --> P2
    P2 -- "임대인 접속 증가,<br/>퇴거 비교 기록 누적" --> P3
```

### Phase 1: MVP

- 기간: 오늘(12-11) ~ 12-14 v1.0 한 바퀴. 목표는 PRD 11장 완료 기준(입주 촬영 → 퇴거 비교가 한 번에 돎)  
- 원칙: 새 장치를 만들지 않고 프레임워크·AWS 기본 기능으로 끝나는 것만. 각 패턴 작업량은 `[가정]`

| 순서 | 패턴 | MVP에서 하는 일 | 작업량 `[가정]` | 관련 일정 |
|:---:|------|---------------|:---:|------|
| 1 | Compute Resource Consolidation + Anti-Corruption Layer | 저장소 1개에 `record`·`delivery` 패키지, 기록 읽기 포트 1개 | 0.5일 | 서버 뼈대(가장 먼저) |
| 2 | Federated Identity | 카카오 로그인 앱·웹 연결, 계정 구분 번호만 저장 | 0.5일 | v0.5 준비(카카오 등록) |
| 3 | Gatekeeper | 공통 검사 함수(로그인·주인·잠금·링크 묶음)를 모든 쓰기 창구에 붙임 | 0.5일 | Sprint 1 |
| 4 | Retry | 앱: 지문값 불일치 1회 자동 다시 올리기, 연결 회복 뒤 올리기. 서버: 확정 같은 요청 키 | 0.5일 | Sprint 1 ~ 2 |
| 5 | Valet Key (읽기) | 비공개 사진 저장소 + 짧은 기한 읽기 주소 발급 | 2시간 | Sprint 1 |
| 6 | Static Content Hosting | 임대인 웹 화면 파일을 정적 저장소에 올림 | 2시간 | Sprint 1 |
| 7 | Gateway Offloading | 앞단에서 https 종료, 관리형 인증서 | 2시간 | 배포 때 |
| 8 | Health Endpoint Monitoring | 상태 확인 창구 1개 + 바깥 확인 도구 연결 | 1시간 | 시험 기간 시작 전 |

- 지키는 순서: 1 → 2 → 3이 막히면 나머지는 의미가 없음. 5 ~ 8은 하루 안에 끝나는 설정 일  
- 줄이는 규칙(PRD 11장과 같음): 12-14에 막히면 8 → 7 → 6 순으로 수동 운영으로 대체 가능. 1 ~ 5는 줄이지 않음  
- 함께 지킬 것: 사진 저장소 이전 판 보관과 DB 백업(NFR-08, 12-13까지 복구 1회), 시계 포트(NFR-13)

### Phase 2: 확장

- 시점: v1.1 시범 운영(PRD 11장, 2027년 상반기 가설). 들어가는 조건은 시험 숫자와 실측 결과

| 패턴 | 도입 조건 (이것이 보이면) | 하는 일 |
|------|----------------------|--------|
| Valet Key (쓰기) | 동시 올리기 실측에서 서버가 NFR-01 5초를 못 지킴, 또는 사용자 증가 | 저장소 바로 올리기 + 서버 확인 단계. FR-05·NFR-24를 모두 지키는지 먼저 시험 |
| Rate Limiting | 공개 운영 시작(링크가 넓게 퍼짐) | 링크 열기·로그인·올리기 창구에 요청 수 제한 |
| Circuit Breaker | 카카오 장애가 로그인 실패 알림으로 반복 확인 | 카카오 호출 차단기 + "잠시 뒤 다시" 안내 |
| External Configuration Store | 운영 환경이 2개 이상, 설정 변경이 잦아짐 | 환경 변수에서 설정 저장소로 옮김 |
| 배포 2개 + Publisher-Subscriber | 임대인 접속이 늘어 열람 처리 부담이 커짐(ES 4.5 C안 전환 조건) | 기록 읽기 포트를 원격 호출로, 확정 사건을 발행·구독으로 |
| (참고) 서비스 3개 | 구글 등 로그인 수단을 늘림(ES 4.5 D안 전환 조건) | 회원 구역을 따로 떼어 냄 |

- 같은 시기에 할 운영 일(패턴 아님): 보관 기간 끝남·탈퇴 기록 지우기 작업(NFR-20, 팀 결정 10번), 서비스 종료 때 내려받기(NFR-26)

### Phase 3: 고도화

- 시점: v1.x AI 판단(실제 퇴거 비교 기록이 쌓인 뒤) ~ v2 사업 시범(2028년 가설). 날짜는 PRD 가설을 그대로 씀

| 패턴 | 도입 조건 | 하는 일 |
|------|---------|--------|
| Queue-Based Load Leveling | AI 같은 각도 안내·비교 보조 도입 결정(마법사 판단), 화면용 사본 만들기가 응답을 늦춤 | 사진 처리 작업을 큐로 빼서 따로 처리 |
| Cache-Aside | 임대인 열람 화면 응답이 NFR-02 3초를 넘김 | 확정 사진 목록·작은 사본 캐시. 확정 사진은 바뀌지 않아 무효화 부담 작음 |
| AI 파이프라인 서비스 | 위와 같음 | Python/FastAPI 별도 서비스로 두고 기록 읽기 포트만 씀(AI 서비스는 스택과 무관하게 Python/FastAPI) |
| Backends for Frontends (다시 봄) | 중개사·임대관리업체 화면 등 성격이 다른 세 번째 화면이 생김 | 그 화면 전용 창구만 둠 |

- AI 서비스 도입 시 패턴 묶음(마법사 제안): Asynchronous Request-Reply, Queue-Based Load Leveling, Anti-Corruption Layer,  
  Gatekeeper, External Configuration Store(+ 외부 AI면 Circuit Breaker·Rate Limiting). 상세는 `pattern-ai-evaluation.md`  
- 마법사는 이 묶음을 Phase 2에 넣자고 요청했으나 아키는 Phase 3에 둠. 이유: 이 문서의 Phase 2는 PRD 11장 v1.1 시범 운영이고,  
  AI 도입 판단(v1.x)은 그 뒤 "퇴거 비교 기록이 쌓인 뒤"로 정해져 있음. 묶음 내용에는 이견 없음. 클로니 통합 때 확인 요청  
- Event Sourcing은 Phase 3에서도 기본안에 넣지 않음. 제3자 시점확인 등 사업화 과제에서 변경 이력 요구가 커지면 다시 평가

## AI 관점 평가 (마법사)

마법사 평가는 docs/design/pattern-ai-evaluation.md 참조, 통합 예정

## 기대 효과 및 검증 계획

| 지표 | 현재 (예상) | 목표 | 검증 방법 |
|------|-----------|------|----------|
| 사진 올리기 응답시간 | 미측정 | 2MB 1장 LTE 5초 이내, 10장 중 9장 이상(NFR-01) | 12-12 기기 시험에서 앱 로그로 실측 |
| 화면 첫 표시 | 미측정 | 3초 이내(NFR-02) | 체크리스트·모아 보기·임대인 첫 화면을 휴대폰에서 시간 측정 |
| 확정 처리 | 미측정 | 사진 30장 기준 3초 이내(NFR-03) | 확정 창구 응답 시간 로그 |
| 처리량 | 미측정 | 동시 20명 사진 올리기에서 위 3개 목표 유지(NFR-15) | 8회차 전 1회 실측(가짜 사진·가짜 계정) |
| 가용성 | 미측정 | 하루 실패 시간 15분 이하, 약 99%(NFR-07) | 바깥 확인 도구 5분 간격 기록(12-11 ~ 12-16) |
| 기록 손실 | 미측정 | 올린 사진·확정 기록 손실 0건(NFR-08) | 12-13까지 시험 자료로 복구 1회 |
| 접근 통제 | 미측정 | 링크·주인·잠금 위반 요청 거절 100%(NFR-10·11·12) | 가디언 경계값 시험 목록으로 거절 확인 |

## 남은 확인과 다음 단계로 넘기는 것

- `[확인 필요]` 저장소 바로 올리기(Phase 2)에서 SHA-256 대조로 FR-05·NFR-24를 모두 지킬 수 있는지  
- `[가정]` 서버 경유 올리기가 동시 20명·2MB에서 NFR-01을 지킨다는 판단. 실측 전임  
- 물리 아키텍처 단계로 넘김: 컴퓨팅 서비스 종류, DB 제품, 앞단 장치(부하 분산기 또는 리버스 프록시), 도메인과 경로 나누기  
- API 설계 단계로 넘김: 읽기 주소 기한 값, 같은 요청 키 규칙, 상태 확인 창구 응답 모양  
- 위험: 서버 코드 저장소가 아직 없어(12-11 기준) Phase 1 순서 1 ~ 3이 Sprint 1 일정의 가장 큰 위험임
