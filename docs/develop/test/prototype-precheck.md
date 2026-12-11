# 프로토타입 커버리지 사전 점검 결과 (Phase 3 / Step 1 PREV_ACTION)

## 요약
- 프로토타입 경로: `docs/plan/design/uiux/prototype-v2-fixed/` (임차인 앱), `docs/plan/design/uiux/landlord-web/` (임대인 웹 구조 원본)  
  - 임대인 항목·문구 기준은 `prototype-v2-fixed`, 구조 기준은 `landlord-web` (dev-plan D-04)
- 검증 모드: 사전 점검 (화면 단위, 모형 서버 Prism 기반). 소스 코드는 수정하지 않음
- 점검 일시: 2026-12-11. 점검자: 조현아(가디언)
- 화면 커버리지: **35/36 (97.2%)** — 전체 37개 화면 ID 중 N/A 1건(`notify`) 제외, MISSING 1건(`outcamoff`)  
  - 참고: `outcamoff`(겹쳐 보기)를 사용자가 컷 라인으로 선언해 N/A로 바꾸면 35/35 (100%). 판단 근거는 이슈 P-01 참조
- 화면 간 연결성·기능 동작: 사전 점검 범위 밖(전체 검증 모드에서 수행). 이번에는 확인하지 않음
- 이슈: Critical 1건, Major 3건, Minor 9건 (P-04는 서버 문구 문제라 Minor로 내림, 퇴거 촬영 앞 화면 추가 P-13은 Major)
- 판정: **미통과** (통과 기준 = 화면 커버리지 100% + 레이아웃·네비게이션 DIFF 0건. 현재 MISSING 1건, 레이아웃·네비게이션 DIFF 2건: P-02, P-13)
- 가장 큰 결론: 임차인 앱 라우트 17개(로그인 화면 포함)와 임대인 웹 라우트 4개는 전부 **실제 페이지**로 렌더링됨(뼈대 화면 `ScreenSkeleton` 0건).  
  빠진 것은 "퇴거 촬영의 입주 사진 겹쳐 보기" 1건이고, 나머지는 퇴거 진행판 구성과 비교 화면 항목 같은 부분 차이

## 점검 방법과 한계 (확인한 것 / 확인하지 못한 것)

| 구분 | 내용 |
|------|------|
| 확인함 | 프로토타입 `app.js`의 `STEPS` 37개와 `overlay()` 호출 16곳을 직접 열거. 임대인 웹 원본은 5화면 + 시험 상황 4가지 |
| 확인함 | 개발 앱을 실제 브라우저(Chrome, 390×844)로 열어 임차인 라우트 17개·임대인 라우트 4개를 모두 방문, 뼈대 화면 여부 확인 |
| 확인함 | 임대인 웹 데스크톱(1280×800) 첫 화면 1장을 프로토타입과 비교 |
| 확인함 | 카메라는 가짜 카메라(`--use-fake-device-for-media-stream`)로 열어 촬영 화면과 "먼저 볼 곳" 시트를 확인 |
| 확인함 | 법적 증거력 보장 문구: `frontend/src` 화면 문자열에서 증거력·법적·보장·안전·인정·승인·증거·확실·책임·공제 검색 → **화면 노출 0건** |
| 한계 | 모형 서버(Prism)는 고정 예시 응답이라 **데이터 상태 화면**(필수 3곳 채움, 주방 없음, 응답 도착, 방금 남긴 추가 기록 등)은 개발 앱에서 재현하지 못함. 해당 항목은 UI 비교를 "미확인"으로 표기 |
| 한계 | 임대인 웹의 열람·응답 화면은 모형 서버가 쿠키 인증을 요구해 `bj_session` 쿠키를 심고, 열람 응답 1건을 **브라우저에서 가로채 직접 만든 값**으로 바꿔 확인함(응답 전 상태·주방 없음 상태 포함). 실제 서버 값 아님 |
| 한계 | 확정 이후 화면(`sealed`)과 상세 기록(`detail`)은 확정 전·사진 없는 상태에서 진행판/촬영으로 되돌려져 **브라우저에서 도달하지 못함**. 코드 존재만 확인 |
| 한계 | 실제 휴대폰 기능(OS 공유창, 로컬 알림, 알림 허락창)은 웹 브라우저에서 확인 불가. 코드 존재만 확인 |
| 한계 | 스크린샷은 모든 화면 쌍을 눈으로 비교하지는 못함. 눈으로 비교한 쌍은 아래 표의 UI 비교 열에 "시각"으로, 글·코드만 비교한 것은 "글·코드"로 구분함 |
| 한계 | 임대인 웹 프로토타입 원본(`site/index.html`)은 `bundle.css`·`landlord.js`·`images/`를 다른 폴더에서 불러와 그대로는 깨짐. 스크래치 폴더에 파일을 모아 조립한 사본으로 확인함(원본 수정 없음) |

실행 환경: 임차인 3000, 임대인 3001 개발 서버를 이번 점검에서 직접 띄움(PID는 `.temp/coverage/node-pids.txt`), Prism 4010·4011은 기존 가동분 사용.

