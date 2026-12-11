# API 테스트 결과

> 작성: 가디언(QA) / 2026-12-11 / develop Phase 3 Step 3  
> 소스 코드는 고치지 않았음(리포트 전용). 결함은 아래 "결함 목록"에 기록함  
> 스크립트·원본 출력: `test/api/`(스크립트), `test/api/out/*.log·*.json`(실행 출력, 토큰·링크 값·서명은 가림)  
> 간헐 결함(D-03·D-12)의 근거는 최종 21건 FAIL에 들지 않고 `out/probe-reissue.log`·`out/probe-addition.log`에 있음.  
> D-01·D-02·D-03의 서버 로그 원문 발췌는 `out/server-log-excerpts.txt`

## 테스트 환경

- 테스트 일시: 2026-12-11 14:00 ~ 14:40(한국 시간)
- 백킹서비스: docker compose(PostgreSQL `bangjeung-postgres`, Prism 2개는 건드리지 않음)
- 백엔드: `run_server.py`(서버 1개 조립, 포트 8000). 내가 띄운 PID만 종료함
- 시험 데이터: 매 시험 시작·끝에 `python3 test-data/load.py` 적재. 끝에 적재해 시드 상태로 복원함(`--counts` 확인)
- 실행 모드 3가지(서버 재기동은 셸 환경값으로만 바꿈, 파일에 쓰지 않음)
  - `nos3`: `.env` 그대로(PHOTO_BUCKET 비어 있음). 사진이 있는 조회는 503(BE-INT-02 현상 유지)
  - `sign`: PHOTO_BUCKET·AWS 키에 로컬 임의 값을 셸에만 줌. 읽기 주소 서명만 가능, 저장소 파일은 없음
  - `FIXED_NOW`: 8일째 0시 경계용으로 시계를 고정해 두 번 기동
- 사용 계정: `docs/develop/test-data.md`의 별칭(토큰은 시험 도구가 프로세스 안에서만 만듦)
- 한계: 카카오·S3·Slack 크리덴셜 없음. 이 한계로 못 한 것은 "미검증"으로 분류했고 통과로 세지 않음
- 참고: `sign` 모드에서 사진 올리기 요청 몇 건(작은 가짜 JPEG)이 가짜 키로 AWS 저장소 주소에 실제로 전송됐을 수 있음(전부 503으로 실패함)

## API 목록

공개 API 28개(openapi 기준, 내부 계약 2개는 바깥에서 404로 닫힘을 확인함). 상태코드는 정상 경로의 실제 응답임.

### record-service

| ID | 엔드포인트 | 메서드 | 설명 | 결과 | 상태코드 | 비고 |
|----|-----------|--------|------|------|----------|------|
| API-001 | /api/auth/kakao/app-login | POST | 임차인 앱 카카오 로그인 | 부분 | 400/503 | 성공 경로 미검증(크리덴셜 없음). 동의·14세·redirectUri·검증 거절 PASS, 카카오 불가는 503 IDP_UNAVAILABLE |
| API-002 | /api/auth/kakao/web-callback | GET | 임대인 웹 로그인 복귀 | 부분 | 302/400 | 실패·취소·nonce 불일치 302 `login=fail`, 열린 이동 없음 PASS. 성공(쿠키 심기) 미검증. 결함 D-01·D-07 |
| API-003 | /api/records | POST | 집 정보 저장 | PASS | 201 | 경계·검증 PASS. 입주일/퇴거일 논리 검사 없음(D-05) |
| API-004 | /api/records/{id}/move-out-date | PATCH | 퇴거 예정일 변경 | PASS | 200 | 알림 날짜 3개. D-05 |
| API-005 | /api/records/{id}/spaces/{space}/status | PUT | 공간 상태 | PASS | 200 | 해당 없음 422, 확정 뒤 409 PASS. D-09 |
| API-006 | /api/records/{id}/photos | POST | 사진 올리기 | 부분 | 415/422/409/503 | 거절 경로 PASS, 성공 경로 미검증(S3) |
| API-007 | /api/photos/{no}/detail | PUT | 상세 기록 | PASS | 200 | 100자 경계 PASS |
| API-008 | /api/photos/{no} | DELETE | 사진 지우기 | PASS | 204 | 확정 뒤 409 PASS. D-06(원본 주소는 계속 발급) |
| API-009 | /api/records/{id}/progress | GET | 진행판 | PASS | 200 | sign 모드. nos3는 503(알려진 이슈) |
| API-010 | /api/records/{id}/final-check | GET | 최종확인 | PASS | 200 | canConfirm=false·BATHROOM 확인 |
| API-011 | /api/records/{id}/confirm | POST | 입주·퇴거 확정 | 부분 | 400/403/404/200 | 성공·미충족 422는 S3 전에 503이라 미검증 |
| API-012 | /api/records/{id}/additions | POST | 추가 기록 | PASS | 201 | 저장소 없이 성공 경로 도달. 멱등·경쟁 PASS |
| API-013 | /api/me/records | GET | 모아 보기 | PASS | 200 | sign 모드 건수 일치. nos3는 503 |
| API-014 | /api/photos/{no}/original-url | GET | 원본 읽기 주소 | PASS | 200 | 600초, 남의 사진 403 |
| API-015 | /api/records/{id}/comparison | GET | 나란히 비교 | PASS | 200 | 입주 짝 없는 발코니 포함 |
| API-016 | /api/health | GET | 상태 확인 | 부분 | 503 | DB UP·저장소 DOWN 보고만 확인. 전부 UP 200은 미검증 |

