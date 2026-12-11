import { Button, Icon, Note } from '@/components/common'

export type BlockedKind = 'other-account' | 'unavailable'

interface BlockedNoticeProps {
  kind: BlockedKind
  /** 다른 카카오 계정으로 다시 로그인(다른 계정이 연 링크일 때만 보인다) */
  onLoginAgain?: () => void
  loggingIn?: boolean
  loginError?: boolean
}

/** L-02: 열 수 없음 안내. 집 안 사진·주소는 이 화면에도 보이지 않는다(NFR-10) */
export default function BlockedNotice({ kind, onLoginAgain, loggingIn, loginError }: BlockedNoticeProps) {
  const other = kind === 'other-account'
  return (
    <>
      <div className="bj-sealhead" style={{ paddingTop: 28 }}>
        <div className="bj-sealicon bj-sealicon-quiet">
          <Icon name={other ? 'user' : 'link'} />
        </div>
        <h1 className="bj-h2">{other ? '이 기록은 다른 카카오 계정에 열려 있어요' : '열 수 없는 링크예요'}</h1>
        <p className="bj-small bj-mt8" style={{ padding: '0 8px' }}>
          {other
            ? '처음 로그인한 카카오 계정 1개에서만 열려요. 지금 로그인한 계정은 그 계정이 아니에요.'
            : '보내신 분이 새 링크를 만들어 이 링크는 더 이상 열리지 않거나, 주소가 맞지 않아요.'}
        </p>
      </div>
      <div className="bj-pad bj-mt8">
        <ul className="bj-lines bj-lines-flat">
          {other ? (
            <>
              <li className="bj-line">
                <span className="bj-thumb"><Icon name="msg" /></span>
                <div>
                  <b>받으실 분이 맞다면</b>
                  <div className="bj-line-sm">보내신 분께 &quot;열람 계정 풀기&quot;를 부탁해 주세요. 같은 링크로 다시 열 수 있어요</div>
                </div>
                <span />
              </li>
              <li className="bj-line">
                <span className="bj-thumb"><Icon name="user" /></span>
                <div>
                  <b>계정을 잘못 골랐다면</b>
                  <div className="bj-line-sm">처음 로그인한 카카오 계정으로 다시 로그인해 주세요</div>
                </div>
                <span />
              </li>
            </>
          ) : (
            <>
              <li className="bj-line">
                <span className="bj-thumb"><Icon name="link" /></span>
                <div>
                  <b>새 링크를 받으셨나요?</b>
                  <div className="bj-line-sm">가장 최근에 받은 메시지의 링크로 열어 주세요</div>
                </div>
                <span />
              </li>
              <li className="bj-line">
                <span className="bj-thumb"><Icon name="msg" /></span>
                <div>
                  <b>받은 링크가 이것뿐이라면</b>
                  <div className="bj-line-sm">보내신 분께 새 링크를 부탁해 주세요</div>
                </div>
                <span />
              </li>
            </>
          )}
        </ul>
        <p className="bj-tiny bj-mt12">집 안 사진과 주소는 열 수 있는 계정에만 보여요</p>
        {loginError ? (
          <div className="bj-mt12">
            <Note tone="danger" icon="alert" live>
              로그인 화면으로 이동하지 못했어요. 잠시 뒤에 다시 눌러 주세요
            </Note>
          </div>
        ) : null}
        {other && onLoginAgain ? (
          <div className="bj-mt16">
            <Button variant="kakao" icon="msg" loading={loggingIn} onClick={onLoginAgain}>
              다른 카카오 계정으로 로그인
            </Button>
          </div>
        ) : null}
      </div>
    </>
  )
}
