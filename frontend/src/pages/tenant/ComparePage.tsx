import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AppBar, Button, Chip, Icon, Loading, Note, PhotoFailureNotice, PhotoFailureScope, PhotoImage, Sheet } from '@/components/common'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { useComparison, useCurrentRecord, useLandlordStatus } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { formatShortDate } from '@/lib/dates'
import { kitchenAbsentAtMoveIn } from '@/lib/kitchen'
import { moveInResponseView } from '@/lib/landlordResponse'
import { defectLabelName, sortSpaces, spaceName, spaceShortName } from '@/lib/labels'
import type { RecordSchemas } from '@/types/api'

type Pair = RecordSchemas['ComparisonPair']

const WEAR_GUIDE = [
  { title: '살면서 생긴 흠은 따로 기록하지 않아요', sub: '입주 때와 퇴거 때 사진을 나란히 놓기만 해요' },
  { title: '살면서 생기는 자연스러운 닳음 (예)', sub: '햇빛에 바랜 벽지, 가구 자리의 눌린 자국, 오래 써서 헐거워진 손잡이' },
  { title: '그 밖의 훼손 (예)', sub: '못을 많이 박은 구멍, 물건을 떨어뜨려 깨진 타일, 반려동물이 긁은 문' },
]

function PairCard({ pair }: { pair: Pair }) {
  return (
    <section className="bj-pair" aria-label={`${pair.shotType === 'WIDE' ? '전체' : '가까이'} 비교`}>
      <div className="bj-pair-hd">
        <span>{pair.shotType === 'WIDE' ? '전체' : pair.moveIn?.label ? defectLabelName(pair.moveIn.label) : '가까이'}</span>
        {pair.noMoveInRecord ? <Chip tone="flaw">입주 때 기록 없음</Chip> : null}
      </div>
      <div className="bj-pair-two">
        {pair.moveIn ? <div className="bj-photo"><PhotoImage src={pair.moveIn.thumbnail.url} alt="입주 때 사진" /></div> : <div className="bj-nopair">입주 때 사진이 없어요</div>}
        {pair.moveOut ? <div className="bj-photo"><PhotoImage src={pair.moveOut.thumbnail.url} alt="퇴거 때 사진" /></div> : <div className="bj-nopair">퇴거 때 사진이 없어요</div>}
      </div>
      <div className="bj-pair-cap">
        <span>입주 {pair.moveIn ? formatShortDate(pair.moveIn.receivedAt) : '-'}</span>
        <span>퇴거 {pair.moveOut ? formatShortDate(pair.moveOut.receivedAt) : '-'}</span>
      </div>
      {pair.moveIn?.text ? <p className="bj-small bj-mt8">입주 때 메모: {pair.moveIn.text}</p> : null}
    </section>
  )
}

