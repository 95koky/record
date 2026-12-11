"""rec 스키마 테이블·인덱스·잠금 규칙(트리거)·권한 생성.

SQL 원문은 docs/design/database/record-service-schema.md 2~5장을 그대로 옮김(계획서 C-05, D-14).
스키마와 rec_app 역할은 db/init/10-rec-schema-role.sql이 먼저 만든다. 테이블 주인은 마이그레이션 관리자 계정임.
"""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

TABLES = r"""
-- 2.1 회원(Member). 임대인·임차인 구분은 저장하지 않음(주인 여부는 기록 기준으로 요청마다 판정)
CREATE TABLE rec.member (
    member_id          UUID         NOT NULL,
    kakao_account_no   VARCHAR(64)  NOT NULL,
    privacy_agreed_at  TIMESTAMPTZ  NOT NULL,
    policy_version     VARCHAR(20)  NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL,
    CONSTRAINT pk_member PRIMARY KEY (member_id),
    CONSTRAINT uq_member_kakao UNIQUE (kakao_account_no)
);

COMMENT ON TABLE  rec.member IS '회원. 카카오 계정 구분 번호만 저장(이름·전화번호 저장 안 함, NFR-18)';
COMMENT ON COLUMN rec.member.kakao_account_no IS '카카오 계정 구분 번호. 중복 금지(동시 첫 로그인 방지)';

-- 2.2 기록(Record + House 값 객체를 같은 줄에 펼침)
CREATE TABLE rec.record (
    record_id              UUID          NOT NULL,
    owner_member_id        UUID          NOT NULL,
    address                VARCHAR(200)  NOT NULL,
    address_detail         VARCHAR(50)   NOT NULL,
    move_in_date           DATE          NOT NULL,
    move_out_date          DATE,
    move_out_alert_dates   DATE[]        NOT NULL DEFAULT '{}',
    created_at             TIMESTAMPTZ   NOT NULL,
    move_in_confirmed_at   TIMESTAMPTZ,
    move_out_confirmed_at  TIMESTAMPTZ,
    CONSTRAINT pk_record PRIMARY KEY (record_id),
    CONSTRAINT fk_record_owner FOREIGN KEY (owner_member_id) REFERENCES rec.member (member_id)
);
-- 퇴거 예정일 순서·퇴거 확정 선행 조건 CHECK는 두지 않음(API·클래스 규칙에 없어 400/409 대신 500이 나는 것을 막음)

COMMENT ON TABLE  rec.record IS '입주·퇴거 기록 1건(집 정보 포함). 확정 시각이 있으면 해당 시점 잠금';
COMMENT ON COLUMN rec.record.move_out_alert_dates IS '퇴거 알림 날짜 목록(house_rules.move_out_alert_dates 결과)';
COMMENT ON COLUMN rec.record.move_in_confirmed_at IS '입주 확정 시각. NULL이 아니면 입주 시점·집 정보·입주일 잠금';

-- 2.3 공간 상태(SpaceEntry). 입주·퇴거 시점만 공간 상태를 가짐(추가 기록은 공간 상태 없음)
CREATE TABLE rec.space_entry (
    record_id   UUID         NOT NULL,
    phase       VARCHAR(10)  NOT NULL,
    space_code  VARCHAR(20)  NOT NULL,
    status      VARCHAR(20)  NOT NULL,
    updated_at  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT pk_space_entry PRIMARY KEY (record_id, phase, space_code),
    CONSTRAINT fk_space_entry_record FOREIGN KEY (record_id) REFERENCES rec.record (record_id),
    CONSTRAINT ck_space_entry_phase CHECK (phase IN ('MOVE_IN', 'MOVE_OUT')),
    CONSTRAINT ck_space_entry_space CHECK (space_code IN (
        'ENTRANCE', 'ROOM', 'KITCHEN', 'BATHROOM', 'WINDOW',
        'OTHER_ROOM', 'BALCONY', 'CLOSET', 'APPLIANCE')),
    CONSTRAINT ck_space_entry_status CHECK (status IN ('DEFECT', 'NO_DEFECT', 'NOT_APPLICABLE'))
);

-- 2.4 추가 기록(Addition). 입주 7일 안 1건씩 쌓기만 함. 사진 목록은 photo.addition_id로 연결
CREATE TABLE rec.addition (
    addition_id    UUID          NOT NULL,
    record_id      UUID          NOT NULL,
    day_n          SMALLINT      NOT NULL,
    registered_at  TIMESTAMPTZ   NOT NULL,
    label          VARCHAR(20),
    text           VARCHAR(100),
    late_reason    VARCHAR(100),
    CONSTRAINT pk_addition PRIMARY KEY (addition_id),
    CONSTRAINT fk_addition_record FOREIGN KEY (record_id) REFERENCES rec.record (record_id),
    CONSTRAINT ck_addition_day_n CHECK (day_n BETWEEN 1 AND 7),
    CONSTRAINT ck_addition_label CHECK (label IS NULL OR label IN (
        'STAIN', 'SCRATCH', 'MOLD', 'NOT_WORKING', 'SMELL', 'OTHER'))
);

COMMENT ON COLUMN rec.addition.day_n IS '입주 n일째(입주 당일 1일째). 7일 마감 자체는 저장하지 않고 계산(P5)';

-- 2.5 사진 정보(Photo). 같은 사진 번호의 불일치 재시도를 지우지 않으려고 대리키 + 시도 번호를 둠
CREATE TABLE rec.photo (
    photo_row_id    BIGINT GENERATED ALWAYS AS IDENTITY,
    photo_no        UUID          NOT NULL,
    attempt_no      SMALLINT      NOT NULL DEFAULT 1,
    record_id       UUID          NOT NULL,
    phase           VARCHAR(10)   NOT NULL,
    space_code      VARCHAR(20)   NOT NULL,
    space_status    VARCHAR(20)   NOT NULL,
    shot_type       VARCHAR(10)   NOT NULL,
    original_key    VARCHAR(512)  NOT NULL,
    thumbnail_key   VARCHAR(512)  NOT NULL,
    received_at     TIMESTAMPTZ   NOT NULL,
    captured_at     TIMESTAMPTZ,
    client_hash     CHAR(64)      NOT NULL,
    server_hash     CHAR(64)      NOT NULL,
    hash_match      VARCHAR(10)   NOT NULL,
    label           VARCHAR(20),
    text            VARCHAR(100),
    detail_saved_at TIMESTAMPTZ,
    addition_id     UUID,
    deleted         BOOLEAN       NOT NULL DEFAULT FALSE,
    deleted_at      TIMESTAMPTZ,
    locked          BOOLEAN       NOT NULL DEFAULT FALSE,
    locked_at       TIMESTAMPTZ,
    CONSTRAINT pk_photo PRIMARY KEY (photo_row_id),
    CONSTRAINT uq_photo_attempt UNIQUE (photo_no, attempt_no),
    CONSTRAINT uq_photo_original_key UNIQUE (original_key),
    CONSTRAINT fk_photo_record FOREIGN KEY (record_id) REFERENCES rec.record (record_id),
    CONSTRAINT fk_photo_addition FOREIGN KEY (addition_id) REFERENCES rec.addition (addition_id),
    CONSTRAINT ck_photo_phase CHECK (phase IN ('MOVE_IN', 'ADDITION', 'MOVE_OUT')),
    CONSTRAINT ck_photo_space CHECK (space_code IN (
        'ENTRANCE', 'ROOM', 'KITCHEN', 'BATHROOM', 'WINDOW',
        'OTHER_ROOM', 'BALCONY', 'CLOSET', 'APPLIANCE')),
    CONSTRAINT ck_photo_space_status CHECK (space_status IN ('DEFECT', 'NO_DEFECT', 'NOT_APPLICABLE')),
    CONSTRAINT ck_photo_shot_type CHECK (shot_type IN ('WIDE', 'CLOSE')),
    CONSTRAINT ck_photo_hash_format CHECK (client_hash ~ '^[a-f0-9]{64}$' AND server_hash ~ '^[a-f0-9]{64}$'),
    CONSTRAINT ck_photo_hash_match CHECK (hash_match IN ('MATCH', 'MISMATCH')),
    CONSTRAINT ck_photo_label CHECK (label IS NULL OR label IN (
        'STAIN', 'SCRATCH', 'MOLD', 'NOT_WORKING', 'SMELL', 'OTHER')),
    CONSTRAINT ck_photo_attempt_no CHECK (attempt_no >= 1),
    CONSTRAINT ck_photo_deleted_at CHECK (deleted = (deleted_at IS NOT NULL)),
    CONSTRAINT ck_photo_locked_at CHECK (locked = (locked_at IS NOT NULL)),
    CONSTRAINT ck_photo_not_deleted_and_locked CHECK (NOT (deleted AND locked)),
    CONSTRAINT ck_photo_addition_phase CHECK (addition_id IS NULL OR phase = 'ADDITION')
);

COMMENT ON TABLE  rec.photo IS '사진 정보 1줄 = 올리기 시도 1회. 파일은 사진 저장소, 여기에는 키·시각·지문값만';
COMMENT ON COLUMN rec.photo.attempt_no IS '같은 사진 번호의 올리기 시도 순번. 불일치 뒤 다시 올리면 +1(이전 줄 보존)';
COMMENT ON COLUMN rec.photo.received_at IS '서버가 받은 시각(서비스 시계). 늦게 올라감 표시는 저장하지 않고 계산';
COMMENT ON COLUMN rec.photo.captured_at IS '휴대폰이 알려 준 촬영 시각(참고값). 전달확인 쪽에 넘기지 않음';
COMMENT ON COLUMN rec.photo.server_hash IS '서버가 받은 파일로 계산한 SHA-256 지문값';
COMMENT ON COLUMN rec.photo.deleted IS '확정 전 지우기 표시(소프트 삭제). 원본 파일은 바로 지우지 않음';

-- 2.6 확정(Confirmation). 기록·시점당 1줄. 쌓기만 함
CREATE TABLE rec.confirmation (
    record_id           UUID         NOT NULL,
    phase               VARCHAR(10)  NOT NULL,
    confirmed_at        TIMESTAMPTZ  NOT NULL,
    first_confirmation  BOOLEAN      NOT NULL,
    locked_photo_count  INTEGER      NOT NULL,
    photo_hashes        JSONB        NOT NULL,
    CONSTRAINT pk_confirmation PRIMARY KEY (record_id, phase),
    CONSTRAINT fk_confirmation_record FOREIGN KEY (record_id) REFERENCES rec.record (record_id),
    CONSTRAINT ck_confirmation_phase CHECK (phase IN ('MOVE_IN', 'MOVE_OUT')),
    CONSTRAINT ck_confirmation_count CHECK (locked_photo_count >= 0),
    CONSTRAINT ck_confirmation_hashes CHECK (jsonb_typeof(photo_hashes) = 'object')
);

COMMENT ON COLUMN rec.confirmation.photo_hashes IS '확정 때 잠근 사진 번호 → 서버 지문값 목록({"photo_no": "sha256"})';
COMMENT ON COLUMN rec.confirmation.first_confirmation IS '핵심 지표 집계용 처음 확정 표시(입주만 true)';

-- 2.7 같은 요청 키 결과(IdempotencyScope 보관). 포트 계약(find_idempotent_result, *_atomically) 몫
CREATE TABLE rec.idempotency_result (
    member_id       UUID          NOT NULL,
    operation_id    VARCHAR(64)   NOT NULL,
    idem_key        UUID          NOT NULL,
    request_digest  CHAR(64)      NOT NULL,
    result          JSONB         NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL,
    CONSTRAINT pk_idempotency_result PRIMARY KEY (member_id, operation_id, idem_key)
);

COMMENT ON TABLE rec.idempotency_result IS
    '같은 요청 키의 첫 결과. 최소 24시간 보관(ServicePolicy.idempotency_retention_hours)';
"""

