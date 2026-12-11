# 전달확인 서비스(delivery-service) 데이터 설계서

- 작성: 아키(소프트웨어 아키텍트) / 2026-12-11 / 설계 Phase 2 Step 4 데이터 설계  
- 입력: `docs/design/class/delivery-service.puml`(도메인 Entity·DeliveryRepositoryPort·RecordReaderPort),  
  `docs/design/api/delivery-service-api.yaml`, `docs/design/sequence/inner/delivery-*.puml`,  
  `docs/design/logical-architecture.md`, `docs/design/pattern-definition.md`  
- 산출물: 이 문서, `delivery-service-erd.puml`, `delivery-service-schema.md`

## 데이터설계 요약

| 항목 | 내용 |
|------|------|
| DBMS | PostgreSQL 15 이상. 기본 제안 `[가정]`: 기록 서비스와 같은 인스턴스, 다른 스키마(물리 설계 확정, 근거: `record-service.md` 1장) |
| 소유 경계 | 스키마 `dlv` + 접속 계정 `dlv_app`. `rec` 스키마 권한 없음, 서비스 간 FK·조인 없음 |
| 테이블 | 6개: share_link, delivery_line, access_step_line, view_summary, response_line, idempotency_result |
| Entity 대응 | 클래스 도메인 Entity 5개(ShareLink, DeliveryLine, AccessStepLine, ViewSummary, ResponseLine) 1:1. ResponseTargetValue는 response_line에 펼침 |
| 포트 계약 테이블 | idempotency_result 1개(같은 요청 키 결과 최소 24시간 보관) |
| 기록 데이터 접근 | 테이블 없음. RecordReaderPort(읽기만)로 확정 기록 Snapshot을 받아 쓰고 저장하지 않음 |
| 쌓기만 | 보낸 줄·단계 줄·응답 줄은 UPDATE·DELETE 트리거 거절(NFR-12) |
| 저장하지 않는 값 | 임대인 상태 6단계, 응답 없음 판정, 메시지 초안(계산 값, P5) |
| 캐시 | MVP 없음(`cache-db-design.md`) |
| 검증 상태 | 스키마 SQL 실행·PlantUML 검사 모두 도구 부재로 못 함. 손 점검만 함(8장) |

## 1. 소유 경계와 기록 서비스 연결

| 구분 | 방식 | 근거 |
|------|------|------|
| 기록 번호(record_id) | 값만 저장, FK 없음 | 데이터독립성원칙. 기록 존재·주인·확정 여부는 RecordReaderPort.read_owner로 요청마다 확인 |
| 회원 번호(member_id, bound_member_id) | 값만 저장, FK 없음 | 회원 데이터 주인은 기록 서비스. 공통 검사 계층이 넘긴 로그인 회원 번호를 그대로 담음 |
| 응답 대상 사진·추가 기록 번호 | 값만 저장, FK 없음 | 확정 기록은 바뀌지 않으므로 값 참조로 충분 |
| 확정 기록 내용 | 저장하지 않음(복사본 테이블 없음) | 열람·상태 보기 때마다 읽기 포트로 읽음. 동시 20명 규모라 복사·캐시 불필요(P8) |
| DB 계정 | `dlv_app`은 `dlv`만, `rec_app`은 `rec`만 | 같은 인스턴스여도 권한으로 칸막이를 DB가 강제(NFR-17) |

- MVP는 같은 프로세스 안 호출(InProcessRecordReader)이라 전달확인 요청 처리 중 기록 쪽 읽기는  
  기록 서비스 연결(`rec_app`)로 수행됨. 전달확인 저장소는 `dlv_app` 연결만 가짐
- 배포 분리(Phase 2) 때는 스키마 `dlv`만 다른 인스턴스로 옮기면 되고, FK가 없어 옮기는 순서 제약이 없음

## 2. 테이블 목록과 Entity 대응

