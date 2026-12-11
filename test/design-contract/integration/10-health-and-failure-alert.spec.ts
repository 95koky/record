import request from 'supertest';
import { REC_API, REC_URL, expectDateTime } from '../delivery-service/support';

/**
 * 원본: docs/design/sequence/outer/10-운영상태확인과실패알림.puml (alt 1 + else 1 = it 2개, loop는 it 안에 흡수)
 * - loop "5분마다": 바깥 확인 도구가 반복해서 부름. 한 번의 확인 결과가 정상/이상 두 분기임.
 * - 상태 확인 창구(/health)는 기록 서비스 API 파일에 정의됨(서버 1개 공통). 로그인 검사 없음, 민감 정보 없음.
 * - 실패 알림(팀 메신저, 10분 안)은 바깥 확인 도구가 보내며 서비스 응답에 영향 없음 → 이 시험 범위 밖.
 * - 이상 상태는 DB·사진 저장소 연결을 끊은 시험 환경(HEALTH_FORCE_DOWN=photoStore 같은 시험용 장치)에서만 확인 가능함.
 */
describe('운영 상태 확인과 실패 알림 - 외부 시퀀스', () => {
  it('DB와 사진 저장소가 모두 정상이면 200과 status UP, 로그인 없이 호출하고 민감 정보 없음', async () => {
    const res = await request(REC_URL).get(`${REC_API}/health`).expect(200);
    expect(res.body.status).toBe('UP');
    expect(res.body.checks.database).toBe('UP');
    expect(res.body.checks.photoStore).toBe('UP');
    expectDateTime(res.body.checkedAt);
    // 연결 문자열·계정 정보를 싣지 않음
    expect(JSON.stringify(res.body)).not.toMatch(/password|secret|postgres:\/\//i);
  });

  it('하나라도 실패하면 503과 실패 항목(status DOWN)을 돌려주고 바깥 확인 도구가 알림을 보냄', async () => {
    const forced = process.env.HEALTH_FORCE_DOWN_URL || REC_URL; // 사진 저장소를 끊어 둔 시험 서버 주소(가짜 환경 변수)
    const res = await request(forced).get(`${REC_API}/health`).expect(503);
    expect(res.body.status).toBe('DOWN');
    const values = Object.values(res.body.checks) as string[];
    expect(values).toContain('DOWN');
    expectDateTime(res.body.checkedAt);
  });
});
