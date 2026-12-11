# 서버 연동 이슈 수정 결과 (BE-INT-01 ~ 04)

> 작성: 데브-백 / 2026-12-11 / develop Phase 3  
> 근거: `docs/develop/test/integration-issues.md`, 설계 yaml 2개(수정하지 않음), 프로토타입 `prototype-v2-fixed`

## 1. 이슈별 처리 결과

| 번호 | 결과 | 요약 |
|------|------|------|
| BE-INT-01 | 수정됨 | 동·호수(`addressDetail`)에 빈 문자열을 받음. 칸 자체는 yaml대로 필수, 최대 50자 유지 |
| BE-INT-02 | 현상 유지(계약상 불가) | 읽기 주소는 yaml에서 필수·비울 수 없음. 사진이 없는 기록은 이미 영향 없음을 시험으로 고정 |
| BE-INT-03 | 수정됨 | 채움 판정을 프로토타입 기준으로 통일. 시드 2곳 보정 |
| BE-INT-04 | 수정됨 | 응답 모델의 required를 yaml에 맞춤(5건). 실제 openapi 대 yaml 대조 시험 추가 |

### BE-INT-01 동·호수 선택 입력
- 고친 곳: `record-service/app/application/models.py` `HouseInfoRequest.address_detail`에서 `min_length=1` 제거(최대 50자 유지)  
- DB: `rec.record.address_detail`은 `VARCHAR(50) NOT NULL`이라 빈 문자열이 그대로 들어감. 마이그레이션 없음  
  (실제 PostgreSQL 저장·조회 시험으로 확인)  
- 칸을 보내지 않는 경우(`미입력`)는 yaml이 `required: [address, addressDetail, moveInDate]`이므로 계속 400.  
  이 부분은 일부러 바꾸지 않음. 바꾸면 BE-INT-04의 required 일치가 다시 깨짐. 프런트는 빈 문자열을 보내면 됨  
- 같이 고친 곳: 임대인 링크 첫 화면의 주소 가림(`delivery-service/app/domain/landing_rules.py`).  
  상세 주소가 비면 가릴 것이 없으므로 주소만 돌려줌(이전에는 `***동 ***호`가 붙었을 것임).  
  메시지 초안은 `strip()`으로 이미 빈 값에 안전했고 시험(`test_domain_rules`)으로 확인  
- 시험: `test_house_accepts_blank_address_detail_but_not_missing_or_too_long`(API),  
  `test_blank_address_detail_is_stored_as_empty_string`(실제 DB), `test_동_호수가_비어_있으면_주소만_돌려줌`(전달확인)

### BE-INT-02 사진 저장소 미설정 시 503
- 확인한 계약: `TenantPhotoView.required`에 `thumbnail`, `PhotoReadUrl.required`에 `url`(`format: uri`),  
  `LandlordPhotoView.required`에 `thumbnail`. 즉 사진이 응답에 들어가면 읽기 주소는 반드시 있어야 하고 빈 값·칸 생략이 계약 위반임  
- 결정: 서명 실패 시 503 `PHOTO_STORE_FAILED` 유지(현상 유지). 계약을 바꾸는 것은 yaml 수정이라 이번 범위 밖  
- 확인한 영향 범위: 사진이 하나도 없는 기록은 주소 서명이 필요 없어 저장소 설정이 비어도 진행판·모아 보기가 200.  
  시험 `test_read_url_failure_keeps_contract_503_and_spares_records_without_photos`가 두 경우를 모두 고정함  
- 운영 조치: 배포 전 점검 항목 `PHOTO_BUCKET` 설정(기존 판단과 같음)

