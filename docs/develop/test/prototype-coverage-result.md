# 프로토타입 커버리지 최종 점검 결과 (실서버 연결)

- 점검일: 2026-12-11
- 점검자: QA 엔지니어(조현아/가디언)
- 대상: 임차인 앱(React, 3000)·임대인 웹(3001) ↔ 프로토타입 `docs/plan/design/uiux/prototype-v2-fixed/`(화면 37개 = 임차인 30 + 임대인 7),  
  임대인 구조 원본 `docs/plan/design/uiux/landlord-web/`
- 모드: 검증(verification). 사전 점검(`prototype-precheck.md`, 2026-12-11)의 수정 항목을 실서버에서 다시 확인
- 파일명 안내: 위임 지시의 이름(`prototype-coverage-result.md`)을 따름. 가이드 기본 이름은 `prototype-coverage-{N}.md`
- 환경: 서버 1개(`run_server.py`, 8000, 기록 서비스 + 전달 서비스) + 시드 계정. 카카오·S3 크리덴셜 없음(아래 한계 참조)

## 1. 요약

| 구분 | 값 |
|------|-----|
| 프로토타입 화면 | 37개 (임차인 30, 임대인 7) |
| 화면 구현 존재 | 35/35 (N/A 2개 제외) |
| 화면 판정 | 완전 통과 18 / 부분 차이(PARTIAL) 5 / 일부 항목만 미검증 9 / 전부 미검증 3 / N/A 2 |
| 기능 대조 항목 | 80개 (PASS 59 / PARTIAL 5 / MISSING 0 / 미검증 13 / N/A 3) |
| **커버리지(엄격)** | **76.6%** = PASS 59 ÷ (전체 80 − N/A 3 = 77). 미검증을 분모에 넣음 |
| 커버리지(참고) | 92.2% = PASS 59 ÷ 64. 미검증을 분모에서 뺌(미검증은 통과로 세지 않음) |
| P-03을 N/A로 본다면(참고) | 엄격 77.6% / 참고 93.7% |
| 이슈 | Critical 0건, Major 3건, Minor 8건, 정보 2건 (5장) |
| **판정** | **미통과** (PARTIAL 5건, Major 3건이 남아 있음. 통과 기준 = 화면 커버리지 100% + 레이아웃·네비게이션 차이 0건) |

해석 메모
- 사전 점검의 Critical(P-01 겹쳐 보기 MISSING)은 dev-plan 0-2 마지막 줄(S등급 컷 선언, 2026-12-11)에 따라 N/A로 처리함.  
  해당 항목: `outcamoff` 화면, 겹쳐 보기 스위치·겹침 막대, 진행판 칩. 근거 문서가 있는 N/A임
- P-03(비교 화면의 집주인 응답 줄)은 PARTIAL로 둠. 원인은 `API 설계 누락`(비교 API에 응답 정보 없음).  
  G-10은 0장 근거가 아니므로 N/A로 올리지 않음. 컷 여부는 클로니·PO 결정 사항
- 미검증은 통과도 N/A도 아님. 미검증의 대부분은 S3(사진)·카카오 크리덴셜 부재 때문임(결함 아님)

## 2. 화면 매핑 (37개)

판정 규칙: 기능 항목에 PARTIAL이 하나라도 있으면 PARTIAL, PARTIAL은 없고 미검증만 있으면 "일부 미검증",  
전부 미검증이면 "미검증", 대조할 수 없는 화면은 N/A. 화면 순서는 프로토타입 `STEPS` 순서임.

| # | 화면 ID | 판정 |
|---|---------|------|
| 1 | welcome | 일부 미검증 |
| 2 | house | PASS |
| 3 | guide | 일부 미검증 |
| 4 | home | PARTIAL |
| 5 | home3 | PASS |
| 6 | homenone | PASS |
| 7 | camera | 일부 미검증 |
| 8 | camerakitchen | PASS |
| 9 | spacecheck | PASS |
| 10 | camA | PASS |
| 11 | camAsheet | PASS |
| 12 | checkB | PASS |
| 13 | detail | PASS |
| 14 | review | 일부 미검증 |
| 15 | reviewnone | PASS |
| 16 | sealed | 미검증 |
| 17 | message | PASS |
| 18 | status | PASS |
| 19 | link | PARTIAL |
| 20 | linkphone | PASS |
| 21 | blocked | PASS |
| 22 | view | 일부 미검증 |
| 23 | viewnone | 미검증 |
| 24 | respond | PARTIAL |
| 25 | answered | PASS |
| 26 | status2 | PASS |
| 27 | archive | 일부 미검증 |
| 28 | archivefresh | 미검증 |
| 29 | addrec | 일부 미검증 |
| 30 | settings | PARTIAL |
| 31 | notify | N/A |
| 32 | outhome | 일부 미검증 |
| 33 | outcam | 일부 미검증 |
| 34 | outcambig | PASS |
| 35 | outcamoff | N/A |
| 36 | compare | PARTIAL |
| 37 | comparewear | PASS |

