import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Loading, Note } from '@/components/common'
import PhotoSheet from '@/components/record/PhotoSheet'
import RecordView, { PreviewBar, type OpenedPhoto } from '@/components/record/RecordView'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { useCurrentRecord, useOwnerPreview } from '@/hooks/useTenantLate'
import { formatDateTime } from '@/lib/dates'
import { defectLabelName, spaceName } from '@/lib/labels'
import { failureText } from '@/lib/errorText'

/** T-11 "집주인 화면으로 보기". 임대인 웹과 같은 기록 읽기 부품을 쓴다. 열람으로 세지 않고 응답 버튼은 없다 */
export default function PreviewPage() {
  const navigate = useNavigate()
  const { record, isPending, isError: recordsError, error: recordsErrorValue } = useCurrentRecord()
  const preview = useOwnerPreview(record?.recordId)
  const [opened, setOpened] = useState<OpenedPhoto | null>(null)

  // 기록 목록을 못 불러오면 미리보기 조회는 꺼진 채라 계속 기다리게 된다. 목록 오류를 먼저 안내한다
  if (isPending || (record && preview.isPending)) return <Loading />
  if (recordsError || !record || preview.isError || !preview.data) {
    return (
      <TenantScreen>
        <PreviewBar onClose={() => navigate('/status')} />
        <div className="bj-pad bj-mt16">
          <Note tone="danger" icon="alert" live>
            {recordsError
              ? failureText(toApiFailure(recordsErrorValue))
              : preview.isError
                ? failureText(toApiFailure(preview.error))
                : '기록을 불러오지 못했어요'}
          </Note>
        </div>
      </TenantScreen>
    )
  }

  return (
    <TenantScreen sub>
      <PreviewBar onClose={() => navigate('/status')} />
      <RecordView record={preview.data} onOpenPhoto={setOpened} />
      <div style={{ height: 24 }} />
      {opened ? (
        <PhotoSheet
          title={`${spaceName(opened.space.spaceCode)} · ${opened.additionLabel ? `추가 기록 · ${opened.additionLabel}` : opened.photo.shotType === 'WIDE' ? '전체' : '가까이'}`}
          imageUrl={opened.photo.original?.url ?? opened.photo.thumbnail.url}
          labelName={opened.photo.label ? defectLabelName(opened.photo.label) : null}
          text={opened.photo.text}
          savedAtText={formatDateTime(opened.photo.receivedAt)}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </TenantScreen>
  )
}
