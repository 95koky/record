# 기록 서비스(record-service) 데이터 설계서

- 작성: 아키(소프트웨어 아키텍트) / 2026-12-11 / 설계 Phase 2 Step 4 데이터 설계  
- 입력: `docs/design/class/record-service.puml`(도메인 Entity·RecordRepositoryPort·MemberRepositoryPort),  
  `docs/design/api/record-service-api.yaml`, `docs/design/sequence/inner/record-*.puml`,  
  `docs/design/logical-architecture.md`, `docs/design/pattern-definition.md`  
- 산출물: 이 문서, `record-service-erd.puml`, `record-service-schema.md`

## 데이터설계 요약

| 항목 | 내용 |
|------|------|
| DBMS | PostgreSQL 15 이상(가이드 기본값). 관리형 제품·크기 선택은 물리 아키텍처 단계 몫 |
| 소유 경계 | 스키마 `rec` + 접속 계정 `rec_app`. 전달확인 서비스(`dlv_app`)에는 권한 없음. 인스턴스 공유 여부는 `[가정]`(물리 설계 확정) |
| 테이블 | 7개: member, record, space_entry, photo, addition, confirmation, idempotency_result |
| Entity 대응 | 클래스 도메인 Entity 6개(Member, Record+House, SpaceEntry, Photo, Addition, Confirmation) 1:1. House는 record에 펼침 |
| 포트 계약 테이블 | idempotency_result 1개(IdempotencyScope, 같은 요청 키 결과 최소 24시간 보관) |
| 사진 파일 | DB에 넣지 않음. 원본 키·작은 사본 키만 저장(P6) |
| 신뢰 장치 | 서버 받은 시각, 휴대폰 촬영 시각(참고), 앱·서버 지문값(SHA-256), 대조 결과, 확정 때 지문값 목록 |
| 잠금 | 앱 규칙 + DB 트리거 2겹(NFR-12). 확정 뒤 고치기·지우기·되돌리기 거절 |
| 사진 지우기 | 소프트 삭제(deleted, deleted_at). DELETE 문은 트리거로 거절 |
| 저장하지 않는 값 | 늦게 올라감 표시, 7일 마감, 진행판 숫자(계산 값, P5) |
| 캐시 | MVP 없음(`cache-db-design.md`) |
| 검증 상태 | 스키마 SQL 실행·PlantUML 검사 모두 도구 부재로 못 함. 손 점검만 함(8장) |

## 1. DBMS·소유 경계 결정

| 결정 | 선택 | 근거 | 대안과 트레이드오프 |
|------|------|------|------------------|
| DBMS | PostgreSQL | 가이드 기본값. 부분 유일 인덱스(사진 "일치" 1장), 트리거(잠금 2겹), JSONB(지문값 목록·같은 요청 키 결과), 배열(알림 날짜)을 한 제품에서 씀 | MySQL: 부분 인덱스가 없어 "일치 1장" 규칙을 앱에만 맡겨야 함 |
| 서비스별 분리 | 기본 제안 `[가정]`: 같은 DB 인스턴스 + 스키마 2개(`rec`, `dlv`) + 계정 2개 | 배포 1개·동시 20명 규모(NFR-15)에서 인스턴스 2개는 비용·백업 부담만 늘림. 스키마와 계정 권한으로 소유 경계를 DB가 강제 | 인스턴스 분리: 칸막이는 더 강하나 2인 팀 3일 일정에 과함. 배포 분리(Phase 2) 때 스키마 단위로 옮기면 됨 |
| 열거값 | VARCHAR + CHECK | Python Enum 값과 글자 그대로 일치, 값 추가 때 CHECK만 바꿈 | PostgreSQL ENUM 타입: 값 추가·삭제가 번거로움 |
| 업무 시각 | 서비스 시계 값을 넣음(DB `now()` 안 씀) | 시험 때 시계 바꿔 끼우기(NFR-13)와 DB 시각이 섞이지 않게 함 | DB 기본값: 편하지만 FixedClock 시험이 깨짐 |

- 인스턴스를 하나로 둘지 둘로 나눌지는 논리 아키텍처가 물리 아키텍처 단계로 넘긴 결정이라 여기서는 기본 제안(`[가정]`)만 둠.  
  스키마·계정 단위로 경계를 그었으므로 어느 쪽으로 정해져도 스크립트는 그대로 씀  