화면별 시각 비교는 프로토타입 캡처와 개발 화면 캡처를 나란히 놓고 눈으로 확인함(`.temp/coverage/cmp-1~15.png`, `SCR-*-dev-final*.png`, `LL-*-dev-final.png`).  
확인한 쌍: welcome, house, home, home3, homenone, camera, camerakitchen, spacecheck, checkB, camAsheet, detail, review, reviewnone, message, status, status2,  
archive, addrec, settings, outhome, outcam, compare, comparewear, link(모바일·데스크톱), linkphone, blocked, view, respond, answered.  
guide, sealed는 캡처가 있으나 비교 쌍을 만들지 않음(guide는 글 확인, sealed는 도달 불가).

## 3. 기능 대조 (FN)

기능 항목은 프로토타입 `app.js`의 화면별 동작(이동·누르기·입력)에서 기계적으로 뽑은 뒤, 실서버에서 하나씩 눌러 확인함.  
판정: PASS(동작 확인) / PARTIAL(일부 차이) / MISSING(없음) / N/A(사유 있음) / 미검증(확인 못 함).

| FN-ID | 화면 | 기능 | 판정 | 근거·사유 |
|-------|------|------|------|-----------|
| W-1 | welcome | 카카오로 시작하기 → 집 정보로 이동 | 미검증 | 카카오 키 없음. 웹에서 누르면 /welcome 유지(TC-01). 코드 이동 경로(nextScreen)는 있음 |
| W-2 | welcome | 동의 3칸(동의 전 비활성, 후 활성) | PASS | TC-02. 칸 수는 의도된 차이 N-01 |
| W-3 | welcome | 개인정보 처리방침 보기 | PASS | FN welcome 방침 링크 |
| H-1 | house | 주소·동호수·입주일 입력 후 다음 | PASS | TC-04(동·호수 비워도 저장 → /guide). 주소 검색은 직접 입력으로 바꾼 의도된 차이 A-05 |
| H-2 | house | 퇴거 예정일 칸 열기 | PASS | s7: 문구 존재·열면 날짜 칸 2개 |
| G-1 | guide | 먼저 볼 곳 안내 화면 열림 | PASS | s7: "먼저 볼 곳 · 찍기 전에 1분" 표시 |
| G-2 | guide | 안내 → 진행판 이동 | 미검증 | 추가 시험(s7)이 시간 초과로 끊겨 이동 확인 못 함 |
| B-1 | home | 진행판 머리·진행 막대(필수 4곳) | PASS | TC-14 |
| B-2 | home | 공간 카드 누르면 촬영 | PASS | 시나리오 TC-06·FN camera |
| B-3 | home | "먼저 볼 곳 6가지 다시 보기" 시트 | PASS | FN home 시트 |
| B-4 | home | 선택 공간 "해당 없음" 단추(3곳 채운 뒤) | PASS | FN home: 단추 3개 |
| B-5 | home | 주방 없음으로 채우면 토스트·1칸 채움 | PASS | TC-06 |
| B-6 | home | 3곳 채우면 "최종확인으로" 단추 | PASS | 화면 비교 home3 |
| B-7 | home | 새로고침 뒤 머리 영역(주소·입주일 칩) | PARTIAL | P-08 잔여: 초안 복원 뒤 "내 집", 입주일 칩 없음 (TC-15 FAIL 표기) |
| C-1 | camera | 촬영(셔터)·장수 표시·5장 상한 | PASS | FN camera 5/5에서 셔터 비활성 |
| C-2 | camera | 전체/가까이 탭 | PASS | FN camera |
| C-3 | camera | 주방 화면 "주방 없음" 칩(현관엔 없음) | PASS | TC-06 |
| C-4 | camera | 닫기 → 진행판, 완료 → 흠 있나요 | PASS | FN camera |
| C-5 | camera | 사진 올리기 성공·썸네일 | 미검증 | S3 없음(TC-07). 올리기 실패 시 화면 유지·"아직 안 올라감"은 PASS(GAP-01) |
| S-1 | spacecheck | 흠 없음/있음 한 번 고르기 | PASS | FN spacecheck |
| S-2 | spacecheck | 먼저 볼 곳 상자 펼침(B안) | PASS | FN spacecheck |
| S-3 | spacecheck | 흠 있음 → 가까이 찍기 → 상세 | PASS | 화면 비교 checkB·detail(촬영 성공은 S3라 미검증) |
| S-4 | spacecheck | 마치기 → 진행판 | PASS | FN spacecheck |
| C-6 | camA·camAsheet | 도움말 버튼과 시트(A안) | PASS | 화면 비교 camAsheet |
| D-1 | detail | 흠 이름표 선택·메모 100자 상한 | PASS | FN detail |
| D-2 | detail | 한 장 더·마치기 | PASS | FN detail 마치기 |
| R-1 | review | 필수 미충족 시 확정 단추 비활성 | PASS | FN review |
| R-2 | review | 선택 공간 확인 체크 | PASS | FN review |
| R-3 | review | 비어 있는 공간 "찍기" | PASS | FN review |
| R-4 | review | 확정하기 시트 → 확정 | 미검증 | 확정이 사진 올림에 의존(S3). TC-17~21 |
| L-1 | sealed | 확정 완료 화면(보내기/나중에) | 미검증 | 확정 못 해 도달 불가. 나중에 보내기 이동은 message 화면에서 확인 |
| M-1 | message | 메시지 초안(주소·동호수·흠 건수·링크) | PASS | TC-29 |
| M-2 | message | 공유하기 → "집주인에게 보내셨나요?" → 보냄 기록 | PASS | TC-30(공유 창은 시험용 대역. OS 공유창은 코드 존재만) |
| M-3 | message | 미리보기("집주인 화면 보기") | PASS | TC-38 열람 수 변화 0 |
| M-4 | message | 링크 문제 입구·열람 계정 풀기·새 링크 | PASS | TC-39·TC-31 |
| T-1 | status | 보냄·열람·응답 3칸 | PASS | TC-37 |
| T-2 | status | 새로 고침·다시 보내기·덧붙이기·내 입주 기록 | PASS | FN status |
| T-3 | status | 응답 도착 문구(받아 보았어요 + 동의 아님) | PASS | TC-37 |
| T-4 | status | "다른 의견"이 있을 때 방 줄 표시 | PASS | TC-37(응답 반영) |
| K-1 | link | 로그인 전 첫 화면 6줄 문구·동·호수 가림·열람 안 셈 | PASS | TC-32 |
| K-2 | link | 카카오 로그인 단추 | 미검증 | 카카오 키 없음(GAP-03: 인가 주소로 나가려다 연결 실패, client_id 비어 있음) |
| K-3 | link | 푸터 "문의하기" | PARTIAL | P-05/P-09 잔여: 푸터 문의하기 없음(방침 링크만) |
| K-4 | linkphone | 전화번호 로그인 안내 | PASS | LL-linkphone 비교 |
| X-1 | blocked | 다른 카카오 계정 막힘 안내와 "다른 카카오 계정으로 로그인" | PASS | TC-34, FN blocked |
| X-2 | blocked | 닫힌 링크·없는 링크 안내(로그인 단추 없음) | PASS | LL-blocked-unavailable, /l/short |
| V-1 | view | 기록 열람(공간별·흠 목록·추가 기록) | PASS | TC-33 |
| V-2 | view | 처음 로그인 계정 묶임, 같은 계정 다시 열기 | PASS | TC-33 |
| V-3 | view | 사진 표시 | 미검증 | S3 없음(사진 칸 "불러오지 못했어요") |
| V-4 | viewnone | 주방 없음 칸 표시 | 미검증 | 주방 없음 확정 기록 시드 없음. 코드에는 "주방 없음" 칩 있음(RecordView) |
| Z-1 | respond | 받아 보았어요(공간 1곳) | PASS | TC-36 |
| Z-2 | respond | 다른 의견 남기기(300자 상한, 빈 글 비활성) | PASS | TC-36 |
| Z-3 | respond | 남은 곳 모두 받아 보았어요(이미 남긴 다른 의견 보존) | PARTIAL | TC-36 FAIL: ALL로 전송, 방 줄이 "받아 보았어요"로 바뀜(다른 의견 사라짐) |
| A-1 | answered | 응답 완료 화면·바꾸기 시트·지울 수 없음 안내 | PASS | TC-36/L-05, O-06 |
| A-2 | answered | 기록 다시 보기 | PASS | FN done |
| T-5 | status2 | 응답 도착 상태 카드 | PASS | TC-37 |
| AR-1 | archive | 공간별 묶음·추가 기록·사진 수 | PASS | TC-24 |
| AR-2 | archive | 사진 크게 보기 | 미검증 | S3 없음 |
| AR-3 | archivefresh | "방금 남김" 표식(추가 기록 직후) | 미검증 | 코드 있음(ArchivePage "방금 남김"). 추가 기록 올림이 S3라 화면 확인 못 함 |
| AD-1 | addrec | 어느 곳 고르기·마지막 날 안내·열림/닫힘 경계 | PASS | TC-22/23 |
| AD-2 | addrec | 추가 기록 사진 남기기 | 미검증 | S3 없음 |
| ST-1 | settings | 퇴거 예정일 바꾸기 | PASS | TC-48/25 |
| ST-2 | settings | 방침 시트·문의하기 토스트·퇴거 기록 시작하기 | PASS | O-10, FN settings |
| ST-3 | settings | 로그아웃(확인 시트, 보관 토큰 삭제) | PASS | A-03 |
| ST-4 | settings | 탈퇴 1차 확인 | PASS | O-11(실제 삭제는 시험 안 함) |
| ST-5 | settings | 입주 정보 행 모양(고칠 수 없음 표시) | PARTIAL | P-07 잔여: 입주한 집·입주일 행에 화살표가 있음 |
| ST-6 | settings | 알림 스위치 | PASS | 웹에서는 "휴대폰 앱에서만 켤 수 있어요" 안내. OS 알림 실제 동작은 코드 존재만 확인 |
| N-1 | notify | 퇴거 알림 화면(한 달 전·2주 전·당일) | N/A | 웹 불가·OS 알림. 코드 존재만 확인(lib/notifications.ts) |
| O-1 | outhome | 퇴거 진행판 머리·진행·공간 줄 | PASS | TC-26, P-02 수정 재확인 |
| O-2 | outhome | 입주 때 흠 있는 곳 먼저·부제 "입주 때 흠" | 미검증 | 시드 한계(R-04 흠 공간에 CLOSE 사진 없음, BE-INT-03) |
| O-3 | outhome | 필수 미충족 시 확정 단추 숨김 | PASS | TC-27 |
| OC-1 | outcam | 퇴거 촬영(입주 사진 썸네일·같은 자리 안내) | PASS | P-13 수정 재확인 |
| OC-2 | outcam | 퇴거 사진 올리기 | 미검증 | S3 없음 |
| OC-3 | outcambig | 입주 사진 크게 보기 시트 | PASS | O-14 |
| OC-4 | outcamoff | 겹쳐 보기 켜기/끄기 | N/A | dev-plan 0-2 마지막 줄(S등급 컷 선언 2026-12-11) |
| CP-1 | compare | 공간 탭 이동·다음 공간 | PASS | TC-28 |
| CP-2 | compare | 입주 때 메모·흠 이름표 | PASS | TC-28 |
| CP-3 | compare | 입주 기록 없음 칸(N-09)·판정 문구 없음 | PASS | TC-28 |
| CP-4 | compare | 입주 때 집주인 응답 줄(P-03) | PARTIAL | API 설계 누락(비교 API에 응답 정보 없음). 이 항목을 N/A로 보면 compare는 PASS |
| CP-5 | compare | PDF 내보내기·공유 아이콘 | N/A | dev-plan 0-2: PDF 제외 결정 |
| CP-6 | comparewear | 통상 손모 안내 창 | PASS | O-16 |