/** 공간 탭. 옆으로 더 있으면 오른쪽 끝에 그림자와 화살표로 알려 주고, 고른 탭이 보이게 맞춘다 */
function SpaceTabs({ codes, current, onPick }: { codes: string[]; current: string | undefined; onPick: (code: string) => void }) {
  const listRef = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const measure = () => {
    const el = listRef.current
    if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
  }
  useEffect(() => {
    measure()
    const selected = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    selected?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [codes.length, current])
  return (
    <div className={`bj-segtabs-wrap${more ? ' bj-segtabs-more' : ''}`}>
      <div ref={listRef} role="tablist" aria-label="공간" className="bj-segtabs" onScroll={measure}>
        {codes.map((code) => (
          <button key={code} type="button" role="tab" aria-selected={code === current} onClick={() => onPick(code)}>
            {spaceShortName(code as never)}
          </button>
        ))}
      </div>
      {more ? (
        <span className="bj-segtabs-hint" aria-hidden="true">
          <Icon name="right" />
        </span>
      ) : null}
    </div>
  )
}

/** 입주 때 집주인 응답 줄. 상태 조회가 실패해도 비교 화면은 열리고 이 줄만 안내한다(dev-plan G-10 최소안) */
function LandlordResponseRow({ recordId, spaceCode }: { recordId: string; spaceCode: string }) {
  const status = useLandlordStatus(recordId)
  if (status.isPending) {
    return (
      <section className="bj-pair" aria-label="입주 때 집주인 응답">
        <div className="bj-pair-hd"><span>입주 때 집주인 응답</span></div>
        <p className="bj-small bj-mt8">불러오는 중이에요</p>
      </section>
    )
  }
  if (status.isError || !status.data) {
    return (
      <section className="bj-pair" aria-label="입주 때 집주인 응답">
        <div className="bj-pair-hd"><span>입주 때 집주인 응답</span></div>
        <p className="bj-small bj-mt8" role="status">
          집주인 응답은 지금 불러오지 못했어요. 사진 비교는 그대로 볼 수 있어요
        </p>
        <button type="button" className="bj-link-btn" onClick={() => void status.refetch()}>
          다시 불러오기
        </button>
      </section>
    )
  }
  const view = moveInResponseView(status.data, spaceCode)
  return (
    <section className="bj-pair" aria-label="입주 때 집주인 응답">
      <div className="bj-pair-hd">
        <span>입주 때 집주인 응답</span>
        {view.kind === 'ACKNOWLEDGED' ? <Chip tone="navy" icon="check">받아 보았어요</Chip> : null}
        {view.kind === 'OBJECTION' ? <Chip tone="flaw" icon="msg">다른 의견</Chip> : null}
        {view.kind === 'NONE' ? <Chip>응답 없음</Chip> : null}
      </div>
      {view.kind === 'OBJECTION' && view.text ? <p className="bj-small bj-mt8">“{view.text}”</p> : null}
      {view.kind === 'ACKNOWLEDGED' ? <p className="bj-tiny bj-mt8">받아 보았어요는 내용에 동의한다는 뜻이 아니에요</p> : null}
      {view.kind === 'NONE' ? <p className="bj-small bj-mt8">{view.note}</p> : null}
    </section>
  )
}

/** T-18 입주·퇴거 비교. 같은 공간을 나란히 보여 주기만 하고 판단하지 않는다 */
export default function ComparePage() {
  const navigate = useNavigate()
  const { space: spaceParam } = useParams()
  const { record, isPending } = useCurrentRecord()
  const comparison = useComparison(record?.recordId)
  const [guide, setGuide] = useState(false)

  if (isPending || (comparison.isPending && record)) return <Loading />
  if (comparison.isError || !comparison.data) {
    return (
      <TenantScreen sub>
        <AppBar title="입주·퇴거 비교" onBack={() => navigate('/archive')} />
        <div className="bj-pad">
          <Note tone="danger" icon="alert" live>
            {comparison.isError ? failureText(toApiFailure(comparison.error)) : '비교할 기록이 없어요'}
          </Note>
        </div>
      </TenantScreen>
    )
  }

  const pairsBySpace = comparison.data.pairs
  // 입주·퇴거 모두 "주방 없음"이면 짝지을 사진이 없어 서버 목록에 주방이 빠진다. 탭은 남기고 없음으로 보여 준다
  const kitchenNoneBoth =
    kitchenAbsentAtMoveIn(record) &&
    record?.spaces.find((space) => space.spaceCode === 'KITCHEN')?.status === 'NOT_APPLICABLE' &&
    !pairsBySpace.some((pair) => pair.spaceCode === 'KITCHEN')
  const codes = sortSpaces(
    Array.from(new Set([...pairsBySpace.map((pair) => pair.spaceCode), ...(kitchenNoneBoth ? (['KITCHEN'] as const) : [])])).map((spaceCode) => ({ spaceCode })),
  ).map((item) => item.spaceCode)
  const current = codes.includes(spaceParam as never) ? (spaceParam as (typeof codes)[number]) : codes[0]
  const index = current ? codes.indexOf(current) : -1
  const pairs = pairsBySpace.filter((pair) => pair.spaceCode === current)
  const prev = index > 0 ? codes[index - 1] : undefined
  const nextCode = index >= 0 && index < codes.length - 1 ? codes[index + 1] : undefined

  return (
    <TenantScreen sub>
      <PhotoFailureScope>
      <AppBar title="입주·퇴거 비교" onBack={() => navigate('/archive')} />
      <PhotoFailureNotice />
      <SpaceTabs codes={codes} current={current} onPick={(code) => navigate(`/compare/${code}`, { replace: true })} />
      {current ? <h2 className="bj-h3 bj-pad bj-mt12">{spaceName(current)}</h2> : null}
      {pairs.map((pair, i) => (
        <PairCard key={`${pair.shotType}-${i}`} pair={pair} />
      ))}
      {current === 'KITCHEN' && pairs.length === 0 && kitchenNoneBoth ? (
        <section className="bj-pair" aria-label="주방 비교">
          <div className="bj-pair-hd">
            <span>주방</span>
            <Chip>입주·퇴거 모두 주방 없음</Chip>
          </div>
          <p className="bj-small bj-mt8">입주 때와 퇴거 때 모두 주방 없음으로 남겨서 비교할 사진이 없어요.</p>
        </section>
      ) : null}
      {current && record ? <LandlordResponseRow recordId={record.recordId} spaceCode={current} /> : null}
      {comparison.data.additions.length > 0 ? (
        <section className="bj-pair" aria-label="추가 기록">
          <div className="bj-pair-hd">
            <span>입주 후 덧붙인 기록</span>
          </div>
          <div className="bj-pair-two">
            {comparison.data.additions.map((photo) => (
              <div className="bj-photo" key={photo.photoNo}>
                <PhotoImage src={photo.thumbnail.url} alt="덧붙인 사진" />
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <div className="bj-pad bj-mt12">
        <Note tone="info" icon="info">
          입주 때와 퇴거 때 사진을 나란히 놓기만 해요. 실제 판단을 대신하지 않아요.
        </Note>
        <button type="button" className="bj-link-btn bj-mt8" onClick={() => setGuide(true)}>
          통상 손모 안내 보기
        </button>
        <div className="bj-compare-nav bj-mt12">
          <Button variant="line" disabled={!prev} onClick={() => prev && navigate(`/compare/${prev}`, { replace: true })}>
            이전 공간
          </Button>
          <Button variant="line" disabled={!nextCode} onClick={() => nextCode && navigate(`/compare/${nextCode}`, { replace: true })}>
            다음 공간
          </Button>
        </div>
        <div style={{ height: 24 }} />
      </div>
      {guide ? (
        <Sheet title="통상 손모 안내" onClose={() => setGuide(false)}>
          <p className="bj-small bj-mt4">일반적인 예시예요. 실제 판단을 대신하지 않아요.</p>
          <ul className="bj-pad" style={{ display: 'grid', gap: 12, listStyle: 'none' }}>
            {WEAR_GUIDE.map((line) => (
              <li key={line.title}>
                <b>{line.title}</b>
                <div className="bj-small">{line.sub}</div>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
      </PhotoFailureScope>
    </TenantScreen>
  )
}