### delivery-service

| ID | 엔드포인트 | 메서드 | 설명 | 결과 | 상태코드 | 비고 |
|----|-----------|--------|------|------|----------|------|
| API-017 | /api/records/{id}/share-link | POST | 공유 링크·메시지 | PASS | 200 | 같은 링크 재사용, 40자 무작위 |
| API-018 | /api/records/{id}/deliveries | POST | 보냈다고 남기기 | PASS | 201/200 | 같은 키 replayed, 동시 10건 1줄 |
| API-019 | /api/records/{id}/share-link/reissue | POST | 새 링크 | PASS(결함 있음) | 201 | 이전 링크 100% 404. 동시 호출 시 간헐 500(D-03) |
| API-020 | /api/records/{id}/share-link/bound-account | DELETE | 열람 계정 풀기 | PASS | 200 | 응답 뒤 409 |
| API-021 | /api/records/{id}/landlord-status | GET | 임대인 상태 6단계 | PASS | 200 | 6단계·경계 확인 |
| API-022 | /api/records/{id}/landlord-preview | GET | 집주인 화면으로 보기 | PASS | 200 | 열람 수 불변 |
| API-023 | /api/links/{token} | GET | 로그인 전 링크 열기 | PASS | 200 | 동·호수·사진 노출 0건 |
| API-024 | /api/links/{token}/login-start | POST | 로그인 시작 | PASS | 200 | nonce 쿠키 속성 확인 |
| API-025 | /api/links/{token}/login-events | POST | 로그인 사건 | PASS | 204 | |
| API-026 | /api/links/{token}/views | POST | 열람·계정 묶기 | PASS | 200 | 5계정 동시 첫 열람 10회 모두 1개만 묶임 |
| API-027 | /api/links/{token}/objection-photos | POST | 이의 사진 | 부분 | 401/403/415 | 성공 경로 미검증(S3) |
| API-028 | /api/links/{token}/responses | POST | 확인·이의 | PASS(결함 있음) | 201/200 | 대상 존재·소속 검증 없음(D-04) |

## 요약

집계 기준: 메인 실행 세트(`record-sign`·`delivery-sign`·`concurrency`·`security`·`boundary-before/after`)의 검사 항목 수.  
"관찰"은 계약에 정의가 없어 판정하지 않은 항목이며 건수에 넣지 않음.

| 구분 | 건수 |
|------|------|
| PASS | 343 |
| FAIL | 21(같은 원인을 묶으면 결함 14건. 정보 3건은 별도) |
| 미검증 | 18 |
| 관찰 | 15 |

- 보조 실행 `nos3`(PHOTO_BUCKET 비움): record 166 PASS·8 FAIL·16 미검증, delivery 140 PASS·11 FAIL. delivery의 추가 FAIL은 전부  
  "사진 읽기 주소를 못 만들어 503(DEPENDENCY_UNAVAILABLE)"이며 알려진 이슈(BE-INT-02) 범위. 별도 결함으로 세지 않음(D-14만 참고)
- 오류 코드 27개 중 25개를 실제 응답으로 확인함. 못 만난 것: `SPACE_PHOTO_LIMIT_EXCEEDED`(S3 전에 503), `KAKAO_AUTH_FAILED`(카카오 불가가 503으로 먼저 나옴).  
  `INTERNAL_ERROR`는 결함(D-02·D-03)으로만 도달함
