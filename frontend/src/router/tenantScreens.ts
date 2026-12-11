import type { ScreenMeta } from './screens'

export const TENANT_SCREENS: ScreenMeta[] = [
  { id: 'T-01', path: '/welcome', title: '시작하기', summary: '카카오 로그인과 동의 3칸' },
  { id: 'T-02', path: '/house', title: '입주 정보', summary: '주소, 동·호수, 입주일, 퇴거 예정일 입력' },
  { id: 'T-03', path: '/guide', title: '먼저 볼 곳', summary: '촬영 전에 확인할 안내 6가지' },
  { id: 'T-04', path: '/record', title: '입주 기록 진행판', summary: '공간 목록과 다음에 찍을 곳' },
  { id: 'T-05', path: '/record/shoot/:space', title: '공간 촬영', summary: '공간마다 5장까지 촬영' },
  { id: 'T-07', path: '/record/shoot/:space/detail', title: '상세 기록', summary: '흠 이름표와 100자 글' },
  { id: 'T-08', path: '/record/review', title: '최종 확인', summary: '채운 곳과 빠진 곳 확인' },
  { id: 'T-09', path: '/record/sealed', title: '입주 기록 확정', summary: '확정하면 잠기고 덧붙이기만 가능' },
  { id: 'T-10', path: '/share', title: '집주인에게 보내기', summary: '링크와 메시지 초안' },
  { id: 'T-11', path: '/status', title: '집주인 상태', summary: '보냄, 열람, 응답 확인' },
  { id: 'T-12', path: '/archive', title: '기록 모아 보기', summary: '공간별 사진첩' },
  { id: 'T-13', path: '/archive/add', title: '추가 기록', summary: '입주 7일 안에 덧붙이기' },
  { id: 'T-14', path: '/settings', title: '내 정보·설정', summary: '퇴거 예정일과 알림' },
  { id: 'T-16', path: '/moveout', title: '퇴거 기록 진행판', summary: '퇴거 체크리스트' },
  { id: 'T-17', path: '/moveout/shoot/:space', title: '퇴거 촬영', summary: '입주 사진을 보고 같은 곳 촬영' },
  { id: 'T-18', path: '/compare/:space', title: '입주·퇴거 비교', summary: '같은 공간을 나란히 보기' },
]
