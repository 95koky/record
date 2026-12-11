# 프론트-서버 연동 이슈 목록

> 작성: 데브-프론트 / 2026-12-11 / develop Phase 3 Step 1  
> 근거: 실제 서버(포트 8000, `run_server.py`) + 시험 데이터 + 브라우저 확인, record-service 코드 읽기  
> 백엔드 코드는 고치지 않았음. 아래 BE 이슈는 데브-백이 판단함

## BE 이슈

| 번호 | 심각도 | 내용 | 근거 | 제안 | 처리(데브-백, 2026-12-11) |
|------|--------|------|------|------|------|
| BE-INT-01 | 중 | 집 정보 저장(`POST /api/records`)이 `addressDetail`이 빈 문자열이면 400 `VALIDATION_FAILED`(`fieldErrors[addressDetail]`)로 거절함. 화면(프로토타입 T-02)은 동·호수가 "선택"이고, 설계 yaml `HouseInfoRequest.addressDetail`에도 `minLength`가 없음(`required`만 있음) | `record-service/app/application/models.py:241` `Field(min_length=1, max_length=50)`, 브라우저에서 400 재현(tenant-empty) | 서버가 빈 값을 받게 하거나(단독주택은 동·호수가 없음), 설계서·화면을 "필수"로 맞춤. 정해질 때까지 화면은 400이면 "동·호수를 적어 주세요. 따로 없으면 \"없음\"이라고 적어 주세요"로 안내함 | **수정됨.** 서버가 `addressDetail` 빈 문자열을 받음(`models.py`의 `min_length=1` 제거, 최대 50자·칸 필수는 yaml대로 유지). DB 열은 `NOT NULL`이라 빈 문자열이 들어가며 마이그레이션 불필요(실제 DB 시험으로 확인). 칸을 아예 안 보내면 여전히 400(yaml `required`). 임대인 랜딩의 주소 가림도 빈 값이면 주소만 보이게 고침(`"***동 ***호"` 오표시 방지). 시험: 기록 API 1, 저장소(실제 DB) 1, 도메인 1 |
| BE-INT-02 | 낮음 | 사진 저장소 설정(`PHOTO_BUCKET` 등)이 비면 `GET /api/me/records`, 진행판, 비교, 임대인 열람 등 읽기 주소를 붙이는 조회가 통째로 503 `PHOTO_STORE_FAILED`가 됨(재현은 `/api/me/records`만 했고, 진행판·비교·임대인 열람도 같을 것으로 추정함). 사진 한 장의 주소 서명이 안 돼도 목록 전체가 열리지 않음 | `.env`의 `PHOTO_BUCKET`이 빈 채로 `GET /api/me/records` 호출 시 503 재현. 로컬 서명용 값(버킷 이름·가짜 키)을 셸에만 주면 200 | 운영에는 설정이 있으므로 배포 전 점검 항목으로 둠. 사진 주소만 비우고 나머지를 내려 주는 방식은 선택 | **현상 유지(계약상 불가).** 두 yaml 모두 사진 읽기 주소가 필수이고 비울 수 없음: `TenantPhotoView.thumbnail`(required) → `PhotoReadUrl.url`(required, `format: uri`), `LandlordPhotoView.thumbnail`(required). 사진 한 장의 주소만 비우거나 칸을 빼면 계약 위반이라 서명 실패 시 503 `PHOTO_STORE_FAILED` 유지. 다만 사진이 없는 기록(진행판·모아 보기)은 서명이 필요 없어 설정이 비어도 200임을 시험으로 고정함. 운영은 배포 전 점검 항목(`PHOTO_BUCKET`)으로 둠. 계약을 바꾸려면 yaml을 고쳐야 하며 이번 범위 밖 |
| BE-INT-03 | 정보 | 공간 "채움" 판정이 서버와 화면에서 다름. 서버(`capture_rules.is_filled`)는 해당 없음이 아니면 "센 사진 1장 이상"이면 채움. 화면은 흠 있음이면 "가까이(CLOSE) 사진 1장 이상"이 있어야 채움이고, "입주 때 흠"도 가까이 사진으로 셈 | `capture_rules.py`, `features/capture/selectors.ts`, `MoveOutPage.tsx:44` | 정상 흐름(흠 있음은 가까이 사진을 반드시 찍음)에서는 같은 결과. 다만 시드 일부가 "흠 있음 + 전체 사진만"이라 화면과 서버가 다르게 보임(R-01 다른 방, R-04 방·욕실: 서버 채움/흠 있음, 화면 비어 있음/흠 없음). 시드를 정상 흐름에 맞추거나, 서버도 가까이 사진을 요구할지 설계 결정이 필요함 | **수정됨(서버 쪽을 프로토타입 기준으로).** 채움 = 해당 없음은 사진 없이, 흠 없음은 채운 사진 1장 이상, 흠 있음은 전체(WIDE)+가까이(CLOSE) 사진이 모두 있음. 공간 상태를 아직 정하지 않은 공간은 사진이 있어도 채움이 아님(화면과 같음). `capture_rules.is_filled`를 고치고 진행판·최종확인·확정 재검사·공간 상태 응답이 모두 이 함수 하나를 씀. 시드: 초안 2곳(R-01 기타 방, R-04 퇴거 방)에 가까이 사진을 더해 맞춤(적재 2회 확인). 잠긴 옛 기록의 선택 공간·일부 욕실은 그대로 두고 test-data.md에 적음. **프런트 후속(데브-프론트)**: `selectors.ts` `isFilled`는 흠 있음을 가까이 사진만으로 채움 처리하므로, 전체 사진 없이 가까이만 찍으면 화면은 채움·서버는 확정 422가 될 수 있음. 전체 사진도 요구하도록 맞춰야 함(`defectCount`는 서버가 흠 있음 공간 수, 화면이 가까이 사진 수라 값이 다를 수 있음) |
| BE-INT-04 | 정보 | 설계 yaml과 실제 openapi의 `required` 차이: `ErrorResponse.traceId`(yaml 필수, 실제 선택), `TenantLoginResponse.tokenType`(yaml 필수, 실제 기본값), `DeliveryResponse.replayed`(yaml 필수, 실제 선택), `RecordSummary.additionOpen·additionDeadline`(yaml 선택, 실제 필수), `LandlordStatusResponse.statusText`(yaml 선택, 실제 필수) | 실서버 `/openapi.json` 대 두 yaml 대조 스크립트 | 화면은 모두 읽는 쪽이 방어적이라 영향 없음. 정본을 어느 쪽으로 할지 정리 | **수정됨(코드를 yaml에 맞춤, yaml은 그대로).** `ErrorResponse.traceId` 필수(두 서비스, 오류 본문 만드는 곳이 항상 채움), `TenantLoginResponse.tokenType`·`DeliveryResponse.replayed` 필수(생성 지점이 항상 채움), `RecordSummary.additionOpen·additionDeadline`·`LandlordStatusResponse.statusText` 선택으로 완화(서버는 계속 채워 보냄). 서버 1개 조립 시험이 실제 openapi의 required를 두 yaml과 대조해 차이 0건을 확인함(`server/tests/test_compose_offline.py`) |