### 3-1. 의도된 차이 (이슈 아님)
- 주소 검색 → 직접 입력(A-05), 흠 이름표 6개 + 기타(A-01), 동의 3칸(N-01)
- 비교 화면 PDF·공유 아이콘 없음(0-2 PDF 제외), 탈퇴는 1차 확인창까지만, 알림 스위치는 웹에서 안내 문구로 대체
- 집 정보 화면 상단 제목 줄(앱 바)은 개발 화면에만 있음. 흐름에 영향 없음

### 3-2. 공통 요소
| 요소 | 판정 | 비고 |
|------|------|------|
| 하단 탭(홈·기록·내 정보) 이동 | PASS | 확정한 임차인의 "홈"은 상태 화면(`/status`)으로 감. 두 번째 기록 입구가 되지 않음 |
| 시트·토스트·확인 창 | PASS | 방침 시트, 먼저 볼 곳 시트, 입주 사진 크게 보기, 응답 바꾸기 시트 확인 |
| 로그아웃·탈퇴 확인 단계 | PASS | 로그아웃은 확인 시트 뒤 보관 토큰 삭제까지 확인 |
| 푸터 "문의하기"(임대인 첫 화면) | PARTIAL | 개발 화면엔 방침 링크만 있음(P-05/P-09 잔여) |