| 테이블 | 클래스 Entity | 설명 | 주요 규칙 |
|-------|-------------|------|----------|
| share_link | ShareLink | 기록별 공유 링크와 묶인 임대인 계정 | 기록당 사용 중 1개, 토큰 유일, DELETE 거절 |
| delivery_line | DeliveryLine | 보냈다고 남긴 줄(1번째·2번째) | 쌓기만 |
| access_step_line | AccessStepLine | 링크 열기·로그인 단계·다른 계정 시도 | 쌓기만 |
| view_summary | ViewSummary | 링크·회원별 열람 요약 | (link_id, member_id) 1줄, 열람마다 횟수 +1 |
| response_line | ResponseLine + ResponseTargetValue | 확인·이의 응답 | 쌓기만, 이의 사진은 키 목록만 |
| idempotency_result | (IdempotencyScope, 포트 계약) | 같은 요청 키 첫 결과 | PK (member_id, operation_id, idem_key) |

- Entity가 아닌 도메인 클래스(DefectFact, MessageDraftText, StageResult)는 계산 값이라 테이블 없음
- `idempotency_result`는 DeliveryRepositoryPort의 `find_idempotent_result`, `append_delivery`, `append_response`가  
  "줄 저장과 같은 요청 키 결과를 한 트랜잭션으로 저장"을 계약으로 요구하므로 둠(기록 서비스와 같은 이유)

## 3. 테이블 상세

### 3.1 share_link

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| link_id | UUID | O | PK |
| record_id | UUID | O | 기록 번호(참조 값) |
| token | VARCHAR(64) | O | 링크 값. 유일, `^[A-Za-z0-9_-]{32,64}$`(API 패턴) |
| created_at | TIMESTAMPTZ | O | 만든 시각 |
| revoked_at | TIMESTAMPTZ | - | 폐기 시각. NULL이면 사용 중 |
| bound_member_id | UUID | - | 처음 열람해 묶인 임대인 회원 번호 |
| bound_at | TIMESTAMPTZ | - | 묶은 시각. bound_member_id와 함께 움직임(CHECK) |

- 사용 중 판정(ShareLink.is_active)은 `revoked_at IS NULL`
- 링크 1회용 값(nonce)은 로그인 state 문자열에만 실리고 저장하지 않음(클래스 link_rules 기준)

### 3.2 delivery_line

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| delivery_id | UUID | O | PK |
| record_id | UUID | O | 기록 번호(참조 값). 상태 보기 조회용으로 링크와 별도 보관 |
| link_id | UUID | O | FK → share_link |
| channel | VARCHAR(10) | O | KAKAOTALK, SMS, OTHER |
| round | VARCHAR(10) | O | FIRST, SECOND(1번째·2번째 전달) |
| sent_at | TIMESTAMPTZ | O | 보냈다고 남긴 시각(NFR-REC-090) |

### 3.3 access_step_line

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| step_line_id | BIGINT IDENTITY | O | PK(저장용 대리키, 클래스에 없는 열) |
| link_id | UUID | O | FK → share_link |
| step | VARCHAR(30) | O | AccessStep 7개 값 |
| member_id | UUID | - | 로그인 뒤 단계만 값 있음 |
| occurred_at | TIMESTAMPTZ | O | 단계 발생 시각 |

- AccessStepLine에는 식별 필드가 없어 쌓기만 하는 줄의 PK로 대리키를 둠. 같은 시각 같은 단계가 여러 번  
  나올 수 있어 자연키를 만들 수 없음
- 링크 미리보기 접속(메신저 미리보기)은 LINK_OPENED 줄을 쌓지 않음(앱 규칙, landing_rules)

### 3.4 view_summary

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| link_id / member_id | UUID / UUID | O | 복합 PK |
| first_viewed_at | TIMESTAMPTZ | O | 처음 열람 시각(단계별 지표 "로그인한 임대인이 열람한 기록") |
| last_viewed_at | TIMESTAMPTZ | O | 마지막 열람 시각 |
| view_count | INTEGER | O | 열람 횟수(1 이상) |

