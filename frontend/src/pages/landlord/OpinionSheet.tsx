import { useEffect, useRef, useState } from 'react'
import { Button, Icon, Note, Sheet, TextArea } from '@/components/common'
import { useUploadObjectionPhoto } from '@/hooks/useLandlord'
import { stripLocationFromImage } from '@/lib/image'

const MAX_TEXT = 300
const MAX_PHOTOS = 3

interface Attached {
  photoKey: string
  previewUrl: string
}

interface OpinionSheetProps {
  linkToken: string
  spaceTitle: string
  sending: boolean
  errorText: string | null
  onClose: () => void
  onSubmit: (input: { text: string | null; photoKeys: string[] }) => void
}

/** O-12: 다른 의견 글(300자)과 사진 붙이기. 사진은 위치값을 지우고 올린다 */
export default function OpinionSheet({ linkToken, spaceTitle, sending, errorText, onClose, onSubmit }: OpinionSheetProps) {
  const [text, setText] = useState('')
  const [attached, setAttached] = useState<Attached[]>([])
  const [photoError, setPhotoError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const upload = useUploadObjectionPhoto(linkToken)
  const previews = useRef<string[]>([])

  useEffect(
    () => () => {
      previews.current.forEach((url) => URL.revokeObjectURL(url))
    },
    [],
  )

  const onPick = async (file: File | undefined) => {
    if (!file) return
    setPhotoError(null)
    try {
      const clean = await stripLocationFromImage(file)
      const result = await upload.mutateAsync(clean)
      const previewUrl = URL.createObjectURL(clean)
      previews.current.push(previewUrl)
      setAttached((list) => [...list, { photoKey: result.photoKey, previewUrl }])
    } catch {
      setPhotoError('사진을 올리지 못했어요. 사진 파일인지 확인하고 다시 골라 주세요')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const trimmed = text.trim()
  const canSubmit = (trimmed.length > 0 || attached.length > 0) && !upload.isPending

  return (
    <Sheet title={`${spaceTitle} · 다른 의견 남기기`} onClose={onClose}>
      <p className="bj-small bj-mt4">남긴 의견은 지울 수 없고, 바꾸면 새 줄로 쌓여요</p>
      <div className="bj-mt12">
        <TextArea label="다르게 본 점" value={text} onChange={setText} maxLength={MAX_TEXT} placeholder="다르게 본 점을 적어 주세요" />
      </div>
      <div className="bj-field bj-mt8">
        <span className="bj-field-label">
          사진 붙이기<em>선택</em>
        </span>
        <div className="bj-attach">
          {attached.map((item, index) => (
            <div className="bj-attach-item" key={item.photoKey}>
              <span className="bj-thumb">
                <img src={item.previewUrl} alt={`붙인 사진 ${index + 1}`} />
              </span>
              <button
                type="button"
                className="bj-attach-remove"
                aria-label={`붙인 사진 ${index + 1} 빼기`}
                onClick={() => setAttached((list) => list.filter((entry) => entry.photoKey !== item.photoKey))}
              >
                <span>
                  <Icon name="x" />
                </span>
              </button>
            </div>
          ))}
          {attached.length < MAX_PHOTOS ? (
            <button type="button" className="bj-attach-add" onClick={() => fileInput.current?.click()} disabled={upload.isPending} aria-label="사진첩에서 사진 붙이기">
              {upload.isPending ? <span className="bj-spin" aria-hidden="true" /> : <Icon name="image" />}
            </button>
          ) : null}
          <input ref={fileInput} type="file" accept="image/*" className="bj-sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void onPick(event.target.files?.[0])} />
        </div>
        <span className="bj-tiny">사진첩 사진을 {MAX_PHOTOS}장까지 붙일 수 있어요. 위치 정보는 지우고 올려요</span>
        {photoError ? <span className="bj-error-text" role="alert">{photoError}</span> : null}
      </div>
      {errorText ? (
        <div className="bj-mt12">
          <Note tone="danger" icon="alert" live>
            {errorText}
          </Note>
        </div>
      ) : null}
      <div className="bj-mt20">
        <Button
          disabled={!canSubmit}
          loading={sending}
          onClick={() => onSubmit({ text: trimmed.length > 0 ? trimmed : null, photoKeys: attached.map((item) => item.photoKey) })}
        >
          다른 의견 남기기
        </Button>
      </div>
    </Sheet>
  )
}