## 4. 화면 간 연결성 (이동 쌍)

프로토타입에 `flow-script.html`이 없어 `app.js`의 `go` 목적지 쌍을 기준으로 확인함. 카카오·S3 때문에 이동이 막힌 쌍은 FAIL이 아니라 미검증임.

| 출발 → 도착 | 판정 | 근거 |
|-------------|------|------|
| welcome → house | 미검증 | 카카오 로그인 성공 필요 |
| house → guide → home | PASS | TC-04(→ /guide), guide 화면 열림. guide → home 단추 이동은 시험이 시간 초과로 끊겨 확인하지 못함(FN G-2) |
| home → camera → spacecheck/detail → home | PASS | FN camera·spacecheck·detail |
| home → review | PASS | FN review(앱 안 이동) |
| review → sealed → message | 미검증 | 확정이 사진 올림(S3)에 의존 |
| message → status / archive / settings | PASS | TC-29·30, FN status |
| status → archive / addrec / message / preview | PASS | FN status |
| archive → compare, settings → outhome → outcam → compare | PASS | TC-26·28 |
| link → blocked / view / respond / answered | PASS | TC-32~36, L-05, FN done |
| 앱 시작(`/`, 로그인 있음) → 다음 화면 | **FAIL** | 5장 BR-01 참조. 개발용 화면 목록이 나옴 |