- 관리형 서비스 종류(예: AWS의 관리형 PostgreSQL)·크기·백업 설정은 물리 아키텍처 단계로 넘김.  
  다만 논리 아키텍처의 "하루 1회 백업, 12-13까지 복구 1회 실증(NFR-08)"을 지킬 수 있는 제품이어야 함

## 2. 테이블 목록과 Entity 대응

| 테이블 | 클래스 Entity | 설명 | 주요 규칙 |
|-------|-------------|------|----------|
| member | Member | 회원. 카카오 계정 구분 번호만 | kakao_account_no 유일(동시 첫 로그인 1명만 생성) |
| record | Record + House | 기록 1건과 집 정보(주소, 동·호수, 입주일, 퇴거 예정일, 알림 날짜) | 확정 시각이 있으면 시점 잠금, 입주 확정 뒤 집 정보·입주일 변경 거절 |
| space_entry | SpaceEntry | 시점(입주·퇴거)별 공간 상태 | PK (record_id, phase, space_code), 잠긴 시점은 쓰기 거절 |
| photo | Photo | 사진 정보. 올리기 시도 1회 = 1줄 | 같은 사진 번호 "일치" 1줄, DELETE 거절, 키·시각·지문값 변경 거절 |
| addition | Addition | 입주 7일 안 추가 기록 | 쌓기만. 사진 목록은 photo.addition_id로 연결 |
| confirmation | Confirmation | 시점별 확정 1줄 | 쌓기만. 지문값 목록 JSONB |
| idempotency_result | (IdempotencyScope, 포트 계약) | 같은 요청 키 첫 결과 | PK (member_id, operation_id, idem_key), 최소 24시간 |

- Entity가 아닌 도메인 클래스(ProgressSummary, ConfirmCheck, PhotoPair, LoginState)는 계산 값이라 테이블 없음
- `idempotency_result`는 Entity가 아니지만 RecordRepositoryPort의 `find_idempotent_result`,  
  `confirm_atomically`, `register_addition_atomically`가 "같은 요청 키 결과를 같은 트랜잭션에 저장"을  
  계약으로 요구하므로 둠. 새 기능 추가가 아니라 포트 계약 구현 자리임

## 3. 테이블 상세

### 3.1 member

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| member_id | UUID | O | PK |
| kakao_account_no | VARCHAR(64) | O | 카카오 계정 구분 번호. 유일 |
| privacy_agreed_at | TIMESTAMPTZ | O | 개인정보 수집 동의 시각 |
| policy_version | VARCHAR(20) | O | 동의한 처리방침 판 |
| created_at | TIMESTAMPTZ | O | 가입 시각 |

- 이름·전화번호·계정 종류(임대인·임차인)는 저장하지 않음(NFR-18, 클래스 포트 주석)
- privacy_agreed_at·policy_version은 클래스에서 필수(None 불가)라 NOT NULL로 둠. 임대인 웹 로그인으로  
  처음 만들어지는 회원도 이 두 값을 채워야 함. 임대인 동의 시각을 무엇으로 넣을지 개발 단계 확인 필요

### 3.2 record

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| record_id | UUID | O | PK |
| owner_member_id | UUID | O | FK → member. 기록 주인(임차인) |
| address | VARCHAR(200) | O | 집 주소(API maxLength 200) |
| address_detail | VARCHAR(50) | O | 동·호수(API maxLength 50) |
| move_in_date | DATE | O | 입주일. 입주 확정 뒤 변경 거절 |
| move_out_date | DATE | - | 퇴거 예정일. 확정 뒤에도 변경 가능 |
| move_out_alert_dates | DATE[] | O | 퇴거 알림 날짜 목록(빈 배열 기본) |
| created_at | TIMESTAMPTZ | O | 기록 시작 시각 |
| move_in_confirmed_at | TIMESTAMPTZ | - | 입주 확정 시각. 한 번 들어가면 변경 거절 |
| move_out_confirmed_at | TIMESTAMPTZ | - | 퇴거 확정 시각. 한 번 들어가면 변경 거절 |

- House 값 객체는 기록과 수명이 같고 1:1이라 별도 테이블 없이 펼침(조인 1회 절약)
- 추가 기록(ADDITION)에는 확정 시각이 없음. 추가 기록 1건 등록이 그 사진들의 잠금임