- Critical 결함: 0건. Major 결함: 1건(D-01). 나머지 Medium 5건, Low 8건, 정보 3건
- 통과율: 343 / (343 + 21) = 94.2%. 가이드 품질 기준 "PASS율 100%"는 미달이며, 소스 수정 금지 조건이라 재실행하지 않음  
  (실패 원인 분석과 담당 지정까지만 수행)

### TC별 결과 한눈에 보기

| 결과 | TC |
|------|----|
| 전부 PASS | 06, 09, 10, 13, 14, 16, 20, 23, 24, 25, 28, 30, 34, 35, 37, 41(동시 30건 200만), 42 |
| PASS + 결함 있음 | 02(D-10), 03(D-07), 04(D-05), 22(D-12), 31(D-03), 33(D-14), 36(D-04), 38·39(문서 어긋남 D-15), 43(D-02·D-09·D-08), 45(D-01·D-11), 48(D-05·D-06), 32(D-16 정보) |
| 일부 미검증 | 07(성공 경로), 08(D-13), 11, 12(올리기 경로), 17, 18, 19(D-13), 21, 26, 27(S3 의존, D-13), 01(카카오), 29(흠 10건 초과 데이터 없음), 40(전부 UP·알림), 49(이의 사진 올리기 성공) |
| 이번 단계 밖 | 05(로그인 흐름은 포트 시험), 15(재로그인=토큰 재발급, 진행판 조회로 갈음), 25b(실기기), 44(서비스 칸막이 DB 권한: 별도), 46(한 바퀴: S3 의존), 47(화면), 41 성능 실측(배포 뒤) |

## 결함 목록

심각도 기준: Critical(데이터 유출·권한 우회·기록 훼손), Major(보안 규칙 위반·핵심 기능 오동작), Medium(오류·검증 누락), Low(일관성·방어 보강), 정보.

