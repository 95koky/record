-- db: bangjeung
-- check-table: rec.member
-- 기록 서비스(rec) 시험 데이터. 가짜 계정·가짜 사진 정보만 담음(NFR-14). 명세: docs/develop/test-data.md
-- 확정된 시점은 DB 규칙(트리거)이 사진·공간 상태 넣기를 막으므로 다음 순서로 넣음(삽입 외 갱신은 마지막 2문장뿐):
--   기록(확정 시각 비움) → 공간 상태 → 사진(잠금 표시 포함) → 추가 기록 → 확정 줄 → 확정 시각 채우기
-- 날짜는 적재하는 날(한국 시간)을 기준으로 계산해 덧붙이기 7일·응답 없음 5일 경계가 매번 같게 유지됨
SELECT (now() AT TIME ZONE 'Asia/Seoul')::date AS today \gset
TRUNCATE rec.idempotency_result, rec.confirmation, rec.photo, rec.addition, rec.space_entry, rec.record, rec.member
    RESTART IDENTITY CASCADE;

-- 회원 9명(고정 번호). 임대인·임차인 구분은 저장하지 않음
INSERT INTO rec.member (member_id, kakao_account_no, privacy_agreed_at, policy_version, created_at) VALUES
    ('00000000-0000-4000-8000-000000000101', 'seed-kakao-0101', (:'today'::date - 8 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 8 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000102', 'seed-kakao-0102', (:'today'::date - 8 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 8 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000103', 'seed-kakao-0103', (:'today'::date - 420 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 420 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000104', 'seed-kakao-0104', (:'today'::date - 40 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 40 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000105', 'seed-kakao-0105', (:'today'::date - 2 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 2 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000106', 'seed-kakao-0106', (:'today'::date - 9 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 9 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000107', 'seed-kakao-0107', (:'today'::date - 420 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 420 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000108', 'seed-kakao-0108', (:'today'::date - 40 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 40 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'),
    ('00000000-0000-4000-8000-000000000109', 'seed-kakao-0109', (:'today'::date - 390 + time '09:00:00') AT TIME ZONE 'Asia/Seoul', 'seed-policy-1', (:'today'::date - 390 + time '09:00:00') AT TIME ZONE 'Asia/Seoul');

-- 기록 7건(확정 시각은 마지막에 채움)
INSERT INTO rec.record (record_id, owner_member_id, address, address_detail, move_in_date, move_out_date,
                        move_out_alert_dates, created_at)
SELECT v.record_id::uuid, v.owner_member_id::uuid, v.address, v.address_detail, v.move_in_date, v.move_out_date,
       ARRAY[(v.move_out_date - interval '1 month')::date, v.move_out_date - 14, v.move_out_date],
       v.created_at AT TIME ZONE 'Asia/Seoul'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', '서울특별시 가상구 시험로 11', '101동 1101호', :'today'::date + 0, (:'today'::date + interval '2 years')::date - 1, :'today'::date - 1 + time '20:10:00'),
    ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000102', '서울특별시 가상구 시험로 22', '202동 1202호', :'today'::date - 5, (:'today'::date - 5 + interval '2 years')::date - 1, :'today'::date - 6 + time '18:00:00'),
    ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000103', '경기도 가상시 데모길 33', '303호', :'today'::date - 400, :'today'::date - 3, :'today'::date - 401 + time '19:00:00'),
    ('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000109', '부산광역시 가상구 예시로 44', '404호', :'today'::date - 380, :'today'::date + 20, :'today'::date - 381 + time '19:00:00'),
    ('00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000104', '인천광역시 가상구 샘플로 55', '505호', :'today'::date - 30, (:'today'::date - 30 + interval '2 years')::date - 1, :'today'::date - 31 + time '19:00:00'),
    ('00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000106', '대전광역시 가상구 경계로 66', '606호', :'today'::date - 6, (:'today'::date - 6 + interval '2 years')::date - 1, :'today'::date - 7 + time '19:00:00'),
    ('00000000-0000-4000-8000-000000000207', '00000000-0000-4000-8000-000000000106', left(repeat('가상시 시험구 경계값로 ', 30), 200), left(repeat('가', 60), 50), :'today'::date - 7, (:'today'::date - 7 + interval '2 years')::date - 1, :'today'::date - 8 + time '19:00:00')
) AS v(record_id, owner_member_id, address, address_detail, move_in_date, move_out_date, created_at);

-- 공간 상태(입주·퇴거 시점만)
INSERT INTO rec.space_entry (record_id, phase, space_code, status, updated_at)
SELECT v.record_id::uuid, v.phase, v.space_code, v.status, v.updated_at AT TIME ZONE 'Asia/Seoul'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000201', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 1 + time '20:20:00'),
    ('00000000-0000-4000-8000-000000000201', 'MOVE_IN', 'ROOM', 'DEFECT', :'today'::date - 1 + time '20:20:00'),
    ('00000000-0000-4000-8000-000000000201', 'MOVE_IN', 'KITCHEN', 'NOT_APPLICABLE', :'today'::date - 1 + time '20:20:00'),
    ('00000000-0000-4000-8000-000000000201', 'MOVE_IN', 'BATHROOM', 'DEFECT', :'today'::date - 1 + time '20:20:00'),
    ('00000000-0000-4000-8000-000000000201', 'MOVE_IN', 'OTHER_ROOM', 'DEFECT', :'today'::date - 1 + time '20:41:00'),
    ('00000000-0000-4000-8000-000000000201', 'MOVE_IN', 'CLOSET', 'NOT_APPLICABLE', :'today'::date - 1 + time '20:41:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'ROOM', 'DEFECT', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'BATHROOM', 'DEFECT', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'WINDOW', 'DEFECT', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'BALCONY', 'NOT_APPLICABLE', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', 'APPLIANCE', 'NO_DEFECT', :'today'::date - 5 + time '08:30:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 400 + time '09:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_IN', 'ROOM', 'DEFECT', :'today'::date - 400 + time '09:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', :'today'::date - 400 + time '09:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', :'today'::date - 400 + time '09:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_IN', 'WINDOW', 'DEFECT', :'today'::date - 400 + time '09:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_OUT', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 3 + time '14:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_OUT', 'ROOM', 'DEFECT', :'today'::date - 3 + time '14:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_OUT', 'KITCHEN', 'NO_DEFECT', :'today'::date - 3 + time '14:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_OUT', 'BATHROOM', 'DEFECT', :'today'::date - 3 + time '14:00:00'),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_OUT', 'BALCONY', 'NO_DEFECT', :'today'::date - 3 + time '14:00:00'),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 380 + time '09:10:00'),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_IN', 'ROOM', 'NO_DEFECT', :'today'::date - 380 + time '09:11:00'),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', :'today'::date - 380 + time '09:12:00'),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_IN', 'BATHROOM', 'DEFECT', :'today'::date - 380 + time '09:13:00'),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_OUT', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 1 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_OUT', 'ROOM', 'DEFECT', :'today'::date - 1 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000000205', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 30 + time '09:10:00'),
    ('00000000-0000-4000-8000-000000000205', 'MOVE_IN', 'ROOM', 'NO_DEFECT', :'today'::date - 30 + time '09:11:00'),
    ('00000000-0000-4000-8000-000000000205', 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', :'today'::date - 30 + time '09:12:00'),
    ('00000000-0000-4000-8000-000000000205', 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', :'today'::date - 30 + time '09:13:00'),
    ('00000000-0000-4000-8000-000000000206', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 6 + time '09:10:00'),
    ('00000000-0000-4000-8000-000000000206', 'MOVE_IN', 'ROOM', 'NO_DEFECT', :'today'::date - 6 + time '09:11:00'),
    ('00000000-0000-4000-8000-000000000206', 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', :'today'::date - 6 + time '09:12:00'),
    ('00000000-0000-4000-8000-000000000206', 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', :'today'::date - 6 + time '09:13:00'),
    ('00000000-0000-4000-8000-000000000207', 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', :'today'::date - 7 + time '09:10:00'),
    ('00000000-0000-4000-8000-000000000207', 'MOVE_IN', 'ROOM', 'NO_DEFECT', :'today'::date - 7 + time '09:11:00'),
    ('00000000-0000-4000-8000-000000000207', 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', :'today'::date - 7 + time '09:12:00'),
    ('00000000-0000-4000-8000-000000000207', 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', :'today'::date - 7 + time '09:13:00')
) AS v(record_id, phase, space_code, status, updated_at);

-- 추가 기록(쌓기만). 묶인 사진은 위 사진 줄의 addition_id로 연결됨
INSERT INTO rec.addition (addition_id, record_id, day_n, registered_at, label, text, late_reason)
SELECT v.addition_id::uuid, v.record_id::uuid, (v.registered_at::date - r.move_in_date + 1)::smallint,
       v.registered_at AT TIME ZONE 'Asia/Seoul', v.label, v.note, v.late_reason
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000202', :'today'::date - 4 + time '11:00:00', 'STAIN', '싱크대 아래 물 자국', NULL::text),
    ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000202', :'today'::date - 2 + time '21:00:00', 'NOT_WORKING', '식기세척기 작동 안 됨', '앱 오류로 하루 늦게 올렸어요'),
    ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000206', :'today'::date + 0 + time '00:00:01', 'SMELL', '배수구 냄새', NULL::text),
    ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000207', :'today'::date - 1 + time '23:59:59', 'OTHER', '7일째 마지막 초에 남긴 기록', NULL::text)
) AS v(addition_id, record_id, registered_at, label, note, late_reason)
  JOIN rec.record r ON r.record_id = v.record_id::uuid;

-- 사진 정보. 키는 가짜(사진 저장소에 파일 없음), 지문값은 사진 번호에서 계산한 SHA-256(소문자 16진수 64자)
-- 불일치 줄은 앱 지문값만 다르게 넣음. 잠금·지움 표시는 시각이 있을 때만 켬(DB 검사식과 같은 규칙)
INSERT INTO rec.photo (photo_no, attempt_no, record_id, phase, space_code, space_status, shot_type, original_key,
                       thumbnail_key, received_at, captured_at, client_hash, server_hash, hash_match, label, text,
                       detail_saved_at, addition_id, deleted, deleted_at, locked, locked_at)
SELECT v.photo_no, v.attempt_no::smallint, v.record_id, v.phase, v.space_code, v.space_status, v.shot_type,
       'seed/' || v.record_id || '/' || v.photo_no || '-a' || v.attempt_no || '_orig',
       'seed/' || v.record_id || '/' || v.photo_no || '-a' || v.attempt_no || '_thumb.jpg',
       v.received_at AT TIME ZONE 'Asia/Seoul', v.captured_at AT TIME ZONE 'Asia/Seoul',
       CASE WHEN v.hash_match = 'MATCH'
            THEN encode(sha256(convert_to(v.photo_no || '-' || v.attempt_no, 'UTF8')), 'hex')
            ELSE encode(sha256(convert_to(v.photo_no || '-' || v.attempt_no || '-client', 'UTF8')), 'hex') END,
       encode(sha256(convert_to(v.photo_no || '-' || v.attempt_no, 'UTF8')), 'hex'),
       v.hash_match, v.label, v.note, v.detail_saved_at AT TIME ZONE 'Asia/Seoul', v.addition_id,
       v.deleted_at IS NOT NULL, v.deleted_at AT TIME ZONE 'Asia/Seoul',
       v.locked_at IS NOT NULL, v.locked_at AT TIME ZONE 'Asia/Seoul'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000401001'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 1 + time '20:25:00', :'today'::date - 1 + time '20:24:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401002'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'CLOSE', :'today'::date - 1 + time '20:26:00', :'today'::date - 1 + time '20:25:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401003'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '20:30:00', :'today'::date - 1 + time '20:29:00', 'MATCH', 'SCRATCH', '바닥 긁힘', :'today'::date - 1 + time '20:30:00', NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401004'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 1 + time '20:31:00', :'today'::date - 1 + time '20:30:00', 'MATCH', 'STAIN', '벽지 얼룩', :'today'::date - 1 + time '20:31:00', NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401005'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '20:32:00', :'today'::date - 1 + time '20:31:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401006'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '20:33:00', :'today'::date - 1 + time '20:32:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401007'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 1 + time '20:35:00', :'today'::date - 1 + time '20:34:00', 'MISMATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401007'::uuid, 2, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 1 + time '20:36:00', :'today'::date - 1 + time '20:35:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401008'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '20:37:00', :'today'::date - 1 + time '20:36:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, :'today'::date - 1 + time '20:40:00', NULL::timestamp),
    ('00000000-0000-4000-8000-000000401009'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '20:38:00', :'today'::date - 1 + time '20:37:00', 'MISMATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401010'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'OTHER_ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '20:42:00', :'today'::date - 1 + time '20:41:00', 'MATCH', 'SMELL', '곰팡이 냄새', :'today'::date - 1 + time '20:42:00', NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000401011'::uuid, 1, '00000000-0000-4000-8000-000000000201'::uuid, 'MOVE_IN', 'OTHER_ROOM', 'DEFECT', 'CLOSE', :'today'::date - 1 + time '20:43:00', :'today'::date - 1 + time '20:42:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000402001'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 5 + time '08:40:00', :'today'::date - 5 + time '08:39:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402002'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'CLOSE', :'today'::date - 5 + time '08:41:00', NULL::timestamp, 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402003'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 5 + time '08:42:00', :'today'::date - 5 + time '08:41:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, :'today'::date - 5 + time '08:50:00', NULL::timestamp),
    ('00000000-0000-4000-8000-000000402004'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 5 + time '08:45:00', :'today'::date - 5 + time '08:44:00', 'MATCH', 'SCRATCH', '가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가', :'today'::date - 5 + time '08:45:00', NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402005'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 5 + time '08:46:00', :'today'::date - 5 + time '08:45:00', 'MATCH', 'STAIN', '천장 모서리 얼룩', :'today'::date - 5 + time '08:46:00', NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402006'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 5 + time '08:47:00', :'today'::date - 5 + time '08:46:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402007'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 5 + time '08:50:00', :'today'::date - 5 + time '08:49:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402008'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'CLOSE', :'today'::date - 5 + time '08:51:00', :'today'::date - 5 + time '08:50:00', 'MISMATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000402008'::uuid, 2, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'CLOSE', :'today'::date - 5 + time '08:52:00', :'today'::date - 5 + time '08:51:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402009'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'BATHROOM', 'DEFECT', 'WIDE', :'today'::date - 5 + time '08:55:00', :'today'::date - 5 + time '08:54:00', 'MATCH', 'MOLD', '타일 줄눈 곰팡이', :'today'::date - 5 + time '08:55:00', NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402010'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'BATHROOM', 'DEFECT', 'CLOSE', :'today'::date - 5 + time '08:56:00', :'today'::date - 5 + time '08:55:00', 'MATCH', 'MOLD', NULL::text, :'today'::date - 5 + time '08:56:00', NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402011'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'WINDOW', 'DEFECT', 'WIDE', :'today'::date - 5 + time '09:10:00', :'today'::date - 5 + time '06:10:00', 'MATCH', 'NOT_WORKING', '잠금장치 헐거움', :'today'::date - 5 + time '09:10:00', NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402012'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'MOVE_IN', 'APPLIANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 5 + time '09:15:00', :'today'::date - 5 + time '09:14:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 5 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000402013'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'ADDITION', 'KITCHEN', 'DEFECT', 'WIDE', :'today'::date - 4 + time '10:50:00', :'today'::date - 4 + time '10:49:00', 'MATCH', 'STAIN', NULL::text, NULL::timestamp, '00000000-0000-4000-8000-000000000501'::uuid, NULL::timestamp, :'today'::date - 4 + time '11:00:00'),
    ('00000000-0000-4000-8000-000000402014'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'ADDITION', 'APPLIANCE', 'DEFECT', 'WIDE', :'today'::date - 2 + time '20:50:00', :'today'::date - 2 + time '20:49:00', 'MATCH', 'NOT_WORKING', NULL::text, NULL::timestamp, '00000000-0000-4000-8000-000000000502'::uuid, NULL::timestamp, :'today'::date - 2 + time '21:00:00'),
    ('00000000-0000-4000-8000-000000402015'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'ADDITION', 'APPLIANCE', 'DEFECT', 'CLOSE', :'today'::date - 2 + time '20:51:00', :'today'::date - 2 + time '20:50:00', 'MATCH', 'NOT_WORKING', NULL::text, NULL::timestamp, '00000000-0000-4000-8000-000000000502'::uuid, NULL::timestamp, :'today'::date - 2 + time '21:00:00'),
    ('00000000-0000-4000-8000-000000402016'::uuid, 1, '00000000-0000-4000-8000-000000000202'::uuid, 'ADDITION', 'WINDOW', 'DEFECT', 'WIDE', :'today'::date - 1 + time '10:00:00', :'today'::date - 1 + time '09:59:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000403001'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 400 + time '09:10:00', :'today'::date - 400 + time '09:09:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 400 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000403002'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 400 + time '09:20:00', :'today'::date - 400 + time '09:19:00', 'MATCH', 'SCRATCH', '바닥 긁힘', :'today'::date - 400 + time '09:20:00', NULL::uuid, NULL::timestamp, :'today'::date - 400 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000403003'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_IN', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 400 + time '09:21:00', :'today'::date - 400 + time '09:20:00', 'MATCH', 'SCRATCH', NULL::text, :'today'::date - 400 + time '09:21:00', NULL::uuid, NULL::timestamp, :'today'::date - 400 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000403004'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 400 + time '09:30:00', :'today'::date - 400 + time '09:29:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 400 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000403005'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 400 + time '09:40:00', :'today'::date - 400 + time '09:39:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 400 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000403006'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_IN', 'WINDOW', 'DEFECT', 'WIDE', :'today'::date - 400 + time '09:45:00', :'today'::date - 400 + time '09:44:00', 'MATCH', 'OTHER', '창틀 변색', :'today'::date - 400 + time '09:45:00', NULL::uuid, NULL::timestamp, :'today'::date - 400 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000403007'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_OUT', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 3 + time '14:10:00', :'today'::date - 3 + time '14:09:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000403008'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_OUT', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 3 + time '14:20:00', :'today'::date - 3 + time '14:19:00', 'MATCH', 'SCRATCH', '입주 때보다 길어짐', :'today'::date - 3 + time '14:20:00', NULL::uuid, NULL::timestamp, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000403009'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_OUT', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 3 + time '14:21:00', :'today'::date - 3 + time '14:20:00', 'MATCH', 'SCRATCH', NULL::text, :'today'::date - 3 + time '14:21:00', NULL::uuid, NULL::timestamp, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000403010'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_OUT', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 3 + time '14:30:00', :'today'::date - 3 + time '14:29:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000403011'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_OUT', 'BATHROOM', 'DEFECT', 'WIDE', :'today'::date - 3 + time '14:40:00', :'today'::date - 3 + time '14:39:00', 'MATCH', 'MOLD', NULL::text, :'today'::date - 3 + time '14:40:00', NULL::uuid, NULL::timestamp, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000403012'::uuid, 1, '00000000-0000-4000-8000-000000000203'::uuid, 'MOVE_OUT', 'BALCONY', 'NO_DEFECT', 'WIDE', :'today'::date - 3 + time '14:45:00', :'today'::date - 3 + time '14:44:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000404001'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 380 + time '09:10:30', :'today'::date - 380 + time '09:09:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 380 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000404002'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_IN', 'ROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 380 + time '09:11:30', :'today'::date - 380 + time '09:10:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 380 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000404003'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 380 + time '09:12:30', :'today'::date - 380 + time '09:11:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 380 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000404004'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_IN', 'BATHROOM', 'DEFECT', 'WIDE', :'today'::date - 380 + time '09:13:30', :'today'::date - 380 + time '09:12:30', 'MATCH', 'STAIN', '시험용 메모', :'today'::date - 380 + time '09:13:30', NULL::uuid, NULL::timestamp, :'today'::date - 380 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000404005'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_OUT', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 1 + time '15:05:00', :'today'::date - 1 + time '15:04:00', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000404006'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_OUT', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '15:10:00', :'today'::date - 1 + time '15:09:00', 'MATCH', 'STAIN', NULL::text, :'today'::date - 1 + time '15:10:00', NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000404007'::uuid, 1, '00000000-0000-4000-8000-000000000204'::uuid, 'MOVE_OUT', 'ROOM', 'DEFECT', 'CLOSE', :'today'::date - 1 + time '15:11:00', :'today'::date - 1 + time '15:10:00', 'MATCH', 'STAIN', NULL::text, :'today'::date - 1 + time '15:11:00', NULL::uuid, NULL::timestamp, NULL::timestamp),
    ('00000000-0000-4000-8000-000000405001'::uuid, 1, '00000000-0000-4000-8000-000000000205'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 30 + time '09:10:30', :'today'::date - 30 + time '09:09:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 30 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000405002'::uuid, 1, '00000000-0000-4000-8000-000000000205'::uuid, 'MOVE_IN', 'ROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 30 + time '09:11:30', :'today'::date - 30 + time '09:10:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 30 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000405003'::uuid, 1, '00000000-0000-4000-8000-000000000205'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 30 + time '09:12:30', :'today'::date - 30 + time '09:11:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 30 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000405004'::uuid, 1, '00000000-0000-4000-8000-000000000205'::uuid, 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 30 + time '09:13:30', :'today'::date - 30 + time '09:12:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 30 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000406001'::uuid, 1, '00000000-0000-4000-8000-000000000206'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 6 + time '09:10:30', :'today'::date - 6 + time '09:09:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 6 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000406002'::uuid, 1, '00000000-0000-4000-8000-000000000206'::uuid, 'MOVE_IN', 'ROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 6 + time '09:11:30', :'today'::date - 6 + time '09:10:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 6 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000406003'::uuid, 1, '00000000-0000-4000-8000-000000000206'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 6 + time '09:12:30', :'today'::date - 6 + time '09:11:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 6 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000406004'::uuid, 1, '00000000-0000-4000-8000-000000000206'::uuid, 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 6 + time '09:13:30', :'today'::date - 6 + time '09:12:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 6 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000406005'::uuid, 1, '00000000-0000-4000-8000-000000000206'::uuid, 'ADDITION', 'BATHROOM', 'DEFECT', 'WIDE', :'today'::date + 0 + time '00:00:00', :'today'::date - 1 + time '23:59:00', 'MATCH', 'SMELL', NULL::text, NULL::timestamp, '00000000-0000-4000-8000-000000000503'::uuid, NULL::timestamp, :'today'::date + 0 + time '00:00:01'),
    ('00000000-0000-4000-8000-000000407001'::uuid, 1, '00000000-0000-4000-8000-000000000207'::uuid, 'MOVE_IN', 'ENTRANCE', 'NO_DEFECT', 'WIDE', :'today'::date - 7 + time '09:10:30', :'today'::date - 7 + time '09:09:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 7 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000407002'::uuid, 1, '00000000-0000-4000-8000-000000000207'::uuid, 'MOVE_IN', 'ROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 7 + time '09:11:30', :'today'::date - 7 + time '09:10:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 7 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000407003'::uuid, 1, '00000000-0000-4000-8000-000000000207'::uuid, 'MOVE_IN', 'KITCHEN', 'NO_DEFECT', 'WIDE', :'today'::date - 7 + time '09:12:30', :'today'::date - 7 + time '09:11:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 7 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000407004'::uuid, 1, '00000000-0000-4000-8000-000000000207'::uuid, 'MOVE_IN', 'BATHROOM', 'NO_DEFECT', 'WIDE', :'today'::date - 7 + time '09:13:30', :'today'::date - 7 + time '09:12:30', 'MATCH', NULL::text, NULL::text, NULL::timestamp, NULL::uuid, NULL::timestamp, :'today'::date - 7 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000407005'::uuid, 1, '00000000-0000-4000-8000-000000000207'::uuid, 'ADDITION', 'ROOM', 'DEFECT', 'WIDE', :'today'::date - 1 + time '23:59:30', :'today'::date - 1 + time '23:58:30', 'MATCH', 'OTHER', NULL::text, NULL::timestamp, '00000000-0000-4000-8000-000000000504'::uuid, NULL::timestamp, :'today'::date - 1 + time '23:59:59')
) AS v(photo_no, attempt_no, record_id, phase, space_code, space_status, shot_type, received_at, captured_at,
       hash_match, label, note, detail_saved_at, addition_id, deleted_at, locked_at);

-- 확정 줄(쌓기만). 잠긴 사진 번호 → 서버 지문값 목록과 개수는 위 사진 줄에서 그대로 뽑음
INSERT INTO rec.confirmation (record_id, phase, confirmed_at, first_confirmation, locked_photo_count, photo_hashes)
SELECT v.record_id::uuid, v.phase, v.confirmed_at AT TIME ZONE 'Asia/Seoul', v.first_confirmation,
       count(p.photo_no), COALESCE(jsonb_object_agg(p.photo_no::text, p.server_hash) FILTER (WHERE p.photo_no IS NOT NULL), '{}'::jsonb)
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000202', 'MOVE_IN', :'today'::date - 5 + time '09:30:00', true),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_IN', :'today'::date - 400 + time '10:00:00', true),
    ('00000000-0000-4000-8000-000000000203', 'MOVE_OUT', :'today'::date - 3 + time '15:00:00', false),
    ('00000000-0000-4000-8000-000000000204', 'MOVE_IN', :'today'::date - 380 + time '10:00:00', true),
    ('00000000-0000-4000-8000-000000000205', 'MOVE_IN', :'today'::date - 30 + time '10:00:00', true),
    ('00000000-0000-4000-8000-000000000206', 'MOVE_IN', :'today'::date - 6 + time '10:00:00', true),
    ('00000000-0000-4000-8000-000000000207', 'MOVE_IN', :'today'::date - 7 + time '10:00:00', true)
) AS v(record_id, phase, confirmed_at, first_confirmation)
  LEFT JOIN rec.photo p ON p.record_id = v.record_id::uuid AND p.phase = v.phase AND p.locked
                       AND p.hash_match = 'MATCH' AND NOT p.deleted
 GROUP BY v.record_id, v.phase, v.confirmed_at, v.first_confirmation;

-- 마지막 갱신 2문장: 확정 시각을 비어 있던 값에서 채우는 것만 DB 규칙이 허용함(확정 줄의 시각과 같은 값)
UPDATE rec.record r SET move_in_confirmed_at = c.confirmed_at
  FROM rec.confirmation c WHERE c.record_id = r.record_id AND c.phase = 'MOVE_IN';
UPDATE rec.record r SET move_out_confirmed_at = c.confirmed_at
  FROM rec.confirmation c WHERE c.record_id = r.record_id AND c.phase = 'MOVE_OUT';