- 기록 주인의 미리보기(OWNER_PREVIEW)와 로그인 전 접속은 넣지 않음. 열람 지표가 부풀지 않게 함
- 갱신(upsert)이 있는 유일한 테이블임. first_viewed_at은 갱신 문장에서 건드리지 않음

### 3.5 response_line

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| response_id | UUID | O | PK |
| link_id | UUID | O | FK → share_link |
| member_id | UUID | O | 응답한 임대인 회원 번호 |
| kind | VARCHAR(15) | O | ACKNOWLEDGED, OBJECTION |
| target_scope | VARCHAR(5) | O | ALL, ITEM |
| target_section | VARCHAR(10) | - | FIRST, ADDITION. ITEM이면 필수(CHECK) |
| target_space_code | VARCHAR(20) | - | 공간 코드 |
| target_photo_no / target_addition_id | UUID | - | 기록 서비스 사진·추가 기록 번호(참조 값) |
| text | VARCHAR(300) | - | 의견 글(API maxLength 300) |
| photo_keys | TEXT[] | O | 이의 사진 저장 키 목록(빈 배열 기본) |
| responded_at | TIMESTAMPTZ | O | 응답 시각 |

- ResponseTargetValue는 ResponseLine에 포함된 값 객체라 같은 줄에 `target_` 접두어로 펼침
- 이의 사진 키는 목록 길이가 짧고 따로 조회하지 않아 배열 열로 둠(별도 테이블 추가 안 함)

### 3.6 idempotency_result

- 기록 서비스와 같은 모양(`record-service.md` 3.7). operation_id 값은 `recordDelivery`, `submitLandlordResponse`

## 4. 인덱스

| 인덱스 | 대상 | 쓰는 곳 |
|-------|------|--------|
| uq_share_link_token | share_link(token) | find_link_by_token |
| uq_share_link_active | share_link(record_id) WHERE revoked_at IS NULL | find_active_link_by_record, save_link_if_absent, reissue 동시성 |
| ix_share_link_record | share_link(record_id, created_at DESC) | 기록 기준 조회(has_responses, find_view_summary, find_responses, find_other_account_attempts) |
| ix_delivery_line_record | delivery_line(record_id, sent_at) | find_deliveries |
| ix_access_step_line_link | access_step_line(link_id, step, occurred_at) | find_other_account_attempts |
| ix_response_line_link | response_line(link_id, member_id, responded_at) | has_responses, find_responses |
| ix_idempotency_created | idempotency_result(created_at) | 24시간 지난 줄 정리 |

## 5. 쌓기만·불변 규칙(DB 2번째 겹)

| 대상 | 거절하는 변경 | 허용하는 변경 |
|------|-------------|-------------|
| delivery_line, access_step_line, response_line | UPDATE, DELETE | INSERT만 |
| share_link | DELETE, 번호·기록 번호·토큰·생성 시각 변경, 폐기 되돌리기, 응답 있을 때 폐기·계정 풀기 | 폐기 시각 처음 넣기, 계정 묶기, 응답 없을 때 계정 풀기 |
| view_summary | (트리거 없음) | upsert. 지우기 권한은 계정에 주지 않음 |

- 트리거 오류 메시지 머리: `APPEND_ONLY:`, `LANDLORD_ALREADY_RESPONDED:`. 저장소 구현이 DeliveryError로 번역  
  (reissue는 None, unbind는 False를 돌려주는 포트 계약에 맞춤)

## 6. 포트 메서드 ↔ 테이블·인덱스 대응 점검

