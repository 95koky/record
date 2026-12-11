import { agent, API, asTenant, fx, expectErrorBody, expectShareLinkBody } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-공유링크만들기.puml (alt 1 + else 1 = it 2개, opt 1은 else 안에 흡수)
 * 규칙: 확정이 부르지 않음. 공유 화면을 처음 열 때 만들고 이후 같은 링크를 돌려줌(고정 링크).
 * 메시지는 고정 문구(AI 없음). 사진·임차인 이름·"늦게 올라감" 표시·법적 효력 문구 없음.
 * dev-plan A-4: read_owner → 403 → 확정 여부 409 → read_confirmed 순서. 기록 유무도 403으로 알림.
 */
describe('delivery - 공유 링크와 메시지 초안 만들기', () => {
  const getLink = (recordId: string, draftKind: 'FIRST' | 'SECOND', token?: string) =>
    asTenant(agent().post(`${API}/records/${recordId}/share-link`), token).send({ draftKind });

  it('기록 없음·확정 전·기록 주인 아님이면 링크를 만들지 않고 거절(403 또는 409)', async () => {
    const notOwner = await getLink(fx.recordId, 'FIRST', fx.otherTenantToken).expect(403);
    expectErrorBody(notOwner.body, 'FORBIDDEN_NOT_OWNER');

    const unconfirmed = await getLink(fx.unconfirmedRecordId, 'FIRST').expect(409);
    expectErrorBody(unconfirmed.body, 'RECORD_NOT_CONFIRMED');
    expect(unconfirmed.body).not.toHaveProperty('linkUrl');
  });

  it('기록 주인이고 확정됐으면 200과 링크·메시지 초안 반환, 링크 없으면 만들고 있으면 같은 링크 반환', async () => {
    // opt(링크 없음, 처음 열기): 기록당 사용 중 링크 1개 규칙으로 만들어짐
    const first = await getLink(fx.noLinkRecordId, 'FIRST').expect(200);
    expectShareLinkBody(first.body);

    // 이후 같은 링크(고정 링크). 2번째 초안도 같은 링크를 씀
    const again = await getLink(fx.noLinkRecordId, 'FIRST').expect(200);
    expect(again.body.linkUrl).toBe(first.body.linkUrl);
    const second = await getLink(fx.noLinkRecordId, 'SECOND').expect(200);
    expect(second.body.linkUrl).toBe(first.body.linkUrl);

    // 고정 문구: 임차인 이름·사진 없음, 흠 최대 10건
    expect(first.body.messageDraft.text).toContain('새로 입주한 분이 보냈어요');
    expect(first.body.messageDraft.text).not.toMatch(/늦게 올라감/);
    expect(first.body.messageDraft.text).not.toMatch(/법적 효력|보장/);
  });
});
