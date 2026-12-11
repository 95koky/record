# 수정 결과: 프런트 SP2-01·SP2-03 ~ 05, PO-09 ~ PO-11

대상 리포트: `test/verify-sp-2.md`(SP2-01 프런트 쪽, SP2-03 ~ 05), `test/verify-po-2.md`(PO-09 ~ PO-11).  
범위: `frontend/`만 고침(`frontend/android/` 소스 변경 없음). 문서는 이 파일과 `dev-result-android-shell.md` 4장.

## 1. 한 것

### 1-1. 흠 건수 기준 통일 (SP2-01, PO-09)

기준: "흠 있음으로 표시한 공간의 가까이 사진 수". 가까이 사진이 아직 없는 흠 있음 공간은 1건
(서버 쪽 기준 `dev-result-fix-stage.md` 2장과 같음).  
흠 없음·해당 없음·아직 안 고른 공간의 가까이 사진은 흠으로 세지 않음.

- 새 파일 `frontend/src/lib/defects.ts`: `flawPhotos`(흠으로 세는 사진), `flawCountOf`(한 공간 건수), `totalFlawCount`(합계).
  임대인 웹도 쓰므로 앱 전용 코드를 가져오지 않음(`check:landlord-bundle` 통과로 확인)
- 같은 함수로 바꾼 곳

| 화면 | 파일 | 전 | 후 |
|------|------|----|----|
| 임대인 기록 보기 칩·이름표 | `components/record/RecordView.tsx` | 가까이 사진 수(공간 상태 무시), 이름표는 가까이 사진 | 기준 함수. 흠 없음 공간은 "흠 없음"만, 이름표 숨김. 추가 기록 블록의 이름표는 가까이 사진 그대로(추가 기록은 건수를 따로 세지 않음) |
| 임대인 응답 화면 줄 | `pages/landlord/RespondPage.tsx` | 가까이 사진 이름 | 기준 함수(흠 없음 공간은 "흠 없음") |
| 임차인 진행판(공간 줄) | `pages/tenant/BoardPage.tsx` | 가까이 사진 수 | `spaceDefectCount` |
| 임차인 진행판·확정 화면 합계 | `features/capture/selectors.ts` `defectCount` | 가까이 사진 수 | 공간별 기준의 합(지문값 불일치 사진은 뺌) |
| 최종 확인 화면 이름표 | `pages/tenant/ReviewPage.tsx` | 가까이 사진 | 기준 함수 |
| 퇴거 진행판 "입주 때 흠" | `pages/tenant/MoveOutPage.tsx` | 입주 가까이 사진 | 입주 사진 중 기준 함수 |

- 서버가 건수를 주는 응답: 메시지 초안 `defectCount`·`omittedDefectCount`는 화면에서 `omittedDefectCount`("외 n건")만 읽고 서버 값을 그대로 씀.
  최종확인 응답의 `defectCount`는 프런트가 읽는 곳이 없음(진행판은 아직 안 올라간 사진까지 보여야 해서 기기 쪽 상태로 셈).
- 시험: `src/lib/defects.test.ts`(5건), `selectors.test.ts`(2건 추가), `landlordPages.test.tsx`(기록 보기·응답 화면 2건 추가).
  `tenantLate2.test.tsx`의 퇴거 진행판 시험은 입력 데이터의 상태값이 실제 값이 아니던 것(`OK`)을 `DEFECT`로 바로잡음.

### 1-2. Minor

- SP2-03 퇴거 진행판 칩 글자 줄바꿈: `.bj-chip`에 `white-space: nowrap; flex-shrink: 0`, 공간 줄의 칩 묶음은 `flex-wrap`(칩이 넘치면 칩째 다음 줄로).
- SP2-04 빈 모아 보기: 경고 모양(노란 상자)을 평소 안내 모양으로, 제목 줄 "기록 모아 보기" 추가. 오류일 때는 전과 같이 위험 모양. 브라우저 390px로 확인함.
- SP2-05 사진 안내 늦게·중간 숫자: `PhotoFailureScope`가 실패 수가 700ms 동안 더 늘지 않았을 때 숫자를 보여 줌(`PHOTO_FAILURE_SETTLE_MS`).
  "12장 → 14장"처럼 올라가는 중간 값은 더 이상 보이지 않고 안내가 한 번, 마지막 숫자로 나옴. 시험 2건(여럿이 실패, 늘어나는 중에는 숨김).
