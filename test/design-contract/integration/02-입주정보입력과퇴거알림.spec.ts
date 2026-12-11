/**
 * 원본: docs/design/sequence/outer/02-입주정보입력과퇴거알림.puml
 * 분기 2개(alt 1 + else 1) = it 2개. opt(퇴거 알림 예약)는 "정상" it 안에서 확인함.
 * 퇴거 알림 예약은 앱이 휴대폰에서 하는 일이라 서버 쪽에서는 알림 날짜를 계산·돌려주는지만 확인함(서버 발송 없음).
 */
import { TENANT_TOKEN, bearer, expectError, http, kstDate, url } from '../support/record-support';
import { expectUuid } from '../support/record-schemas';

const saveHouse = (body: object) =>
  http().post(url('/records')).set('Authorization', bearer(TENANT_TOKEN)).send(body);

const BASE = { address: '서울시 관악구 봉천로 123', addressDetail: '101동 302호' };

describe('입주 정보 입력과 퇴거 알림 예약 - 외부 시퀀스', () => {
  describe('입주 정보 입력(2칸)', () => {
    it('입력값 이상(입주일이 서비스 시계 기준 오늘보다 뒤) 시 400 VALIDATION_FAILED와 고칠 칸 반환', async () => {
      const res = await saveHouse({ ...BASE, moveInDate: kstDate(+1) });

      expectError(res, 400, 'VALIDATION_FAILED');
      expect((res.body.fieldErrors as any[]).map((e) => e.field)).toContain('moveInDate');
    });

    it('정상이면 201과 기록 번호(확정 전 초안)·퇴거 알림 날짜 반환', async () => {
      const res = await saveHouse({ ...BASE, moveInDate: kstDate(0) }).expect(201);

      expectUuid(res.body.recordId);
      expect(Array.isArray(res.body.moveOutAlertDates)).toBe(true);

      // opt 퇴거 알림 예약(앱 안 처리): 서버는 앱이 예약할 날짜만 계산해 돌려줌(서버 발송 없음)
      const withMoveOut = await saveHouse({ ...BASE, moveInDate: kstDate(0), moveOutDate: '2028-12-07' }).expect(201);
      expect(withMoveOut.body.moveOutAlertDates).toEqual(['2028-11-07', '2028-11-23', '2028-12-07']);
      expect(res.body.moveOutAlertDates).toEqual([]); // 퇴거 예정일이 없으면 예약할 날짜 없음
    });
  });
});
