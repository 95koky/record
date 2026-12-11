-- 스키마·역할 준비만 init이 맡음. 테이블·인덱스·트리거·권한은 record-service/alembic 마이그레이션이 적용함(계획서 C-05)
-- 원본: docs/design/database/record-service-schema.md 1장
-- 운영 계정(관리자)이 1회 실행. 비밀번호는 스크립트에 쓰지 않고 운영 환경에서 따로 설정함
CREATE SCHEMA IF NOT EXISTS rec;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rec_app') THEN
        CREATE ROLE rec_app LOGIN;
    END IF;
END
$$;

REVOKE ALL ON SCHEMA rec FROM PUBLIC;
GRANT USAGE ON SCHEMA rec TO rec_app;

