-- db: bangjeung
-- check-table: dlv.share_link
-- 전달확인 서비스(dlv) 시험 데이터. 회원·기록 번호는 기록 서비스 시드(01)의 고정 번호를 그대로 씀(FK 없음)
-- 기록 서비스 시드를 먼저 적재해야 링크 열람 등 두 서비스 연동 시험이 맞음
SELECT (now() AT TIME ZONE 'Asia/Seoul')::date AS today \gset
TRUNCATE dlv.idempotency_result, dlv.response_line, dlv.view_summary, dlv.access_step_line, dlv.delivery_line,
    dlv.share_link RESTART IDENTITY CASCADE;

-- 공유 링크 6건(기록 4번은 폐기된 옛 링크 1건 + 활성 링크 1건). 링크 값은 시험용 가짜 값
INSERT INTO dlv.share_link (link_id, record_id, token, created_at, revoked_at, bound_member_id, bound_at)
SELECT v.link_id::uuid, v.record_id::uuid, v.token, v.created_at AT TIME ZONE 'Asia/Seoul',
       v.revoked_at AT TIME ZONE 'Asia/Seoul', v.bound_member_id::uuid, v.bound_at AT TIME ZONE 'Asia/Seoul'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000202', 'seed-link-0002-aaaaaaaaaaaaaaaaaaaaaaaaa', :'today'::date - 5 + time '10:00:00', NULL::timestamp, '00000000-0000-4000-8000-000000000107'::text, :'today'::date - 4 + time '10:05:00'),
    ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000203', 'seed-link-0003-aaaaaaaaaaaaaaaaaaaaaaaaa', :'today'::date - 399 + time '09:00:00', NULL::timestamp, '00000000-0000-4000-8000-000000000107'::text, :'today'::date - 399 + time '18:05:00'),
    ('00000000-0000-4000-8000-000000000341', '00000000-0000-4000-8000-000000000204', 'seed-link-0041-aaaaaaaaaaaaaaaaaaaaaaaaa', :'today'::date - 379 + time '09:00:00', :'today'::date - 379 + time '09:40:00', NULL::text, NULL::timestamp),
    ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000204', 'seed-link-0004-aaaaaaaaaaaaaaaaaaaaaaaaa', :'today'::date - 379 + time '09:41:00', NULL::timestamp, '00000000-0000-4000-8000-000000000107'::text, :'today'::date - 379 + time '20:05:00'),
    ('00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000205', 'seed-link-0005-aaaaaaaaaaaaaaaaaaaaaaaaa', :'today'::date - 30 + time '10:30:00', NULL::timestamp, '00000000-0000-4000-8000-000000000108'::text, :'today'::date - 5 + time '10:02:00'),
    ('00000000-0000-4000-8000-000000000306', '00000000-0000-4000-8000-000000000206', 'seed-link-0006-aaaaaaaaaaaaaaaaaaaaaaaaa', :'today'::date - 6 + time '10:30:00', NULL::timestamp, NULL::text, NULL::timestamp)
) AS v(link_id, record_id, token, created_at, revoked_at, bound_member_id, bound_at);

-- 보낸 줄(쌓기만)
INSERT INTO dlv.delivery_line (delivery_id, record_id, link_id, channel, round, sent_at)
SELECT v.delivery_id::uuid, v.record_id::uuid, v.link_id::uuid, v.channel, v.round, v.sent_at AT TIME ZONE 'Asia/Seoul'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000701', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000302', 'KAKAOTALK', 'FIRST', :'today'::date - 5 + time '10:10:00'),
    ('00000000-0000-4000-8000-000000000702', '00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000302', 'SMS', 'SECOND', :'today'::date - 2 + time '21:30:00'),
    ('00000000-0000-4000-8000-000000000703', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000303', 'KAKAOTALK', 'FIRST', :'today'::date - 399 + time '09:30:00'),
    ('00000000-0000-4000-8000-000000000704', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000304', 'KAKAOTALK', 'FIRST', :'today'::date - 379 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000000705', '00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000305', 'SMS', 'FIRST', :'today'::date - 30 + time '10:35:00'),
    ('00000000-0000-4000-8000-000000000706', '00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000306', 'OTHER', 'FIRST', :'today'::date - 6 + time '10:40:00'),
    ('00000000-0000-4000-8000-000000000707', '00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000306', 'KAKAOTALK', 'SECOND', :'today'::date - 1 + time '12:00:00')
) AS v(delivery_id, record_id, link_id, channel, round, sent_at);