### 3.3 space_entry

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| record_id | UUID | O | PK·FK → record |
| phase | VARCHAR(10) | O | PK. MOVE_IN, MOVE_OUT |
| space_code | VARCHAR(20) | O | PK. 9개 공간 코드 |
| status | VARCHAR(20) | O | DEFECT, NO_DEFECT, NOT_APPLICABLE |
| updated_at | TIMESTAMPTZ | O | 마지막 변경 시각 |

### 3.4 photo

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| photo_row_id | BIGINT IDENTITY | O | PK(저장용 대리키) |
| photo_no | UUID | O | 앱이 붙인 사진 번호(같은 사진 다시 올리기 기준) |
| attempt_no | SMALLINT | O | 같은 사진 번호의 시도 순번. (photo_no, attempt_no) 유일 |
| record_id | UUID | O | FK → record |
| phase | VARCHAR(10) | O | MOVE_IN, ADDITION, MOVE_OUT |
| space_code / space_status / shot_type | VARCHAR | O | 공간, 공간 상태, 넓게·가까이 |
| original_key | VARCHAR(512) | O | 보존 원본 저장 키. 유일(덮어쓰기 금지) |
| thumbnail_key | VARCHAR(512) | O | 화면용 작은 사본 키 |
| received_at | TIMESTAMPTZ | O | 서버 받은 시각(서비스 시계) |
| captured_at | TIMESTAMPTZ | - | 휴대폰 촬영 시각(참고값, 전달확인에 넘기지 않음) |
| client_hash / server_hash | CHAR(64) | O | 앱·서버 SHA-256 지문값(소문자 16진수 64자 CHECK) |
| hash_match | VARCHAR(10) | O | MATCH, MISMATCH |
| label / text | VARCHAR | - | 흠 이름표, 줄글 100자 |
| detail_saved_at | TIMESTAMPTZ | - | 상세 기록 저장 시각(save_photo_detail의 saved_at) |
| addition_id | UUID | - | FK → addition. ADDITION 시점만(CHECK) |
| deleted / deleted_at | BOOLEAN / TIMESTAMPTZ | O / - | 확정 전 지우기 표시(소프트 삭제). 둘은 함께 움직임(CHECK) |
| locked / locked_at | BOOLEAN / TIMESTAMPTZ | O / - | 잠금 표시. 지운 사진은 잠글 수 없음(CHECK) |

- **대리키 결정**: API·시퀀스는 "같은 사진 번호의 불일치 뒤 다시 올리기는 새 파일로 다시 대조하고,  
  이전 시도는 지우지 않는다"고 정함. 따라서 photo_no 하나에 줄이 여러 개일 수 있어 photo_no를 PK로 쓸 수 없음.  
  photo_no + attempt_no 유일, "일치" 줄은 photo_no당 1개(부분 유일 인덱스 `uq_photo_match_once`)로  
  포트 주석의 "사진 번호 중복 금지"를 지킴. attempt_no·photo_row_id는 Photo 클래스에 없는 저장용 열임
- `find_photo(photo_no)`는 attempt_no가 가장 큰 줄을 돌려줌. 상세 기록·지우기는 그 줄에 적용함  
- 사진 저장·확정·추가 기록 등록은 모두 기록 행을 `SELECT ... FOR UPDATE`로 먼저 잠근 뒤 처리함(2026-12-11 리뷰 반영,  
  `record-service-schema.md` 6장). 5장 상한·잠금 확인은 그 잠금 안에서 다시 함  
- 기록 읽기 포트·나란히 비교·확정된 시점의 모아 보기는 `locked = TRUE` 사진만 읽음. 위치값이 든 파일은 저장 전에 거절하므로  
  photo 줄로 남지 않음(`PHOTO_HAS_LOCATION`)
- 앱 지문값·서버 지문값을 둘 다 남겨 대조 근거를 보존함. 늦게 올라감 여부는 received_at과 captured_at 차이로 계산

### 3.5 addition

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| addition_id | UUID | O | PK |
| record_id | UUID | O | FK → record |
| day_n | SMALLINT | O | 입주 n일째(1 ~ 7) |
| registered_at | TIMESTAMPTZ | O | 등록 시각 |
| label / text | VARCHAR | - | 흠 이름표, 줄글 100자 |
| late_reason | VARCHAR(100) | - | 늦게 남긴 사유(API maxLength 100) |

- Addition.photo_nos는 열로 두지 않고 `photo.addition_id`로 연결함. 사진 1장이 두 추가 기록에 들어가지 않게  
  "addition_id IS NULL일 때만 묶기" 조건부 갱신으로 동시 요청 1건만 성공시킴