## 제외 파일

프로토타입에는 화면별 HTML 파일이 없고 `index.html` 한 파일 안에서 `app.js`가 화면을 그림(dev-plan 5-1 확인). 그래서 화면 단위는 `STEPS` id임.

| 파일 | 제외 사유 |
|------|----------|
| `prototype-v2-fixed/index.html` | 화면 틀(왼쪽 안내 목록 + 휴대폰 틀) 하나뿐인 목차용 래퍼. 화면은 `app.js`의 `STEPS` |
| `prototype-v2-fixed/app.css`, `images/*` | 스타일·사진 자원 |
| `prototype-v2-fixed/README.md`, `CHANGES.md` | 문서. `CHANGES.md`는 화면별 수정 근거로만 활용 |
| `landlord-web/site/index.html`, `site/tokens.css` | 임대인 웹 마운트 페이지(화면은 `project/app/landlord.js`의 5개). 색 변수 |
| `landlord-web/project/components/*/preview.html` 12개 | 디자인 시스템 견본 페이지. 화면이 아니라 공통 요소(COM-L)로 아래 "공통 요소"에 등록 |
| `landlord-web/project/{design-system.json,tokens.json,README.md}` | 디자인 규칙 문서 |
| 프로토타입 전용 조작 장치 | 임차인 왼쪽 안내 목록·"처음부터 다시", 임대인 "시험 조작판"(링크를 연 사람 바꾸기), 상태 카드의 "시험용 · 집주인이 링크를 열었다고 치고 넘어가기", 카카오 "시험용 화면". 실제 서비스에 없는 장치라 비교 대상 아님 |
| `R.outpreview` (코드에만 있고 `STEPS`에 없음) | `CHANGES.md` 코멘트 #6 "촬영 전 큰 사진 화면은 쓰지 않아 목록에서 뺌". 만들지 않는 것이 맞음 |

## 화면 인벤토리와 매핑

화면 ID는 프로토타입 `STEPS`의 id를 그대로 씀(파일 번호 접두어가 없기 때문). 임차인 앱 30개 + 임대인 웹 7개 = 37개.  
개발 라우트는 `frontend/src/router/tenantEarlyRoutes.tsx`·`tenantLateRoutes.tsx`·`landlordRoutes.tsx` 기준. 임차인 앱 라우트는 로그인 보호(`PrivateRoute`) 안에 있음.

UI 비교 열 표기: **시각** = 두 화면 스크린샷을 눈으로 비교 / **글·코드** = 화면 글과 소스로만 비교 / **미확인** = 모형 데이터로 재현 못 함.

### 임차인 앱

