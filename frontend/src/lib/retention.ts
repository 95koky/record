/** 사진·기록 보관 기간 안내. 입력한 퇴거 예정일부터 2년(2026-12-14 사용자 확정). 처리방침 요약 두 곳과 동의 문구가 함께 쓴다 */
export const RETENTION_YEARS = 2
export const RETENTION_NOTICE = `입력하신 퇴거 예정일부터 ${RETENTION_YEARS}년간 보관해요`
/** 퇴거 예정일은 선택 입력이라 비워 둔 기록의 기준. 입주 확정일부터 2년으로 하면 2년 계약이 끝날 즈음 사진이 사라질 수 있어 적을 때까지 보관한다 */
export const RETENTION_NO_DATE_NOTICE = '퇴거 예정일을 적지 않으면 적을 때까지 보관해요'
export const RETENTION_CONSENT = `사진을 보관 업체에 맡기고, 퇴거 예정일부터 ${RETENTION_YEARS}년간 보관하는 것을 확인했어요`

/** 탈퇴·삭제 안내(2026-12-14 사용자 확정, 클로니 추천안). 탈퇴 기능과 자동 지우기는 아직 없어 문의로 받아 팀이 지운다 */
export const WITHDRAWAL_NOTICE = '탈퇴를 원하시면 문의하기로 알려 주세요. 확인한 뒤 내 사진과 기록을 지워 드려요'
