import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { AppBar, Button, Note } from '@/components/common'
import { failureMessage } from '@/features/capture/messages'
import { earliestMoveInKst, formatYmd, todayKst } from '@/features/capture/format'
import { useCreateRecord } from '@/hooks/tenant/useTenantApi'
import { RETENTION_NO_DATE_NOTICE } from '@/lib/retention'
import { toApiFailure } from '@/services/api/errors'
import './capture.css'

/** T-02 입주 정보: 주소와 입주일(필수), 동·호수와 퇴거 예정일(선택) */
export default function HousePage() {
  const navigate = useNavigate()
  const create = useCreateRecord()
  const today = todayKst()
  const earliest = earliestMoveInKst(today)
  const [address, setAddress] = useState('')
  const [addressDetail, setAddressDetail] = useState('')
  const [moveInDate, setMoveInDate] = useState('')
  const [moveOutDate, setMoveOutDate] = useState('')
  const [showMoveOut, setShowMoveOut] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const addressOk = address.trim().length > 0
  const moveInOk = moveInDate !== '' && moveInDate >= earliest && moveInDate <= today
  const moveOutOk = moveOutDate === '' || (moveInDate !== '' && moveOutDate > moveInDate)
  const ready = addressOk && moveInOk && moveOutOk

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setMessage(null)
    try {
      await create.mutateAsync({
        address: address.trim(),
        addressDetail: addressDetail.trim(),
        moveInDate,
        moveOutDate: moveOutDate || null,
      })
      navigate('/guide')
    } catch (cause) {
      const failure = toApiFailure(cause)
      // 서버는 동·호수 칸이 비면 거절한다(integration-issues BE-INT-01). 화면은 선택이라 안내문으로 풀어 준다
      const detailMissing = failure.code === 'VALIDATION_FAILED' && failure.fieldErrors?.some((e) => e.field === 'addressDetail')
      setMessage(detailMissing ? '동·호수를 적어 주세요. 따로 없으면 "없음"이라고 적어 주세요' : failureMessage(failure))
    }
  }

  return (
    <main className="bj-page">
      <AppBar title="입주 정보" onBack={() => navigate('/welcome')} />
      <form className="bj-view bj-pad" onSubmit={submit} id="house-form" noValidate>
        <h2 className="bj-h2 bj-mt8">어느 집에 입주하세요?</h2>
        <p className="bj-small bj-mt8">주소와 입주일만 적으면 바로 찍기 시작해요.</p>
        <div className="tc-form">
          <div className="bj-field">
            <label className="bj-field-label" htmlFor="house-address">집 주소</label>
            <input
              id="house-address"
              className="bj-input"
              autoComplete="street-address"
              maxLength={200}
              placeholder="예: 도로명 주소를 적어 주세요"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </div>
          <div className="bj-field">
            <label className="bj-field-label" htmlFor="house-detail">
              동·호수<em>선택</em>
            </label>
            <input
              id="house-detail"
              className="bj-input"
              maxLength={50}
              placeholder="예: 101동 502호"
              value={addressDetail}
              onChange={(event) => setAddressDetail(event.target.value)}
              aria-describedby="house-detail-hint"
            />
            <span id="house-detail-hint" className="tc-hint">메시지에 함께 들어가요</span>
          </div>
          <div className="bj-field">
            <label className="bj-field-label" htmlFor="house-movein">입주일</label>
            <input
              id="house-movein"
              className="bj-input"
              type="date"
              min={earliest}
              max={today}
              value={moveInDate}
              onChange={(event) => setMoveInDate(event.target.value)}
              aria-invalid={moveInDate !== '' && !moveInOk}
              aria-describedby="house-movein-hint"
            />
            <span id="house-movein-hint" className={moveInDate !== '' && !moveInOk ? 'bj-error-text' : 'tc-hint'}>
              {moveInDate !== '' && !moveInOk
                ? `입주일은 ${formatYmd(earliest)}부터 오늘까지만 적을 수 있어요`
                : moveInDate
                  ? `${formatYmd(moveInDate)}${moveInDate === today ? ' (오늘)' : ''}`
                  : '날짜를 골라 주세요'}
            </span>
          </div>
          {showMoveOut ? (
            <div className="bj-field">
              <label className="bj-field-label" htmlFor="house-moveout">
                퇴거 예정일<em>선택</em>
              </label>
              <input
                id="house-moveout"
                className="bj-input"
                type="date"
                min={moveInDate || undefined}
                value={moveOutDate}
                onChange={(event) => setMoveOutDate(event.target.value)}
                aria-invalid={!moveOutOk}
                aria-describedby="house-moveout-hint"
              />
              <span id="house-moveout-hint" className={moveOutOk ? 'tc-hint' : 'bj-error-text'}>
                {moveOutOk ? '한 달 전, 2주 전, 당일에 휴대폰 알림을 맞춰 둬요' : '퇴거 예정일은 입주일 뒤여야 해요'}
              </span>
              <span className="tc-hint">입력하신 날짜부터 2년간 보관해요</span>
            </div>
          ) : (
            <button type="button" className="tc-addbtn" onClick={() => setShowMoveOut(true)}>
              퇴거 예정일도 넣기 (선택)
            </button>
          )}
          {!showMoveOut ? <span className="tc-hint">{RETENTION_NO_DATE_NOTICE}</span> : null}
          {message ? <Note tone="danger" icon="alert" live>{message}</Note> : null}
        </div>
      </form>
      <div className="bj-dock">
        <p className="bj-dock-hint">{ready ? '찍는 대로 계정에 보관돼요' : '주소와 입주일을 채워 주세요'}</p>
        <div className="bj-dock-btns">
          <Button type="submit" form="house-form" disabled={!ready} loading={create.isPending}>
            기록 시작
          </Button>
        </div>
      </div>
    </main>
  )
}