| 화면 ID | 화면명 | 개발 라우트 | 페이지 컴포넌트 | 매핑 상태 | UI 비교 | 비고 |
|---------|--------|-------------|----------------|----------|---------|------|
| SCR-welcome | 앱 첫 화면·카카오 로그인 | /welcome | WelcomePage | MAPPED | 시각 MATCH | 동의 3칸 추가는 N-01(계약상 필요). 모형 로그인으로 진행판까지 이동 확인 |
| SCR-house | 입주 정보 입력 | /house | HousePage | MAPPED | 글·코드 DIFF | "도로명 주소 검색" 버튼 → 직접 입력 칸(dev-plan A-05 의도된 차이) |
| SCR-guide | 먼저 볼 곳 안내 | /guide | GuidePage | MAPPED | 글·코드 MATCH | 6가지 문구 동일 |
| SCR-home | 진행판(기본) | /record | BoardPage | MAPPED | 시각 DIFF(Minor) | 구조 동일. P-08 참조 |
| SCR-home3 | 진행판(필수 3곳 채움) | /record (데이터 상태) | BoardPage | MAPPED | 미확인 | 데이터 상태. 개발 코드에 막대·격려 문구 존재만 확인 |
| SCR-homenone | 진행판(주방 없음) | /record (데이터 상태) | BoardPage | MAPPED | 미확인 | 코드에 `주방 없음` 처리 존재 |
| SCR-camera | 공간 촬영 | /record/shoot/:space | ShootPage | MAPPED | 시각 확인 | 전체 화면 카메라·0/5·전체/가까이 탭·안내 문구 존재 |
| SCR-camerakitchen | 촬영(주방 없음 칩) | /record/shoot/KITCHEN | ShootPage | MAPPED | 글·코드 MATCH | "주방 없음" 버튼 확인 |
| SCR-spacecheck | 흠 있나요? | /record/shoot/:space (촬영 직후 단계) | SpaceCheckStep | MAPPED | 글·코드 | 1:N 매핑(T-05·T-06 한 라우트, dev-plan 5-2) |
| SCR-camA | 채택 A안 촬영 + 도움말 버튼 | /record/shoot/:space | ShootPage | MAPPED | 글·코드 MATCH | ⓘ "먼저 볼 곳 안내" 버튼 확인 |
| SCR-camAsheet | A안 도움말 시트 | 같은 라우트 + ⓘ 클릭 | ShootPage + `parts.tsx` | MAPPED | 시각 확인 | "먼저 볼 곳 6가지" 시트, "지금 방" 짚기 확인 |
| SCR-checkB | 채택 B안 "볼 곳 상자" | /record/shoot/:space (흠 단계) | SpaceCheckStep | MAPPED | 글·코드 | "이 공간에서 먼저 볼 곳 n가지" 상자 존재 |
| SCR-detail | 상세 기록 | /record/shoot/:space/detail | DetailPage | MAPPED | 글·코드 DIFF(의도) | 흠 이름표 7개 → 6개 + 기타(dev-plan A-01). 브라우저로는 도달 못 함(사진 없으면 촬영으로 되돌림) |
| SCR-review | 최종확인 | /record/review | ReviewPage | MAPPED | 글·코드 MATCH | 필수 n/4·사진·흠 요약, 선택 공간 확인 체크, 덧붙이기 마지막 날 확인 |
| SCR-reviewnone | 최종확인(주방 없음) | /record/review (데이터 상태) | ReviewPage | MAPPED | 글·코드 | "사진 없이 채움" 문구 코드 존재 |
| SCR-sealed | 확정 완료 | /record/sealed | SealedPage | MAPPED | 미확인 | 확정 전에는 진행판으로 되돌려져 도달 못 함. "잠갔어요"·"나중에 보내기" 코드 존재 |
| SCR-message | 메시지 초안·보내기 | /share | SharePage | MAPPED | 글·코드 MATCH | "이 글이 그대로 가요" 상자, 공유하기로 보내기/나중에 보내기 |
| SCR-status | 집주인 상태 카드 | /status | StatusPage | MAPPED | 시각 DIFF(데이터 상태 다름) | "아직 안 보냄" 상태만 확인됨. 보냄·열람 3칸은 코드 존재 |
| SCR-status2 | 응답 도착(상태 카드) | /status (데이터 상태) | StatusPage | MAPPED | 미확인 | 공간별 응답 줄 코드 존재(`받아 보았어요`) |
| SCR-archive | 기록 모아 보기 | /archive | ArchivePage | MAPPED | 글·코드 MATCH | 사진은 모형 이미지 주소라 "불러오지 못했어요"로 보임(데이터) |
| SCR-archivefresh | 기록 모아 보기(방금 남김) | /archive (데이터 상태) | ArchivePage | MAPPED | 코드 DIFF | "방금 남김" 표식 코드 없음 → P-06 |
| SCR-addrec | 추가 기록 | /archive/add | AddPage | MAPPED | 글·코드 MATCH | 공간 선택 확장(5개 선택 공간, A-06), 까닭 칩 존재 |
| SCR-settings | 내 정보·설정 | /settings | SettingsPage | MAPPED | 시각 DIFF(Minor) | P-07 참조. 알림 스위치는 웹에서 "휴대폰 앱에서만" 안내 |
| SCR-notify | 퇴거 알림 잠금 화면 | - (화면 아님) | `lib/notifications.ts` | **N/A** | - | 근거: dev-plan 5-2 T-15 "예약 알림을 누르면 퇴거 진행판으로(화면 아님)", 5-6 "notify는 화면이 아니라 잠금 화면 모형". 예약 알림 코드는 존재 |
| SCR-outhome | 퇴거 진행판 | /moveout | MoveOutPage | MAPPED | 시각 DIFF(Major) | P-02 참조 |
| SCR-outcam | 퇴거 촬영(겹쳐 보기 켬) | /moveout/shoot/:space | OutShootPage | MAPPED(부분) | 시각 DIFF(Critical/Major) | 가짜 카메라로 실제 촬영 화면 확인: 왼쪽 아래 입주 사진 썸네일·"입주 사진과 같은 자리에서 맞춰 찍어요"는 있으나 겹쳐 보기 스위치·반투명 겹침 없음 → P-01. 카메라 앞에 프로토타입에서 뺀 "입주 때 사진" 화면이 한 장 더 있음 → P-13 |
| SCR-outcambig | 퇴거 촬영(입주 사진 크게) | /moveout/shoot/:space(카메라) + 왼쪽 썸네일 탭 | OutShootPage `MoveInSheet` | MAPPED | 글·코드 MATCH | 카메라 화면의 "입주 사진 크게 보기" 썸네일(`tc-lastshot`) 존재 확인. 탭 후 시트는 코드로만 확인(O-14) |
| SCR-outcamoff | 퇴거 촬영(겹쳐 보기 끔) | - | - | **MISSING** | - | 겹쳐 보기 켜기/끄기 자체가 없음 → P-01 |
| SCR-compare | 입주·퇴거 나란히 비교 | /compare/:space | ComparePage | MAPPED | 시각 DIFF(Major) | P-03 참조 |
| SCR-comparewear | 통상 손모 안내 창 | /compare/:space + 버튼 | ComparePage `Sheet` | MAPPED | 글·코드 | "통상 손모 안내 보기" 버튼·시트 코드 존재(C 우선순위, 구현됨) |