INDEXES = r"""
-- 내 기록 모아 보기, 로그인 후 다음 화면 판정(find_records_by_owner)
CREATE INDEX ix_record_owner ON rec.record (owner_member_id, created_at DESC);

-- 사진 번호로 최신 시도 찾기(find_photo)는 uq_photo_attempt(photo_no, attempt_no)로 충분

-- 같은 사진 번호의 "일치" 줄은 1개만(중복 올리기 방지)
CREATE UNIQUE INDEX uq_photo_match_once ON rec.photo (photo_no) WHERE hash_match = 'MATCH';

-- 진행판·최종확인·비교·확정 읽기 기록(find_photos)
CREATE INDEX ix_photo_record_phase ON rec.photo (record_id, phase);

-- 공간당 5장 상한 셈(count_counted_photos): 일치 + 안 지운 사진만
CREATE INDEX ix_photo_counted ON rec.photo (record_id, phase, space_code)
    WHERE hash_match = 'MATCH' AND deleted = FALSE;

-- 추가 기록에 묶인 사진 찾기
CREATE INDEX ix_photo_addition ON rec.photo (addition_id) WHERE addition_id IS NOT NULL;

-- 추가 기록 목록(기록별)
CREATE INDEX ix_addition_record ON rec.addition (record_id, registered_at);

-- 핵심 지표: 처음 확정된 입주 기록 수 집계
CREATE INDEX ix_confirmation_first ON rec.confirmation (confirmed_at)
    WHERE phase = 'MOVE_IN' AND first_confirmation = TRUE;

-- 같은 요청 키 결과 정리(24시간 지난 줄)
CREATE INDEX ix_idempotency_created ON rec.idempotency_result (created_at);
"""

