/**
 * record-service 행위 계약 테스트 공용 부품(기록 서비스 몫).
 * - 이 테스트는 실행하지 않는 행위 참고 자료임. 백엔드 구현 때 분기 누락을 막는 용도.
 * - 서비스 주소·토큰·시험 데이터 번호는 모두 환경변수로 주입함. 아래 기본값은 명백한 가짜 값임.
 * - 기본 주소는 지시서 값(8001)을 따름. 개발 계획서(C-17)는 서버 1개·포트 8000·`/api` 접두어이므로
 *   실제 실행 때는 RECORD_SERVICE_URL만 바꿔 맞추면 됨.
 */
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import request from 'supertest';

export const BASE_URL = process.env.RECORD_SERVICE_URL || 'http://localhost:8000';
export const API_PREFIX = process.env.RECORD_API_PREFIX ?? '/api';

/** 시험용 가짜 로그인 정보(서명 키는 시험 환경 값. 운영 값 사용 금지) */
export const TENANT_TOKEN = process.env.RECORD_TEST_TENANT_TOKEN || 'fake-tenant-token';
export const OTHER_TENANT_TOKEN = process.env.RECORD_TEST_OTHER_TENANT_TOKEN || 'fake-other-tenant-token';

const env = (name: string, fallback: string): string => process.env[name] || fallback;

/**
 * 시험 환경에 미리 심어 둘 데이터 번호(시드). 이름은 상태를 뜻함.
 * 값이 시드와 다르면 환경변수로 바꿔 넣음.
 */