### 임대인 웹

| 화면 ID | 화면명 | 개발 라우트 | 페이지 컴포넌트 | 매핑 상태 | UI 비교 | 비고 |
|---------|--------|-------------|----------------|----------|---------|------|
| SCR-link | 링크 첫 화면(로그인 전) | /l/:linkToken | LinkPage | MAPPED | 시각 DIFF(Minor) | 모바일·데스크톱 확인. P-04 참조 |
| SCR-linkphone | 링크 첫 화면(전화번호 로그인 안내) | /l/:linkToken + 버튼 | LinkPage | MAPPED | 글·코드 MATCH | "전화번호로 로그인" 버튼과 안내 코드 존재(클릭 동작은 이번에 확인 안 함) |
| SCR-blocked | 카카오 로그인과 열 수 없음 | /l/:linkToken (오류 상태) | BlockedNotice | MAPPED | 글·코드 MATCH | 다른 계정/닫힌 링크 두 상태 문구 동일. 모형 서버로 403 상황은 재현 안 함 |
| SCR-view | 기록 열람 | /l/:linkToken/record | RecordPage | MAPPED | 시각 MATCH + DIFF(Minor) | P-09 |
| SCR-viewnone | 기록 열람(주방 없음) | /l/:linkToken/record (데이터 상태) | RecordPage | MAPPED | 시각 MATCH | 가로챈 값으로 확인: "주방 없음" 칩만 |
| SCR-respond | 확인·다른 의견 남기기 | /l/:linkToken/respond | RespondPage + OpinionSheet | MAPPED | 시각 MATCH | 4곳·남은 n곳 모두 받아 보았어요·다른 의견 시트(300자) 확인. "(내용 동의 아님)" 버튼 글은 `-v2-fixed` 변경 #4대로 제거됨 |
| SCR-answered | 응답 완료와 다시 보기 | /l/:linkToken/done | DonePage | MAPPED | 글·코드 MATCH | 바꾸기 시트·"지울 수 없어요" 안내 존재 |

### 임대인 웹 프로토타입의 시험 상황 4가지 (`landlord-web`)

| 상황 | 개발 대응 | 상태 |
|------|----------|------|
| 처음 연 계정 | `/l/:token` → `?login=ok` → `/record` | 확인함(가로챈 응답) |
| 다른 계정 | `LINK_BOUND_TO_OTHER_ACCOUNT` → BlockedNotice(other-account) | 코드 확인, 화면 재현 못 함 |
| 닫힌 링크 | `LINK_UNAVAILABLE` → BlockedNotice(unavailable) | 코드 확인, 화면 재현 못 함 |
| 보낸 분 본인 | 임차인 앱 `/status/preview`(PreviewPage), 서버 `mode=OWNER_PREVIEW` | 라우트 렌더링 확인(앱 미리보기, `내 기록이에요. 집주인에게는 이렇게 보여요`) |

### 개발에만 있는 라우트 (EXTRA, 판정 미반영)

| 라우트 | 내용 |
|--------|------|
| `/` (임차인) · `/` (임대인) | 목록·안내용 시작 화면(`TenantIndex`, `LandlordIndex`) |
| `*` | NotFound 404 화면. `/nope` 방문해 "페이지를 찾을 수 없어요" 확인 |
| `/status/preview` | 앱 안 "집주인 화면 보기"(프로토타입은 `view` 화면을 `preview` 상태로 재사용) |

## 안내창(오버레이) 대조 — 프로토타입 `overlay()` 호출 16곳

| ID | 프로토타입 | 개발 | 판정 |
|----|-----------|------|------|
| O-01 | 입주 기록 확정 시트 | ReviewPage "입주 기록을 확정할까요" | MAPPED |
| O-02 | 공유하기 시트(카카오톡·문자·링크 복사) | SharePage → OS 공유창(자체 시트 없음, dev-plan 5-5) | MAPPED(대체). 웹에서는 확인 불가 |
| O-03 | "집주인에게 보내셨나요?" | SharePage Dialog | MAPPED |
| O-04 | 링크에 문제가 있나요? | StatusPage Sheet(새 링크·열람 계정 풀기) | MAPPED |
| O-05 | 카카오 로그인 시험 시트(웹) | 만들지 않음(실제 카카오 화면으로 이동) | **N/A** — 근거 dev-plan 5-5 O-05 |
| O-06 | 응답 바꾸기 | DonePage Sheet | MAPPED |
| O-07 | 사진 크게 보기(이름표·메모·보관 시각) | `components/record/PhotoSheet` | MAPPED |
| O-08 | 퇴거 예정일 바꾸기 | SettingsPage 시트 | MAPPED |
| O-09 | 알림 허락 요청 | 코드에서 OS 허락 요청 호출만 확인(`알림을 보내도록` 안내 문구는 개발에 없음). 앱 설명 한 줄은 dev-plan 5-5 방침 | MAPPED(대체). 휴대폰에서만 확인 가능, **이번 미확인** |
| O-10 | 개인정보 처리방침 요약 | PrivacySheet / parts.tsx | MAPPED |
| O-11 | 탈퇴 두 번 확인 | SettingsPage Dialog | MAPPED (확인창까지만, A-02) |
| O-12 | 다른 의견 글·사진 | OpinionSheet | MAPPED(시각 확인) |
| O-13 | 퇴거 확정 시트 | MoveOutPage Sheet | MAPPED |
| O-14 | 입주 사진 크게 보기(퇴거 촬영) | OutShootPage MoveInSheet | MAPPED |
| O-15 | 먼저 볼 곳 6가지 | parts.tsx Sheet | MAPPED(시각 확인) |
| O-16 | 통상 손모 안내 | ComparePage Sheet | MAPPED(코드) |