LOCK_RULES = r"""
-- 4.1 시점 잠금 여부 계산
CREATE OR REPLACE FUNCTION rec.phase_locked(p_record_id UUID, p_phase VARCHAR)
RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
    SELECT CASE p_phase
             WHEN 'MOVE_IN'  THEN r.move_in_confirmed_at IS NOT NULL
             WHEN 'MOVE_OUT' THEN r.move_out_confirmed_at IS NOT NULL
             ELSE FALSE
           END
      FROM rec.record r
     WHERE r.record_id = p_record_id
$$;

-- 4.2 기록: 확정 시각 되돌리기 금지, 확정 뒤 집 정보·입주일 고치기 금지, 지우기 금지
CREATE OR REPLACE FUNCTION rec.guard_record() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 기록은 지울 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.record_id <> OLD.record_id
       OR NEW.owner_member_id <> OLD.owner_member_id
       OR NEW.created_at <> OLD.created_at THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 기록 번호·주인·생성 시각은 바꿀 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.move_in_confirmed_at IS NOT NULL AND (
           NEW.move_in_confirmed_at IS DISTINCT FROM OLD.move_in_confirmed_at
        OR NEW.address <> OLD.address
        OR NEW.address_detail <> OLD.address_detail
        OR NEW.move_in_date <> OLD.move_in_date) THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 입주 확정 뒤 집 정보·입주일·확정 시각은 바꿀 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.move_out_confirmed_at IS NOT NULL
       AND NEW.move_out_confirmed_at IS DISTINCT FROM OLD.move_out_confirmed_at THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 퇴거 확정 시각은 바꿀 수 없음' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER tg_record_guard
    BEFORE UPDATE OR DELETE ON rec.record
    FOR EACH ROW EXECUTE FUNCTION rec.guard_record();

-- 4.3 공간 상태: 잠긴 시점은 넣기·고치기·지우기 금지
CREATE OR REPLACE FUNCTION rec.guard_space_entry() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF rec.phase_locked(OLD.record_id, OLD.phase) THEN
            RAISE EXCEPTION 'RECORD_LOCKED: 확정된 시점의 공간 상태는 지울 수 없음' USING ERRCODE = 'P0001';
        END IF;
        RETURN OLD;
    END IF;
    IF rec.phase_locked(NEW.record_id, NEW.phase) THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 확정된 시점의 공간 상태는 바꿀 수 없음' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER tg_space_entry_guard
    BEFORE INSERT OR UPDATE OR DELETE ON rec.space_entry
    FOR EACH ROW EXECUTE FUNCTION rec.guard_space_entry();

-- 4.4 사진: 지우기(DELETE) 금지, 원본 키·시각·지문값 바꾸기 금지, 잠긴 줄 고치기 금지.
--     잠그기(locked false→true, 확정·추가 기록 등록)만 잠긴 시점에서도 허용
CREATE OR REPLACE FUNCTION rec.guard_photo() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_only_locking BOOLEAN;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 사진 정보는 지울 수 없음(지움 표시만 가능)' USING ERRCODE = 'P0001';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF rec.phase_locked(NEW.record_id, NEW.phase) THEN
            RAISE EXCEPTION 'RECORD_LOCKED: 확정된 시점에는 사진을 더할 수 없음' USING ERRCODE = 'P0001';
        END IF;
        RETURN NEW;
    END IF;

    -- UPDATE
    IF OLD.locked THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 잠긴 사진은 고칠 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.photo_no <> OLD.photo_no OR NEW.attempt_no <> OLD.attempt_no
       OR NEW.record_id <> OLD.record_id OR NEW.phase <> OLD.phase
       OR NEW.space_code <> OLD.space_code OR NEW.shot_type <> OLD.shot_type
       OR NEW.original_key <> OLD.original_key OR NEW.thumbnail_key <> OLD.thumbnail_key
       OR NEW.received_at <> OLD.received_at
       OR NEW.captured_at IS DISTINCT FROM OLD.captured_at
       OR NEW.client_hash <> OLD.client_hash OR NEW.server_hash <> OLD.server_hash
       OR NEW.hash_match <> OLD.hash_match THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 사진 키·시각·지문값은 바꿀 수 없음' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.deleted AND NOT NEW.deleted THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 지운 사진은 되살릴 수 없음' USING ERRCODE = 'P0001';
    END IF;

    v_only_locking := (NOT OLD.locked AND NEW.locked)
        AND NEW.space_status = OLD.space_status
        AND NEW.label IS NOT DISTINCT FROM OLD.label
        AND NEW.text IS NOT DISTINCT FROM OLD.text
        AND NEW.detail_saved_at IS NOT DISTINCT FROM OLD.detail_saved_at
        AND NEW.deleted = OLD.deleted;

    IF rec.phase_locked(OLD.record_id, OLD.phase) AND NOT v_only_locking THEN
        RAISE EXCEPTION 'RECORD_LOCKED: 확정된 시점의 사진은 고칠 수 없음' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER tg_photo_guard
    BEFORE INSERT OR UPDATE OR DELETE ON rec.photo
    FOR EACH ROW EXECUTE FUNCTION rec.guard_photo();

-- 4.5 확정·추가 기록: 쌓기만(고치기·지우기 금지)
CREATE OR REPLACE FUNCTION rec.reject_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'RECORD_LOCKED: % 줄은 쌓기만 가능(고치기·지우기 금지)', TG_TABLE_NAME
        USING ERRCODE = 'P0001';
END
$$;

CREATE TRIGGER tg_confirmation_append_only
    BEFORE UPDATE OR DELETE ON rec.confirmation
    FOR EACH ROW EXECUTE FUNCTION rec.reject_change();

CREATE TRIGGER tg_addition_append_only
    BEFORE UPDATE OR DELETE ON rec.addition
    FOR EACH ROW EXECUTE FUNCTION rec.reject_change();
"""