| ID | 심각도 | TC | 내용 | 재현 | 담당 |
|----|--------|----|------|------|------|
| D-01 | Major | 45 | 접근 로그에 링크 값과 카카오 인가 코드가 그대로 남음. `/api/links/{값}` 경로는 가려지나 `GET /api/auth/kakao/web-callback?state={링크}.{1회용값}&code=...`의 쿼리 문자열은 uvicorn 접근 로그에 원문 기록됨(링크 값은 열람 권한 열쇠) | `run_security.py`(SERVER_LOG 지정). 발췌 `out/server-log-excerpts.txt`: `GET /api/auth/kakao/web-callback?state=<LINK>.abcdefghijklmnop&code=KAKAOAUTHCODE123 ... 302`(링크 값은 원문 로그에 그대로, 발췌에서만 가림) | 데브-백(로그 필터) / 데브옵스(접근 로그 설정) |
| D-02 | Medium | 43 | 서명이 맞는 토큰이라도 `sub`가 UUID가 아니거나(`abc`, `x' OR '1'='1`), `exp`가 문자열이면 401이 아니라 500 INTERNAL_ERROR. SQL 주입은 아님(바인딩 오류: invalid input syntax for type uuid / int()) | `run_security.py` 토큰 변형 3건, 로그 발췌에 `invalid input syntax for type uuid`·`invalid literal for int()`. 서명 키가 있어야 만들 수 있어 외부 악용 가능성은 낮음 | 데브-백(`request_guard` 클레임 검증) |
| D-03 | Medium | 31 | 새 링크 만들기를 동시에 호출하면 간헐적으로 500. `uq_share_link_active` 유일 제약 위반이 처리되지 않고 새어 나감. DB 쪽 규칙은 지켜져 활성 링크는 항상 1개 | `test/api/probe_reissue_race.py 15 6`(저장된 로그 `out/probe-reissue.log`: 90건 중 500 3건, 활성 링크는 항상 1개). 서버 로그 `UniqueViolation ... uq_share_link_active` | 데브-백(충돌 시 재조회·기존 결과 반환) |
| D-04 | Medium | 36 | 임대인 응답의 대상(`photoNo`·`additionId`·`spaceCode`)이 존재·소속 검증 없이 201로 저장됨. 없는 사진, 다른 기록(R-03)의 사진, 다른 기록(R-06)의 추가 기록 번호가 그대로 들어감 | `run_delivery.py` "응답 거절" 3건 FAIL. 임차인 화면에 엉뚱한 대상이 나올 수 있음(읽기 주소는 만들어지지 않아 유출은 확인 못 함) | 데브-백 |
| D-05 | Medium | 04·48 | 퇴거 예정일이 입주일보다 빠른 값(2020-01-01)을 집 정보 저장(201)·퇴거 예정일 변경(200)이 받음. 입주일 1900-01-01도 201(Low) | `run_record.py` TC-04·TC-48 FAIL. 알림 날짜가 과거로 계산됨 | 데브-백 / 기획 확인(계약에 규칙 없음) |
| D-06 | Medium | 48 | 지운 사진(`deleted=true`)의 원본 읽기 주소가 200으로 계속 발급됨(주인 본인 요청만 확인) | `GET /photos/{401008}/original-url` → 200(sign 모드) | 데브-백(지운 줄 제외) |
| D-07 | Low | 03 | 1회용 값(nonce) 쿠키를 심을 때 `Path=/api/auth`, 콜백이 지울 때 `Path=/api`라 브라우저가 지우지 못함(600초 동안 남음) | login-start 쿠키 vs web-callback Set-Cookie 비교 | 데브-백 |
| D-08 | Low | 공통 | 없는 경로 404·허용 안 된 메서드 405가 `{"detail":...}`로 공통 오류 모양(code·traceId)이 아님 | `GET /api/nope`, `DELETE /api/me/records` | 데브-백 |
| D-09 | Low | 43 | 없는 기록에 공간 상태 바꾸기·사진 올리기가 404가 아니라 403 FORBIDDEN_NOT_OWNER(사진 올리기는 계약에 404 있음). 전달확인 쪽은 recordId가 UUID가 아니면 400이 아니라 403, 없는 기록도 403 | `run_record.py`, `run_delivery.py` | 데브-백 |
| D-10 | Low | 02 | 동의 값에 문자열 `"yes"`를 보내면 불리언으로 변환되어 통과(동의 검증이 느슨함) | app-login `consent.privacyAgreed="yes"` → 카카오 호출 단계까지 진행(503) | 데브-백(strict 모드) |
| D-11 | Low | 45 | 개인 정보가 든 응답에 `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` 없음(https 앞단에서 붙이면 해소) | 응답 헤더 확인 | 데브옵스 |
| D-12 | Low | 22 | 같은 키로 추가 기록을 동시에 보내면 일부 요청이 replay 대신 `422 CONFIRM_REQUIREMENTS_UNMET`를 받음(다른 키로 같은 사진을 묶으면 `409 RECORD_LOCKED`·422). 1건만 쌓이는 규칙은 지켜짐. 사용자에게 뜻이 맞지 않는 코드 | `test/api/probe_addition_race.py 8 8`(`out/probe-addition.log`: 8회 중 3회에서 422 CONFIRM_REQUIREMENTS_UNMET 1~3건, 추가 기록은 매번 1건만 쌓임) | 데브-백 |
| D-13 | Low | 08·19·27 | 사진 한도(6번째)·확정 필수 공간 검사가 저장소 호출 뒤에 있어, 저장소 장애 때 409/422 대신 503이 먼저 나옴. 한도를 넘는 요청이 저장소에 파일을 먼저 씀 | 저장소 없는 환경의 6번째 올리기·R-01 확정 → 503 | 데브-백(DB로 판단 가능한 검사를 앞에) |
| D-14 | Low | 33 | 읽기 주소 서명이 실패해 열람이 503이어도 계정 묶기·열람 줄은 이미 저장됨(재시도는 같은 계정이라 무해, 열람 수는 늘어 있음) | nos3 모드 L-06 열람: 503 + `bound=landlord-a`, 열람 1 | 데브-백 |
| D-15 | 정보 | 39·문서 | (1) 시나리오 TC-39 "풀린 계정 거절"과 달리 풀린 계정이 다시 열면 200으로 다시 묶임(설계는 "묶음 비우고 같은 링크 재사용"). 문구 정리 필요. (2) `test-data.md`는 `rec.photo` 60줄이라 적었으나 실제 적재는 62줄(BE-INT-03으로 가까이 사진 2장 추가분) | `run_delivery.py`, `load.py --counts` | 아키/데브-백(문서) |
| D-16 | 정보 | 32 | 로그인 전 `login-events`가 호출 제한 없이 단계 줄을 쌓음(30회 → +30줄). 지표 오염 가능. Rate Limiting은 개발 범위 항목이라 확인용 | `run_delivery.py` 관찰 | 데브-백(Rate Limiting) |
| D-17 | 정보 | 43 | 계약 밖 관찰: 같은 계정이 확정 전 기록을 여러 개 만들 수 있음, 입주 확정 전 기록에 `MOVE_OUT` 공간 상태 지정 가능, 헤더 토큰과 쿠키 토큰이 다르면 헤더 우선, 쿠키 인증 요청이 Origin 검사 없이 처리됨(SameSite에만 의존) | 관찰 항목 | 기획·아키 판단 |