## 5. 이슈 목록

| # | 화면·항목 | 심각도 | 내용 | 담당·원인 |
|---|-----------|--------|------|-----------|
| BR-01 | 앱 시작 주소 `/` (TC-05 재진입, GAP-06) | **Major** | 로그인 상태로 `/`를 열면 "임차인 앱 · 개발용 화면 16개 링크" 목록이 나옴(로그인 전도 동일). 다음 화면 이동(`nextScreen`)은 카카오 로그인 직후에만 쓰이고, 보관된 토큰으로 앱을 다시 열 때는 이동 코드가 없음. 앱이 `/`로 시작하는지 APK 설정은 확인하지 못함(`frontend`에 Capacitor 설정 파일 없음) | FE. `pages/tenant/Index.tsx`, `main` 진입 흐름 |
| BR-02 | respond "남은 N곳 모두 받아 보았어요" (TC-36) | **Major** | 먼저 "다른 의견"을 남긴 방이 있어도 요청이 `scope=ALL`로 나가, 방 줄이 "받아 보았어요"로 바뀌고 임차인 화면에서도 다른 의견이 보이지 않음. 단추 문구는 "남은 2곳"인데 실제는 전체 | FE+BE, 설계 확인 필요(dev-plan A-10 `[확인 필요]`). 이력에 의견 줄이 남는지는 확인하지 못함 |
| BR-03 | compare P-03 | **Major**(설계 누락) | 비교 화면에 "입주 때 집주인 응답" 줄 없음 | 설계(API에 응답 정보 없음). 컷 여부 결정 필요 |
| BR-04 | preview(집주인 화면 보기), GAP-01 | Minor | 기록 조회가 실패하면(서버 끊김·500) "불러오는 중이에요"가 30초 뒤에도 그대로. 오류 안내·다시 시도 없음. 원인 추정: 기록 목록 조회가 막히면 미리보기 조회가 꺼진 채 대기 상태로 남음 | FE. `PreviewPage.tsx`(`isPending` 처리) |
| BR-05 | home 새로고침 뒤(P-08 잔여) | Minor | 초안 복원 뒤 진행판 제목이 "내 집", 입주일 칩 없음. 주소·입주일은 기록 목록 조회에 있음. 같은 이유로 새로고침 뒤 `/record/review`·촬영 화면을 직접 열면 0곳으로 보임(초안 저장소가 메모리뿐) | FE. `resumeDraftFromServer` |
| BR-06 | link 푸터(P-05/P-09 잔여) | Minor | "문의하기" 푸터 없음 | FE |
| BR-07 | settings(P-07 잔여) | Minor | "입주한 집·입주일" 행에 화살표가 있어 눌릴 것처럼 보임("고칠 수 없음") | FE |
| BR-08 | status, GAP-04 | Minor | 375px에서 가로로 13px, 320px에서 68px 넘침(공간 줄 오른쪽 사진 칸). 390px에서는 정상 | FE. `.bj-thumb` 줄 |
| BR-09 | 누르는 칸 44px(TC-47) | Minor | 시작 화면 동의 칸 입력 24×24(라벨 포함 영역은 별도 확인 필요), 추가 기록 칩 "방" 43×44, 미리보기 "닫기" 폭 38 | FE |
| BR-10 | 콘솔, 모든 화면 | Minor | `/favicon.ico` 404 | FE(`public/`) |
| BR-11 | 비어 있는 상태 문구 | Minor | 확정한 계정이 `/record/sealed`·`/record`를 직접 열면 "아직 시작한 입주 기록이 없어요"(오해 소지). 기록 없는 계정의 `/share`는 제목만 있고 본문 비어 있음 | FE |
| BR-12 | camera, archivefresh 등 | 정보 | S3 없음으로 사진 올리기·확정·이미지 표시·"방금 남김" 표식은 확인 못 함. 결함 아님 | 환경 |
| BR-13 | outhome O-2 | 정보 | 퇴거 진행판의 흠 부제·정렬은 시드 한계로 재현 못 함(R-04 흠 공간에 CLOSE 사진 없음, BE-INT-03). 결함 아님 | 시드 |

