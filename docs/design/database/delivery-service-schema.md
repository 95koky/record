# 전달확인 서비스(delivery-service) DB 스키마 스크립트

- 작성: 아키(소프트웨어 아키텍트) / 2026-12-11 / 설계 Phase 2 Step 4 데이터 설계  
- 대상 DBMS: PostgreSQL 15 이상(근거는 `record-service.md` 1장과 같음)  
- 스키마: `dlv`(전달확인 서비스 소유). 기록 스키마 `rec`에 FK·조인 없음  
- 설계서: `docs/design/database/delivery-service.md`, ERD: `docs/design/database/delivery-service-erd.puml`  
- 실행 순서: 1 스키마·역할 → 2 테이블 → 3 인덱스 → 4 쌓기만 규칙(트리거) → 5 권한  
- **검증 상태: 이 스크립트는 실제 DB에 실행해 보지 못함**(작성 시점에 로컬 PostgreSQL·Docker 없음).  
  개발 단계 첫 마이그레이션 때 실행 확인 필요

## 작성 규칙

- 기록 서비스 스크립트와 같음: 열거값은 `VARCHAR + CHECK`, 업무 시각은 서비스 시계 값, 사진은 키만
- `record_id`, `member_id`는 기록 서비스가 만든 값을 그대로 담는 "참조 값"이며 FK를 걸지 않음(데이터독립성원칙)
- 보냄·단계·응답 줄은 쌓기만(NFR-12). 고치는 대신 새 줄을 쌓음

## 1. 스키마·역할

```sql
CREATE SCHEMA IF NOT EXISTS dlv;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dlv_app') THEN
        CREATE ROLE dlv_app LOGIN;
    END IF;
END
$$;

REVOKE ALL ON SCHEMA dlv FROM PUBLIC;
GRANT USAGE ON SCHEMA dlv TO dlv_app;
```

## 2. 테이블