못 한 것(결함 아님): 위 "일부 미검증" 표 참고. 특히 사진 올리기·확정·이의 사진 성공 경로, 6번째 사진 409, 동시 올리기·확정 경쟁(TC-08·21)은  
S3 연동 후 다시 시험해야 함.

## 테스트 상세

원본 요청·응답은 `test/api/out/*.log`에 항목별로 남아 있음(토큰은 `<TOKEN:별칭>`, 링크는 `<LINK:이름>`으로 가림).  
아래는 핵심 근거만 발췌함.

### 인증·공통(TC-43)

- 위조 토큰 7종(만료·서명 변조·`alg=none`·다른 키·`exp` 없음·쓰레기·`alg=HS512`) 모두 401 UNAUTHENTICATED.  
  변조 토큰으로 `sub`를 다른 회원으로 바꿔도 거절됨(서명 검사)
- 토큰 없음 401은 보호 대상 대표 5개와 사진·상세·확정·비교·링크 관련 다수 호출에서 확인함(28개 전수는 아님). 쿼리 문자열 토큰·Basic 인증은 401
- 남의 기록 403 FORBIDDEN_NOT_OWNER: 공간 상태·사진·상세 기록·지우기·진행판·최종확인·확정·추가 기록·퇴거일·원본 주소·비교·링크 만들기·보냄·새 링크·계정 풀기·임대인 상태·미리보기 전부 확인
- 내부 계약 경로 `/api/internal/record-read/...` 2개: 바깥에서 404(미등록). 확인함
- 검사 순서: 401(토큰), 400(형식), 404(없는 기록), 403(남의 기록), 409(잠금) 단계를 각각 확인함. 입력 오류와 남의 기록이 겹칠 때의
  우선순위는 시험하지 않음(옳은 본문으로만 403을 확인). 422 단계는 일부 S3 의존으로 미확인. 없는 기록이 403으로 나오는 예외는 D-09

### 입력 경계(TC-04·06·13·22)

- 주소 200자·동호수 50자 허용, 201자·51자 400. 빈 동·호수 201(BE-INT-01 수정분)
- 글 100자 허용·101자 400(상세 기록·추가 기록·늦게 올림 사유), 이름표 잘못된 값 400
- 공간 해당 없음: 주방·붙박이장 200, 현관·방·욕실 422 SPACE_STATUS_NOT_ALLOWED
- 사진 올리기 거절: 텍스트·실행 파일·SVG·0바이트·내용이 가짜인 jpg 415, GPS 든 JPEG 422 PHOTO_HAS_LOCATION(DB 줄 수 62 불변),  
  해시 형식·`photoNo`·공간 코드 오류 400, 확정된 기록 409 RECORD_LOCKED
- 알림 날짜(TC-25): 퇴거일 2027-12-10 → 11-10·11-26·12-10, 2027-03-31 → 02-28·03-17·03-31, 2028-03-31 → 02-29(윤년) 확인

### 확정 뒤 잠금(TC-20)

- 확정된 기록에 공간 상태·사진 올리기·상세 기록·사진 지우기 모두 409 RECORD_LOCKED
- 확정 줄 수 7 유지(미충족 확정 시도 뒤에도 불변)

### 8일째 경계(TC-23)

- `FIXED_NOW=2026-12-11T23:59:59+09:00`: R-06 추가 기록이 기간 검사 통과(422 CONFIRM_REQUIREMENTS_UNMET: 사진 번호가 없어서), `additionOpen=true`
- `FIXED_NOW=2026-12-12T00:00:00+09:00`: 422 ADDITION_PERIOD_ENDED, `additionOpen=false`
- R-07(8일째)은 시계 고정 없이도 422 ADDITION_PERIOD_ENDED

### 멱등키·경쟁(TC-18·30·35·36)