사전 점검 항목 재확인
| 사전 점검 | 이번 결과 |
|-----------|-----------|
| P-01 겹쳐 보기 | N/A(컷 선언 근거 있음) |
| P-02 퇴거 진행판 머리·줄 | 머리·줄 PASS. 흠 부제·정렬은 시드 한계로 미검증 |
| P-03 비교 응답 줄 | PARTIAL 유지(BR-03) |
| P-04 임대인 첫 화면 줄·아이콘 | PASS (서버 6줄 문구 확인) |
| P-05/P-09 | 보조 글 PASS, 푸터 문의하기 PARTIAL(BR-06) |
| P-06 "방금 남김" | 코드 있음(`ArchivePage.tsx`), 화면 확인은 S3 때문에 미검증 |
| P-07 | PARTIAL(BR-07) |
| P-08 | PARTIAL(BR-05) |
| P-13 퇴거 촬영 앞 중간 화면 | PASS(진행판에서 바로 카메라, 입주 사진 썸네일·크게 보기) |

## 6. Known Gaps (한계)

- 카카오 로그인 성공 경로, 사진 올리기·확정·이미지 표시, OS 공유 창·로컬 알림은 이 환경에서 확인하지 못함. OS 공유·알림은 코드 존재만 확인함
- 사진 읽기 주소가 가짜 버킷(`local-test-bucket`)이라 브라우저 사진 칸은 모두 "불러오지 못했어요"로 보임. 시험 도구로 이 주소는 막아 둠
- `/api/health`의 DOWN 표시는 가짜 버킷 값 때문이며 환경 문제임(결함 아님)
- 새로고침·직접 주소 열기는 초안 저장소가 메모리라 빈 상태로 보임(BR-05). 앱 안 이동 방식으로 시험함
- 시험 도구는 설치된 Chrome + 가짜 카메라. 실제 기기 카메라·OS 권한·진동·알림은 해당 없음
- 개발 화면 점검은 390×844 기준, 일부 375·320

