/**
 * 원본: docs/design/sequence/inner/record-집정보저장.puml
 * 분기 4개(집 정보 저장 alt/else 2 + 퇴거 예정일 바꾸기 alt/else 2) = it 4개.
 *
 * 설계 의도(JSDoc):
 * - 입주일이 서비스 시계(한국 시간) 기준 오늘보다 뒤면 오류. 퇴거 알림 날짜(한 달 전·2주 전·당일)를 계산해 저장함.
 * - 알림 예약 자체는 앱이 휴대폰에서 함(서버 발송 없음). 서버는 날짜만 계산·저장함.
 * - 퇴거 예정일 바꾸기는 입주일·사진을 건드리지 않음(잠금 대상).
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, kstDate, url } from '../support/record-support';
import { expectDate, expectUuid } from '../support/record-schemas';

describe('record - 집 정보 저장과 퇴거 예정일 바꾸기', () => {
  describe('집 정보 저장', () => {
    it('입력 오류(입주일이 오늘보다 뒤) 시 400 VALIDATION_FAILED와 고칠 칸 반환', async () => {
      const res = await http()
        .post(url('/records'))
        .set('Authorization', bearer(TENANT_TOKEN))
        .send({ address: '서울시 관악구 봉천로 123', addressDetail: '101동 302호', moveInDate: kstDate(+1) });

      expectError(res, 400, 'VALIDATION_FAILED');
      expect((res.body.fieldErrors as any[]).map((e) => e.field)).toContain('moveInDate');
    });

    it('정상이면 201과 기록 번호·퇴거 알림 날짜(한 달 전·2주 전·당일) 반환', async () => {
      const res = await http()
        .post(url('/records'))
        .set('Authorization', bearer(TENANT_TOKEN))
        .send({
          address: '서울시 관악구 봉천로 123',
          addressDetail: '101동 302호',
          moveInDate: kstDate(-1),
          moveOutDate: '2028-12-07',
        })
        .expect(201);

      expectUuid(res.body.recordId);
      expect(res.body.moveOutAlertDates).toEqual(['2028-11-07', '2028-11-23', '2028-12-07']);
    });
  });

  describe('퇴거 예정일 바꾸기(UFR-REC-170)', () => {
    it('기록 주인이 아니면 403 FORBIDDEN_NOT_OWNER 거절', async () => {
      const res = await http()
        .patch(url(`/records/${FIX.otherOwnerRecord}/move-out-date`))
        .set('Authorization', bearer(TENANT_TOKEN))
        .send({ moveOutDate: '2028-12-31' });

      expectError(res, 403, 'FORBIDDEN_NOT_OWNER');
    });

    it('기록 주인이면 200과 새 퇴거 알림 날짜 반환(확정 뒤에도 가능)', async () => {
      const res = await http()
        .patch(url(`/records/${FIX.confirmedRecord}/move-out-date`))
        .set('Authorization', bearer(TENANT_TOKEN))
        .send({ moveOutDate: '2028-12-31' })
        .expect(200);

      expect(res.body.moveOutDate).toBe('2028-12-31');
      expect(res.body.moveOutAlertDates).toEqual(['2028-11-30', '2028-12-17', '2028-12-31']);
      (res.body.moveOutAlertDates as string[]).forEach(expectDate);
    });
  });
});
