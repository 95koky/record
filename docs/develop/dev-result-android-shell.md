# 개발 결과: 안드로이드 앱 껍데기 (PO-00 해소)

- 작성: 2026-12-11, 프론트엔드 개발(데브-프론트)
- 대상: `docs/develop/test/verify-po-1.md` PO-00(Major) "안드로이드 앱 프로젝트가 저장소에 없음"
- 범위: Capacitor 설정 + `android/` 프로젝트 생성 + 웹 번들 동기화까지. APK 빌드는 하지 않음(이 맥에 JDK 없음, dev-plan R4·U-13)

## 1. 한 일 (실행 근거 있음)

| 항목 | 결과 |
|------|------|
| `frontend/capacitor.config.ts` 작성 | appId `kr.bangjeung.app`, appName `방증`, webDir `dist/tenant`, 서버 주소(`server.url`) 없음, 웹뷰 원격 디버깅 끔 |
| `cap add android` | 성공, `frontend/android/` 생성, 플러그인 7개 인식(app·browser·camera·filesystem·local-notifications·preferences·share) |
| `cap sync android` | 성공(`Sync finished`). 임차인 번들이 `android/app/src/main/assets/public`로 복사됨 |
| AndroidManifest 수정 | 딥링크 인텐트 필터 추가, `allowBackup=false` (아래 2장) |
| 템플릿 예제 테스트 삭제 | `ExampleInstrumentedTest`·`ExampleUnitTest`는 패키지명이 `com.getcapacitor.myapp`인 기본 예제라 삭제 |
| `.gitignore` | 빌드 산출물·`local.properties`·키스토어·APK/AAB 제외. 루트의 `*.jar` 제외 규칙이 `gradle-wrapper.jar`를 빠뜨리던 것을 `!**/gradle/wrapper/gradle-wrapper.jar`로 바로잡음(없으면 CI 빌드 실패). `git status`로 소스 추적·산출물 제외 확인 |
| 검증 | `npx tsc --noEmit` 통과, `npx vitest run` 149건 통과, `npm run build`(임차인·임대인) 통과, `check-landlord-bundle.sh` "Capacitor 코드 0건" |

실행 환경 메모: Capacitor 9 CLI는 Node 24 이상을 요구하는데 이 맥은 Node 22.23.5라 그냥은 실행되지 않음.
`npx -y -p node@24 node node_modules/@capacitor/cli/bin/capacitor <명령>`로 임시 Node 24(npm 패키지)를 받아 실행함. 전역 설치는 하지 않음.
dev-plan 10장의 "Node 22"와 어긋나므로 CI는 Node 24로 잡아야 함(4장).

## 2. 매니페스트 결정과 근거

- **딥링크(카카오 로그인 복귀)**: `bangjeung://kakao-callback` 인텐트 필터(VIEW·DEFAULT·BROWSABLE)를 `MainActivity`에 추가.
  `useKakaoLogin.ts`의 `appUrlOpen` 처리와 `parseKakaoCallback`은 주소 모양에 무관하게 `code`·`state` 쿼리만 읽으므로 코드 변경 없음
- **카메라 권한 선언(2026-12-14 변경)**: 처음에는 `Camera.getPhoto`(`nativeCamera.ts`)라 권한을 선언하지 않았음.  
  실기기 시험에서 폰 기본 카메라 앱이 열리고 렌즈를 고를 수 없어(안드로이드에서 `direction` 무시) 전면으로 켜지는 문제가 나옴.  
  앱 안 카메라 화면(`webCamera.ts`, `getUserMedia`, 후면 우선)으로 바꾸고 `CAMERA` 권한과  
  `uses-feature android.hardware.camera required=false`를 선언함. 웹뷰의 카메라 요청은 Capacitor 9.1.1  
  `BridgeWebChromeClient.onPermissionRequest`가 안드로이드 실행 중 권한 요청으로 넘김(추가 처리 없음).  
  되돌리기: `cameraSession.ts`의 `USE_NATIVE_CAMERA_APP`을 `true`로
- **알림 권한**: `@capacitor/local-notifications` 플러그인 매니페스트가 `POST_NOTIFICATIONS`·`SCHEDULE_EXACT_ALARM`·`RECEIVE_BOOT_COMPLETED`·`WAKE_LOCK`을 이미 병합해 줌(앱 매니페스트에 중복 선언하지 않음).
  `SCHEDULE_EXACT_ALARM`은 정확한 시각 알림용이며 앱 장터에 올릴 때 사용 사유 신고 대상이 될 수 있음(MVP는 장터 출시 안 함)
- **`allowBackup=false`**: 로그인 정보가 기기 백업에 실려 다른 기기로 옮겨지지 않게 함. 사진·기록은 서버에 있어 앱 데이터 복원이 필요 없음

## 3. 가정값 (확정 아님, 바꿀 때 함께 고칠 곳)

| 값 | 현재 | 근거 | 바꿀 때 |
|----|------|------|--------|
| appId | `kr.bangjeung.app` | dev-plan에 확정값 없음. 프로토타입 도메인 `bangjeung.kr`(A-08)에서 따온 가정 | `capacitor.config.ts`, `android/app/build.gradle`(namespace·applicationId), `strings.xml`, `MainActivity.java` 패키지 폴더. 가장 쉬운 길은 `android/`를 지우고 `cap add android` 재실행 후 이 문서 2장 수정을 다시 적용 |
| 딥링크 스킴·호스트 | `bangjeung://kakao-callback` | dev-plan C-02(앱 돌아올 주소 모양) 보류, U-06(도메인) 미정 | 매니페스트 `<data>`와, 서비스 도메인 https 중간 페이지가 넘기는 주소를 같게 |
| `KAKAO_APP_REDIRECT_URI` | 미설정 | 카카오 콘솔 등록·도메인 확정 후 | CI 빌드 입력(4장) |

