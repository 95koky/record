# 백엔드 결함 수정 결과

> 작성: 데브-백(강도윤) / 2026-12-11  
> 입력: `docs/develop/api-test-result.md`의 결함 D-01 ~ D-17  
> 재시험 건수·결함별 처리표: `api-test-result.md` 끝의 "재시험 결과" 절

## 1. 수정 내용

| ID | 파일 | 변경 |
|----|------|------|
| D-01 | `delivery-service/app/presentation/api.py` | 접속 기록 필터가 경로의 링크 값에 더해 쿼리 문자열의 `state`·`code`·`access_token`·`id_token`·`token`·`error_description` 값을 `{masked}`로 가림. 서버 조립(`server/compose.py`)이 이 필터를 그대로 붙임 |
| D-02 | `record-service/app/infrastructure/jwt_auth_token.py` | `exp` 숫자 변환 실패·`sub`가 UUID가 아닌 경우를 `UNAUTHENTICATED`(401)로 처리. 반환하는 회원 번호는 정규화한 UUID |
| D-03 | `delivery-service/app/infrastructure/sql_delivery_repository.py` | `reissue_link_atomically` 맨 앞에서 `pg_advisory_xact_lock(hashtext(record_id))`로 같은 기록의 새 링크 만들기를 차례 처리(줄 잠금만으로는 막 넣은 새 줄이 안 보여 유일 제약에 걸렸음) |
| D-04 | `delivery-service/app/application/response_service.py` | 묶인 계정 확인 뒤 응답 대상(section·additionId·spaceCode·photoNo)이 링크 기록에 있는지 확인. 없으면 400 `VALIDATION_FAILED`와 칸 이름. 전체 응답(ALL)은 건너뜀 |
| D-05 | `record-service/app/domain/house_rules.py`, `application/house_service.py` | 퇴거 예정일 < 입주일이면 저장·변경 모두 400(`moveOutDate`). 같은 날은 허용 |
| D-06 | `record-service/app/application/archive_service.py` | 지운 사진의 원본 읽기 주소 요청은 404 |
| D-07 | `record-service/app/presentation/auth_router.py` | 1회용 값 쿠키를 지울 때 `Path=/api/auth`(심을 때와 같게) |
| D-08 | 양쪽 `presentation/api.py` | starlette `HTTPException` 처리기를 등록. 404는 `RESOURCE_NOT_FOUND`, 그 밖의 4xx는 `VALIDATION_FAILED`, 5xx는 `INTERNAL_ERROR`. `Allow` 머리글 유지 |
| D-09 | `delivery-service/app/presentation/share_link_router.py` | `share-link`·`deliveries`의 `recordId`를 UUID 형식으로 받아 아니면 400(계약에 400 있는 창구만) |
| D-10 | `record-service/app/application/models.py` | 동의 칸 `privacyAgreed`·`over14Confirmed`를 `StrictBool`로 |
| D-11 | `server/compose.py` | 모든 응답에 `Cache-Control: no-store`·`X-Content-Type-Options: nosniff`(이미 있으면 유지) |
| D-12 | `record-service/app/application/addition_service.py` | `CONFIRM_REQUIREMENTS_UNMET`를 던지기 직전에 같은 요청 키 결과를 다시 조회해 있으면 replay |
| D-13 | `record-service/app/application/capture_service.py`, `confirm_service.py` | 올리기: 지문값이 일치하면 공간당 5장 검사를 저장소 쓰기 앞에서 함. 확정: DB로 판단되는 필수 공간·지문값 검사를 저장소 파일 확인보다 먼저 함. 최종 판정은 저장소(기록 행 잠금)에 그대로 남김 |
| D-14 | `delivery-service/app/application/viewer_service.py` | 읽기 주소 서명이 든 화면 내용을 계정 묶기·열람 줄 저장보다 먼저 만듦 |
| D-15 | `docs/develop/test-data.md` | 사진 줄 수 60 → 62 정정 |

계약 파일(`docs/design/api/*.yaml`)은 수정하지 않았음(작업 전부터 있던 `delivery-service-api.yaml` 변경분도 그대로).

## 2. 수정하지 않은 것