### BE-INT-03 채움 판정
- 근거 대조  
  - 프로토타입 `app.js`의 `filled()`: 해당 없음·흠 없음은 채움, 흠 있음은 사진이 있어야 채움(가까이 찍기 흐름에서 전체+가까이가 함께 생김)  
  - 설계 yaml `ShotType`: WIDE는 "문 앞에서 1장", CLOSE는 "흠 있음이면 1장 이상". 프런트 `isFilled`는 흠 있음에 가까이 사진을 요구  
  - 이전 서버는 "센 사진 1장 이상"만 봐서 흠 있음 + 전체 사진만 있는 시드가 서버 채움·화면 빈 곳으로 갈렸음  
- 새 기준(`capture_rules.is_filled(status, counted_photos)`, 한 함수만 사용)  
  - 해당 없음: 사진 없이 채움  
  - 흠 없음: 채운 사진(지문값 일치·안 지움·사진 번호별 최신 시도) 1장 이상, 전체·가까이 무관  
  - 흠 있음: 전체(WIDE) 1장 이상 + 가까이(CLOSE) 1장 이상  
  - 공간 상태가 아직 없음(None): 사진이 있어도 채움 아님(화면과 같음). 사진을 올리면 그 사진의 상태로 공간 상태 줄이 생기므로  
    정상 흐름에서는 None이 되지 않음  
- 같은 함수를 쓰는 곳: 진행판(`requiredFilledCount`, `missingRequired`, `canConfirm`), 최종확인, 확정 직전 검사,  
  확정 트랜잭션 안 재검사(`sql_record_repository`), `PUT .../status` 응답의 `filled`  
- 모아 보기(`archive_service`)의 공간별 `filled`는 입주·추가·퇴거를 합친 표시용 값이라 이번에 바꾸지 않음(확정 판단에 쓰지 않음)  
- 시드(`test-data/seed/01-record-service.sql`, `docs/develop/test-data.md` 갱신)  
  - R-01 기타 방(선택, 흠 있음 + 전체만): 가까이 사진 `401011` 추가 → 사진 줄 12건  
  - R-04 퇴거 초안 방(흠 있음 + 전체만): 가까이 사진 `404007` 추가 → 퇴거 초안 사진 3장  
  - 기대값: R-01 진행판 필수 3/4·빠진 곳 BATHROOM·canConfirm=false는 그대로, R-04 퇴거 초안 필수 2/4  
  - 이미 확정·잠긴 기록의 전체 사진만 있는 흠 있음 공간(R-02 창문, R-03 창문·퇴거 욕실, R-04 입주 욕실)은 고치지 않음.  
    잠긴 사진 수·나란히 비교 기대값을 바꾸지 않으려는 결정이며, 이 공간들의 진행판을 다시 계산하면 채움 아님으로 나옴.  
    확정 판단은 확정 때 한 번 하므로 확정 결과에는 영향 없음.  
    프런트에서 확정된 기록의 최종확인 조회(`SealedPage`, MOVE_IN)를 R-04로 열면 필수 3/4로 보일 수 있음(MOVE_OUT 조회 화면은 해당 없음)(test-data.md 0장에 적음)  
- 시험: 도메인 규칙표 1, API(흠 있음 전체만 → 가까이 추가 → 확정 422 → 200, 흠 없음 가까이 1장) 2,  
  실제 DB 확정 재검사 1, 시드 기대값 2(`server/tests/test_seed_fill_db.py`)  
- **프런트 후속(데브-프론트 몫)**: `frontend/src/features/capture/selectors.ts`의 `isFilled`는 흠 있음을 가까이 사진만으로  
  채움 처리함. 전체 사진 없이 가까이만 찍은 경우 화면은 채움, 서버는 확정 422가 될 수 있으므로 전체 사진도 요구하도록 맞춰야 함.  
  또 최종확인의 `defectCount`는 서버가 흠 있음 공간 수, 화면이 가까이 사진 수라 값이 다를 수 있음(이번에 서버는 바꾸지 않음)

### BE-INT-04 required 차이 5건
yaml을 정본으로 응답 모델을 고침(yaml 수정 없음).