- 보냄·응답·추가 기록: 같은 키+같은 본문 → `replayed=true` 200, 줄 수 +1만. 같은 키+다른 본문 422 IDEMPOTENCY_KEY_REUSED. 키 없음·UUID 아님 400
- 같은 키 10건 동시: 보냄 `{201:1, 200:9}`, 응답 `{201:1, 200:9}`, 줄 +1. 다른 회원이 같은 키를 써도 서로 영향 없음
- TC-35: 5개 계정이 L-06에 동시 첫 열람 × 10회(회마다 시드 재적재): 매번 200 1건 + 403 4건, 묶인 계정은 200 받은 계정, 열람 요약 1줄·횟수 1. 5xx 0건
- 응답 남기기 ↔ 새 링크 동시 8회: "응답이 있으면 새 링크 거절" 위반 0회
- 링크 가져오기 동시 8건(R-07 최초): 활성 링크 1개, 모두 같은 링크
- 새 링크 동시 만들기: 활성 링크 1개 유지, 간헐 500은 D-03

### 링크 보호(TC-31·32·34)

- 로그인 전 열기: 동·호수 `***동 ***호`, 사진·주소 번호 노출 0건, 열람 수 불변, "링크 열림" 단계 +1. 카카오톡 미리보기 봇(`kakaotalk-scrap`)은 단계 미집계
- 없는 링크·폐기된 링크 404 LINK_UNAVAILABLE, 응답 문구 동일(존재 여부 추측 방지). 이상한 값(널·경로 조작·SQL·4000자·유니코드) 모두 404
- 다른 계정 열람 403 LINK_BOUND_TO_OTHER_ACCOUNT, 시도만 기록, 403 본문에 묶인 계정 번호 없음
- 새 링크: 이전 링크의 열기·열람·응답 모두 404(묶였던 계정이어도). 새 링크는 40자 무작위
- 이의 사진 키에 다른 기록의 저장소 키·`../../etc/passwd` 주입 → 400("이 링크로 올린 사진만 붙일 수 있어요"). 임차인 상태 응답에 노출 없음
- 임차인이 보는 임대인 상태 6단계: NOT_SENT·열람·VIEWED_NO_RESPONSE(6일째 경계)·VIEWED_AWAITING(5일째)·ACKNOWLEDGED·OBJECTED 확인

### 쿠키·CORS(TC-03·43)

- `bj_oauth_nonce`: HttpOnly, Secure, SameSite=lax, Max-Age=600, Path=/api/auth. 요청마다 값이 다르고 state의 1회용 값과 일치. 삭제 쿠키 Path 불일치는 D-07
- 열린 이동 막기: state에 `https://evil...` 주소·경로 조작 문자를 넣으면 400, Location 없음. nonce 불일치·동의 거부는 `/l/{링크}?login=fail`
- `bj_session` 쿠키 인증은 동작(엉터리 쿠키 401). 쿠키 속성(HttpOnly·Secure·SameSite=Lax·Path=/api)은 성공 로그인 경로가 있어야 보이므로 **미검증**
- CORS: `evil.example`·`null` 출처에 허용 헤더 없음, `localhost:3000`은 Authorization·Idempotency-Key 허용, 와일드카드 없음

### 로그(TC-45)

- 링크 값: 경로는 `{linkToken}`으로 가려짐(패턴에 맞는 값). 쿼리 문자열 `state`는 그대로(D-01). 이 항목은 `run_security.py`가 서버 로그 파일을 읽어 판정함
- Authorization·`bj_session` 값 0건, 서명 키 값 0건. 쿼리로 보낸 토큰은 남음(시험이 만든 것이며 관찰로만 기록)

### 성능(TC-41 참고)

- 임대인 상태 조회 30건 동시(로컬): 전부 200, p50 약 90ms, 최대 약 112ms. 사진 올리기 5초·확정 3초 실측은 배포 뒤

## 재실행 방법

```bash
set -a; . ./.env; set +a
record-service/.venv/bin/python run_server.py &                      # nos3 모드(8000)
# sign 모드: PHOTO_BUCKET·AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY·AWS_REGION에 로컬 임의 값을 셸에만 줌
record-service/.venv/bin/python test/api/run_record.py nos3|sign
record-service/.venv/bin/python test/api/run_delivery.py sign
record-service/.venv/bin/python test/api/run_concurrency.py
SERVER_LOG=<서버 로그 파일> record-service/.venv/bin/python test/api/run_security.py
# 8일째 경계: FIXED_NOW를 셸에 주고 서버를 다시 띄운 뒤 run_boundary.py before|after
python3 test-data/load.py                                              # 끝나면 시드 복원
```