| 포트 메서드 | 테이블 | 문장 | 인덱스·제약 | 판정 |
|-----------|-------|------|-----------|:---:|
| find_active_link_by_record | share_link | SELECT WHERE revoked_at IS NULL | uq_share_link_active | 대응 |
| find_link_by_token | share_link | SELECT | uq_share_link_token | 대응 |
| save_link_if_absent | share_link | INSERT ON CONFLICT DO NOTHING + SELECT | uq_share_link_active | 대응 |
| reissue_link_atomically | share_link | 한 트랜잭션: 폐기 UPDATE + 새 INSERT. 응답 있음이면 트리거 거절 → None | uq_share_link_active, tg_share_link_guard | 대응 |
| unbind_viewer_if_no_response | share_link | 조건부 UPDATE. 응답 있음이면 트리거 거절 → False | tg_share_link_guard | 대응 |
| bind_viewer_if_unbound | share_link | UPDATE WHERE bound_member_id IS NULL. 0줄이면 False | pk_share_link | 대응 |
| upsert_view | view_summary | INSERT ON CONFLICT DO UPDATE | pk_view_summary | 대응 |
| append_access_step | access_step_line | INSERT | pk_access_step_line | 대응 |
| find_idempotent_result | idempotency_result | SELECT | pk_idempotency_result | 대응 |
| append_delivery | delivery_line, idempotency_result | 한 트랜잭션 INSERT 2개 | pk_delivery_line, pk_idempotency_result | 대응 |
| append_response | response_line, idempotency_result | 한 트랜잭션 INSERT 2개 | pk_response_line, pk_idempotency_result | 대응 |
| has_responses | response_line + share_link | EXISTS(링크 조인, 같은 서비스 안) | ix_share_link_record, ix_response_line_link | 대응 |
| find_deliveries | delivery_line | SELECT WHERE record_id | ix_delivery_line_record | 대응 |
| find_view_summary | view_summary + share_link | 사용 중 링크의 묶인 계정 요약 1줄 | ix_share_link_record, pk_view_summary | 대응 |
| find_responses | response_line + share_link | SELECT WHERE record_id [AND member_id] | ix_share_link_record, ix_response_line_link | 대응 |
| find_other_account_attempts | access_step_line + share_link | SELECT occurred_at WHERE step = OTHER_ACCOUNT_ATTEMPT | ix_access_step_line_link | 대응 |
| RecordReaderPort.read_confirmed / read_owner | (없음) | 기록 서비스 내부 계약 호출 | - | 테이블 없음이 맞음 |
| PhotoStoragePort.save_objection_photo | (없음) | 사진 저장소. 키는 응답 때 photo_keys에 저장 | - | 대응 |

- 조인은 모두 `dlv` 스키마 안에서만 일어남(share_link ↔ 줄 테이블). 서비스 간 조인 없음
- 올렸지만 응답에 쓰이지 않은 이의 사진 키는 DB에 남지 않음. 저장소 정리 규칙은 보관 기간 결정(팀 결정 대기 17번) 뒤 정함

## 7. 데이터 보관·백업

- 백업: 기록 데이터와 같은 인스턴스·같은 주기(하루 1회, NFR-08)
- 임대인 응답 보관 주체·삭제 요청 처리: 팀 결정 대기 17번 `[가정]`. 정해지기 전까지 줄을 지우는 절차 없음

## 8. 검증 결과

| 항목 | 결과 |
|------|------|
| PlantUML 문법 검사(`check-plantuml.sh`) | **통과 확인 못 함**. 스크립트를 실행했으나 Docker 데몬이 꺼져 있어 "Failed to create PlantUML container"(exit 1)로 끝남. Java 런타임도 없음. 임의 설치·외부 서버 사용 금지라 더 진행하지 않음 |
| ERD 손 점검 | 가이드 샘플과 같은 `!define` 매크로·`||--o{` 관계 표기 사용. `@startuml`/`@enduml` 짝 확인 |
| 스키마 SQL 실행 | **못 함**. 로컬 PostgreSQL 없음. 문법은 손으로 점검만 함 |
| 개발 단계 할 일 | 첫 마이그레이션 때 스키마 실행 + ERD 검사 다시 실행. 응답 뒤 링크 고치기 거절 트리거 시험 |
