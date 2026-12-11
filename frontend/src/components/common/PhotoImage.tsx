import { useEffect, useState } from 'react'
import Icon from './Icon'
import { usePhotoFailureReport } from './PhotoFailure'

interface PhotoImageProps {
  src?: string | null
  alt: string
  className?: string
  /** true 면 PhotoFailureScope 안에서도 칸에 안내 글을 보여 준다(큰 사진 보기 등) */
  showText?: boolean
}

/**
 * 사진 읽기 주소로 그린다. 주소가 만료됐거나 못 불러오면 크기를 지키고 안내 글을 보여 준다.
 * 사진이 여러 장인 화면은 PhotoFailureScope 로 감싸 칸에는 그림만 두고 안내를 화면에 한 번만 보여 준다
 */
export default function PhotoImage({ src, alt, className, showText = false }: PhotoImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const report = usePhotoFailureReport()
  const missing = !src || failedSrc === src
  useEffect(() => {
    if (missing && report) report(src ?? `empty:${alt}`)
  }, [missing, report, src, alt])
  if (missing) {
    return (
      <div className={`bj-photo-missing${className ? ` ${className}` : ''}`} role="img" aria-label={`${alt} (사진을 불러오지 못했어요)`}>
        <Icon name="image" />
        {report === null || showText ? <span>사진을 불러오지 못했어요</span> : null}
      </div>
    )
  }
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailedSrc(src)} />
}