- 요청 fixture를 별도 JSON 파일로 두지 않고 스크립트 안에 본문을 직접 적었음(가이드의 `{service}/tests/data/` 경로와 다름).  
  시험 본문이 시나리오마다 달라 스크립트에 두는 편이 추적하기 쉬워서임. 필요하면 후속 정리
- `lib.py`·`run_security.py`에 `seed-link-`·`eyJ` 문자열이 있으나 시험 값 조립·정규식용 코드이며 비밀값이 아님. 실행 출력(`out/`)은 가림 검사를 거침
- 이 문서의 결함은 소스를 고치지 않은 상태의 기록이며, 수정 뒤에는 위 스크립트를 그대로 다시 돌려 확인할 것

## 재시험 결과 (결함 수정 뒤)

> 작성: 데브-백(강도윤) / 2026-12-11. 수정 내용·시험 보강은 `docs/develop/dev-result-be-defect-fix.md`  
> 실행: 위 "재실행 방법"의 스크립트를 그대로 사용함. 서버는 `run_server.py`(8000)로 띄우고 내 PID만 종료함.  
> sign 모드의 AWS 설정은 로컬 임의 값만 셸에 주었고, 저장소 주소는 `AWS_ENDPOINT_URL_S3=http://127.0.0.1:9`로 돌려 바깥으로 요청이 나가지 않게 함.  
> 원본 출력은 `test/api/out/*.log·*.json`을 덮어씀(이전 실행의 FAIL 근거는 이 문서 위쪽 결함 목록에 남아 있음).  
> 시험 뒤 `python3 test-data/load.py`로 시드를 복원했고 `--counts`에서 rec.photo 62, rec.record 7을 확인함

### 재실행 건수

메인 세트(`record-sign`·`delivery-sign`·`concurrency`·`security`·`boundary-before/after`) 합계. 이전 값은 요약 표 기준임.

| 구분 | 이전 | 이번 |
|------|------|------|
| PASS | 343 | 364 |
| FAIL | 21 | 3 |
| 미검증 | 18 | 15 |
| 관찰 | 15 | 15 |

| 실행 | PASS | FAIL | 미검증 | 관찰 |
|------|------|------|--------|------|
| record-sign | 173 | 3 | 12 | 5 |
| delivery-sign | 151 | 0 | 2 | 5 |
| concurrency | 14 | 0 | 0 | 0 |
| security | 22 | 0 | 1 | 5 |
| boundary-before | 2 | 0 | 0 | 0 |
| boundary-after | 2 | 0 | 0 | 0 |

- 남은 FAIL 3건은 모두 "수정하지 않음"으로 분류한 항목임: D-05 중 입주일 1900-01-01 하한 1건, D-09 중 없는 기록 403 2건(아래 표 참고)
- 보조 실행 `nos3`: record 175 PASS·3 FAIL(위와 같은 3건)·12 미검증, delivery 141 PASS·10 FAIL. delivery FAIL 10건은 전부  
  사진 읽기 주소를 못 만들어 나는 503(BE-INT-02, 별도 결함 아님)이며, 이전 11건에서 1건 줄었음. D-14는 nos3에서 확인함  
  (L-06 열람이 503이어도 `묶임=없음 열람=0`으로 남지 않음)
- 간헐 결함 재현 스크립트
  - D-03 `probe_reissue_race.py 15 6`: 90건 모두 201, 500 0건, 활성 링크 항상 1개(이전 90건 중 500 3건)
  - D-12 `probe_addition_race.py 8 8`: 64건이 모두 201 또는 200(replayed), 422 0건, 추가 기록은 매번 1건만 쌓임(이전 8회 중 3회에서 422)

### 결함별 처리