## 4. CI(/npd:deploy)가 필요로 하는 입력

APK 빌드 순서(저장소 루트 기준, 서명 전):

1. Node 24 이상, JDK 21(`android/app/capacitor.build.gradle`이 Java 21 호환을 지정, AGP 9.4.1, compileSdk 37), Android SDK
2. 공개 설정 파일 생성: `bash tools/generate-runtime-env.sh` (npm은 `build:tenant` 앞에서 `prebuild`를 실행하지 않으므로 CI가 직접 불러야 함. 안 하면 `runtime-env.js`가 없어 앱이 서버 주소 없이 만들어짐).
   이 파일은 번들에 구워지므로 아래 이름의 **셸 환경변수**로 값을 넣음(스크립트가 셸 값을 .env보다 먼저 읽음)
   - `API_MODE=server`, `APP_ENV`, `API_ORIGIN`(서버 https 주소. 스크립트가 `RECORD_HOST`·`DELIVERY_HOST` 둘 다에 같은 값으로 넣음), `KAKAO_CLIENT_ID`, `KAKAO_APP_REDIRECT_URI`
   - 비밀값(`KAKAO_CLIENT_SECRET` 등)은 앱 빌드에 필요 없고 넣지 않음. 스크립트도 읽지 않음
3. `cd frontend && npm ci && npm run build:app` (PO-11)
   - `build:app` = 공개 설정 생성(2단계) → `scripts/check-app-config.mjs` → `build:tenant`. 설정이 `API_MODE=server`가 아니거나 `RECORD_HOST`·`DELIVERY_HOST`가 `https://` 주소가 아니면(앱은 https 화면이라 http 서버 요청이 막힘) **빌드가 실패**해 서버에 붙지 않는 APK가 나가지 않음
   - 2단계를 따로 불러도 되고(이미 만든 설정을 검사만 하려면 `npm run check:app-config`), 개발용 `npm run build`·`build:tenant`는 영향 없음(검사 없음)
   - 이 검사는 프런트 번들 설정만 봄. 서버 주소가 실제로 응답하는지는 보지 않음
4. `npx cap sync android` (Node 24)
5. `cd android && ./gradlew assembleRelease`(또는 `bundleRelease`)
6. 서명: 키스토어는 저장소에 없음. CI 비밀 저장소에서 주입해 `apksigner`로 서명하거나 Gradle 서명 설정을 CI가 주입(이 저장소는 서명 설정을 두지 않음)
7. versionCode: `android/app/build.gradle`의 값은 1 고정. HLA 674행대로 Actions 실행 번호로 올리려면 CI가 `-PversionCode` 방식이나 파일 치환으로 처리해야 함(아직 build.gradle에 그 훅 없음)

CI에서 `android/app/src/main/assets/public`(웹 번들 복사본)은 저장소에 없으므로 반드시 3~4단계를 거쳐야 함.

## 5. 못 한 것 · 미검증

- **APK 빌드 미실행**: JDK가 없어 `./gradlew`를 실행하지 않음. Gradle 설정이 실제로 빌드되는지, 템플릿 삭제 후 `testImplementation` 의존성이 무해한지 확인하지 못함
- **딥링크 동작 미검증**: 인텐트 필터가 정의됐을 뿐, 실기기에서 중간 페이지 → 앱 복귀, `appUrlOpen` 1회 처리는 확인하지 못함. 중간 https 페이지는 2026-12-14 임대인 웹의 `/app/kakao-callback` 화면으로 만듦(`AppReturnPage.tsx`).  
  배포 주소 `https://15-165-159-58.nip.io/app/kakao-callback`을 카카오 콘솔과 `KAKAO_APP_REDIRECT_URI`에 씀
- **카메라 실기기 확인(2026-12-14 14:01, 배포 담당 안드로이드 휴대폰, 사용자 보고)**: 권한 창 → 허락 → 앱 안 후면 미리보기,  
  입주·추가·퇴거 촬영 3곳 올리기와 진행판·모아 보기 표시, 화질(밝은 방·어두운 욕실·흠집 근접), 권한 거절 안내 모두 "잘 됨".  
  화면 캡처·사진 크기 같은 세부 증거는 받지 못함. Mac에서 서명 전 디버그 APK(`assembleDebug`)를 만들어 씀(4장 절차, 서명 키는 아직 없음)  
- **알림 실기기 미검증**: 알림 예약 등은 아직 확인하지 못함
- **앱 아이콘·스플래시**: Capacitor 기본 이미지 그대로(디자인 자산 없음)
- **`versionCode` 자동 증가 훅**·서명 설정 없음(4장)
- 앱 장터 출시 아님. 설치 파일을 직접 전달하는 시험용 APK가 목표

## 6. 생성·수정 파일

- `frontend/capacitor.config.ts` (신규)
- `frontend/android/` (신규, Capacitor 생성물 + `AndroidManifest.xml` 수정)
- `.gitignore` (수정)
- 의존성 변경 없음(`package.json`·`package-lock.json` 그대로)
