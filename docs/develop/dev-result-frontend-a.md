# 프론트엔드 개발 결과 (1호)

작성: 데브-프론트(1호) / 단계: develop Phase 2 Step 2 (Prism Mock 기준)  
범위: 공통 부품, 임대인 웹 L-01 ~ L-05, 임차인 후반 화면

## 1. 구현한 것

### 공통 부품 (`frontend/src/components/common/`)
Icon, Button, Chip, Note, AppBar, Dock, TabBar, Switch, TextArea, Loading, PhotoImage, Sheet, Dialog, Toast, PrivacySheet  
- 사용 안내: `docs/develop/frontend-common-ready.txt`  
- 시험 도우미: `src/test/render.tsx`의 `renderAt`

### 임대인 웹 (`src/pages/landlord/`, 확인 범위는 3절)
| 화면 | 파일 | 내용 |
|---|---|---|
| L-01 | LinkPage | 로그인 전 서버가 준 6개 항목만 표시, `?login=` 읽은 뒤 주소에서 제거, 카카오 이동, 실패 기록 |
| L-02 | BlockedNotice | 다른 계정 / 열 수 없는 링크 |
| L-03 | RecordPage + components/record/RecordView | 공간별 사진, 추가 기록, 사진 크게 보기(O-07) |
| L-04 | RespondPage + OpinionSheet(O-12) | 공간별 받아 보았어요, 남은 곳 전체 응답, 다른 의견(300자·사진, 위치 정보 제거) |
| L-05 | DonePage | 남긴 응답과 이전 응답 줄, 바꾸기 |
- 링크 값은 토스트·콘솔·문서 제목에 넣지 않음. 분석 도구(GTM) 미설치(D-07).

### 임차인 후반 화면 (`src/pages/tenant/`)
| 화면 | 파일 |
|---|---|
| T-10 보내기 | SharePage (공유창 → "보내셨나요?" → 보냈어요일 때만 기록, 나중에 보내기는 호출 없음) |
| T-11 집주인 상태 | StatusPage, PreviewPage(집주인 화면 보기), 링크 문제 시트(O-04) |
| T-12 모아 보기 | ArchivePage (공간별, 덧붙임 따로, 원본 보기 O-07) |
| T-14 설정 | SettingsPage (퇴거 예정일 O-08, 알림 스위치, 방침, 로그아웃, 탈퇴는 확인창에서 멈춤) |
| T-15 알림 | lib/notifications.ts, hooks/useMoveOutAlertSync.ts, layouts/TenantRoot.tsx |
| T-16 퇴거 진행판 | MoveOutPage (확정 시트 O-13) |
| T-18 비교 | ComparePage (통상 손모 안내 O-16은 프로토타입 문구 그대로) |
- 라우터: `router/tenantRoutes.tsx`가 `tenantEarlyRoutes`(2호) + `tenantLateRoutes`(1호)를 `TenantRoot` 아래에 연결. 화면이 없는 경로(T-13, T-17)만 뼈대로 남김.
- 보조: services/api(deliveryService, recordLateService), hooks(useLandlord, useTenantLate 등), lib(labels, dates, responses, share, errorText 등)

## 2. 실행한 점검 (2026-12-11, `frontend/`)
| 점검 | 결과 |
|---|---|
| `npx tsc --noEmit` | 오류 0 |
| `npm test` | 15개 파일, 113개 시험 통과 |
| `npm run build` (임차인 + 임대인 + 번들 검사) | 통과. "임대인 번들에 Capacitor 코드 0건" |
| TODO/FIXME/HACK 검색 | 0건 |
| `MOCK_`/`SAMPLE_`/`FAKE_` 상수 | 내가 만든 것 0건. 기존 `MOCK_MODE`(config, 로그인 우회 stub)만 남아 있었음(3호가 `API_MODE=mock|server`로 바꿈) |
| CSS 변수 | 쓴 `var(--x)`가 모두 variables.css에 정의됨 |
| 글자 대비(계산) | ink/ink-2/primary 모두 4.5 이상. `--ink-3`는 흰 바탕 4.78, 회색 바탕(`--bg-sub`) 4.42로 부족 → 회색 바탕에 쓰던 `.bj-tiny`, `.bj-counter`, 사진 없음 글자를 `--ink-2`로 바꿈. 변수 자체는 내 소유가 아니라 그대로 둠 |
| 누르는 칸 크기(브라우저에서 측정) | 3절 참고 |

