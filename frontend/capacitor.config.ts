import type { CapacitorConfig } from '@capacitor/cli'

// 임차인 앱 껍데기 설정. 서버 주소(server.url)는 넣지 않는다: 앱은 번들된 화면을 https://localhost 에서 연다(dev-plan 5-1).
// appId 는 서비스 도메인(U-06)이 확정되기 전의 가정값이다. 바꾸면 android/ 를 다시 만들거나 build.gradle·strings.xml 도 함께 고쳐야 한다.
const config: CapacitorConfig = {
  appId: 'kr.bangjeung.app',
  appName: '방증',
  webDir: 'dist/tenant',
  android: {
    // 운영 APK 에서 웹뷰 원격 디버깅을 막는다
    webContentsDebuggingEnabled: false,
  },
}

export default config
