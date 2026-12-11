import Button from './Button'
import Sheet from './Sheet'

/** O-10: 개인정보 처리방침 요약(정적). 보관 기간은 팀 결정 대기라 그대로 "정하는 중"으로 알린다 */
export default function PrivacySheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="개인정보 처리방침 (요약)" onClose={onClose}>
      <ul className="bj-lines bj-lines-flat bj-mt12">
        <li className="bj-line bj-line-text">
          <div>
            <b>받는 것</b>
            <div className="bj-line-sm">카카오 계정 구분 번호, 집 주소·입주일, 내가 찍은 사진과 메모</div>
          </div>
        </li>
        <li className="bj-line bj-line-text">
          <div>
            <b>받지 않는 것</b>
            <div className="bj-line-sm">이름, 전화번호, 카카오 친구 목록</div>
          </div>
        </li>
        <li className="bj-line bj-line-text">
          <div>
            <b>보관 기간</b>
            <div className="bj-line-sm">팀에서 정하는 중이에요(공개 운영 전에 정함)</div>
          </div>
        </li>
      </ul>
      <div className="bj-mt20">
        <Button variant="line" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Sheet>
  )
}
