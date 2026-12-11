-- 자동 추출: docs/design/database/delivery-service-schema.md 의 1(스키마·역할)장. 원본이 정본이며 수정 시 원본을 먼저 고침
-- 마이그레이션(Alembic)은 Phase 2/Step 1 몫. 이 파일은 로컬 최초 기동용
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