```sql
-- 2.1 공유 링크(ShareLink). 기록당 사용 중 링크 1개
CREATE TABLE dlv.share_link (
    link_id          UUID         NOT NULL,
    record_id        UUID         NOT NULL,
    token            VARCHAR(64)  NOT NULL,
    created_at       TIMESTAMPTZ  NOT NULL,
    revoked_at       TIMESTAMPTZ,
    bound_member_id  UUID,
    bound_at         TIMESTAMPTZ,
    CONSTRAINT pk_share_link PRIMARY KEY (link_id),
    CONSTRAINT uq_share_link_token UNIQUE (token),
    CONSTRAINT ck_share_link_token CHECK (token ~ '^[A-Za-z0-9_-]{32,64}$'),
    CONSTRAINT ck_share_link_bound CHECK ((bound_member_id IS NULL) = (bound_at IS NULL))
);

COMMENT ON TABLE  dlv.share_link IS '공유 링크. record_id는 기록 서비스 값(FK 없음)';
COMMENT ON COLUMN dlv.share_link.bound_member_id IS '처음 열람해 묶인 임대인 회원 번호(기록 서비스 값, FK 없음)';

-- 2.2 보낸 줄(DeliveryLine). 쌓기만
CREATE TABLE dlv.delivery_line (
    delivery_id  UUID         NOT NULL,
    record_id    UUID         NOT NULL,
    link_id      UUID         NOT NULL,
    channel      VARCHAR(10)  NOT NULL,
    round        VARCHAR(10)  NOT NULL,
    sent_at      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT pk_delivery_line PRIMARY KEY (delivery_id),
    CONSTRAINT fk_delivery_line_link FOREIGN KEY (link_id) REFERENCES dlv.share_link (link_id),
    CONSTRAINT ck_delivery_line_channel CHECK (channel IN ('KAKAOTALK', 'SMS', 'OTHER')),
    CONSTRAINT ck_delivery_line_round CHECK (round IN ('FIRST', 'SECOND'))
);

COMMENT ON COLUMN dlv.delivery_line.sent_at IS '보냈다고 남긴 시각(NFR-REC-090). 실제 전송 여부는 확인하지 않음';

-- 2.3 링크 단계 줄(AccessStepLine). 링크 열기·로그인 단계·다른 계정 시도. 쌓기만
CREATE TABLE dlv.access_step_line (
    step_line_id  BIGINT GENERATED ALWAYS AS IDENTITY,
    link_id       UUID         NOT NULL,
    step          VARCHAR(30)  NOT NULL,
    member_id     UUID,
    occurred_at   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT pk_access_step_line PRIMARY KEY (step_line_id),
    CONSTRAINT fk_access_step_line_link FOREIGN KEY (link_id) REFERENCES dlv.share_link (link_id),
    CONSTRAINT ck_access_step_line_step CHECK (step IN (
        'LINK_OPENED', 'LOGIN_CLICKED', 'LOGIN_FAILED', 'LOGIN_CANCELLED',
        'PHONE_LOGIN_CLICKED', 'LOGIN_COMPLETED', 'OTHER_ACCOUNT_ATTEMPT'))
);

COMMENT ON COLUMN dlv.access_step_line.member_id IS '로그인 전 단계는 NULL';

-- 2.4 열람 요약(ViewSummary). 링크·회원당 1줄, 열람할 때마다 횟수·마지막 시각 갱신
CREATE TABLE dlv.view_summary (
    link_id          UUID         NOT NULL,
    member_id        UUID         NOT NULL,
    first_viewed_at  TIMESTAMPTZ  NOT NULL,
    last_viewed_at   TIMESTAMPTZ  NOT NULL,
    view_count       INTEGER      NOT NULL,
    CONSTRAINT pk_view_summary PRIMARY KEY (link_id, member_id),
    CONSTRAINT fk_view_summary_link FOREIGN KEY (link_id) REFERENCES dlv.share_link (link_id),
    CONSTRAINT ck_view_summary_count CHECK (view_count >= 1),
    CONSTRAINT ck_view_summary_order CHECK (last_viewed_at >= first_viewed_at)
);

COMMENT ON TABLE dlv.view_summary IS '로그인한 임대인 열람 요약. 주인 미리보기·로그인 전 접속은 넣지 않음';

-- 2.5 응답 줄(ResponseLine + ResponseTargetValue 펼침). 쌓기만
CREATE TABLE dlv.response_line (
    response_id         UUID          NOT NULL,
    link_id             UUID          NOT NULL,
    member_id           UUID          NOT NULL,
    kind                VARCHAR(15)   NOT NULL,
    target_scope        VARCHAR(5)    NOT NULL,
    target_section      VARCHAR(10),
    target_space_code   VARCHAR(20),
    target_photo_no     UUID,
    target_addition_id  UUID,
    text                VARCHAR(300),
    photo_keys          TEXT[]        NOT NULL DEFAULT '{}',
    responded_at        TIMESTAMPTZ   NOT NULL,
    CONSTRAINT pk_response_line PRIMARY KEY (response_id),
    CONSTRAINT fk_response_line_link FOREIGN KEY (link_id) REFERENCES dlv.share_link (link_id),
    CONSTRAINT ck_response_line_kind CHECK (kind IN ('ACKNOWLEDGED', 'OBJECTION')),
    CONSTRAINT ck_response_line_scope CHECK (target_scope IN ('ALL', 'ITEM')),
    CONSTRAINT ck_response_line_section CHECK (target_section IS NULL OR target_section IN ('FIRST', 'ADDITION')),
    CONSTRAINT ck_response_line_item_section CHECK (target_scope = 'ALL' OR target_section IS NOT NULL),
    CONSTRAINT ck_response_line_space CHECK (target_space_code IS NULL OR target_space_code IN (
        'ENTRANCE', 'ROOM', 'KITCHEN', 'BATHROOM', 'WINDOW',
        'OTHER_ROOM', 'BALCONY', 'CLOSET', 'APPLIANCE'))
);

COMMENT ON COLUMN dlv.response_line.target_photo_no IS '기록 서비스 사진 번호(참조 값, FK 없음)';
COMMENT ON COLUMN dlv.response_line.photo_keys IS '이의 사진 저장 키 목록(파일은 사진 저장소)';

-- 2.6 같은 요청 키 결과(IdempotencyScope 보관). 포트 계약(find_idempotent_result, append_*) 몫
CREATE TABLE dlv.idempotency_result (
    member_id       UUID          NOT NULL,
    operation_id    VARCHAR(64)   NOT NULL,
    idem_key        UUID          NOT NULL,
    request_digest  CHAR(64)      NOT NULL,
    result          JSONB         NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL,
    CONSTRAINT pk_idempotency_result PRIMARY KEY (member_id, operation_id, idem_key)
);

COMMENT ON TABLE dlv.idempotency_result IS
    '같은 요청 키의 첫 결과. 최소 24시간 보관(ServicePolicy.idempotency_retention_hours)';
```