## 확인한 3가지 (앞선 프론트 결과의 서버 확인 필요 항목)

사진 올리기는 사진 저장소(S3)가 없어 실호출하지 못했고, `record-service` 코드를 읽어 확인함. 올리기 요청의 형식(멀티파트 칸)은 실서버가 받아들여 사진 검사 단계까지 가는 것을 확인함(해당 없음 불허 422 `SPACE_STATUS_NOT_ALLOWED`를 받음. 저장소 쓰기 전 단계라 S3를 부르지 않음).

| 항목 | 결과 | 근거 | 프론트 조치 |
|------|------|------|-------------|
| (a) 흠 판단 전 임시 상태로 사진 먼저 올려도 되는가 | 됨. `NO_DEFECT`·`DEFECT`는 어느 공간이든 허용. 해당 없음만 현관·방·욕실에서 422. 사진마다 올릴 때의 공간 상태가 저장되지만 올린 뒤 `PUT .../status`로 공간 상태를 따로 바로잡음 | `capture_service.upload_photo`(`status_allowed`), `record_query_service._spaces`는 공간 상태 줄(`space_entry`)을 우선 쓰고 없을 때만 첫 사진 상태를 씀 | 변경 없음. 단, 사용자가 상태를 고르기 전에 앱을 닫으면 공간 상태 줄이 없어 확정 기록에서 첫 사진 상태(임시 `NO_DEFECT`)가 쓰일 수 있음. 확정 조건이 공간 상태 줄을 요구하는지는 실제 올리기·확정으로 확인하지 못함(S3 필요) |
| (b) 이름표를 지운 사진을 `label` 칸 없이 보내면 지움으로 처리하는가 | 처리함(코드 근거). `DefectDetailRequest.label`은 기본값 `None`이고 저장 쿼리가 `label = NULL`로 덮어씀. 실서버에 `label` 없는 본문을 보내면 200이 오지만, 시험에 쓴 사진이 원래 이름표가 있었는지 확인하지 않아 "이름표가 실제로 지워지는 것"은 호출로 증명하지 못함. `text`도 같이 덮어쓰므로 항상 두 값을 함께 보내야 함 | `models.py:294`, `sql_record_repository.save_photo_detail`, curl `PUT /api/photos/{no}/detail` | 변경 없음(`pushDetail`이 이미 `text`를 항상 보냄). 주석과 시험을 보강함 |
| (c) 서버가 입주·추가·퇴거 사진을 합쳐 5장으로 세는가 | 합치지 않음. 시점(입주·추가·퇴거)과 공간별로 따로 셈. 센 사진은 지문값 일치이고 지우지 않은 것만. 단 추가 기록은 이전 덧붙이기 사진까지 합쳐서(같은 공간, 시점 `ADDITION`) 5장 | `sql_record_repository._save_photo_locked`(`phase`·`space_code`로 count, 6번째는 409 `SPACE_PHOTO_LIMIT_EXCEEDED`) | 입주·퇴거는 화면 셈과 같음. 추가 기록은 화면이 이번 덧붙이기 안에서만 셈. 이미 5장을 넘겨 올린 공간에 다시 덧붙이면 서버 409를 받고, 그 사진을 목록에서 빼고 안내 문구를 보임(시험으로 확인). 미리 막지는 못함 |

