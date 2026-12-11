import ScreenSkeleton from '@/components/common/ScreenSkeleton'

/** 링크 없이 주소 뿌리로 들어온 경우의 안내 */
export default function LandlordIndex() {
  return (
    <ScreenSkeleton
      screen={{
        id: '임대인 웹',
        path: '/',
        title: '방증',
        summary: '임차인이 보낸 링크를 열면 입주 기록을 확인할 수 있어요',
      }}
    />
  )
}