-- 링크 단계 줄(쌓기만). 번호(step_line_id)는 DB가 매김
INSERT INTO dlv.access_step_line (link_id, step, member_id, occurred_at)
SELECT v.link_id::uuid, v.step, v.member_id::uuid, v.occurred_at AT TIME ZONE 'Asia/Seoul'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000302', 'LINK_OPENED', NULL::text, :'today'::date - 4 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000000302', 'LOGIN_CLICKED', NULL::text, :'today'::date - 4 + time '10:01:00'),
    ('00000000-0000-4000-8000-000000000302', 'LOGIN_FAILED', NULL::text, :'today'::date - 4 + time '10:02:00'),
    ('00000000-0000-4000-8000-000000000302', 'LOGIN_CLICKED', NULL::text, :'today'::date - 4 + time '10:03:00'),
    ('00000000-0000-4000-8000-000000000302', 'LOGIN_COMPLETED', '00000000-0000-4000-8000-000000000107'::text, :'today'::date - 4 + time '10:05:00'),
    ('00000000-0000-4000-8000-000000000302', 'OTHER_ACCOUNT_ATTEMPT', '00000000-0000-4000-8000-000000000108'::text, :'today'::date - 3 + time '15:00:00'),
    ('00000000-0000-4000-8000-000000000303', 'LINK_OPENED', NULL::text, :'today'::date - 399 + time '18:00:00'),
    ('00000000-0000-4000-8000-000000000303', 'LOGIN_COMPLETED', '00000000-0000-4000-8000-000000000107'::text, :'today'::date - 399 + time '18:05:00'),
    ('00000000-0000-4000-8000-000000000304', 'LINK_OPENED', NULL::text, :'today'::date - 379 + time '20:00:00'),
    ('00000000-0000-4000-8000-000000000304', 'LOGIN_COMPLETED', '00000000-0000-4000-8000-000000000107'::text, :'today'::date - 379 + time '20:05:00'),
    ('00000000-0000-4000-8000-000000000305', 'LINK_OPENED', NULL::text, :'today'::date - 5 + time '10:00:00'),
    ('00000000-0000-4000-8000-000000000305', 'LOGIN_COMPLETED', '00000000-0000-4000-8000-000000000108'::text, :'today'::date - 5 + time '10:02:00'),
    ('00000000-0000-4000-8000-000000000306', 'LINK_OPENED', NULL::text, :'today'::date - 5 + time '09:00:00'),
    ('00000000-0000-4000-8000-000000000306', 'PHONE_LOGIN_CLICKED', NULL::text, :'today'::date - 5 + time '09:01:00'),
    ('00000000-0000-4000-8000-000000000306', 'LOGIN_CANCELLED', NULL::text, :'today'::date - 5 + time '09:02:00')
) AS v(link_id, step, member_id, occurred_at);

-- 열람 요약(로그인한 임대인만)
INSERT INTO dlv.view_summary (link_id, member_id, first_viewed_at, last_viewed_at, view_count)
SELECT v.link_id::uuid, v.member_id::uuid, v.first_viewed_at AT TIME ZONE 'Asia/Seoul', v.last_viewed_at AT TIME ZONE 'Asia/Seoul', v.view_count
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000107', :'today'::date - 4 + time '10:05:00', :'today'::date - 1 + time '19:00:00', 4),
    ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000107', :'today'::date - 399 + time '18:05:00', :'today'::date - 300 + time '12:00:00', 3),
    ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000107', :'today'::date - 379 + time '20:05:00', :'today'::date - 377 + time '11:00:00', 5),
    ('00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000108', :'today'::date - 5 + time '10:02:00', :'today'::date - 5 + time '10:02:00', 1)
) AS v(link_id, member_id, first_viewed_at, last_viewed_at, view_count);

-- 응답 줄(쌓기만). 4번 기록은 확인 뒤 이의로 바꾼 흐름(의견 글 300자 경계)
INSERT INTO dlv.response_line (response_id, link_id, member_id, kind, target_scope, target_section, target_space_code,
                              target_photo_no, text, photo_keys, responded_at)
SELECT '00000000-0000-4000-8000-000000000601'::uuid, '00000000-0000-4000-8000-000000000303'::uuid, '00000000-0000-4000-8000-000000000107'::uuid, 'ACKNOWLEDGED', 'ALL', NULL::text, NULL::text, NULL::uuid, NULL::text, '{}'::text[], (:'today'::date - 398 + time '10:00:00') AT TIME ZONE 'Asia/Seoul'
UNION ALL
SELECT '00000000-0000-4000-8000-000000000602'::uuid, '00000000-0000-4000-8000-000000000304'::uuid, '00000000-0000-4000-8000-000000000107'::uuid, 'ACKNOWLEDGED', 'ALL', NULL::text, NULL::text, NULL::uuid, NULL::text, '{}'::text[], (:'today'::date - 378 + time '09:00:00') AT TIME ZONE 'Asia/Seoul'
UNION ALL
SELECT '00000000-0000-4000-8000-000000000603'::uuid, '00000000-0000-4000-8000-000000000304'::uuid, '00000000-0000-4000-8000-000000000107'::uuid, 'OBJECTION', 'ITEM', 'FIRST', 'BATHROOM', '00000000-0000-4000-8000-000000404004'::uuid, left(repeat('이의 의견 경계값 시험 문장입니다. ', 40), 300), ARRAY['seed/dlv/00000000-0000-4000-8000-000000000304/objection-1_orig', 'seed/dlv/00000000-0000-4000-8000-000000000304/objection-2_orig'], (:'today'::date - 377 + time '11:00:00') AT TIME ZONE 'Asia/Seoul';
