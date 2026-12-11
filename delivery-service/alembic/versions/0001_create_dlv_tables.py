"""전달확인 서비스 초기 스키마: 테이블·인덱스·쌓기만 규칙(트리거)·권한.

설계서 docs/design/database/delivery-service-schema.md 2 ~ 5장의 SQL을 그대로 적용함(C-05).
스키마·역할 준비(1장)는 db/init의 `20-dlv-schema-role.sql`이 맡음.

Revision ID: 0001
Revises:
"""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

STATEMENTS = [
    r"""CREATE TABLE dlv.share_link (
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
);""",
    r"""COMMENT ON TABLE  dlv.share_link IS '공유 링크. record_id는 기록 서비스 값(FK 없음)';""",
    r"""COMMENT ON COLUMN dlv.share_link.bound_member_id IS '처음 열람해 묶인 임대인 회원 번호(기록 서비스 값, FK 없음)';""",
    r"""-- 2.2 보낸 줄(DeliveryLine). 쌓기만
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
);""",
    r"""COMMENT ON COLUMN dlv.delivery_line.sent_at IS '보냈다고 남긴 시각(NFR-REC-090). 실제 전송 여부는 확인하지 않음';""",
    r"""-- 2.3 링크 단계 줄(AccessStepLine). 링크 열기·로그인 단계·다른 계정 시도. 쌓기만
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
);""",
    r"""COMMENT ON COLUMN dlv.access_step_line.member_id IS '로그인 전 단계는 NULL';""",
    r"""-- 2.4 열람 요약(ViewSummary). 링크·회원당 1줄, 열람할 때마다 횟수·마지막 시각 갱신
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
);""",
    r"""COMMENT ON TABLE dlv.view_summary IS '로그인한 임대인 열람 요약. 주인 미리보기·로그인 전 접속은 넣지 않음';""",
    r"""-- 2.5 응답 줄(ResponseLine + ResponseTargetValue 펼침). 쌓기만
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
);""",
    r"""COMMENT ON COLUMN dlv.response_line.target_photo_no IS '기록 서비스 사진 번호(참조 값, FK 없음)';""",
    r"""COMMENT ON COLUMN dlv.response_line.photo_keys IS '이의 사진 저장 키 목록(파일은 사진 저장소)';""",
    r"""-- 2.6 같은 요청 키 결과(IdempotencyScope 보관). 포트 계약(find_idempotent_result, append_*) 몫
CREATE TABLE dlv.idempotency_result (
    member_id       UUID          NOT NULL,
    operation_id    VARCHAR(64)   NOT NULL,
    idem_key        UUID          NOT NULL,
    request_digest  CHAR(64)      NOT NULL,
    result          JSONB         NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL,
    CONSTRAINT pk_idempotency_result PRIMARY KEY (member_id, operation_id, idem_key)
);""",
    r"""COMMENT ON TABLE dlv.idempotency_result IS
    '같은 요청 키의 첫 결과. 최소 24시간 보관(ServicePolicy.idempotency_retention_hours)';""",
    r"""CREATE UNIQUE INDEX uq_share_link_active ON dlv.share_link (record_id) WHERE revoked_at IS NULL;""",
    r"""-- 기록 기준으로 링크 묶음 찾기(폐기된 링크 포함: 응답 있음·열람 요약·다른 계정 시도)
CREATE INDEX ix_share_link_record ON dlv.share_link (record_id, created_at DESC);""",
    r"""-- 임대인 상태 보기: 보낸 줄(find_deliveries)
CREATE INDEX ix_delivery_line_record ON dlv.delivery_line (record_id, sent_at);""",
    r"""-- 다른 계정 시도·단계 집계(find_other_account_attempts)
CREATE INDEX ix_access_step_line_link ON dlv.access_step_line (link_id, step, occurred_at);""",
    r"""-- 응답 있음·응답 목록(has_responses, find_responses)
CREATE INDEX ix_response_line_link ON dlv.response_line (link_id, member_id, responded_at);""",
    r"""-- 같은 요청 키 결과 정리(24시간 지난 줄)
CREATE INDEX ix_idempotency_created ON dlv.idempotency_result (created_at);""",
    r"""CREATE OR REPLACE FUNCTION dlv.reject_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'APPEND_ONLY: %% 줄은 쌓기만 가능(고치기·지우기 금지)', TG_TABLE_NAME
        USING ERRCODE = 'P0001';
END
$$;""",
    r"""CREATE TRIGGER tg_delivery_line_append_only
    BEFORE UPDATE OR DELETE ON dlv.delivery_line
    FOR EACH ROW EXECUTE FUNCTION dlv.reject_change();""",
    r"""CREATE TRIGGER tg_access_step_line_append_only
    BEFORE UPDATE OR DELETE ON dlv.access_step_line
    FOR EACH ROW EXECUTE FUNCTION dlv.reject_change();""",
    r"""CREATE TRIGGER tg_response_line_append_only
    BEFORE UPDATE OR DELETE ON dlv.response_line
    FOR EACH ROW EXECUTE FUNCTION dlv.reject_change();""",
    r"""-- 4.2 링크: 지우기 금지, 토큰·기록 번호·생성 시각 변경 금지, 폐기 되돌리기 금지,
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
$$;""",
    r"""CREATE TRIGGER tg_share_link_guard
    BEFORE UPDATE OR DELETE ON dlv.share_link
    FOR EACH ROW EXECUTE FUNCTION dlv.guard_share_link();""",
    r"""GRANT SELECT, INSERT, UPDATE ON dlv.share_link, dlv.view_summary TO dlv_app;""",
    r"""GRANT SELECT, INSERT ON dlv.delivery_line, dlv.access_step_line, dlv.response_line TO dlv_app;""",
    r"""GRANT SELECT, INSERT, DELETE ON dlv.idempotency_result TO dlv_app;""",
]

DROP_STATEMENTS = [
    "DROP TABLE IF EXISTS dlv.idempotency_result, dlv.response_line, dlv.view_summary, dlv.access_step_line, "
    "dlv.delivery_line, dlv.share_link CASCADE",
    "DROP FUNCTION IF EXISTS dlv.guard_share_link()",
    "DROP FUNCTION IF EXISTS dlv.reject_change()",
]


def upgrade() -> None:
    """설계서 SQL을 순서대로 실행함. 문장마다 따로 실행해 실패 위치를 바로 알 수 있게 함."""
    connection = op.get_bind()
    for statement in STATEMENTS:
        connection.exec_driver_sql(statement)


def downgrade() -> None:
    """테이블과 함수를 지움. 쌓인 기록이 모두 사라지므로 개발 환경에서만 씀."""
    connection = op.get_bind()
    for statement in DROP_STATEMENTS:
        connection.exec_driver_sql(statement)
