import { agent, API, fx, expectErrorBody } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-링크열기와로그인단계.puml (alt 1 + else 1 = it 2개, opt 1은 else 안에 흡수)
 * 섹션 "로그인 버튼 누름", "로그인 실패·취소 횟수"는 alt가 없어 it 0개 → api-schema.spec.ts에서 응답 모양만 확인.
 * 규칙: 로그인 전 열림은 열람으로 세지 않음. "전화번호로 로그인" 버튼은 연결하지 않고 누른 횟수만 쌓음.
 */
describe('delivery - 링크 열기(로그인 전)와 로그인 단계 횟수', () => {
  const KAKAO_PREVIEW_UA = 'Mozilla/5.0 (Linux; Android 14) KAKAOTALK-scrap/1.0';
  const HUMAN_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) KAKAOTALK 10.8.0';

  describe('링크 열기(로그인 없이)', () => {
    it('없는 링크 또는 폐기된 링크면 404 LINK_UNAVAILABLE(둘을 구분하지 않고 기록 내용 없음)', async () => {
      const gone = await agent().get(`${API}/links/${fx.revokedLinkToken}`).expect(404);
      const unknown = await agent().get(`${API}/links/${fx.unknownLinkToken}`).expect(404);
      expectErrorBody(gone.body, 'LINK_UNAVAILABLE');
      expectErrorBody(unknown.body, 'LINK_UNAVAILABLE');
      expect(gone.body.message).toBe(unknown.body.message);
    });

    it('사용 중 링크면 200과 첫 화면 6줄 내용(동·호수 가림, 집 사진 없음) 반환', async () => {
      const res = await agent().get(`${API}/links/${fx.linkToken}`).set('User-Agent', HUMAN_UA).expect(200);
      for (const key of ['senderLabel', 'maskedAddress', 'meaningNotice', 'bindingNotice', 'landlordNotice', 'loginGuide']) {
        expect(typeof res.body[key]).toBe('string');
      }
      expect(res.body.maskedAddress).toContain('***');
      expect(res.body).not.toHaveProperty('photos');
      expect(res.body).not.toHaveProperty('firstRecord');

      // opt: 카카오톡 자동 미리보기 접속은 "링크 열림" 단계 줄에서 뺌(응답은 같음, 로그인 전 열림은 열람으로 세지 않음)
      const preview = await agent().get(`${API}/links/${fx.linkToken}`).set('User-Agent', KAKAO_PREVIEW_UA).expect(200);
      expect(preview.body.maskedAddress).toBe(res.body.maskedAddress);
    });
  });
});
