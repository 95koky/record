import { useNavigate } from 'react-router'
import { AppBar, Button, Chip, Note } from '@/components/common'
import { LOOK_ITEMS } from '@/features/capture/spaces'
import { useDraftStore } from '@/store/draftStore'
import './capture.css'

/** T-03 먼저 볼 곳: 찍기 전에 보는 안내 6가지(정적) */
export default function GuidePage() {
  const navigate = useNavigate()
  const hasPhotos = useDraftStore((state) => Object.values(state.spaces).some((space) => (space?.photos.length ?? 0) > 0))
  return (
    <main className="bj-page">
      <AppBar title="먼저 볼 곳" onBack={() => navigate(hasPhotos ? '/record' : '/house')} />
      <div className="bj-view bj-pad">
        <div className="bj-eyebrow bj-mt8">찍기 전에 1분</div>
        <h2 className="bj-h2 bj-mt4">
          퇴거 때 자주
          <br />
          이야기가 나오는 곳이에요
        </h2>
        <p className="bj-small bj-mt8">찍을 때 이 부분은 가까이 한 번 더 봐 두세요.</p>
        <ol className="bj-lines bj-lines-flat bj-mt20">
          {LOOK_ITEMS.map((item, index) => (
            <li key={item.title} className="bj-line">
              <span className="bj-thumb tc-num" aria-hidden="true">{index + 1}</span>
              <div>
                <b>{item.title}</b>
                <div className="bj-line-sm">{item.hint}</div>
              </div>
              <Chip>{item.group}</Chip>
            </li>
          ))}
        </ol>
        <div className="bj-mt12">
          <Note tone="plain">흔한 예시예요. 집마다 다를 수 있으니 눈에 띄는 곳은 모두 남겨 두세요</Note>
        </div>
        <div style={{ height: 16 }} />
      </div>
      <div className="bj-dock">
        <p className="bj-dock-hint">진행판에서 언제든 다시 볼 수 있어요</p>
        <div className="bj-dock-btns">
          <Button icon="camera" onClick={() => navigate('/record')}>알겠어요, 찍으러 가기</Button>
        </div>
      </div>
    </main>
  )
}
