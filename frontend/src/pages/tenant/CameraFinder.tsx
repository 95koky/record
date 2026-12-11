import type { ReactNode } from 'react'
import { Icon, Loading } from '@/components/common'
import type { CameraShooter } from '@/features/capture/useCameraShooter'
import './capture.css'

/** 촬영 화면의 뷰파인더: 카메라 미리보기, 여는 중·실패 안내, 틀, 얼굴·서류 주의, 아래 안내 글 */
export default function CameraFinder({ shooter, tip, children }: { shooter: CameraShooter; tip: string; children?: ReactNode }) {
  const { session, videoRef, cameraError, ready } = shooter
  return (
    <div className="tc-finder">
      {session.needsPreview ? <video ref={videoRef} playsInline muted aria-label="카메라 화면" /> : null}
      {cameraError ? (
        <div className="tc-camwait" role="alert">
          <Icon name="camera" />
          <span>{cameraError}</span>
        </div>
      ) : !ready ? (
        <div className="tc-camwait"><Loading text="카메라를 여는 중이에요" /></div>
      ) : (
        <>
          <div className="tc-frame" aria-hidden="true"><i /><i /><i /><i /></div>
          <p className="tc-camprivacy"><Icon name="info" />얼굴·우편물·서류가 찍히지 않게</p>
          <p className="tc-camtip">{tip}</p>
          {children}
        </>
      )}
    </div>
  )
}