### 3.6 confirmation

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| record_id / phase | UUID / VARCHAR(10) | O | 복합 PK. 기록·시점당 1줄 |
| confirmed_at | TIMESTAMPTZ | O | 확정 시각(record의 확정 시각과 같은 값) |
| first_confirmation | BOOLEAN | O | 처음 확정 표시(핵심 지표 집계, 입주만 true) |
| locked_photo_count | INTEGER | O | 잠근 사진 수 |
| photo_hashes | JSONB | O | 잠근 사진 번호 → 서버 지문값 목록 |

- record.move_in_confirmed_at(잠금 판정용, Record Entity 필드)과 confirmation(확정 결과 보관, Confirmation Entity)이  
  확정 시각을 함께 가짐. 같은 트랜잭션에서 같은 값으로 쓰므로 어긋나지 않음

### 3.7 idempotency_result

| 열 | 타입 | 필수 | 설명 |
|----|------|:---:|------|
| member_id / operation_id / idem_key | UUID / VARCHAR(64) / UUID | O | 복합 PK(API 규칙의 범위 그대로) |
| request_digest | CHAR(64) | O | 요청 본문 요약값. 같은 키 다른 본문이면 422 판정 |
| result | JSONB | O | 첫 응답 본문 |
| created_at | TIMESTAMPTZ | O | 저장 시각. 정리 기준 |

- 보관: 최소 24시간(ServicePolicy.idempotency_retention_hours ≥ 24). MVP는 정리 작업 없이 쌓아 두어도  
  규칙 위반이 아님(줄 크기가 작음). 정리할 때는 24시간 지난 줄만 지움
- 사진 올리기는 요청 키 대신 사진 번호가 같은 요청 판정 기준이라 이 테이블을 쓰지 않음

## 4. 인덱스

| 인덱스 | 대상 | 쓰는 곳 |
|-------|------|--------|
| uq_member_kakao | member(kakao_account_no) | find_by_kakao_account, create 중복 방지 |
| ix_record_owner | record(owner_member_id, created_at DESC) | find_records_by_owner |
| uq_photo_attempt | photo(photo_no, attempt_no) | find_photo(최신 시도), save_photo 시도 번호 |
| uq_photo_match_once | photo(photo_no) WHERE MATCH | 같은 사진 "일치" 1줄 |
| ix_photo_record_phase | photo(record_id, phase) | find_photos, 확정 잠그기 |
| ix_photo_counted | photo(record_id, phase, space_code) WHERE MATCH AND NOT deleted | count_counted_photos(5장 상한) |
| ix_photo_addition | photo(addition_id) WHERE NOT NULL | 추가 기록 사진 묶음 조회 |
| ix_addition_record | addition(record_id, registered_at) | 기록 모아 보기·확정 기록 읽기 |
| ix_confirmation_first | confirmation(confirmed_at) WHERE MOVE_IN AND first | 핵심 지표 집계 |
| ix_idempotency_created | idempotency_result(created_at) | 24시간 지난 줄 정리 |

## 5. 잠금·불변 규칙(DB 2번째 겹)

| 대상 | 거절하는 변경 | 허용하는 변경 |
|------|-------------|-------------|
| record | DELETE, 번호·주인·생성 시각 변경, 확정 시각 되돌리기, 입주 확정 뒤 집 정보·입주일 변경 | 퇴거 예정일·알림 날짜 변경, 확정 시각 처음 넣기 |
| space_entry | 잠긴 시점의 넣기·고치기·지우기 | 확정 전 넣기·고치기 |
| photo | DELETE, 키·시각·지문값·대조 결과 변경, 잠긴 줄 변경, 지움 되돌리기, 잠긴 시점의 상세·지우기 | 확정 전 상세 기록·지움 표시, 잠그기(false → true) |
| confirmation, addition | UPDATE, DELETE | INSERT만 |

- 트리거 오류 메시지는 `RECORD_LOCKED:`로 시작함. 저장소 구현이 이 오류를 RecordError(RECORD_LOCKED, 409)로 번역
- 1차 검사는 서비스(포트로 잠금 조회 후 409)가 하고, 트리거는 구현 실수·직접 DB 조작을 막는 안전망임

## 6. 포트 메서드 ↔ 테이블·인덱스 대응 점검

