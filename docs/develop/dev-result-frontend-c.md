# 프론트엔드 개발 결과 (3호: T-13 추가 기록, T-17 퇴거 촬영, 이름 정리)

작성: 데브-프론트(3호, 마무리 담당) / 2026-12-11 / develop Phase 2 Step 2 마무리

## 1. 구현한 것

| 화면 | 파일 | 내용 |
|------|------|------|
| T-13 추가 기록 `/archive/add` | `pages/tenant/AddPage.tsx` | 마지막 날 표시, 공간 고르기, 앱 카메라로만 촬영(최대 5장), 흠 이름표, 글 100자, 늦게 남긴 까닭 2개 중 고르기, 올라간 뒤에만 남기기 열림, `registerAddition` 호출 |
| T-17 퇴거 촬영 `/moveout/shoot/:space` | `pages/tenant/OutShootPage.tsx` | 찍기 전 입주 사진 먼저 보기(탭하면 크게, O-07 재사용), 전체 사진, 입주 때 흠 사진이 있던 공간은 가까이도, 마치면 퇴거 시점 공간 상태 저장 후 진행판으로 |
| 퇴거 확정 | 기존 `MoveOutPage`(T-16) 재사용 | 새로 만들지 않음. 확정 시트(O-13)가 이미 있음 |

공통 부품(중복 구현 방지)  
- `features/capture/useCameraShooter.ts`: 카메라 열기, 한 장 찍어 처리, 실패 안내. T-05(ShootPage)도 이 훅으로 바꿈  
- `pages/tenant/CameraFinder.tsx`: 뷰파인더(미리보기, 오류, 틀, 얼굴·서류 주의, 안내 글)  
- `hooks/tenant/usePhaseShots.ts`: 추가(ADDITION)·퇴거(MOVE_OUT) 시점 사진 모으기·올리기·다시 올리기·지우기. 입주 초안  
  저장소(`draftStore`)는 건드리지 않음. 지문 불일치 1회 자동 재시도는 입주와 같음  
- `recordLateService.registerAddition`, `useRegisterAddition`(요청 키 1개, 성공·4xx에서 새 키), `useSetMoveOutSpaceStatus`  
- 라우터: `tenantLateRoutes.tsx`에 두 경로 등록. 뼈대 화면 경로는 더 남지 않음

## 2. 이름 정리
| 이전 | 이후 | 바꾼 곳 |
|------|------|---------|
| `MOCK_MODE=true/false` | `API_MODE=mock/server` | runtime.ts, mockLogin.ts, early.test, vite.config.ts, tools/generate-runtime-env.sh, .env.example, env-additions-frontend.txt, 루트 `.env`(이름만 옮김, 값 출력 안 함) |
| `MOCK_RECORD_PORT` | `PRISM_RECORD_PORT` | 위 + docker-compose.yml, scripts/run-mock.sh |
| `MOCK_DELIVERY_PORT` | `PRISM_DELIVERY_PORT` | 위와 같음 |
- `public/runtime-env.js`는 스크립트로 다시 만듦(`API_MODE: "mock"`)  
- dev-plan.md 10-6·backing-service-result.md에는 이전 이름이 없어 고친 것 없음(grep 확인)  
- 이전 결과 문서 a·b의 옛 이름 언급은 기록으로 남김(a 문서 한 줄만 새 이름 안내로 고침). 백엔드 결과 문서의 `MOCK_` 글은 검사식 설명이라 그대로

## 3. 실행한 점검
| 점검 | 결과 |
|------|------|
| `npx tsc --noEmit` | 오류 0 |
| `npx vitest run` | 16개 파일, 122개 통과(새 시험 9개: `pages/tenant/addAndOut.test.tsx`) |
| `npm run build` | 통과, 임대인 번들 Capacitor 0건 |
| `grep TODO/FIXME/HACK frontend/src` | 0건 |
| `grep "MOCK_\|SAMPLE_\|FAKE_" frontend/ tools/ docker-compose.yml`(node_modules·dist 제외) | 0건 |
| CSS 변수 | 쓴 `var(--x)`가 모두 variables.css에 정의됨 |
| `npm run dev`(새 이름) | 개발 서버가 `/api`를 Prism(4010)으로 보냄. 3000 주소로 `/api/me/records` 응답 확인. 가동 중인 Prism 컨테이너는 건드리지 않음 |

시험이 확인하는 것: 확정 전 안내, 기간 끝 안내와 수리 요청 문구, 공간 고르기 전 촬영 막힘, ADDITION 시점·CLOSE·흠 있음으로 올림, 올라간 뒤에만 남기기 열림, 등록 본문(사진  
번호·이름표·글·까닭)과 요청 키, 422 마감 시 안내 전환, 올리기 실패 시 남기기 막힘, 퇴거 전체→가까이 순서와 MOVE_OUT 시점, 흠 있음·없음 상태 저장, 잘못된 공간 주소.

