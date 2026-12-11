# 프론트엔드 실제 API 연동 결과

작성: 데브-프론트 / 2026-12-11 / develop Phase 3 Step 1  
가이드: `frontend-integration-react.md` / 이슈 목록: `docs/develop/test/integration-issues.md`

## 1. 전환 방법 (Mock 분기 유지)

| 항목 | 내용 |
|------|------|
| 전환 스위치 | `API_MODE=server` 이면 서버, `mock` 이면 Prism. `.env`는 고치지 않았고 `mock` 그대로 둠 |
| 실행 | 임차인 `npm run dev:server`(3000), 임대인 `npm run dev:landlord:server`(3001). `package.json`에 두 스크립트 추가 |
| 프록시 | `vite.config.ts`는 이미 서버 모드에서 `/api` 전체를 `localhost:8000`으로 보냄(변경 없음). Mock일 때만 `/api`를 떼고 4010·4011로 나눔 |
| 서비스 계층 | 변경 없음. 서버 모드에서도 같은 `recordClient`·`deliveryClient` 경로(`/api/...`)를 씀. `runtime-env.js`만 다름 |
| 서버 기동 | 루트에서 `set -a; . ./.env; set +a` 뒤 `record-service/.venv/bin/python run_server.py`. 이번 시험은 사진 저장소 설정이 비어 조회가 503이 되므로(BE-INT-02) 셸에만 로컬 서명용 값(`PHOTO_BUCKET`, 가짜 키 2개)을 줌. 파일에는 쓰지 않았고 AWS에 파일을 올리거나 읽은 적 없음 |
| 로그인 | 카카오 크리덴셜이 없어 시험 토큰을 주입함. 임차인: 브라우저 `localStorage`에 `CapacitorStorage.bangjeung.session` = `{token, expiresAt, memberId}`(앱이 쓰는 Preferences 웹 저장 위치와 같음). 임대인: `bj_session` 쿠키(`make_token.py --cookie`). 코드에 우회를 넣지 않음(C-12, U-12) |
| Mock 상수 | `MOCK_*`·`SAMPLE_*`·`FAKE_*`·TODO 검색 0건(`stubs/` 제외). `stubs/mockLogin.ts`는 `API_MODE=mock`에서만 쓰여 Mock 복귀용으로 남기고 주석만 고침 |

## 2. 확인한 것 (실서버 + 시험 데이터, 2026-12-11)

브라우저(Playwright)로 화면을 열고 네트워크 요청과 응답 상태를 확인함.

| 흐름 | 계정·기록 | 결과 |
|------|-----------|------|
| 모아 보기 `/archive` | tenant-confirmed R-02 | `GET /api/me/records` 200. 주소·사진 14장·추가 기록 2건 표시. 사진은 파일이 없어 "불러오지 못했어요"(예상) |
| 집주인 상태 `/status` | R-02 | `landlord-status` 200. 열람 5일째 "응답 기다리는 중", 다른 계정 시도 1번 표시 |
| 링크 만들기 `/share` | R-02 | `POST /share-link` 200, 기존 시드 링크 재사용, 메시지 초안에 흠 5건·링크(`localhost:3001/l/...`) |
| 진행판 `/record` | tenant-draft R-01 | `progress?phase=MOVE_IN` 200. 필수 3/4, 사진 8장, 다음은 욕실(시험 데이터 기대값과 일치) |
| 집 정보 저장 `/house` | tenant-empty | 동·호수 비움 400(BE-INT-01), "없음" 입력 시 `POST /api/records` 성공 후 `/guide` 이동. 새로고침 뒤 진행판에 새 기록(0/4) 복원 |
| 퇴거 진행판 `/moveout` | tenant-moving-out R-04 | `progress?phase=MOVE_OUT` 200. 입주일 기준 필수 2/4 |
| 입주·퇴거 비교 `/compare/ENTRANCE` | tenant-moveout R-03 | `comparison` 200, 입주 25.11.6 · 퇴거 26.12.8 표시 |
| 임대인 링크 열기 | L-02, 로그인 전 | `GET /api/links/{값}` 200. 동·호수 가림 문구(`***동 ***호`)만 표시 |
| 임대인 열람 | landlord-a | `?login=ok`로 돌아온 뒤 `POST .../views` 200. 공간별 사진 자리·추가 기록 2건·"확인 남기러 가기" |
| 받아 보았어요 | landlord-a | `POST .../responses` 201. "필수 4곳 중 1곳 응답" 갱신 |
| 다른 의견 | landlord-a | 300자 입력 후 201. 방 공간이 "다른 의견을 남겼어요"로 바뀜 |
| 임차인 쪽 반영 | tenant-confirmed | `landlord-status`가 OBJECTED, 응답 줄(현관 받아 보았어요, 방 다른 의견 + 글) 표시 |
| 다른 계정 열람 | landlord-b | 403 `LINK_BOUND_TO_OTHER_ACCOUNT` → "이 기록은 다른 카카오 계정에 열려 있어요" 화면 |
| 만료·무효 토큰 | 임의 문자열 | 401 → 시작 화면(`/welcome`)으로 이동 |
| 기타 호출 | curl | 임대인 `login-start` 200(카카오 키가 비어 인가 주소의 `client_id`가 빈 값), `login-events` 204, 사진 올리기 요청 형식(멀티파트 칸) 수용, 상세 저장 `label` 없이 200, 공간 상태 저장 200 |

