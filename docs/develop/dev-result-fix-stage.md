# 수정 결과: 집주인 응답 단계 판정(PO-08·SP2-02)과 흠 건수 기준 통일(SP2-01 서버 쪽)

## 1. 응답 단계 판정 (delivery-service)

- 파일: `delivery-service/app/domain/stage_rules.py`
- 이전: 가장 나중에 남긴 응답 1건의 종류로 단계를 정함 → 방에 이의, 나머지 "받아 보았어요"로 마치면 ACKNOWLEDGED
- 이후: 곳(대상)마다 가장 나중 응답 1건을 현재 응답으로 보고, 그중 이의가 하나라도 있으면 OBJECTED, 없으면 ACKNOWLEDGED
  - 곳의 묶음 키: 전체(ALL) 1개 / 항목은 (처음·추가 구분, 추가 기록 번호, 공간). 사진 단위 응답은 그 공간에 합침
  - 같은 공간에서 이의 뒤 받아 보았어요가 오면 그 공간은 나중 응답을 따름. 반대(확인 뒤 이의)도 같음
  - 응답 시각이 기준이며 줄 순서와 무관
  - 전체(ALL) 응답은 별도 키로 둠. 전체 확인이 공간별 이의를 덮지 않음(이의가 가려지지 않도록 보수적으로 정함)
- 계약 yaml(수정 안 함)의 stage 열거값·응답 모양은 그대로임

### 6단계 정의와의 관계
- yaml 열거 설명 "OBJECTED(다른 의견 있음)" 및 스키마 설명과는 일치함(이의가 있으면 OBJECTED)
- yaml `getLandlordStatus` 설명 215행 "응답 단계는 최신 응답 줄 기준"과는 달라짐. 이제 "곳마다 최신 응답 기준, 이의 우선"임.
  이 문장은 yaml 수정 금지라 그대로 두었으며, 다음 설계 갱신 때 문구 정정이 필요함 `[확인 필요]`
- 응답 줄 목록(`responses`)·`canFixLink`·`statusText` 문구 틀은 바뀌지 않음

## 2. 흠 건수 기준 통일 (서버 쪽)

기준: "흠 있음 상태 공간의 가까이(CLOSE) 사진 수". 가까이 사진이 없는 흠 있음 공간은 1건. 흠 없음·해당 없음 공간의 가까이 사진은 세지 않음.
`capture_rules.py` 61~68행(흠 없음 공간에도 사진 허용)은 계약이라 그대로임.

| 위치 | 이전 | 이후 |
|------|------|------|
| `delivery-service/app/application/link_service.py` `collect_defects` (메시지 초안의 "흠 N건") | 이름표·글이 달린 사진마다 1건(전체 사진 포함) | 흠 있음 공간의 가까이 사진마다 1건. 이름표·글은 그 가까이 사진 것 |
| `record-service/app/domain/progress_rules.py` `defect_count` 신설 → `progress_service.get_final_check`의 `defectCount` | 흠 있음 공간 수 | 위 기준의 건수 |

- 서버에 다른 흠 건수 계산은 없음(임대인 첫 화면·열람 응답은 건수를 주지 않고 프론트가 셈).
- 결과 변화 예: 시드의 방(가까이 2장)·욕실·창문(가까이 없음) 등은 건수와 이름이 달라질 수 있음. 시드 SQL은 바꾸지 않았고 단계는 저장하지 않아 재적재가 필요 없음.

### 프론트가 맞춰야 할 기준 (frontend/는 건드리지 않음)
- 임대인 기록 화면(`RecordView`)·진행판·최종확인: "흠 N건" = 흠 있음 상태 공간의 가까이 사진 수(없으면 공간당 1건)
- 흠 이름표·글 표시도 흠 있음 공간의 가까이 사진 기준. 흠 없음 공간의 가까이 사진은 흠으로 세거나 "흠 사진"으로 라벨링하지 않음
- 서버가 주는 값과 일치해야 하는 곳: 메시지 초안의 `defectCount` 문구, 최종확인 `defectCount`
- 임차인 상태 화면 맨 위 문장은 서버 `statusText`를 쓰면 되고, `stage=OBJECTED`면 "링크를 연 계정이 다른 의견을 남겼어요"가 나옴

### 지시와 다른 점 / 영향 확인
- 최종확인 `defectCount`의 뜻이 "흠 있음 공간 수"에서 "가까이 사진 수 기준 건수"로 바뀜(계약 yaml에는 뜻 설명이 없고 예시값 3만 있음).
  frontend/src에서 이 서버 값을 화면에 쓰는 곳은 없음(`SealedPage`·`BoardPage`·`ReviewPage`는 `selectors.defectCount`로 자체 계산, 서버 값은 시험 가짜 데이터에만 나옴).
  문구는 "흠 N건"(건)이므로 새 기준이 문구와 맞음. 계약 시험(`test/design-contract`)은 키·숫자 형식만 보고 값은 단언하지 않음
- 지시는 "흠 있음 공간의 가까이 사진 수"였으나, 가까이 사진이 0장인 흠 있음 공간을 0건으로 세면 흠이 사라져 보여 1건으로 셈(추가한 규칙)
- 메시지 초안은 전에 전체 사진에 붙은 이름표·글도 흠으로 실었으나 이제 가까이 사진 것만 실음(방 "긁힘"이 전체 사진에만 있으면 초안에서 빠짐)
- 시드의 단계: 기록 R03은 전체 확인만(ACKNOWLEDGED 유지), R04는 전체 확인 뒤 욕실 이의(OBJECTED 유지). 이의·확인이 섞여 단계가 바뀌는 시드 기록은 없음.
  `test/api/run_delivery.py`의 R03·R04 기대값과 `frontend`의 "흠 N건" 단언은 서버 값과 무관해 영향 없음(실행은 하지 않음)

## 3. 시험

- 추가: `delivery-service/tests/test_domain_rules.py` 3건(이의→나머지 확인=OBJECTED, 같은 공간 재확인=ACKNOWLEDGED·반대·시각 기준, 확인만/이의만/전체 응답),
  `test_services.py` 1건(서비스 경로: 이의 → 전체 확인 → OBJECTED → 같은 공간 재확인 → ACKNOWLEDGED),
  `test_defect_fixes.py` 1건(흠 수집 기준), `record-service/tests/test_domain_rules.py` 1건(`defect_count`)
- 결과: delivery-service 83 passed, record-service 94 passed, server 38 passed
- ruff: 두 서비스 `app`·`tests` 통과, mypy app 통과(delivery 36개·record 48개 파일)
- 참고: delivery-service에서 `ruff check .` 전체는 기존 alembic 파일의 정렬·줄 길이 3건이 남음(이번 수정과 무관, 손대지 않음)
- 하지 않은 것: 서버를 띄운 화면 확인, 동시 요청 시험은 하지 않음. 시드 변경이 없어 2회 적재는 다시 하지 않음