## 3. 인덱스

```sql
-- 기록당 사용 중 링크 1개(save_link_if_absent, reissue_link_atomically의 동시성 기준)
CREATE UNIQUE INDEX uq_share_link_active ON dlv.share_link (record_id) WHERE revoked_at IS NULL;

-- 기록 기준으로 링크 묶음 찾기(폐기된 링크 포함: 응답 있음·열람 요약·다른 계정 시도)
CREATE INDEX ix_share_link_record ON dlv.share_link (record_id, created_at DESC);

-- 임대인 상태 보기: 보낸 줄(find_deliveries)
CREATE INDEX ix_delivery_line_record ON dlv.delivery_line (record_id, sent_at);

-- 다른 계정 시도·단계 집계(find_other_account_attempts)
CREATE INDEX ix_access_step_line_link ON dlv.access_step_line (link_id, step, occurred_at);

-- 응답 있음·응답 목록(has_responses, find_responses)
CREATE INDEX ix_response_line_link ON dlv.response_line (link_id, member_id, responded_at);

-- 같은 요청 키 결과 정리(24시간 지난 줄)
CREATE INDEX ix_idempotency_created ON dlv.idempotency_result (created_at);
```

## 4. 쌓기만·불변 규칙(DB 2번째 겹)

```sql
-- 4.1 보냄·단계·응답 줄: 고치기·지우기 금지
CREATE OR REPLACE FUNCTION dlv.reject_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'APPEND_ONLY: % 줄은 쌓기만 가능(고치기·지우기 금지)', TG_TABLE_NAME
        USING ERRCODE = 'P0001';
END
$$;

CREATE TRIGGER tg_delivery_line_append_only
    BEFORE UPDATE OR DELETE ON dlv.delivery_line
    FOR EACH ROW EXECUTE FUNCTION dlv.reject_change();

CREATE TRIGGER tg_access_step_line_append_only
    BEFORE UPDATE OR DELETE ON dlv.access_step_line
    FOR EACH ROW EXECUTE FUNCTION dlv.reject_change();

CREATE TRIGGER tg_response_line_append_only
    BEFORE UPDATE OR DELETE ON dlv.response_line
    FOR EACH ROW EXECUTE FUNCTION dlv.reject_change();

-- 4.2 링크: 지우기 금지, 토큰·기록 번호·생성 시각 변경 금지, 폐기 되돌리기 금지,
--     응답 줄이 있으면 폐기·계정 풀기 금지(LANDLORD_ALREADY_RESPONDED의 2번째 겹)
CREATE OR REPLACE FUNCTION dlv.guard_share_link() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_has_response BOOLEAN;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'APPEND_ONLY: 링크는 지울 수 없음(폐기 시각만 남김)' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.link_id <> OLD.link_id OR NEW.record_id <> OLD.record_id
       OR NEW.token <> OLD.token OR NEW.created_at <> OLD.created_at THEN
        RAISE EXCEPTION 'APPEND_ONLY: 링크 번호·기록 번호·토큰·생성 시각은 바꿀 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
        RAISE EXCEPTION 'APPEND_ONLY: 폐기된 링크는 되살리거나 고칠 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
       OR (OLD.bound_member_id IS NOT NULL AND NEW.bound_member_id IS NULL) THEN
        SELECT EXISTS (
            SELECT 1
              FROM dlv.response_line r
              JOIN dlv.share_link l ON l.link_id = r.link_id
             WHERE l.record_id = OLD.record_id
        ) INTO v_has_response;
        IF v_has_response THEN
            RAISE EXCEPTION 'LANDLORD_ALREADY_RESPONDED: 응답이 있으면 링크를 고칠 수 없음' USING ERRCODE = 'P0001';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER tg_share_link_guard
    BEFORE UPDATE OR DELETE ON dlv.share_link
    FOR EACH ROW EXECUTE FUNCTION dlv.guard_share_link();
```