프로토타입 O-07 `viewer` 호출을 점검 중 한 번 잘못된 인자로 불러 스크린샷이 빠졌음(`OV-O-07-proto.png` 없음). 개발 쪽 PhotoSheet 코드 존재만 확인함.

## 공통 요소 (프로토타입은 `customElements.define` 없음 → 렌더 함수·견본 기준)

| 공통 요소 ID | 프로토타입 정의 | 개발 컴포넌트 | 판정 |
|--------------|----------------|---------------|------|
| COM-01 | 앱 상단 바 `appbar()` | `components/common/AppBar` | MAPPED |
| COM-02 | 하단 탭(홈·기록·내 정보) | `components/common/TabBar` | MAPPED(시각 확인) |
| COM-03 | 하단 고정 버튼 `dock` | `components/common/Dock` | MAPPED |
| COM-04 | 시트·대화상자 `overlay()` | `Sheet`, `Dialog` | MAPPED |
| COM-05 | 토스트·로딩 | `Toast`, `Loading` | MAPPED |
| COM-06 | 칩·알림 박스·버튼·스위치 | `Chip`, `Note`, `Button`, `Switch` | MAPPED |
| COM-07 | 휴대폰 상태 표시줄 `statusbar()`, 브라우저 주소창 `browser()` | - | 제외(프로토타입 장식) |
| COM-L01 | 견본 BlockedNotice | `pages/landlord/BlockedNotice` | MAPPED |
| COM-L02 | 견본 LinkIntro | `LinkPage` 상단·6줄 | MAPPED(P-04) |
| COM-L03 | 견본 RecordView | `components/record/RecordView` | MAPPED |
| COM-L04 | 견본 RespondList / OpinionSheet / AnsweredHistory | `RespondPage` / `OpinionSheet` / `DonePage` | MAPPED |
| COM-L05 | 견본 OwnerPreview | 앱 `PreviewPage` | MAPPED |
| COM-L06 | 견본 Buttons·Chips·Notices·LandlordFlow·Cover | `components/common/*`, 라우터 | 일부 MAPPED, Cover는 디자인 시스템 표지라 제외 |

## 이슈 목록

심각도 기준은 가이드 7장. 담당은 모두 FE(프론트엔드)이며, 다른 담당이 얽힌 경우 비고에 적음.