| 포트 메서드 | 테이블 | 문장 | 인덱스·제약 | 판정 |
|-----------|-------|------|-----------|:---:|
| MemberRepositoryPort.find_by_kakao_account | member | SELECT | uq_member_kakao | 대응 |
| MemberRepositoryPort.create | member | INSERT ON CONFLICT DO NOTHING + SELECT | uq_member_kakao | 대응 |
| create_record | record | INSERT | pk_record, fk_record_owner | 대응 |
| find_record | record | SELECT | pk_record | 대응 |
| find_records_by_owner | record | SELECT | ix_record_owner | 대응 |
| update_move_out | record | UPDATE move_out_date, move_out_alert_dates | pk_record, tg_record_guard | 대응 |
| find_space_entries | space_entry | SELECT | pk_space_entry 앞 2열 | 대응 |
| save_space_status | space_entry | INSERT ON CONFLICT UPDATE | pk_space_entry, tg_space_entry_guard | 대응 |
| find_photo | photo | SELECT ORDER BY attempt_no DESC LIMIT 1 | uq_photo_attempt | 대응 |
| find_photos | photo | SELECT WHERE phase = ANY | ix_photo_record_phase | 대응 |
| count_counted_photos | photo | SELECT COUNT | ix_photo_counted | 대응 |
| save_photo | photo | INSERT(시도 번호 +1) | uq_photo_attempt, uq_photo_match_once, uq_photo_original_key | 대응 |
| save_photo_detail | photo | UPDATE label, text, detail_saved_at(최신 시도) | tg_photo_guard | 대응 |
| mark_photo_deleted | photo | UPDATE deleted, deleted_at | tg_photo_guard | 대응 |
| find_idempotent_result | idempotency_result | SELECT | pk_idempotency_result | 대응 |
| find_confirmation | confirmation | SELECT | pk_confirmation | 대응 |
| confirm_atomically | photo, record, confirmation, idempotency_result | 한 트랜잭션. record는 확정 시각 IS NULL 조건부 갱신 | pk_confirmation(2중 확정 방지) | 대응 |
| register_addition_atomically | addition, photo, idempotency_result | 한 트랜잭션. photo는 addition_id IS NULL 조건부 갱신 | ix_photo_record_phase | 대응 |
| ping | (없음) | SELECT 1 | - | 대응 |

- 기록 읽기 포트(RecordQueryService → read_confirmed_record, read_record_owner)는 위 find_record,  
  find_photos, find_confirmation만 씀. 추가 테이블·뷰 없음. 지문값·촬영 시각·초안 열은 응답 모양에서 뺌
- 포트에 없는 테이블 접근(예: 회원 탈퇴 지우기 UFR-REC-180)은 API 창구가 없어 설계하지 않음

## 7. 데이터 보관·백업

- 백업: 하루 1회 전체 백업, 12-13까지 복구 1회 실증(NFR-08, 논리 아키텍처). 방식은 물리 아키텍처 단계 몫
- 보관 기간·탈퇴 때 지우는 범위: 팀 결정 대기 10번 `[가정]`. 정해지면 지우기 절차를 이 문서에 더함.  
  그때도 확정 사진은 트리거상 DELETE가 막혀 있으므로 운영 계정의 별도 절차로 처리해야 함
- 용량: 사진 파일은 사진 저장소(3년차 약 3.4TB, NFR-16). DB는 3년차 기록 약 5.7만 건 수준이라 분할 불필요

## 8. 검증 결과

| 항목 | 결과 |
|------|------|
| PlantUML 문법 검사(`check-plantuml.sh`) | **통과 확인 못 함**. 스크립트를 실행했으나 Docker 데몬이 꺼져 있어 "Failed to create PlantUML container"(exit 1)로 끝남. Java 런타임도 없음. 임의 설치·외부 서버 사용 금지라 더 진행하지 않음 |
| ERD 손 점검 | `!define TABLE/PK/FK/UNIQUE` 매크로와 `||--o{` 관계 표기를 가이드 샘플(sample-데이터설계서.puml)과 같은 형식으로 맞춤 |
| 스키마 SQL 실행 | **못 함**. 로컬 PostgreSQL(psql) 없음. 문법은 손으로 점검만 함 |
| 개발 단계 할 일 | 첫 마이그레이션 때 스키마 실행 + ERD 검사 다시 실행. 트리거는 잠금 시나리오 시험(확정 뒤 UPDATE 거절)으로 확인 |