## 프론트에서 고친 것

| 번호 | 증상 | 원인 | 조치 |
|------|------|------|------|
| FE-INT-01 | 앱을 다시 열면(보관된 로그인 복원) 확정 전 초안이 있어도 진행판이 "시작한 기록이 없어요"로 나옴 | 초안 번호는 로그인 응답(`draftRecordId`)으로만 잡혔고, 보관 로그인 복원 때는 잡지 않았음(TC-15) | `restoreSession`이 내 기록 목록에서 확정 전 기록을 찾아 이어 하기 대상으로 잡음. 시험 4건 추가. 브라우저에서 R-01 진행판(필수 3/4, 빠진 곳 욕실)이 새로고침 후 뜨는 것 확인 |
| FE-INT-02 | 만료·무효 토큰(401)이면 화면은 시작 화면으로 가지만 기기에 보관된 로그인 정보가 남아, 다음에 열 때 죽은 토큰을 되살려 같은 401을 겪음 | 401 처리가 메모리 저장소만 비웠음 | 임차인 진입점에서만 인증 저장소가 비워질 때 보관 로그인도 지움(`syncStoredSessionWithAuth`). 임대인 번들에는 들어가지 않음(번들 검사 통과). 시험 1건 추가 |
| FE-INT-03 | 동·호수를 비우면 "입력값을 확인해 주세요"만 나와 무엇이 문제인지 모름 | BE-INT-01 + 검사 실패 칸 정보를 버렸음 | `ApiFailure`에 `fieldErrors`를 담고, 동·호수 칸이면 안내 문구로 풀어 보임. 시험 1건 추가 |