| 이슈 ID | 대상 ID | 심각도 | 내용 | 재현 방법 | 담당 |
|---------|---------|--------|------|-----------|------|
| P-01 | SCR-outcamoff, SCR-outcam, SCR-outhome | **Critical** (가이드 기준: 화면 상태 MISSING) | "입주 사진 겹쳐 보기"(켜기/끄기 스위치, 반투명 겹침, "겹친 사진은 찍힌 사진에 들어가지 않아요" 안내, 진행판 줄의 "입주 사진 겹쳐 찍기" 칩)가 개발에 **전혀 없음**. `frontend/src` 화면 소스에서 `겹` 검색 0건 | 프로토타입 `A.jump('outcam')`, `A.jump('outcamoff')` → 개발 `/moveout/shoot/ENTRANCE` → "현관 찍기"를 누른 카메라 화면(`SCR-outcam-dev.png`)에 스위치·겹침 없음 (가짜 카메라로 직접 확인) | FE |
| P-02 | SCR-outhome | Major | 퇴거 진행판 구성 차이: (1) 머리 영역에 집 주소·"퇴거 날짜"·"입주 기록은 그대로 잠겨 있어요" 칩 없음, (2) "입주 때 흠을 남긴 곳부터" 정렬·줄마다 "입주 때 긁힘/흠 없음" 부제 없음, (3) 하단 주 버튼이 프로토타입은 "다음 찍을 곳 찍기"(예: 방 찍기)인데 개발은 "퇴거 기록 확정하기"만 있고 비활성, (4) 상단 바가 뒤로가기 앱바(프로토타입은 큰 제목). 줄 정렬·부제는 모형 데이터가 1곳뿐이라 데이터 영향 가능, (1)(3)(4)는 구조 차이 | 개발 `/moveout` 스크린샷 `SCR-outhome-dev.png` vs `SCR-outhome-proto.png` | FE — **수정됨(2026-12-11)** |
| P-03 | SCR-compare | Major | (1) 비교 화면 "입주 때 집주인 응답: 받아 보았어요/다른 의견" 줄이 없음. 비교 API(`ComparisonPair`)에 집주인 응답 필드가 없어 **API 설계 누락** 후보. 집주인 상태 API(`getLandlordStatus`)로 채울지 판단 필요, (2) 공간 탭이 데이터에 있는 공간만 보여 1개만 표시됨(모형 데이터 한계, 4탭 재현 못 함), (3) 상단 공유 아이콘 없음(PDF 제외 범위로 의도된 차이일 수 있음, dev-plan 0-2). "입주 때 긁힘" 칩은 모형 데이터에 흠 사진이 없어 비교 못 함 | `/compare/ROOM` | FE (원인: API 설계 누락 → 사용자·설계 확인 필요) |
| P-04 | SCR-link | Minor | 임대인 첫 화면 문구·아이콘 순서가 프로토타입(PRD 확정 6줄)과 다름. 프로토타입 ① "같이 봐 두면 퇴거 때 같은 사진을 보고 이야기할 수 있어요" ④ "로그인은 카카오 계정 기준이며 방증은 실제 집주인인지 확인하지 않아요"가 개발에 없고, ②(받아 보았어요는 동의 아님)는 첫 줄에 합쳐짐. **원인은 FE가 아니라 서버·API 명세**: `delivery-service/app/domain/landing_rules.py`의 고정 문구 4개(`MEANING_NOTICE` 등)가 API 명세 예시 문구와 같고 PRD 확정안과 다름. FE는 서버 값을 그대로 그림. 아이콘 순서(확인 표시가 마지막)만 FE 몫 | 개발 `/l/{32자 이상 값}` 모바일·데스크톱 | BE(문구 상수 ↔ PRD 확인, 설계 보완 후보) + FE(아이콘 순서) **BE 수정됨(2026-12-11)**: `landing_rules.py` 4개 문구를 PRD FR-17 확정 문구(임대인 웹 프로토타입 README 3장)와 글자 그대로 맞춤. 필드 배치는 meaningNotice=②, landlordNotice=③, bindingNotice=④(작은 글 포함), loginGuide=⑤이며 응답 모양은 그대로임. ⑤는 `uiux.md`가 "확정 문구 없음"이라 적었으나 프로토타입 README·`landlord.js`의 문구를 택함(두 문서가 같은 화면의 확정본이라). 기존 "열람 시각과 카카오 계정 구분 번호만 남겨요" 고지 줄은 PRD 6줄에 없어 뺐으며, 수집 고지는 푸터 개인정보 처리방침 몫(설계 확인 필요). API 명세 예시도 같이 고침, 시험 `delivery-service/tests/test_landing_notices.py` 추가. **FE 남은 일**: `LinkPage.tsx`가 필드를 meaning→binding→landlord→login 순으로 그려 아이콘·순서가 PRD와 다름 → meaning→landlord→binding→login 순(눈·확인·자물쇠·정보)으로 바꿔야 함 — **FE 몫(줄 순서·아이콘) 수정됨(2026-12-11), 문구는 BE 담당** |
| P-05 | SCR-link | Minor | 아이콘 칸의 연한 바탕 사각형 없음, "동·호수는 가려져 있어요" 보조 문구 없음(주소 자체에 `***동 ***호`로 표기됨), 푸터에 "문의하기" 없음 | 같은 화면 | FE — **일부 수정됨(2026-12-11): 가림 보조 글만** |
| P-06 | SCR-archivefresh | Minor | 방금 남긴 추가 기록에 붙는 "방금 남김 · 입주 n일째" 표식이 없음(`방금 남김` 검색 0건). 화면 상태를 재현하지 못해 코드로만 확인 | `A.jump('archivefresh')` | FE — **수정됨(2026-12-11)** |
| P-07 | SCR-settings | Minor | 맨 위 계정 카드("카카오 계정으로 로그인됨 · 이름·전화번호는 받지 않았어요")와 입주 정보의 "고칠 수 없음" 표시가 없음. 묶음 이름이 프로토타입(내 집/알림/도움)과 다름(입주 정보/알림/안내). "퇴거 기록 시작하기"는 N-10(신규)이라 의도된 추가 | `/settings` | FE — **수정됨(2026-12-11)** |
| P-08 | SCR-home | Minor | 빈 칸이 점선이 아니라 실선, 진행 막대 모양·제목("내 집" vs 주소)·입주일 칩 차이. 제목·칩은 집 정보를 입력하지 않고 로그인 직후 상태에서 본 것이라 정식 흐름에서는 다를 수 있음(미확인) | `/record` | FE — **수정됨(2026-12-11): 빈 칸 점선만. 나머지는 미확인** |
| P-09 | SCR-view | Minor | 사진마다 붙는 촬영 시각 표시("오후 3:08")가 개발 화면에 없음. "링크에 문제가 있나요?"·"문의하기" 푸터 없음 | 가로챈 응답으로 `/l/{값}/record` | FE — **일부 수정됨(2026-12-11): 사진 시각만** |
| P-10 | SCR-status | Minor | 프로토타입은 "보냄 → 열람 → 응답" 3칸 표시와 "다시 보내기·집주인 화면 보기·링크에 문제가 있나요?"가 한 카드에 있음. 개발은 "아직 안 보냄" 상태만 확인되어 3칸 표시는 코드로만 확인(미확인) | `/status` | FE |
| P-11 | SCR-detail, SCR-sealed | Minor(점검 불가) | 브라우저로 도달 못 해 시각 비교 못 함. 다음 단계(전체 검증)에서 확정·사진 올림 흐름을 거쳐 확인 필요 | 확정 전 상태에서 라우트 직접 방문 시 진행판/촬영으로 되돌려짐 | FE(점검 보강) |
| P-12 | SCR-camera 외 | Minor(참고) | 진행판·촬영 화면의 사진 칸 이미지는 모형 서버 예시 주소라 "사진을 불러오지 못했어요"로 나옴. 데이터 차이로 판정에서 제외 | 여러 화면 | - |
| P-13 | SCR-outhome → SCR-outcam | Major | 퇴거 진행판에서 공간을 누르면 카메라 앞에 "입주 때 방 사진 · 방 찍기" 화면이 한 장 더 나옴. 이는 프로토타입 `R.outpreview`(큰 입주 사진 화면)인데 `CHANGES.md` 코멘트 #6과 dev-plan 5-6이 "만들지 않음"으로 정한 화면임. 진행판 → 카메라로 바로 가야 하므로 이동 단계가 하나 많음(네비게이션 DIFF). 입주 사진은 카메라 안 썸네일로 크게 볼 수 있음 | `/moveout/shoot/ENTRANCE` 방문 → 스크린샷 `SCR-outcam-pre-dev.png` | FE — **수정됨(2026-12-11)** |