- 설계 yaml 대 실서버 openapi: 경로·메서드 28대 28, 성공 상태 코드 차이 0, 오류 코드 27개 집합 일치(0 차이). 화면은 상태 코드가 아니라 `code`로 가르므로 상태 코드 차이도 영향 없음. 실서버 openapi에 있는 스키마의 칸 이름 차이는 0(실서버에 따로 없는 스키마 9개, 예: `PhotoReadUrl`·`ComparisonPair`는 대조하지 못함. 사진 읽기 주소 응답 등은 코드·화면 동작으로만 확인), `required` 차이 5건은 이슈 BE-INT-04
- 앞선 프론트 결과의 서버 확인 필요 3가지: (a) 됨 (b) 처리함 (c) 시점·공간별로 따로 셈. 근거는 `test/integration-issues.md`

## 3. 못 한 것 (미검증)

| 항목 | 이유 |
|------|------|
| 사진 올리기·확정·추가 기록 등록·퇴거 확정의 실제 흐름 | S3가 없어 올리기가 불가. 올리기 5장 상한(409), 지문값 일치, 확정 요건은 코드 읽기와 화면 단위 시험까지만 |
| 실제 이미지 표시, 원본 크게 보기 | 같은 이유 |
| 카카오 로그인(임차인 앱 딥링크, 임대인 웹 콜백) | 크리덴셜 없음. 임대인은 로그인 뒤 돌아오는 주소(`?login=ok`)를 직접 열어 이어지는 화면만 확인함 |
| 사진 올리기 후 임대인 이의 사진 붙이기(`objection-photos`) | S3 필요 |
| 실기기·Capacitor(카메라, 로컬 알림 4건, 딥링크) | 이번 범위 아님 |
| Mock 복귀 실행 | `API_MODE=mock`으로 Prism 연결을 다시 띄워 보지 않음. 설정 파일은 바뀌지 않았고 빌드·시험은 통과함 |
| 시험 토큰이 아닌 정식 토큰 갱신(`/auth/refresh`) | 서버에 갱신 창구가 없음(`expiresIn` 지나면 다시 로그인). 계약 변경이 아님 |

## 4. 고친 것

이슈 목록의 FE-INT-01 ~ 03 참고. 요약:  
- 앱을 다시 열 때 확정 전 초안 복원(`features/auth/restoreSession.ts`), 401 때 보관 로그인 정리(`entry/tenant.tsx`에 한 번 연결)  
- 동·호수 검사 실패 안내(`HousePage.tsx`, `ApiFailure.fieldErrors` 추가)  
- 상세 저장 주석 정리, `dev:server`·`dev:landlord:server` 스크립트

BE 이슈: BE-INT-01(동·호수 빈 값 거절), 02(저장소 설정 없으면 조회 전체 503), 03(채움·흠 판정 규칙 차이와 시드), 04(yaml과 실제 `required` 차이). 백엔드 코드는 고치지 않음.

## 5. 실행한 점검

| 점검 | 결과 |
|------|------|
| `npx tsc --noEmit` | 오류 0 |
| `npx vitest run` | 138건 통과(이번에 추가한 시험 8건: restoreSession 5, 상세 저장·5장 상한 2, 동·호수 안내 1) |
| `npm run build` | 임차인·임대인 빌드 통과, "임대인 번들에 Capacitor 코드 0건" |
| 시험 데이터 | 시험 중 임대인 열람·응답 줄이 쌓여 `load.py`로 다시 적재. 건수(access_step_line 15, view_summary 4, response_line 3, record 7) 확인 |
| 프로세스 | 내가 띄운 서버(8000)와 개발 서버(3000, 3001)만 종료함. DB·Prism 컨테이너는 그대로 둠 |

중간 보고 발송 2회(서버 전환·모아 보기 확인, 마무리).