## 4. 브라우저(Prism Mock) 확인
Playwright Chrome 390x844, 가짜 카메라 영상, 임차인 Mock 로그인  
- T-13: `/archive/add` → 창문 고르기 → 카메라 → 찍기 → 올라감 표시 → 곰팡이·까닭·글 → 남기기. `POST /photos`, `POST  
  /records/{id}/additions`(본문: photoNos, label, text, lateReason) 모두 200, 이후 `/archive`로 이동. 마지막 날 "12월  
  14일"(Prism 마감 12-15 0시 기준)  
- T-17: `/moveout/shoot/ENTRANCE` 입주 사진 미리 보기 → 현관 찍기 → 찍기(필요 1장) → 완료 → `PUT  
  /records/{id}/spaces/ENTRANCE/status {"phase":"MOVE_OUT","status":"NO_DEFECT"}` 200 → `/moveout`로 이동. 확인 중  
  진행판 계산이 바뀌어 "필수 4곳 중 3곳"으로 보임(Prism 예시 값)  
- 이름 바꾼 뒤 4xx·5xx 응답 0건(이 두 흐름)  
- 눌리는 곳 44px 미만 0건, 글자 대비 4.5 미만 0건(스크립트 계산: T-13 카메라·양식, T-17 미리 보기·카메라·완료 상태)  
- 콘솔 오류는 Prism 예시 사진 주소(photos.example.com)를 못 찾는 것과 favicon 뿐. 사진 대체 표시는 동작

## 5. 하지 못했거나 확인하지 못한 것
- **입주 때 흠(가까이) 사진이 있는 공간의 퇴거 촬영(전체 → 가까이 2장)**은 브라우저에서 못 봄. Prism 예시 입주 기록이 전체 사진 1장뿐이라 시험(단위)으로만 확인  
- **퇴거 확정 눌러 보기**는 하지 않음(T-16은 앞선 결과에서 확인한 화면, 이번엔 손대지 않음)  
- **겹쳐 보기(입주 사진을 반투명으로 겹침)**은 만들지 않음(dev-plan D-02·S 항목, 시스템 카메라 방식과 맞지 않음). "먼저 보기"(M)만 구현  
- **2번째 전달**(추가 기록 뒤 집주인에게 다시 알림, S)은 만들지 않음. 추가 기록 뒤 모아 보기로 이동만 함  
- 실기기 카메라·위치값 제거·알림은 이번에도 기기가 없어 확인 못 함(앞선 결과와 같음)  
- 사진 크게 보기의 원본 주소·입주 사진 썸네일은 Prism 예시 주소가 열리지 않아 실제 이미지는 못 봄(대체 표시만 확인)  
- **확인 필요(결정 없는 것)**: 늦게 남긴 까닭을 2개 중 고르기로 두고 서버에는 그 글을 `lateReason`으로 보냄(프로토타입 글칸은 흠 설명으로 해석해 `text`로 보냄). 입주  
  때 흠 사진이 없는 공간은 퇴거 사진 1장만 요구. 사진 5장 제한은 공간별로 이 화면 안에서 셈(서버가 입주·추가·퇴거 사진을 함께 세는지는 서버 구현 뒤 확인)  
- 퇴거 사진을 올린 뒤 "완료"를 누르지 않고 나가면 공간 상태가 저장되지 않음(다음 진입 때 올라간 사진은 이어서 보이고 완료를 누르면 저장)

## 6. 공유 파일 수정 알림
`ShootPage.tsx`(카메라 훅·뷰파인더로 교체, 동작 같음, 시험 통과), `parts.tsx`(UploadBadge가 `upload`만 받도록 타입 완화), `capture.css`(추가  
규칙 덧붙임), `tenantLateRoutes.tsx`, `tenantRoutes.tsx`(문구), `hooks/useTenantLate.ts`,  
`services/api/recordLateService.ts`, 환경변수 이름 관련 파일(2절)

## 7. 단톡방
중간 보고 2회(이름 정리, 구현·시험)

## 8. 추가 확인
- `API_MODE=server`로 개발 서버를 띄우면 `/api` 요청이 서버(8000, 지금은 없음)로 가서 502가 나옴. 기본값 때문에 Prism으로  
  가는 것이 아니라 새 이름을 읽어 분기함을 확인(포트 3055 임시 서버, 확인 뒤 종료)  
- `docker compose --profile mock config`에서 Prism 포트가 4010·4011로 풀림(새 변수 이름, 기본값 사용)  
- 브라우저 확인에 쓴 개발 서버(3000)는 내가 띄워 `pkill`로 끔. 그때 다른 vite 프로세스가 같이 꺼졌을 수 있음(3001 임대인 서버는  
  확인 시점에 떠 있지 않았음)  