## 수정 기록 (FE, 2026-12-11)

| 이슈 ID | 상태 | 내용 |
|---------|------|------|
| P-02 | 수정됨(2026-12-11) | 퇴거 진행판에 머리 영역(집 주소·퇴거일·"입주 기록은 그대로 잠겨 있어요" 칩), 줄마다 "입주 때 흠/흠 없음" 부제, 흠 있던 곳 앞 정렬, 하단 주 버튼 "{공간} 찍기"(모두 찍은 뒤에는 확정 버튼) 반영. 상단 뒤로가기 바는 프로토타입처럼 제거 — **수정됨(2026-12-11)** |
| P-13 | 수정됨(2026-12-11) | 퇴거 촬영 앞 중간 화면 제거. 진행판에서 누르면 바로 카메라. 입주 사진은 카메라 왼쪽 썸네일과 O-14 시트로 봄 — **수정됨(2026-12-11)** |
| P-04 | FE 몫만 수정됨(2026-12-11) | 임대인 첫 화면 줄 순서·아이콘을 뜻(눈)·확인(확인 표시)·묶임(자물쇠)·기준(정보)으로 정렬. 문구는 서버 담당 — **FE 몫(줄 순서·아이콘) 수정됨(2026-12-11), 문구는 BE 담당** |
| P-05 | 일부 수정됨(2026-12-11) | "동·호수는 가려져 있어요" 보조 글 추가. 푸터 "문의하기"는 미반영 — **일부 수정됨(2026-12-11): 가림 보조 글만** |
| P-06 | 수정됨(2026-12-11) | 추가 기록 저장 직후 기록 모아 보기에서 "방금 남김 · 입주 n일째" 표식 — **수정됨(2026-12-11)** |
| P-07 | 수정됨(2026-12-11) | 계정 카드, 묶음 이름(내 집/알림/도움), 입주일 줄 "고칠 수 없음" — **수정됨(2026-12-11)** |
| P-09 | 일부 수정됨(2026-12-11) | 열람 사진마다 받은 시각 표시. 푸터 문의 링크는 미반영. 시각은 서버 받은 시각(`receivedAt`)이며 촬영 시각 필드는 열람 응답에 없음 — **일부 수정됨(2026-12-11): 사진 시각만** |
| P-08, P-10, P-11, P-12, P-01, P-03 | 이번에 수정 안 함 | P-08·P-10은 판정 근거를 다시 확인하지 못함, 나머지는 범위 밖 또는 결정 대기 |

## 의도된 차이 (이슈로 세지 않음, dev-plan 근거 확인함)

| 차이 | 근거 |
|------|------|
| 주소 검색 버튼 → 직접 입력 | dev-plan 5-6 A-05 |
| 흠 이름표 7개 → 6개 + 기타 | dev-plan 5-6 A-01 |
| 동의 3칸(만 14세·수집·보관) 추가 | dev-plan 5-4 N-01 |
| 사진 올림 상태, 이어 하기, 오류 안내, 새로고침 버튼 | dev-plan 5-4 N-02 ~ N-08, A-12 |
| 퇴거 기록 시작하기 행(설정) | dev-plan 5-4 N-10 |
| 탈퇴는 확인창까지, 문의하기는 시험용 토스트 | dev-plan 5-6 A-02·A-04 |
| 카카오 로그인 시험 시트 없음 | dev-plan 5-5 O-05 |
| PDF 내보내기 없음 | dev-plan 0-2 (C 등급, 제외) |
| 알림 스위치는 웹에서 "휴대폰 앱에서만 켤 수 있어요" | 알림은 앱 전용(5-5 O-09) |