## 5. 권한

```sql
GRANT SELECT, INSERT, UPDATE ON dlv.share_link, dlv.view_summary TO dlv_app;
GRANT SELECT, INSERT ON dlv.delivery_line, dlv.access_step_line, dlv.response_line TO dlv_app;
GRANT SELECT, INSERT, DELETE ON dlv.idempotency_result TO dlv_app;

-- dlv_app에는 rec 스키마 권한이 없음. 기록은 기록 읽기 포트(RecordReaderPort)로만 읽음
```

## 6. 주요 쓰기 문장(저장소 구현 참고)

```sql
-- 6.1 링크 없으면 만들기(save_link_if_absent). 동시에 만들면 먼저 저장된 링크를 돌려줌
INSERT INTO dlv.share_link (link_id, record_id, token, created_at)
VALUES (:link_id, :record_id, :token, :created_at)
ON CONFLICT (record_id) WHERE revoked_at IS NULL DO NOTHING;
SELECT * FROM dlv.share_link WHERE record_id = :record_id AND revoked_at IS NULL;

-- 6.2 새 링크 만들기(reissue_link_atomically) - 한 트랜잭션. 트리거가 응답 있음이면 거절 → None
BEGIN;
UPDATE dlv.share_link SET revoked_at = :revoked_at
 WHERE record_id = :record_id AND revoked_at IS NULL;
INSERT INTO dlv.share_link (link_id, record_id, token, created_at)
VALUES (:new_link_id, :record_id, :new_token, :revoked_at);
COMMIT;

-- 6.3 열람 계정 묶기(bind_viewer_if_unbound). 갱신 0줄이면 False(다른 계정 경로)
UPDATE dlv.share_link SET bound_member_id = :member_id, bound_at = :bound_at
 WHERE link_id = :link_id AND bound_member_id IS NULL AND revoked_at IS NULL;

-- 6.4 열람 계정 풀기(unbind_viewer_if_no_response). 응답 있으면 트리거가 거절 → False
UPDATE dlv.share_link SET bound_member_id = NULL, bound_at = NULL
 WHERE link_id = :link_id AND bound_member_id IS NOT NULL;

-- 6.5 열람 요약 쌓기(upsert_view)
INSERT INTO dlv.view_summary (link_id, member_id, first_viewed_at, last_viewed_at, view_count)
VALUES (:link_id, :member_id, :viewed_at, :viewed_at, 1)
ON CONFLICT (link_id, member_id) DO UPDATE
   SET last_viewed_at = EXCLUDED.last_viewed_at,
       view_count     = dlv.view_summary.view_count + 1
RETURNING *;

-- 6.6 응답 남기기(append_response) - 한 트랜잭션(보낸 줄 append_delivery도 같은 모양)
BEGIN;
INSERT INTO dlv.response_line (response_id, link_id, member_id, kind, target_scope, target_section,
                               target_space_code, target_photo_no, target_addition_id,
                               text, photo_keys, responded_at)
VALUES (:response_id, :link_id, :member_id, :kind, :target_scope, :target_section,
        :target_space_code, :target_photo_no, :target_addition_id, :text, :photo_keys, :responded_at);
INSERT INTO dlv.idempotency_result (member_id, operation_id, idem_key, request_digest, result, created_at)
VALUES (:member_id, 'submitLandlordResponse', :idem_key, :request_digest, :result, :responded_at);
COMMIT;
```

- 6.2의 새 링크 created_at에는 폐기 시각과 같은 서비스 시계 값을 넣음
- 6.4는 응답 줄 확인과 계정 풀기 사이 경쟁을 트리거 안 확인으로 줄이지만, 완전한 직렬화가 필요하면  
  저장소 구현이 `SELECT ... FROM dlv.share_link WHERE link_id = :link_id FOR UPDATE`로 링크 줄을 먼저 잠금.  
  응답 남기기(6.6)도 같은 링크 줄을 `FOR SHARE`로 잠가 두 요청이 차례로 처리되게 함
- operationId 값은 API yaml 그대로(`recordDelivery`, `submitLandlordResponse`)