| ID | 이유 |
|----|------|
| D-05 일부 | 입주일 1900-01-01 하한: 계약에 규칙이 없음. 기획 확인 필요 |
| D-09 일부 | 기록 쪽 공간 상태·사진 올리기의 없는 기록 403: 계약 응답 목록에 404가 없고 현재 동작이 계약대로임. 새 링크·계정 풀기·상태·미리보기는 계약에 400이 없음 |
| D-15 (1) | 시나리오 문서 문구 문제이며 구현은 설계와 같음 |
| D-16 | Rate Limiting 설계 없음(`dev-plan.md` G-06·U-04), 429 계약 없음 |
| D-17 | 기획·아키 판단 사항 |
| 참고 | 접속 기록 가림은 서버 조립에서 붙는 필터 하나로 처리함. record-service 단독 실행(`create_app`)에는 이 필터가 없음(시험·단독용이며 운영 경로는 서버 조립) |

## 3. 시험

| 대상 | 결과 |
|------|------|
| record-service pytest | 93 passed (`tests/test_defect_fixes.py` 13건 추가, 기존 JWT 시험의 회원 번호를 UUID로 바꿈) |
| delivery-service pytest | 78 passed (`tests/test_defect_fixes.py` 10건, `test_repository_db.py` 동시 시험 1건 추가) |
| server pytest | 38 passed (보안 머리글·공통 오류 모양 2건 추가) |
| ruff check·format, mypy | 3곳 모두 통과(`app`·`tests` 대상. delivery-service의 `alembic/` 쪽은 이번 변경과 무관한 기존 지적이 있어 범위 밖) |
| D-03 동시 시험 | 15개 스레드 동시 새 링크: 수정 전 3회 모두 실패, 수정 후 3회 모두 통과(잠금 한 줄을 임시로 빼서 확인한 뒤 복원) |

보강한 시험 요지: 접속 기록 필터(uvicorn 인자 튜플 모양, 쿼리 비밀값), 토큰 변형 4종, 동의 불리언, 퇴거일 순서, 지운 사진 주소 404, 쿠키 Path,  
404·405 오류 모양, 같은 키 추가 기록 경쟁 replay, 6번째 사진·미충족 확정이 저장소를 건드리지 않음, 응답 대상 소속 검사 7종,  
UUID 아닌 recordId, 서명 실패 시 묶기·열람 줄 미저장.

## 4. API 재시험

서버: `run_server.py`(8000), 내 PID만 종료. sign 모드는 로컬 임의 AWS 값과 `AWS_ENDPOINT_URL_S3=http://127.0.0.1:9`(바깥 요청 차단).  
`SERVER_LOG`를 지정해 `run_security.py`가 서버 로그를 직접 판정함.

| 실행 | PASS | FAIL | 미검증 | 관찰 |
|------|------|------|--------|------|
| record-sign | 173 | 3 | 12 | 5 |
| delivery-sign | 151 | 0 | 2 | 5 |
| concurrency | 14 | 0 | 0 | 0 |
| security | 22 | 0 | 1 | 5 |
| boundary-before / after | 2 / 2 | 0 / 0 | 0 | 0 |
| **합계** | **364** | **3** | **15** | **15** |

- 이전 343 / 21 / 18 / 15에서 FAIL 21 → 3. 남은 3건은 위 "수정하지 않은 것"(D-05 1900 하한, D-09 기록 쪽 2건)
- 보조 nos3: record 175/3/12, delivery 141/10(전부 알려진 503, BE-INT-02)
- probe: 새 링크 동시 90건 모두 201(이전 500 3건), 같은 키 추가 기록 64건 422 0건
- 시험 뒤 `python3 test-data/load.py`로 복원, `load.py`를 두 번 따로 실행해 종료 코드 0·0, 두 번의 `--counts` 전체 출력이 diff로 동일, rec.photo 62·rec.record 7

## 5. 한계

- 카카오·S3·Slack 크리덴셜이 없어 성공 경로(로그인, 사진 올리기, 확정, 이의 사진)는 이번에도 미검증임
- D-13의 "저장소 장애 때 409·422가 먼저 나옴"은 가짜 저장소를 쓴 단위 시험으로만 확인함. 실제 S3 연동 뒤 TC-08·19·27 재시험 필요
- 서버 재기동으로 FIXED_NOW 경계(before/after)까지 다시 돌렸고 모두 통과함