## 3. 브라우저(Mock) 확인
- 임대인 웹(3001) + Prism(4010/4011), 390x844  
  - L-01 열기, 카카오 버튼 누르면 로그인 주소로 이동함(카카오 화면까지 열림)  
  - `?login=ok` → L-03 → L-04(받아 보았어요, 다른 의견 글 전송: 요청 본문 확인, 응답 200) → L-05  
  - Prism이 로그인 없이는 401을 주므로 `bj_session=x` 쿠키를 직접 넣음(코드에는 없음)
- 임차인 후반 화면(3000, 2호의 Mock 로그인으로 들어감): `/status`, `/status/preview`, `/share`, `/archive`,  
  `/settings`, `/moveout`, `/compare/ENTRANCE`를 열어 문구·가로 넘침·누르는 칸(44px)을 측정함.  
  버튼 누르기(보내기 확정, 퇴거 확정 등)는 브라우저에서 누르지 않았고 시험으로만 확인함
- 확인 중 찾아 고친 것: 흠 있음 칩 누락, 아래 버튼이 짧은 화면에서 떠 있던 것, 응답 화면의 "흠 없음" 오표시,  
  200% 확대 폭(195px)에서 L-05 버튼 5px 넘침, 집주인 화면 미리 보기에 응답 안내가 나오던 것
- 누르는 칸: 임대인 L-03~L-05와 임차인 7개 화면의 버튼 전부 44px 이상. L-01·L-02는 측정에서 44px 미만 0건
- 200% 확대 대용(195x422): L-01, L-03, L-04, L-05 가로 넘침 없음(수정 후 L-05 확인)
- 콘솔 오류는 Prism 예시 사진 주소(photos.example.com)를 못 찾는 것뿐. 사진 대체 표시는 동작함

## 4. 하지 못했거나 확인하지 못한 것
- **T-13, T-17은 만들지 않음.** 카메라가 필요한 화면(촬영 부분 담당 범위). 경로는 뼈대 화면으로 남아 있음.
- **휴대폰 기능(공유창, 알림 예약, 알림 누르면 이동)은 기기에서 확인하지 못함.**  
  코드와 계산 시험(앞으로 올 날짜만 예약)까지만 확인.
- **T-15**: 알림 날짜는 2호의 입주 정보 저장(`useCreateRecord`)이 `storeAlertDates`로 기기에 저장함(코드로 확인).  
  알림 켜기는 설정 화면 스위치로 처음 켤 때 허락을 묻는 방식(프로토타입 설정 메모와 같음).  
  앱을 열 때마다 예약을 맞추는 동작은 기기에서 확인하지 못함.
- 탈퇴: 프로토타입 문구대로 확인창에서 멈춤(지우지 않음). 문의하기는 프로토타입처럼 안내 문구만 띄움.
- **확인 필요(결정이 없는 것)**
  - "한 달이 안 남았으면 2주 전만" 규칙: 지금은 서버가 준 날짜 중 앞으로 올 것만 예약
  - 다른 의견 사진 3장 제한: 내가 정한 값(문서에 없음)
  - 알림 시각 오전 9시: 내가 정한 값
  - 새 링크를 만들면 `/share`로 보냄
  - 집주인 상태 문구는 서버의 `statusText` 대신 N-08 표를 따라 화면에서 만듦
  - Prism 예시는 응답 줄이 ALL이면서 공간 값을 함께 가져 현실과 다름(공간이 현관 하나뿐).  
    서버 구현 뒤 다시 확인 필요
- 공통 CSS의 `.bj-view`, `.bj-dock` 배치 규칙을 바꿔 아래 버튼이 화면 맨 아래에 붙게 함(2호 화면에도 영향).

## 5. 공유 파일 수정 알림
`App.tsx`(ToastHost 추가), `package.json`(jsdom, testing-library 개발 의존성), `tsconfig.json`(vitest.config.ts 포함), `router/tenantRoutes.tsx`(연결 방식 변경), `services/api/index.ts`(내보내기 2줄)

## 6. 단톡방
중간 보고 3회 (공통 부품, 임대인 웹 확인, 2호 전달)