## N/A 판정 근거 정리

| 대상 | 판정 | 근거 |
|------|------|------|
| SCR-notify | N/A | dev-plan 5-2 T-15, 5-6 |
| O-05 | N/A | dev-plan 5-5 |
| SCR-outcamoff (겹쳐 보기) | **N/A 아님 → MISSING** | dev-plan 5-2 T-17은 "M(겹침 S)"로 **범위 안**에 두고, 0-3 컷 라인 1번 줄(4번째)은 "시간이 모자랄 때 뺄 순서"일 뿐 0-2 제외 범위에 없음. 사용자 또는 오케스트레이터가 "컷 라인 발동"을 선언하고 dev-plan 0-2에 옮기면 N/A로 전환 가능. 지금은 근거 부족이라 MISSING |
| 2번째 전달(S) | 해당 없음 | 프로토타입 `STEPS`에 2번째 전달 화면이 없고, `A.addSave`(추가 기록 저장)도 저장 후 기록 모아 보기로 가며 다시 보내기 안내를 띄우지 않음. 상태 카드의 "다시 보내기"만 있고 개발에도 존재. 화면 인벤토리에 영향 없음 |
| 통상 손모 안내(C) | 구현됨 | 0-3 첫 번째 컷 후보였으나 `ComparePage`에 시트가 있어 MAPPED |

## 화면 간 연결성

이번 사전 점검 범위 밖(전체 검증 모드 절차 6). 수행하지 않음.

## Known Gaps (이번 점검에서 확인하지 못한 것)

| 대상 ID | 내용 | 미확인 사유 |
|---------|------|-------------|
| SCR-home3, homenone, reviewnone, status2, viewnone(개발 앱), archivefresh | 데이터 상태별 UI | 모형 서버 고정 응답. 임대인 `viewnone`은 가로챈 응답으로 확인했으나 임차인 쪽은 못 함 |
| SCR-sealed, SCR-detail | 시각 비교 | 확정·사진 올림 전에는 도달 불가 |
| O-02, O-09, SCR-notify | OS 공유창·알림 허락창·예약 알림 | 웹 브라우저에서 확인 불가(휴대폰 필요) |
| SCR-blocked | 다른 계정·닫힌 링크 화면 | 모형 서버로 403·404를 재현 못 함(코드 문구만 대조) |
| 임대인 웹 | 데스크톱 폭은 첫 화면 1장만 확인 | 시간 |

## 스크린샷

저장 위치: `.temp/coverage/`
- 프로토타입: `SCR-{id}-proto.png` 37장, 오버레이 `OV-O-{번호}-proto.png` 15장(O-07 제외)
- 개발(임차인): `SCR-{id}-dev.png` — outcam-pre(카메라 앞 화면), welcome, house, guide, home, camera, camerakitchen, camAsheet, review, message, status, archive, addrec, settings, outhome, outcam, compare, preview(`/status/preview`), bogus(404)  
  - 주의: `SCR-detail-dev.png`는 상세 기록이 아니라 촬영 화면(되돌려짐), `SCR-sealed-dev.png`는 진행판(되돌려짐)
- 임대인 프로토타입: `LL-{화면}-proto.png`, 개발: `LL-{화면}-dev.png` (`view2`·`respond2`·`opinionsheet2`는 가로챈 응답 기준), 데스크톱 `LL-link-desktop-*.png`
- 점검용 보조 파일: `dev-tenant-routes.json`(라우트별 화면 글), `dev-*.log`, `node-pids.txt`

## 반복 이력

| iteration | 화면 커버리지 | 기능 커버리지 | 주요 조치 |
|-----------|--------------|--------------|----------|
| 사전 점검 1회 | 97.2% (35/36) | 측정 안 함(전체 검증에서) | 리포트 작성. 코드 수정 없음 |

## 수정 우선순위 제안 (FE)

1. P-01 겹쳐 보기: 구현하거나, 컷 라인을 선언해 dev-plan 0-2로 옮겨 N/A 처리(사용자 결정 필요)
2. P-02 퇴거 진행판의 머리 영역·주 버튼("다음 찍을 곳") 맞추기, P-13 카메라 앞 화면 제거
3. P-03 비교 화면의 집주인 응답 줄: 출처 API 결정(설계 확인) 뒤 반영
4. P-04 임대인 첫 화면 문구: 백엔드 상수를 PRD 6줄과 대조(설계 보완 후보), FE는 아이콘 순서
5. Minor(P-05 ~ P-10)는 시간이 남을 때