| ID | 처리 | 내용 / 이유 | 재시험 근거 |
|----|------|------------|------------|
| D-01 | 수정됨 | 접속 기록 필터가 쿼리 문자열의 `state`·`code`·`access_token`·`id_token`·`token`·`error_description` 값도 가림 | security: 링크 값 0건·인가 코드 0건 PASS |
| D-02 | 수정됨 | 기록 서비스 토큰 검사가 `exp` 숫자 아님·`sub` UUID 아님을 401로 거절 | security: 토큰 변형 3건 401 PASS |
| D-03 | 수정됨 | 새 링크 만들기가 기록 번호 단위 트랜잭션 잠금으로 차례 처리됨 | probe 90/90 201, DB 동시 시험 |
| D-04 | 수정됨 | 응답 대상(공간·사진·추가 기록)이 그 링크의 기록에 있는지 확인해 없으면 400(칸 이름 포함). 계약에 400이 있어 계약 변경 없음 | delivery-sign: 응답 거절 3건 PASS |
| D-05 | 일부 수정됨 | 퇴거 예정일이 입주일보다 앞서면 저장·변경 모두 400. **수정하지 않음**: 입주일 1900-01-01 하한. 계약에 하한 규칙이 없어 기획 확인이 필요함 | record-sign: 퇴거일 건 PASS, 1900 건 FAIL 유지 |
| D-06 | 수정됨 | 지운 사진은 원본 읽기 주소를 404로 거절(계약에 404 있음) | record-sign PASS |
| D-07 | 수정됨 | 돌아오기 응답이 1회용 값 쿠키를 심을 때와 같은 `Path=/api/auth`로 지움 | delivery-sign PASS(쿠키 Path 일치) |
| D-08 | 수정됨 | 404·405도 공통 오류 모양(code·message·traceId). 405 전용 코드가 계약 27개에 없어 405는 `VALIDATION_FAILED`를 씀 | record-sign PASS |
| D-09 | 일부 수정됨 | 전달확인 쪽 `share-link`·`deliveries`는 UUID가 아닌 기록 번호를 400으로 거절(계약에 400 있음). **수정하지 않음**: 기록 쪽 공간 상태·사진 올리기의 없는 기록 403 — 계약 응답 목록에 두 창구 모두 404가 없고 기록 유무를 알리지 않는 현재 동작이 계약대로임(QA 시험의 "올리기 404 있음" 전제는 계약 파일과 다름). 새 링크·계정 풀기·상태·미리보기는 계약에 400이 없어 그대로 둠 | delivery-sign·record-sign: 전달확인 400 건 PASS, 기록 쪽 2건 FAIL 유지 |
| D-10 | 수정됨 | 동의 칸 2개를 불리언 엄격 검사로 바꿔 `"yes"`는 카카오 호출 전에 400 | record-sign PASS |
| D-11 | 수정됨 | 서버 조립에서 모든 응답에 `Cache-Control: no-store`·`X-Content-Type-Options: nosniff`를 붙임(이미 있으면 유지). https 앞단에서 붙이는 것과 겹쳐도 무해함 | security PASS |
| D-12 | 수정됨 | 사진 검사에 걸리기 직전에 같은 요청 키 결과를 다시 조회해 있으면 replay(200). 다른 키로 같은 사진을 묶는 요청은 그대로 409·422 | probe 422 0건 |
| D-13 | 수정됨 | 공간당 5장 검사와 필수 공간 미충족 검사를 저장소 호출 앞으로 옮김(최종 판정은 저장소가 기록 행 잠금 안에서 그대로 함). 실제 저장소 장애 환경의 409·422 우선 확인은 S3 연동 뒤 재시험 필요(여기서는 단위 시험으로 확인) | 단위 시험 2건. 라이브 TC-08·11·17은 미검증 유지 |
| D-14 | 수정됨 | 사진 읽기 주소 서명을 계정 묶기·열람 줄 저장보다 먼저 함. 서명 실패(503) 때는 아무것도 남지 않음 | delivery-nos3 L-06 줄: 503이어도 `묶임=` 비어 있고 `열람=0`(이전 bound=landlord-a, 열람 1) |
| D-15 | 일부 수정됨 | (2) `test-data.md`의 사진 줄 수 60을 62로 정정함. (1) 시나리오 TC-39 문구 정리는 코드 문제가 아니어서 수정하지 않음(설계는 "묶음 비우고 같은 링크 재사용"이 맞고 구현이 설계와 같음) | `load.py --counts` rec.photo 62 |
| D-16 | 수정하지 않음 | Rate Limiting은 설계가 없고(`dev-plan.md` G-06·U-04) 429 응답이 계약에 없어 로그인 사건만 임의로 제한할 수 없음. 설계 보완 뒤 개발 | 해당 없음 |
| D-17 | 수정하지 않음 | 기획·아키 판단 사항(확정 전 기록 여러 개, 입주 확정 전 MOVE_OUT 상태, 헤더·쿠키 토큰 우선순위, Origin 검사). 계약 변경이 필요할 수 있음 | 해당 없음 |

- 미검증 15건은 이전과 같은 이유(카카오·S3·Slack 크리덴셜 없음)로 남음. 사진 올리기·확정·이의 사진 성공 경로와 동시 올리기·확정 경쟁(TC-08·21)은  
  S3 연동 뒤 다시 시험해야 함