- PO-10 모아 보기 뒤로가기 이름: 단추는 상태 화면(`/status`)으로 가므로 이름을 "상태 화면으로 돌아가기"로(기록 없음·있음 두 화면). 시험 1건.

### 1-3. PO-11 앱 번들 서버 모드 확인

- 새 스크립트 `frontend/scripts/check-app-config.mjs`: 설정 파일(기본 `public/runtime-env.js`, 인자로 경로 지정 가능)에서
  `API_MODE`가 `server`이고 `RECORD_HOST`·`DELIVERY_HOST`가 `https://` 주소인지 확인. 아니면 이유와 고치는 법을 쓰고 종료 코드 1.
- `package.json`: `build:app` = `bash ../tools/generate-runtime-env.sh && node scripts/check-app-config.mjs && npm run build:tenant`, `check:app-config` 추가.
  개발용 `build`·`build:tenant`는 그대로(영향 없음).
- 확인한 것: 임시 파일 4종으로 실행 — mock → 실패(1), server+주소 빈 값 → 실패(1), server+https 주소 → 통과(0), server+http 주소 → 실패(1), 파일 없음 → 실패(1).
  공용 `public/runtime-env.js`는 시험에 쓰지 않아 다른 작업에 영향 없음.
- `dev-result-android-shell.md` 4장 3단계를 `npm run build:app`으로 바꾸고 설명을 넣음.

퇴거 진행판의 입주 흠은 `/api/me/records`의 공간 `status`를 읽음. record-service 코드(`record_query_service.py` 33행)는 이 응답에
입주 단계(MOVE_IN) 공간 항목만 담으므로, 퇴거 촬영이 공간 상태를 다시 써도 이 화면의 입주 흠 판정은 바뀌지 않음(코드 판독, 실행은 못 함).

## 2. 확인한 것

| 항목 | 결과 |
|------|------|
| `npx tsc --noEmit` | 오류 0 |
| `npx vitest run` | 19개 파일 167건 통과(처음 돌렸을 때 기존 156건, 새로 넣은 시험 11건) |
| `npm run build`(`API_MODE=server`) | 임차인·임대인 번들 모두 성공, 임대인 번들 Capacitor 0건 |
| 브라우저 390px | 기록 없는 계정의 모아 보기(경고 모양 없음, 제목 줄, 단추) 확인 |

## 3. 못 한 것 · 한계

- **사진이 있는 기록 화면은 브라우저로 못 봄**: 서버 로그에 `PHOTO_BUCKET 설정이 비어 있음`이 찍히고 `/api/me/records`가 503이라
  (내가 띄운 서버, 사진 저장소 설정 없음) 모아 보기·퇴거 진행판·임대인 기록 보기가 열리지 않음. 따라서 SP2-03(칩 줄바꿈 해소), SP2-01(임대인 화면 건수), SP2-05(안내 숫자)는
  **단위 시험과 CSS 판독으로만** 확인했고 실제 화면에서는 보지 못함. 실제 화면 확인은 사진 저장소 연결 뒤 필요함.
- SP2-05는 **부분 해결**. 비교 화면의 빈 회색 상자는 CSS 판독으로 추정해 `.bj-photo > .bj-photo-missing`을 칸 가득(`position: absolute; inset: 0`)
  채우게 고침(비율 칸 안에서 `height: 100%`가 풀리지 않을 가능성). **화면으로 확인하지 못함**.
  안내가 뜨는 시점을 700ms 늦추는 대신 한 번에 한 숫자만 보이게 한 것이라, 안내가 뜰 때 아래 내용이 한 번 밀리는 것은 남아 있음.
- 전체 사진에 붙은 흠 이름표(예: 방 "긁힘")는 여전히 임대인 화면에 나오지 않음. 기준이 "가까이 사진"이므로 의도한 동작이며,
  서버 메시지 초안도 이제 가까이 사진 것만 싣는다고 `dev-result-fix-stage.md`에 적혀 있어 서로 맞음.
- 시드 확정 기록(202 계정)의 임대인 화면 건수와 메시지 초안 건수가 이제 같아졌는지는 서버·화면을 함께 못 열어 직접 대조하지 못함.
- PO-11은 번들 설정만 막음. 서버 주소가 실제로 응답하는지, APK 빌드 자체(JDK 없음)는 확인하지 않음.
- 시험용으로 띄운 서버(8000)·프런트(3000)는 확인 뒤 내가 띄운 것만 껐음. DB 컨테이너는 건드리지 않음.