## 7. 반복 이력

| 회차 | 일자 | 커버리지(엄격) | 비고 |
|------|------|----------------|------|
| 1(사전 점검) | 2026-12-11 | 사전 점검 문서 참조 | Critical 1, Major 3 |
| 2(본 점검, 실서버) | 2026-12-11 | 76.6% (참고 92.2%) | Critical 0, Major 3, Minor 8. 판정 미통과 |

재시험 필요 표시(클로니 판단으로 수정 뒤 다시 확인할 항목): BR-01, BR-02, BR-03(설계 결정 후), BR-04, BR-05, BR-06, BR-07, BR-08, BR-09, BR-10, BR-11.
실행: `e2e/run-all.sh "{시험 이름 일부}"`

## 8. 점검 방법과 한계
- 서버 3개(백엔드 8000, 임차인 3000, 임대인 3001)를 직접 띄움. 시드 계정 토큰은 `test-data/make_token.py`로 만들어 브라우저 저장소(임차인)·쿠키(임대인)에 넣음
- 시험 코드: `e2e/tests/*.spec.ts`(Playwright). 화면 캡처 보조 `capture-*.spec.ts`는 `CAPTURE=1`일 때만 돎
- 시험 뒤 시드 복원(`python3 test-data/load.py`)을 실행했고 계정 9명 적재를 확인함. 시험 중 가짜 서명 값으로 AWS 쪽 주소로 요청이 나갈 수 있었음(실제 데이터는 오가지 않음)
- 절차 위반 1건: 시험 도중 `pkill -f "playwright test s4-gap"`을 한 번 사용함(내 시험 프로세스만 대상, 서버·DB·모형 서버에는 영향 없음)


## 9. 재시험 결과 (2026-12-11, 결함 수정 뒤)

수정 내용과 선택 근거: `docs/develop/dev-result-fix-br.md`. 회귀는 `browser-test-result.md` 8장 참조(27개 중 25 통과).

| 이슈 | 결과 |
|------|------|
| BR-01 | 수정됨. 임차인 앱 `/`가 시작 문 역할(로그인 없음 `/welcome`, 확정 전 `/record`, 확정 `/archive`, 기록 없음 `/house`). 개발용 목록은 개발 모드 `/dev/screens`에만 있음. 4장 "앱 시작 → 다음 화면"은 PASS |
| BR-02 (Z-3) | 수정됨. 남은 공간만 ITEM으로 전송해 먼저 남긴 다른 의견이 보존됨(e2e TC-36 PASS) |
| BR-03 (P-03) | 수정하지 않음. 설계 누락 G-10, 컷 여부 결정 대기 |
| BR-04 | 수정됨. 미리보기가 오류 안내를 보임 |
| BR-05 (B-7) | 수정됨. 새로고침 뒤 주소·입주일 칩 복원. 단 `/record/review`·촬영 화면 직접 열기 시 0곳으로 보이는 것은 초안 저장소가 메모리라는 한계가 남음(이번에 고치지 않음) |
| BR-06 (K-3) | 수정됨(코드·단위 시험). 푸터 "문의하기" 추가. 문의 창구가 정해지지 않아(A-04) 누르면 "문의 창구를 준비하고 있어요" 안내만 보임. 브라우저 자동 시험은 따로 만들지 않음 |
| BR-07 (ST-5) | 수정됨. 입주한 집·입주일 줄에 화살표 없음(단위 시험) |
| BR-08 | 수정됨. 375px·320px 넘침 0 |
| BR-09 | 수정됨. 44px 미달 0 |
| BR-10 | 수정됨. `/favicon.ico` 404 사라짐 |
| BR-11 | 수정함(코드만). 확정 계정의 `/record` 안내와 기록 없는 계정의 `/share` 안내를 추가함. 전용 단위·브라우저 시험은 만들지 않았고, GAP-02(기록 없는 계정 빈 화면) 시험이 오류 없이 PASS한 것만 확인함. 새 문구를 눈으로 확인하지는 못함 |

커버리지 수치는 다시 계산하지 않음. 미검증(카카오·S3 의존)은 그대로이고, 이 재시험으로 "통과" 판정을 내리지 않음.
