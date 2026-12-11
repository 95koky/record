import type { ScreenMeta } from './screens'

export const LANDLORD_SCREENS: ScreenMeta[] = [
  { id: 'L-01', path: '/l/:linkToken', title: '입주 기록 열어 보기', summary: '카카오 로그인 뒤에 기록을 볼 수 있어요' },
  { id: 'L-03', path: '/l/:linkToken/record', title: '입주 기록 열람', summary: '처음 기록과 추가 기록 읽기' },
  { id: 'L-04', path: '/l/:linkToken/respond', title: '확인·다른 의견', summary: '항목별 응답과 의견 남기기' },
  { id: 'L-05', path: '/l/:linkToken/done', title: '응답 완료', summary: '내 응답 다시 보기' },
]