export const FIX = {
  /** 임차인(TENANT_TOKEN) 소유, 필수 4곳 채움, 확정 전 */
  draftReadyRecord: env('RECORD_TEST_DRAFT_READY', '11111111-1111-4111-8111-111111111111'),
  /** 확정 성공 단독 시험 전용(필수 4곳 채움, 확정 전) */
  draftUpdateRecord: env('RECORD_TEST_DRAFT_UPDATE', '11111111-1111-4111-8111-111111111114'),
  /** 위와 같지만 동시 확정 시험 전용(다른 시험과 섞이지 않게 분리) */
  draftRaceRecord: env('RECORD_TEST_DRAFT_RACE', '11111111-1111-4111-8111-111111111112'),
  /** 확정 요청 때 한 번만 쓰는 기록(같은 요청 키·처음 요청 시험용) */
  draftReplayRecord: env('RECORD_TEST_DRAFT_REPLAY', '11111111-1111-4111-8111-111111111113'),
  /** 임차인 소유, 필수 공간 일부 빠짐(욕실 없음), 확정 전 */
  draftIncompleteRecord: env('RECORD_TEST_DRAFT_INCOMPLETE', '22222222-2222-4222-8222-222222222222'),
  /** 임차인 소유, 사진을 더 올릴 수 있는 확정 전 기록(공간 사진 0장) */
  draftEmptyRecord: env('RECORD_TEST_DRAFT_EMPTY', '33333333-3333-4333-8333-333333333333'),
  /** 임차인 소유, 입주 확정됨, 입주 1~7일 안(추가 기록 가능) */
  confirmedRecord: env('RECORD_TEST_CONFIRMED', '44444444-4444-4444-8444-444444444444'),
  /** 임차인 소유, 입주 확정됨, 입주 8일째 0시 이후(추가 기록 마감 지남) */
  confirmedExpiredRecord: env('RECORD_TEST_CONFIRMED_EXPIRED', '55555555-5555-4555-8555-555555555555'),
  /** 임차인 소유, 입주 확정됨, 퇴거 확정 전 */
  moveOutPendingRecord: env('RECORD_TEST_MOVEOUT_PENDING', '66666666-6666-4666-8666-666666666666'),
  /** 임차인 소유, 입주·퇴거 모두 확정됨 */
  moveOutConfirmedRecord: env('RECORD_TEST_MOVEOUT_CONFIRMED', '77777777-7777-4777-8777-777777777777'),
  /** 다른 임차인(OTHER_TENANT_TOKEN) 소유 기록 */
  otherOwnerRecord: env('RECORD_TEST_OTHER_OWNER', '88888888-8888-4888-8888-888888888888'),
  /** 임차인 소유 확정 전 기록에 속한 사진 번호 */
  draftPhotoNo: env('RECORD_TEST_DRAFT_PHOTO', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  /** 임차인 소유 확정 전 기록에 속한 사진 번호(지우기 시험 전용) */
  draftPhotoNoForDelete: env('RECORD_TEST_DRAFT_PHOTO_DELETE', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'),
  /** 확정(잠금)된 기록에 속한 사진 번호 */
  lockedPhotoNo: env('RECORD_TEST_LOCKED_PHOTO', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  /** 다른 임차인 기록에 속한 사진 번호 */
  otherOwnerPhotoNo: env('RECORD_TEST_OTHER_PHOTO', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  /** 이미 있는 기록 번호가 아닌 값(없는 대상 시험용) */
  unknownRecord: env('RECORD_TEST_UNKNOWN_RECORD', '00000000-0000-4000-8000-000000000000'),
} as const;

/** 카카오 가짜 응답이 아는 인가 코드(시험 환경의 신원 제공자 가짜가 이 값들을 알고 있어야 함) */
export const KAKAO = {
  redirectUri: env('RECORD_TEST_APP_REDIRECT_URI', 'https://bangjeung.example.com/app/kakao-callback'),
  codeNewMember: env('RECORD_TEST_CODE_NEW', 'fake-code-new-member'),
  codeDraftMember: env('RECORD_TEST_CODE_DRAFT', 'fake-code-draft-member'),
  codeConfirmedMember: env('RECORD_TEST_CODE_CONFIRMED', 'fake-code-confirmed-member'),
  codeInvalid: 'fake-code-invalid',
  webCodeOk: env('RECORD_TEST_WEB_CODE_OK', 'fake-web-code-ok'),
} as const;

export const CONSENT_OK = { privacyAgreed: true, over14Confirmed: true, policyVersion: '2026-12-08' };

export const http = () => request(BASE_URL);
export const url = (p: string): string => `${API_PREFIX}${p}`;
export const bearer = (token: string): string => `Bearer ${token}`;
export const newKey = (): string => randomUUID();

/** 서비스 시계(한국 시간) 기준 날짜(YYYY-MM-DD). offsetDays가 양수면 미래 */
export function kstDate(offsetDays = 0): string {
  const kstNow = new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return kstNow.toISOString().slice(0, 10);
}

/** 가짜 사진 바이트(실제 이미지가 아님. 서버가 파일 종류를 볼 때는 시험 사진 파일을 fixtures에 둠) */
export const FAKE_PHOTO = Buffer.from('fake-photo-bytes-for-contract-test');
export const FAKE_HASH = 'a'.repeat(64);
export const OTHER_FAKE_HASH = 'b'.repeat(64);

/** fixtures/ 에 시험 사진이 있으면 그것을 쓰고, 없으면 가짜 바이트를 씀 */
export function fixtureOrFake(fileName: string): Buffer {
  const p = path.join(__dirname, '..', 'fixtures', fileName);
  return fs.existsSync(p) ? fs.readFileSync(p) : FAKE_PHOTO;
}
/** 위치값(EXIF GPS 태그)이 든 시험 사진 */
export const photoWithGps = (): Buffer => fixtureOrFake('photo-with-gps.jpg');
/** 위치값이 없는 시험 사진 */
export const photoWithoutGps = (): Buffer => fixtureOrFake('photo-no-gps.jpg');

export interface UploadFields {
  photoNo?: string;
  spaceCode?: string;
  spaceStatus?: string;
  shotType?: string;
  phase?: string;
  clientHash?: string;
  capturedAt?: string;
}

/** 사진 올리기 요청(multipart) 조립. 서버가 파일로 다시 계산한 지문값과 clientHash를 대조함 */
export function uploadPhotoRequest(
  recordId: string,
  fields: UploadFields = {},
  opts: { token?: string | null; file?: Buffer; fileName?: string; contentType?: string } = {},
) {
  const f = {
    photoNo: fields.photoNo ?? randomUUID(),
    spaceCode: fields.spaceCode ?? 'ENTRANCE',
    spaceStatus: fields.spaceStatus ?? 'NO_DEFECT',
    shotType: fields.shotType ?? 'WIDE',
    phase: fields.phase ?? 'MOVE_IN',
    clientHash: fields.clientHash ?? FAKE_HASH,
    capturedAt: fields.capturedAt ?? '2026-12-08T14:02:11+09:00',
  };
  let req = http().post(url(`/records/${recordId}/photos`));
  if (opts.token !== null) req = req.set('Authorization', bearer(opts.token ?? TENANT_TOKEN));
  return req
    .field('photoNo', f.photoNo)
    .field('spaceCode', f.spaceCode)
    .field('spaceStatus', f.spaceStatus)
    .field('shotType', f.shotType)
    .field('phase', f.phase)
    .field('capturedAt', f.capturedAt)
    .field('clientHash', f.clientHash)
    .attach('file', opts.file ?? photoWithoutGps(), {
      filename: opts.fileName ?? 'photo.jpg',
      contentType: opts.contentType ?? 'image/jpeg',
    });
}

/** 공통 에러 응답(ErrorResponse) 모양과 상태 코드·에러 코드 확인 */
export function expectError(res: request.Response, status: number, code: string): void {
  expect(res.status).toBe(status);
  expect(res.body.code).toBe(code);
  expect(typeof res.body.message).toBe('string');
  expect(typeof res.body.traceId).toBe('string');
}

/**
 * 기록 읽기 포트(내부 계약). 서비스 간 호출은 HTTP가 아니라 같은 프로세스 안 함수 호출임(MVP).
 * 구현 때는 이 인터페이스를 실제 포트 함수 호출로 바꿔 끼우고, 아래 반환 모양({status, body})만 유지하면 됨.
 * 이 파일의 기본 구현은 Phase 2 배포 분리 때 만들 원격 호출 어댑터와 같은 경로(`/internal/record-read/...`)를 부름.
 */
export interface RecordReadPortResult {
  status: number;
  body: any;
}
export interface RecordReadPortLike {
  readConfirmedRecord(recordId: string, scope: 'SUMMARY' | 'FULL'): Promise<RecordReadPortResult>;
  readRecordOwner(recordId: string): Promise<RecordReadPortResult>;
}
export function recordReadPort(): RecordReadPortLike {
  const base = process.env.RECORD_READ_PORT_URL || BASE_URL;
  return {
    async readConfirmedRecord(recordId, scope) {
      const r = await request(base).get(`/internal/record-read/records/${recordId}/confirmed`).query({ scope });
      return { status: r.status, body: r.body };
    },
    async readRecordOwner(recordId) {
      const r = await request(base).get(`/internal/record-read/records/${recordId}/owner`);
      return { status: r.status, body: r.body };
    },
  };
}