GRANTS = r"""
-- 기록 서비스 계정: 자기 스키마만. 지우기 권한은 같은 요청 키 결과 정리에만 줌
GRANT SELECT, INSERT, UPDATE ON
    rec.member, rec.record, rec.space_entry, rec.addition, rec.photo, rec.confirmation
    TO rec_app;
GRANT SELECT, INSERT, DELETE ON rec.idempotency_result TO rec_app;
GRANT EXECUTE ON FUNCTION rec.phase_locked(UUID, VARCHAR) TO rec_app;
"""

DROP_ALL = """
DROP TABLE IF EXISTS rec.idempotency_result, rec.confirmation, rec.photo, rec.addition, rec.space_entry,
    rec.record, rec.member CASCADE;
DROP FUNCTION IF EXISTS rec.guard_record(), rec.guard_space_entry(), rec.guard_photo(), rec.reject_change(),
    rec.phase_locked(UUID, VARCHAR);
"""


def _run(sql: str) -> None:
    """여러 문장을 매개변수 없이 한 번에 실행함(퍼센트 문자가 든 오류 메시지를 보존하려고 드라이버에 직접 전달)."""
    driver_connection = op.get_bind().connection.driver_connection
    driver_connection.execute(sql)


def upgrade() -> None:
    """테이블 → 인덱스 → 잠금 규칙 → 권한 순서로 적용함."""
    _run(TABLES)
    _run(INDEXES)
    _run(LOCK_RULES)
    _run(GRANTS)


def downgrade() -> None:
    """rec 스키마의 테이블과 함수를 지움(스키마·역할은 남김)."""
    _run(DROP_ALL)