| 모델 | yaml | 고친 내용 |
|------|------|-----------|
| `ErrorResponse.traceId`(두 서비스) | 필수 | `str`(필수). 오류 본문을 만드는 두 곳이 항상 추적 번호를 채움 |
| `TenantLoginResponse.tokenType` | 필수 | 기본값 제거, 만드는 곳에서 `"Bearer"`를 명시 |
| `DeliveryResponse.replayed` | 필수 | 기본값 제거(만드는 곳은 이미 명시) |
| `RecordSummary.additionOpen·additionDeadline` | 선택 | `None` 허용·기본값 `None`. 서버는 계속 채워 보냄 |
| `LandlordStatusResponse.statusText` | 선택 | `None` 허용·기본값 `None`. 서버는 계속 채워 보냄 |

- 시험: `server/tests/test_compose_offline.py::test_openapi_required_fields_match_design_contracts`.  
  조립한 서버의 실제 `openapi()`에서 `-Output` 접미사를 뗀 스키마를 두 yaml과 비교해 required 차이 0건을 확인함(대조한 스키마 30개 넘음).  
  수정 전에 같은 대조 스크립트가 정확히 이 5건을 냈음  
- 참고: 응답 본문은 `model_dump`로 만들어 보내므로 필수 칸 변경이 실제 응답 모양을 바꾸지는 않음(문서 모양과 시험 기준만 yaml에 맞아짐)

## 2. 수정 파일

| 구분 | 파일 |
|------|------|
| record-service 코드 | `app/application/models.py`, `app/application/auth_service.py`, `app/application/capture_service.py`, `app/domain/capture_rules.py`, `app/domain/progress_rules.py` |
| delivery-service 코드 | `app/application/models.py`, `app/domain/landing_rules.py` |
| record-service 시험 | `tests/test_api_capture.py`, `tests/test_api_member_house.py`, `tests/test_domain_rules.py`, `tests/test_sql_repositories.py`, `tests/fakes.py` |
| delivery-service 시험 | `tests/test_domain_rules.py` |
| 서버 조립 시험 | `server/tests/test_compose_offline.py`, `server/tests/test_seed_fill_db.py`(새 파일) |
| 시드·문서 | `test-data/seed/01-record-service.sql`, `docs/develop/test-data.md`, `docs/develop/test/integration-issues.md`, `docs/develop/dev-result-record-service.md`(채움 정의 문장 갱신), 이 문서 |

## 3. 실제로 실행한 검증
환경변수는 `set -a; . ./.env; set +a`로 불러옴. 실제 PostgreSQL 포함.

| 명령 | 결과 |
|------|------|
| `record-service`: `pytest -q` | 80 passed (수정 전 73) |
| `delivery-service`: `pytest -q` | 67 passed (수정 전 66) |
| 루트: `record-service/.venv/bin/python -m pytest server/tests -q` | 36 passed (수정 전 33) |
| `record-service`: `ruff check .`, `ruff format --check .`, `mypy` | 통과 / 68 files formatted / no issues(48 files) |
| `delivery-service`: `ruff check app tests`, `mypy` | `app`·`tests`는 통과 / no issues(36 files) |
| `server`: `ruff check`, `ruff format --check`, `mypy` | 통과 / 8 files formatted / no issues(4 files) |
| `python3 test-data/load.py` 2회 연속 | 두 번 모두 적재 완료, 표별 건수 동일(`rec.photo` 62, `rec.record` 7, `rec.space_entry` 41 등), 계정 9명 확인 |

- `delivery-service`에서 `ruff check .`·`ruff format --check .`을 프로젝트 전체에 돌리면 `alembic/` 아래 기존 파일  
  (`env.py` import 순서, `0001_create_dlv_tables.py` 긴 줄·따옴표 서식)에서 실패함. 이번에 건드리지 않은 파일의 문제임  
- 스텁·TODO·FIXME·HACK는 추가하지 않음. 실제 S3·카카오 연동 시험은 하지 못함(기존 한계 그대로)
