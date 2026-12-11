# 종합 개발 계획서 — 프론트엔드 영역 초안

- 단계: 개발 Phase 1 / Step 1-1 (종합 개발 계획 수립, frontend-developer 담당 6 ~ 9번)  
- 작성: 강도윤/데브-프론트 / 2026-12-11 / 상태: 초안(architect 통합 전)  
- 가이드: `/Users/kyung/plugins/npd/resources/guides/develop/dev-plan.md` (섹션 5·6·7·10-5의 프론트 부분 서식 준수)  
- 이 문서는 문서만 다룸. 코드·이미지는 만들지 않았고 시크릿 값은 적지 않음  
- 표기: `[확인 필요]` = 근거 자료로 못 정한 것, `[제안]` = 이 초안의 판단, `[추정]` = 측정 없이 어림한 값  

---

## 0. 작성 근거와 한계

### 0-1. 읽은 자료

| 자료 | 읽은 범위 |
|------|---------|
| `prototype-v2-fixed/` | `index.html`·`README.md`·`CHANGES.md` 전체. `app.js`는 STEPS·seed·`R.*`·`overlay` 중심(전체 정독 아님) |
| `landlord-web/` | `README.md`·`site/index.html`·`project/app/landlord.js`(화면·시나리오·시트·버튼 동작)·`tokens.json` 색 일부 |
| API 명세 | `record-service-api.yaml`·`delivery-service-api.yaml`의 경로·operationId·스키마 필드명 전수, 설명문은 프론트에 닿는 부분 |
| 설계서 | `high-level-architecture.md` 6.1.2·10장 일부·13.1(ADR)·14장·15장, `external-integrations.md` 일부, 외부 시퀀스 01·02·06 |
| 기획 | `userstory.md` 6장(MoSCoW 표), `화면목록.md` 1 ~ 2장, `uiux.md` 목차·7장(접근성)·15장, `style-guide.md` 2장 색 |
| `AGENTS.md` | `### develop` 절(PLATFORM=REACT, FRONTEND_PORT=3000, 개발 범위) |

- 외부 시퀀스 03·04·05·07·08·09, 내부 시퀀스 전체, 클래스·데이터 설계서는 이번 단계에서 읽지 않음(프론트 계약은 API 명세 기준)  
- `uiux.md`의 와이어프레임 본문(4장)과 `app.css` 본문은 읽지 않음. 화면 목록은 프로토타입 코드에서 뽑았고 와이어프레임과 대조하지 않음  
- 프로토타입을 브라우저에서 실행하거나 캡처하지 않음. 아래 인벤토리는 코드 읽기 결과임  
- 라이브러리 판은 2026-12-11에 `npm view`로 조회한 최신 값. Capacitor 카메라 옵션은 Context7 문서로 확인함  

### 0-2. 프론트엔드 설계서 부재

- 가이드가 입력으로 지정한 `docs/design/frontend/*.md`(`uiux-design.md`, `api-mapping.md`)는 **존재하지 않음**(디렉터리 없음 확인)  
- 대체 입력: 프로토타입 HTML·JS 전수(위 표) + API 명세 2개 + `uiux.md`·`화면목록.md`  
- 이 때문에 가이드 7번(페이지 목록)·8번(API 매핑)은 이 문서 5장이 직접 만든 것이며, 설계서의 검증을 받은 값이 아님  

### 0-3. 개발 범위 (프론트 해당분)

- **선택된 개발 단계**: Phase 1 MVP + Phase 2 중 코드 항목(React 전환, 쓰기 Valet Key, Rate Limiting 대응). 설계서 14.1 기준  
- **범위 요약**: 임차인 앱(입주 촬영 → 확정 → 전달 → 추가 기록 → 퇴거 촬영 → 비교) + 임대인 웹(링크 → 로그인 → 열람 → 응답)  
- **제외 범위**: AI 화면(MVP에 AI 없음. 비교는 나란히 놓기만), 인프라 설정 항목(다중 AZ·자동 확장·WAF·IaC), Phase 3(SQS·캐시)  
- Phase 2 코드 항목이 프론트에 미치는 일: 쓰기 Valet Key → 사진 올리기 경로 교체(7장 FE-D06), Rate Limiting → 429 안내  

---

## 5. 프론트엔드 범위

### 5-1. 빌드 대상

| 대상 | 사용자 | 배포 | 진입 주소 | 비고 |
|------|-------|------|---------|------|
| 임차인 앱 | 임차인 | React 빌드를 Capacitor로 감싼 안드로이드 APK | 앱 안(`https://localhost`) | HLA 10장: CI가 APK 빌드·서명 |
| 임대인 웹 | 임대인 | React 빌드(정적) → S3 + CloudFront | `/l/{링크 값}` | Capacitor 코드 포함 금지(HLA 6.1.2) |

- 코드베이스는 1개, 빌드 대상 2개를 기본안으로 제안함(7장 FE-D02)  
- 임차인 앱 안의 "집주인 화면으로 보기"(`getOwnerPreview`)는 임대인 웹과 같은 화면 부품을 씀(앱이 웹 부품을 가져다 쓰는 방향만 허용)  

### 5-2. 임차인 앱 페이지

- 프로토타입 화면 열은 `prototype-v2-fixed/index.html` 안의 화면 id(`A.jump('id')`)임. 화면별 HTML 파일은 없음(한 파일 SPA)  
- 우선순위: `userstory.md` 6장 MoSCoW 등급(M 꼭, S 되도록, C 여유 있으면). 한 페이지에 등급이 섞이면 괄호로 나눔  
- 같은 API라도 `uploadPhoto`·`setSpaceStatus`·`confirmRecord`는 기록 시점(`phase`: 입주·추가·퇴거) 값만 바꿔 재사용함  

| 페이지 | 프로토타입 화면 | 주요 기능 | 연동 API(operationId) | 우선순위 |
|------|------|------|------|------|
| T-01 로그인 | `welcome` | 카카오 웹 로그인, 딥링크 복귀, 동의 | `loginTenantWithKakao` | M |
| T-02 입주 정보 | `house` | 주소·동호수·입주일(+퇴거 예정일) | `createRecordWithHouseInfo` | M |
| T-03 먼저 볼 곳 | `guide` | 정적 안내 6가지 | 없음 | S |
| T-04 진행판 | `home` `home3` `homenone` | 공간 목록, 다음 찍을 곳, 이어 하기 | `getProgressBoard`, `getLandlordStatus` | M |
| T-05 공간 촬영 | `camera` `camerakitchen` `camA` `camAsheet` | 앱 카메라, 5장, 다시 찍기, 주방 없음 | `uploadPhoto` | M |
| 〃 |  |  | `deleteDraftPhoto`, `setSpaceStatus` |  |
| T-06 흠 있나요? | `spacecheck` `checkB` | 흠 있음·없음 한 번 고르기 | `setSpaceStatus` | M |
| T-07 상세 기록 | `detail` | 100자 글, 흠 이름표 | `saveDefectDetail` | M |
| T-08 최종확인 | `review` `reviewnone` | 채운 곳·빠진 곳·해당 없음 확인 | `getFinalCheck` | M |
| T-09 확정 | `sealed` + O-01 | 확정·잠금, 덧붙이기 마지막 날 | `confirmRecord` | M |
| T-10 메시지 보내기 | `message` + O-02·O-03 | 링크·초안, OS 공유, 보냈다고 남기기 | `getOrCreateShareLink`, `recordDelivery` | M |
| T-11 집주인 상태 | `status` `status2` + O-04 | 보냄·열람·응답, 링크 고치기, 미리보기 | `getLandlordStatus` | M(링크 고치기 S) |
| 〃 |  |  | `reissueShareLink`, `unbindLinkViewer`, `getOwnerPreview` |  |
| T-12 기록 모아 보기 | `archive` `archivefresh` + O-07 | 공간별 사진첩, 크게 보기 | `getMyRecords`, `issueOriginalReadUrl` | M |
| T-13 추가 기록 | `addrec` | 입주 7일 안 덧붙이기, 2번째 전달 | `uploadPhoto`, `registerAddition` | M(2번째 전달 S) |
| 〃 |  |  | `getOrCreateShareLink`, `recordDelivery` |  |
| T-14 내 정보·설정 | `settings` + O-08 ~ O-11 | 퇴거 예정일·알림, 방침, 탈퇴, 로그아웃 | `changeMoveOutDate` | M(알림) S(그 외) |
| T-15 퇴거 알림 진입 | `notify` | 예약 알림 탭 → 퇴거 진행판(화면 아님) | 없음(휴대폰 알림) | M |
| T-16 퇴거 진행판 | `outhome` | 퇴거 체크리스트 | `getProgressBoard` | M |
| T-17 퇴거 촬영 | `outcam` `outcamoff` `outcambig` + O-13·14 | 겹쳐 보기, 퇴거 확정 | `uploadPhoto`, `setSpaceStatus` | M(겹침 S) |
| 〃 |  |  | `confirmRecord` |  |
| T-18 입주·퇴거 비교 | `compare` `comparewear` + O-16 | 같은 공간 나란히, 통상 손모 안내 | `getMoveInOutComparison` | M(손모 C) |

| 페이지 | 라우트 |
|------|------|
| T-01 ~ T-03 | `/welcome` · `/house` · `/guide` |
| T-04 ~ T-09 | `/record` · `/record/shoot/:space`(T-05·06) · `.../detail`(T-07) · `/record/review` · `/record/sealed` |
| T-10 ~ T-11 | `/share` · `/status` |
| T-12 ~ T-14 | `/archive` · `/archive/add` · `/settings` |
| T-16 ~ T-18 | `/moveout` · `/moveout/shoot/:space` · `/compare/:space` |

- 화면목록 앱 15장은 T-06·T-16을 뺀 나머지 15개 페이지에 대응함. T-06(`spacecheck`)·T-16(`outhome`)이 중간 화면 추가분임  
- PDF 내보내기(UFR-REC-240, C)는 프로토타입에 버튼만 있고 안내 글만 뜸 → 이번에 만들지 않음  

### 5-3. 임대인 웹 페이지

- 프로토타입 화면 열은 `landlord-web/project/app/landlord.js`의 화면 키(`link`·`blocked`·`view`·`respond`·`answered`)  
- 같은 5장이 `prototype-v2-fixed`에도 휴대폰 틀 안 미리보기로 있음(`link`·`linkphone`·`blocked`·`view`·`viewnone` 등)  

| 페이지 | 프로토타입 화면 | 주요 기능 | 연동 API(operationId) | 우선순위 |
|------|------|------|------|------|
| L-01 링크 첫 화면 | `link` `linkphone` | 로그인 전 6줄, 카카오 로그인 | `openShareLink`, `startLandlordLogin` | M |
| 〃 |  |  | `recordLoginEvent` |  |
| L-02 열 수 없음 | `blocked` | 다른 계정이 연 링크·닫힌 링크 안내 | 오류 `LINK_BOUND_TO_OTHER_ACCOUNT`, `LINK_UNAVAILABLE` | M |
| L-03 기록 열람 | `view` `viewnone` | 처음 기록·추가 기록 읽기, 본인 미리 보기 | `viewSharedRecord` | M |
| L-04 확인·다른 의견 | `respond` + O-12 | 항목별 응답, 의견 글·사진 붙이기 | `submitLandlordResponse`, `uploadObjectionPhoto` | M(의견 S) |
| L-05 응답 완료 | `answered` + O-06 | 내 응답 다시 보기, 바꾸기(줄 그어 남김) | `viewSharedRecord`, `submitLandlordResponse` | M |

| 페이지 | 라우트 |
|------|------|
| L-01 | `/l/:linkToken` (서버 복귀 주소와 같음) |
| L-02 | L-01·L-03의 오류 상태(별도 라우트 없음) |
| L-03 ~ L-05 | `/l/:linkToken/record` · `/respond` · `/done` |

- 로그인 뒤 돌아오는 주소는 서버가 `/l/{링크 값}?login=ok|fail`로 고정함(`handleLandlordKakaoCallback`). 프론트는 이 주소만 받음  
- 같은 URL에서 `login=ok` → `viewSharedRecord` 호출 → 성공이면 `/record`로 이동, 403·404면 L-02 상태로 그림(FE-D09)  

### 5-4. 프로토타입에 없지만 계약상 필요한 화면·상태(신규)

| # | 필요한 것 | 근거 | 걸리는 페이지 | 비고 |
|---|---------|------|------------|------|
| N-01 | 만 14세 확인·수집 동의 체크 | `TenantLoginRequest.consent` 3필드 필수 | T-01 | 프로토타입 첫 화면에 체크칸 없음 |
| N-02 | 사진 상태: 올리는 중·올라감·아직 안 올라감·지문 불일치("다시 찍어 주세요") | uiux 6.6, `hashMatch` | T-04·05·12 | 프로토타입 범위 밖 |
| N-03 | 이어 하기: `nextScreen`(집 정보·진행판·모아 보기), `draftRecordId` 분기 | `TenantLoginResponse` | T-01 | 프로토타입은 항상 집 정보로 감 |
| N-04 | 확정 조건 미충족(422 `CONFIRM_REQUIREMENTS_UNMET`) 시 다시 올릴 공간 안내 | `confirmRecord` 422 | T-08·T-09 | |
| N-05 | 덧붙이기 기간 없음·마감(`ADDITION_PERIOD_ENDED`) 안내 | `getFinalCheck` 등 | T-08·T-13 | 프로토타입 범위 밖 |
| N-06 | 로그인 실패·취소(앱 401 `KAKAO_AUTH_FAILED`, 웹 `login=fail`) 화면 | API 오류 정의 | T-01·L-01 | 웹은 토스트만 있음 |
| N-07 | 인터넷 끊김·503·세션 만료(401) 공통 안내 | API 공통 오류 | 전체 | |
| N-08 | 응답 없음 5일 지남 상태(`VIEWED_NO_RESPONSE`) 문구 | `LandlordStage` | T-11 | 프로토타입 범위 밖 |
| N-09 | 퇴거 비교의 "입주 기록 없음"·추가 기록 칸 | `ComparisonPair.noMoveInRecord`, `additions` | T-18 | 프로토타입은 공간 탭 4개만 |
| N-10 | 퇴거 기록 시작 버튼(알림을 끈 사람의 입구) | uiux 15장 #6 미해결 | T-04·T-14 | `[확인 필요]` 도그냥 |

### 5-5. 안내창·오버레이 인벤토리(`A.*` 중 `overlay()`를 여는 16개)

| ID | 프로토타입 동작 | 내용 | React 처리 | 연동 API |
|----|--------------|------|-----------|---------|
| O-01 | `askSeal` | 확정 확인 시트 | `Sheet` | `confirmRecord` |
| O-02 | `share` | 공유하기 시트(OS 공유창 모형) | OS 공유창(`@capacitor/share`), 자체 시트 없음 | 없음 |
| O-03 | `shared` | "집주인에게 보내셨나요?" | `Dialog` | `recordDelivery` |
| O-04 | `trouble` | 링크에 문제가 있나요? | `Sheet` | `reissueShareLink`, `unbindLinkViewer` |
| O-05 | `kakao` | 카카오 로그인 시험 시트(웹) | 만들지 않음. 실제 카카오 화면으로 이동 | `startLandlordLogin` |
| O-06 | `change` | 응답 바꾸기 | `Sheet`(웹·앱 미리보기 공용) | `submitLandlordResponse` |
| O-07 | `viewer` | 사진 크게 보기(이름표·메모·보관 시각) | `Sheet` | `issueOriginalReadUrl` |
| O-08 | `moveOut` | 퇴거 예정일 바꾸기 | `Sheet` | `changeMoveOutDate` |
| O-09 | `noti` | 알림 허락 요청 | 앱 설명 한 줄 + OS 허락창 | 없음(`LocalNotifications`) |
| O-10 | `privacy` | 개인정보 처리방침 요약 | `Sheet`(정적) | 없음 |
| O-11 | `leave` | 탈퇴 두 번 확인 | `Dialog` | 없음(API 부재, 부록 A-02) |
| O-12 | `opinion` | 다른 의견 글·사진 | `Sheet` | `uploadObjectionPhoto`, `submitLandlordResponse` |
| O-13 | `outSeal` | 퇴거 확정 시트 | `Sheet` | `confirmRecord`(MOVE_OUT) |
| O-14 | `bigIn` | 입주 사진 크게 보기(퇴거 촬영) | `Sheet` | 없음(진행판 사진) |
| O-15 | `lookSheet` | 먼저 볼 곳 6가지 | `Sheet`(정적) | 없음 |
| O-16 | `wear` | 통상 손모 안내 | `Sheet`(정적, C) | 없음 |

- 이 밖에 "확정하는 중" 로딩(`loading()`)과 토스트 약 20곳. 로딩은 `confirmRecord`가 느릴 때를 위한 것이며 같은 요청 키로 버튼 중복을 막음  
- `landlord-web`에는 시트 4종(카카오·의견·바꾸기·방침)과 토스트가 있음. 위 O-05·O-06·O-10·O-12와 같은 부품임  

### 5-6. 프로토타입 화면 상태 전수표(`prototype-v2-fixed` STEPS 37줄)

- 집계: 앱 화면 30줄(`ch` 1·3) + 임대인 화면 7줄(`ch` 2) = 37줄. 이 중 별도 라우트는 임차인 17·임대인 5, 나머지는 상태·오버레이임  
- 화면 id를 빠짐없이 적어 Phase 3 / Step 4 커버리지 검증에 씀  

| STEPS id | 대상 | React 라우트·상태 |
|----------|------|-----------------|
| `welcome` | 앱 | T-01 |
| `house` | 앱 | T-02 |
| `guide` | 앱 | T-03 |
| `home` | 앱 | T-04 기본 |
| `home3` | 앱 | T-04 상태(필수 3곳 채움, 데이터만 다름) |
| `homenone` | 앱 | T-04 상태(주방 없음으로 채움) |
| `camera` | 앱 | T-05 |
| `camerakitchen` | 앱 | T-05 상태(주방, "주방 없음" 칩) |
| `spacecheck` | 앱 | T-06 |
| `camA` | 앱 | T-05와 같은 렌더러(채택 A안 표시용) |
| `camAsheet` | 앱 | T-05 + O-15 |
| `checkB` | 앱 | T-06과 같은 렌더러(채택 B안 표시용) |
| `detail` | 앱 | T-07 |
| `review` | 앱 | T-08 |
| `reviewnone` | 앱 | T-08 상태(주방 없음) |
| `sealed` | 앱 | T-09 |
| `message` | 앱 | T-10 |
| `status` | 앱 | T-11 기본 |
| `link` | 웹 | L-01 |
| `linkphone` | 웹 | L-01 상태(전화번호 로그인 안내) |
| `blocked` | 웹 | L-02 |
| `view` | 웹 | L-03 |
| `viewnone` | 웹 | L-03 상태(주방 없음) |
| `respond` | 웹 | L-04 |
| `answered` | 웹 | L-05 |
| `status2` | 앱 | T-11 상태(응답 도착) |
| `archive` | 앱 | T-12 |
| `archivefresh` | 앱 | T-12 상태(방금 남긴 추가 기록) |
| `addrec` | 앱 | T-13 |
| `settings` | 앱 | T-14 |
| `notify` | 앱 | T-15(화면 아님, 잠금 화면 모형) |
| `outhome` | 앱 | T-16 |
| `outcam` | 앱 | T-17 |
| `outcambig` | 앱 | T-17 + O-14 |
| `outcamoff` | 앱 | T-17 상태(겹쳐 보기 끔) |
| `compare` | 앱 | T-18 |
| `comparewear` | 앱 | T-18 + O-16 |

- `app.js`에는 `R.outpreview`(퇴거 촬영 전 큰 사진 화면)가 남아 있으나 `CHANGES.md`에 따라 STEPS에서 뺌 → 만들지 않음  
- 기능 단위로 본 화면 번호(`화면목록.md` 1 ~ 20)와 위 id의 대응은 `README.md` 3장 표와 같음  

### 5-7. 프로토타입 경로 선택 근거

- **프로토타입 경로(`{PROTOTYPE_DIR}`)**: `docs/plan/design/uiux/prototype-v2-fixed/` (하위 모든 파일 참조)  
- 후보: `docs/plan/design/uiux/prototype`, `prototype-v2`, `prototype-v2-fixed` (3개)  

| 판단 순서 | 결과 |
|---------|------|
| 1. 이름에 `final`·`최종` 포함 | 해당 없음(세 후보 모두 없음. `fixed`는 `final`이 아님) |
| 2. 버전·차수 최대 | `prototype`(v1) 탈락. `prototype-v2`와 `prototype-v2-fixed`는 같은 v2라 가려지지 않음 |
| 3. 최종 수정 시각 최신 | `-v2-fixed`: `index.html` 12-10 15:45, `app.js` 12-10 09:48 / `-v2`: `app.js` 12-09 17:32 |
| 4. 사용자 확인 | 불필요(3단계에서 가려짐) |

- 참고: `prototype-v2/README.md`(12-10 09:53)는 `-v2-fixed/app.js`(09:48)보다 늦게 고쳐졌으나, 폴더 전체의 가장 늦은 수정은  
  `-v2-fixed/index.html`(15:45)이고 화면 코드(`app.js`)도 `-v2-fixed`가 더 새로움  

- 설계서 대조: `high-level-architecture.md` 6.1.2 표가 `prototype-v2-fixed`를 이름으로 지정함 → 규칙 결과와 일치  
  - 13장 ADR-011과 14장은 "기존 프로토타입"이라고만 적고 경로를 적지 않음. 경로 지정은 6.1.2뿐임  
- `prototype-v2-fixed/README.md`는 `prototype-v2` 시절 문구가 남아 있음(주소·재배포 절 포함). 화면 계약은 `CHANGES.md`가 더 최신임  
- **임대인 웹**: 설계서 6.1.2는 "같은 프로토타입의 임대인 화면"이라고 적어 `prototype-v2-fixed`의 `ch 2` 화면 7줄을 가리킴.  
  그러나 웹 전용 화면은 `landlord-web/`(12-09 18:36 작성)에 따로 있고, 필수 공간이 3곳이라 12-10 수정(4곳)이 반영되지 않음(부록 A-10)  
  - `[제안]` 레이아웃·부품 구조는 `landlord-web/`, 항목·문구·분기(필수 4곳, 주방 없음, 전화번호 안내)는 `prototype-v2-fixed` 기준  
  - `[확인 필요]` 도그냥·클로니: 임대인 웹의 최종본을 위 제안대로 합쳐도 되는지  

---

## 6. 개발 순서 (Phase별, 프론트엔드 부분)

### Phase 1: 환경 구성

- 저장소: `frontend/` 폴더 신설(현재 저장소에 없음). Vite + React + TypeScript, 포트 3000(`FRONTEND_PORT`)  
- 빌드 대상 2개: 임차인(Capacitor용), 임대인(S3용). 임대인 빌드에 Capacitor 가져오기 0건을 검사하는 확인 단계 추가  
- API 타입: 두 yaml에서 타입 생성(`openapi-typescript`). 계약이 바뀌면 생성 결과 차이로 알아챔  
- 개발 서버: `/api`를 서버(`localhost:8000`)로 넘기는 프록시 → 임대인 웹의 `bj_session` 쿠키(Path=/api, SameSite=Lax)가 같은 출처에서 동작  
- 서버가 없을 때: Prism Mock(두 yaml)에 붙임. 포트·실행은 백엔드·DevOps와 조율 `[제안]`  
- Capacitor 프로젝트 생성(`android`), `capacitor.config`의 앱 ID·딥링크 주소는 `[확인 필요]`(7장 FE-D08)  
- 공통 부품: 색·글자 토큰(프로토타입 `app.css` 변수), `Icon`, `Button`, `Chip`, `Sheet`, `Dialog`, `Toast`, `AppBar`  
- 환경변수 파일은 `.env.example`만 저장소에 둠(실제 값 기록 금지)  
- APK 빌드 환경: 이 맥에는 자바(JDK)가 없음(`java -version` 실패 확인). HLA 10장대로 APK는 CI에서 만들고, 로컬은 웹 빌드·`cap sync`까지만 확인  

### Phase 2: API 계약 기반 병렬 개발

- 프론트엔드 페이지 개발 순서(12-14 한 바퀴에 필요한 것 먼저). 서버 없이 Mock으로 진행  

| 순서 | 페이지·작업 | 이유 | 규모 `[추정]` |
|:---:|-----------|------|:----------:|
| 1 | 공통 부품·API 클라이언트·라우터 뼈대 | 모든 화면이 기댐 | M |
| 2 | 카메라 스파이크(실기기): 인앱 카메라 vs 시스템 카메라 | 가장 큰 불확실성. 결과에 따라 T-05·T-17 구조가 바뀜 | S |
| 3 | L-01 ~ L-05 임대인 웹(Mock) | 서버·카카오 없이 화면 완성 가능. 한 바퀴의 반대편 | M |
| 4 | T-01·T-02(+N-01·N-03) 로그인·입주 정보 | 모든 기록의 시작. 카카오 앱 로그인은 도메인 확정 필요 | M |
| 5 | T-05·T-06·T-07 촬영·흠·상세 + 사진 처리 + N-02 | 핵심 가치(빠짐없이). 가장 큼 | L |
| 6 | T-04·T-08·T-09 진행판·최종확인·확정 | 핵심 지표(확정 수)가 여기서 생김 | M |
| 7 | T-10·T-11 보내기·집주인 상태 | "알렸다는 것까지" 한 바퀴의 연결부 | M |
| 8 | T-12·T-13 모아 보기·추가 기록 | M 등급. 추가 기록 사진은 5번 부품 재사용 | M |
| 9 | T-14·T-15 설정·퇴거 알림 예약 | 알림(M)은 5·6번 뒤 | M |
| 10 | T-16·T-17·T-18 퇴거 진행판·촬영·비교 | 한 바퀴 끝. 5번 부품 재사용 | M |
| 11 | S·C 항목(아래 컷 라인) | 시간이 남을 때만 | - |

- 컷 라인(시간이 모자랄 때 뺄 순서 `[제안]`): 손모 안내(C) → PDF(C, 이미 제외) → 탈퇴(S) → 겹쳐 보기(S) → 2번째 전달(S) →  
  이의 사진(S) → 먼저 볼 곳 화면(S, 정적이라 마지막까지 유지 가능) → 못 올린 사진 대기열(HLA 결정이나 앱 닫힘 대응이라 뒤로)  
- 열람 계정 풀기·새 링크 만들기는 M 목록에 "S 제안"으로 올라 있고 HLA 14.1은 빼도 되는 후보로 적음. 빼려면 팀 결정 필요 `[확인 필요]`  
- 병렬 작업 경계: 프론트는 yaml 계약과 Mock만 믿고 가고, 서버가 준비되는 대로 Phase 3에서 바꿔 끼움  

### Phase 3: 통합 연동

- Mock → 실서버 전환(`VITE_API_BASE_URL`만 교체). 임차인 앱은 `Authorization: Bearer`, 임대인 웹은 쿠키(`credentials` 같은 출처)  
- 카카오: 앱 로그인(딥링크)과 웹 로그인(302 복귀)을 각각 실기기·실주소로 확인. EXT-01 크리덴셜이 `미설정`이라 12-11 안에 받아야 함  
- 사진: 서버 경유 올리기 실측(NFR-01 5초), 읽기 주소 600초 만료 뒤 같은 조회 재호출  
- S3 읽기 주소 CORS: `<img>` 표시만이면 불필요, 캔버스에 그리면 필요 `[확인 필요]` DevOps  
- CORS: 앱 출처 `https://localhost`의 `Authorization`·`Idempotency-Key`·multipart 허용 확인(HLA 6.1.2)  
- 앱 빌드: CI APK 서명 키 보관 담당 지정 필요(HLA 확인 필요 7번)  
- Phase 2 코드 항목: 쓰기 Valet Key가 들어오면 `uploadPhoto` 호출부만 교체(7장 FE-D06의 올리기 포트), Rate Limiting의 429는 `Retry-After` 안내  

### Phase 4: 테스트 및 QA (프론트 부분)

- 단위·부품: Vitest + Testing Library. 사진 처리(축소·EXIF 제거·지문값), 요청 키 재사용, 응답 줄 그음 표시, 상태 문구 매핑  
- E2E: Playwright(`TEST_MODE: AUTO`)로 임대인 웹 한 바퀴(Mock) + 접근성 검사(`@axe-core/playwright`)  
- 접근성 기준(NFR-06): 글자 200% 확대, 누르는 칸 44px, 글자 대비 4.5:1  
- 실기기(삼성) 시험: 위치값 0건, 앱·서버 지문값 일치, 긴 변 2,560px, 앱 안 카메라로만 촬영(사진첩 선택 불가), 딥링크 복귀, 알림 예약·재예약  
- 신뢰 훼손 시나리오의 화면 쪽 확인: 확정 뒤 수정 버튼 없음, 응답 지우기 버튼 없음, 확정 중 버튼 연타 → 1건  

### 일정 위험 (12-14 한 바퀴까지 3일, 정직한 평가)

| # | 위험 | 영향 | 완화 |
|---|------|:---:|------|
| R1 | React 전면 재작성이 3일에 안 들어갈 수 있음 | 높음 | 마크업·CSS 재사용, 컷 라인, 12-12 점검 |
| R2 | 인앱 카메라(안내 글·겹쳐 보기)가 실기기에서 안 될 수 있음 | 높음 | 12-11 스파이크, 안 되면 시스템 카메라 |
| R3 | 카카오 앱 돌아올 주소·도메인 미정으로 T-01이 막힘 | 높음 | 12-11 결정, 그동안 Mock 로그인 |
| R4 | 이 맥에서 APK를 못 만들어 실기기 확인이 CI에 묶임 | 중간 | PC 브라우저 확인 + 12-12 첫 CI APK |
| R5 | 임대인 웹 원본 두 벌(3곳 vs 4곳)이 어긋나 재작업 | 중간 | 12-11 최종본 확정 |
| R6 | 프론트 담당 인원·시간이 이 계획의 입력에 없음 | - | architect 통합 때 시간표로 환산 |

- R1 근거: ADR-011이 "3일 안에 화면 틀을 바꿀 시간이 없다"며 미룬 일을 사용자 결정으로 되돌림.  
  규모는 화면 17+5, 안내창 16, 신규 상태 10, 호출 26개. 시간은 측정하지 않았고 `[추정]`임  
- R2 근거: HLA는 `Camera.getPhoto`로 정했으나 이는 시스템 카메라를 띄워 안내 글·겹침을 올릴 수 없음(FE-D06)  
- R3 근거: HLA 15.1 첫 위험, 앱용 돌아올 주소 모양은 "개발 단계에서 확정"으로 남아 있음  
- R4 근거: `java -version` 실패 확인, CI 파이프라인은 아직 없음  
- **12-12 저녁 점검(제안)**: 임대인 웹 L-01 ~ L-05와 임차인 T-01 ~ T-09가 Mock으로 끝까지 도는지 확인.  
  못 돌면 ADR-011 원안(프로토타입에 API 호출만 붙임 + Capacitor)으로 되돌릴지 사용자에게 다시 묻기.  
  되돌리는 비용은 그 시점에 가장 작음  

---

## 7. 아키텍처 결정사항 (ADR 요약, 프론트 제안)

- 아래는 제안이며 `high-level-architecture.md` 13.1에 반영되기 전까지 확정이 아님  
- **ADR-011은 대체 대상**: "8회차까지 기존 HTML·CSS·JS + Capacitor, React 전환은 Phase 2 판단" → 사용자 결정(2026-12-11)으로  
  React 우선. 새 ADR(제안 번호 ADR-016)로 기록하고 ADR-011 상태를 "대체됨"으로 바꿈.  
  Capacitor로 감싸기와 사진 처리의 웹 Canvas 확정은 유지  
- 연쇄 수정 필요 문서: 6.1.2 표, 14.1 Phase 2의 "React 전환 판단", 14.2 기능 마이그레이션 문구, 10장 CI 표의 웹·앱 폴더 경로  

| ID | 결정 | 제안(요약) | 영향 범위 |
|----|------|----------|---------|
| FE-D01 | 프레임워크·언어 | React 19 + Vite + TypeScript | 프론트 전체 |
| FE-D02 | 임차인·임대인 빌드 분리 | 한 프로젝트, 진입점 2개(`VITE_TARGET`) | 프론트, CI |
| FE-D03 | 라우팅 | `react-router`, 임대인 `/l/:linkToken` 고정 | 프론트, DevOps |
| FE-D04 | 상태관리 | TanStack Query(서버) + Zustand(초안·UI) | 프론트 |
| FE-D05 | API 클라이언트 | yaml에서 타입 생성 + 얇은 `fetch` 래퍼 | 프론트 |
| FE-D06 | 카메라·사진 처리 위치 | 인앱 카메라 스파이크 후 채택, 실패 시 시스템 카메라 | T-05·T-17, 서버 |
| FE-D07 | Capacitor 플러그인 | app·browser·local-notifications·filesystem·share·preferences | 앱 |
| FE-D08 | 앱 카카오 로그인 | 앱이 인가 주소를 만들고 딥링크로 복귀 | T-01, 카카오 콘솔 |
| FE-D09 | 임대인 웹 로그인 | 인가 주소로 이동 → `/l/{값}?login=` 복귀 처리 | L-01 |
| FE-D10 | 토큰 보관(앱) | Preferences(MVP), 암호화는 Phase 2 후보 | T-01, 보안 |
| FE-D11 | 못 올린 사진 대기열 | HLA 결정(Filesystem) 유지, 컷 라인 뒤쪽 | 앱 |
| FE-D12 | 퇴거 알림 | 로컬 알림 3건 예약, 변경 시 취소 후 재예약 | T-14·T-15 |
| FE-D13 | 스타일 | 프로토타입 `app.css` 이식, 색 기준은 남색 | 프론트 전체 |
| FE-D14 | 글꼴·아이콘 | 글꼴 번들 포함, 아이콘은 `Icon` 부품 | 앱·웹 |
| FE-D15 | 분석 스크립트(GTM) | 임대인 웹 `/l/*`에는 넣지 않기 | L-01 ~ L-05 |
| FE-D16 | 테스트 도구 | Vitest·Testing Library·Playwright·axe·Prism | Phase 4 |

### 결정별 사유와 대안

- **FE-D01**: API 타입을 yaml에서 만들어 계약 어긋남을 컴파일에서 잡음. 프로토타입이 JS라 이식 초기 비용이 조금 늘어남  
- **FE-D02**: 임대인 웹을 어떻게 만들지 세 안을 비교함. 기본 제안은 (가)  
  - (가) 같은 React 프로젝트의 두 번째 진입점(기본 제안): 화면 부품·API 타입·토큰을 앱과 공유함. 앱 안 "집주인 화면으로 보기"가  
    같은 부품을 그대로 씀. 임대인 번들에 Capacitor 가져오기가 없는지는 검사 단계로 막음(HLA 6.1.2). 단점: 한 프로젝트라 경계 실수 위험  
  - (나) npm 워크스페이스 2앱 + 공용 패키지: 경계는 가장 분명하나 설정·빌드 비용이 큼. 2인·3일에는 과함  
  - (다) 임대인 웹만 기존 `landlord-web/project/app/landlord.js`에 API 호출을 붙인 정적 파일(ADR-011 원안 방식):  
    장점은 가장 빠르고 React 전환 위험이 임대인 쪽에서 사라지며 Capacitor 혼입 걱정이 없음.  
    단점은 앱과 부품·문구를 두 벌 유지(앱 안 미리보기도 따로), yaml 타입 계약 없음, 현재 파일이 필수 3곳 옛 판이라 어차피 고쳐야 함(A-10).  
    (가)가 12-12 저녁 점검에서 막히면 임대인 웹만 (다)로 돌리는 중간 후퇴안으로 쓸 수 있음  
- **FE-D03**: `react-router` 최신 8.5.4 조회, 8.x API는 시작 때 문서로 확인. CloudFront 화면 되돌림은 HLA대로 정적 동작에만 걸림.  
  앱은 안드로이드 뒤로 가기 버튼을 `@capacitor/app`으로 처리  
- **FE-D04**: 프로토타입의 전역 `S` 객체를 둘로 나눔. 정답은 서버 진행판(`getProgressBoard`)이고 휴대폰 상태는 보조  
- **FE-D05**: `Idempotency-Key`는 사용자 동작 1번에 UUID 1개, 재시도에 같은 값 재사용. `photoNo`도 앱이 UUID로 만듦.  
  오류는 `ErrorResponse.code`로 분기. GET만 자동 재시도, POST는 같은 키로 수동 재시도  
- **FE-D06 (가장 큰 결정)**: (A) `getUserMedia` 인앱 카메라, (B) `Camera.getPhoto` 시스템 카메라.  
  **(A)를 12-11 실기기에서 먼저 확인**하고 안 되면 (B)  
  - 이유: 프로토타입 계약(화면 전체 카메라, 안내 글이 카메라 위, 퇴거 겹쳐 보기)은 (B)로 못 만듦.  
    Capacitor 카메라 문서의 옵션은 `saveToGallery`·`source`·크기·방향 등이며 미리보기 위에 덧그리는 옵션은 찾지 못함  
  - (A) 장점: 사진첩 선택이 구조상 없음, PC 브라우저 시연에도 사용 가능. 단점: EXIF 촬영 시각이 없어 `capturedAt`은 기기 시계(선택 필드)  
  - 촬영은 `CapturePort` 뒤에 두 구현을 두고, 이후 단계(축소·위치값 제거·지문값·올리기)는 같은 코드. 올리기도 `PhotoUploader` 뒤에 두어  
    Phase 2 쓰기 Valet Key로 교체 가능하게 함  
  - **HLA 6.1.2의 `Camera.getPhoto` 순서와 다르므로 아키 확인 필요**. 안드로이드 웹뷰의 카메라 권한 동작은 실기기 확인 `[확인 필요]`  
- **FE-D07**: 판은 npm 최신 9.x대 조회. 안드로이드 권한(카메라·알림)과 정확한 알람 권한 필요 여부는 `[확인 필요]`  
- **FE-D08**: 앱용 인가 주소 발급 API가 없어(부록 A-07) 앱이 카카오 앱 키(공개값)·돌아올 주소·`state`로 직접 만듦.  
  돌아올 주소는 (가) https 앱 링크(도메인·APK 서명 지문 필요) (나) 임대인 웹 도메인의 중간 페이지가 앱 주소로 넘김 중 택일.  
  카카오 쪽 허용 형식은 확인 전 `[확인 필요]`. 인가 코드는 1회용이라 복귀 처리를 한 번만 실행(중복 이벤트 방지)  
- **FE-D09**: `startLandlordLogin`의 `authorizeUrl`로 이동 → 서버가 `login=ok|fail`로 복귀 → 쿼리 해석 후 `replaceState`로 지움.  
  `fail`이면 `recordLoginEvent`. 카카오톡 안 인터넷 창에서 확인(HLA)  
- **FE-D10**: Preferences는 암호화되지 않음. 기기 탈취 시 노출 위험을 알고 MVP에서 수용. 만료(`expiresIn`)·401은 로그인 화면으로  
- **FE-D11**: 파일은 `Directory.Data`, 목록·`photoNo`·요청 상태는 별도 보관. 앱이 켜져 있을 때만 재시도(HLA 그대로)  
- **FE-D12**: 알림 ID는 기록·날짜 종류로 정함. 알림을 눌러 들어오면 T-16으로. 확인 알림(8시간·1일·3일)은 프로토타입 범위 밖이라 제외  
- **FE-D13**: 색 기준은 `app.css`·`landlord-web/project/tokens.json`(남색 `#1D3A6E`).  
  `style-guide.md` 색(청록 `#1F5F7A`)은 옛 값(부록 A-17)  
- **FE-D14**: 프로토타입은 글꼴을 CDN에서 불러옴 → 앱은 번들에 포함(오프라인·차단 대비). 이용 조건은 uiux 15장 #14대로 `[확인 필요]`  
- **FE-D15**: 프로토타입 3곳에 GTM이 있음(`external-integrations.md` 135행). 임대인 웹 주소에 링크 값이 들어가므로 페이지 주소 수집이  
  NFR-10("링크 값 로그 0건")과 부딪힐 수 있음. `[확인 필요]` 아키·클로니  
- **FE-D16**: `TEST_MODE: AUTO`. 서버 없이 도는 Mock 위에서 먼저 돌리고 Phase 3에서 실서버로 바꿈  

---

## 10. 환경 구성 정보 (프론트 부분)

### 10-5. 기술스택 정보 (프론트엔드 행)

- 판은 2026-12-11 `npm view` 조회 최신값. 설치 시 `package-lock.json`으로 고정하고 호환을 확인함  

| 영역 | 항목 | 값 | 근거 |
|------|------|------|------|
| 프론트엔드 | Node.js | 22.x LTS `[제안]` | HLA에 판 기재 없음, 이 맥 `node -v` v22.23.5 |
| 프론트엔드 | 프레임워크 | React (최신 19.3.1) | `AGENTS.md` PLATFORM=REACT(사용자 2026-12-11) |
| 프론트엔드 | 빌드 도구 | Vite (최신 8.4.2) + `@vitejs/plugin-react` | 같은 결정, 포트 3000 |
| 프론트엔드 | 언어 | TypeScript(npm 최신 7.0.2 조회) `[제안]` | FE-D01 |
| 프론트엔드 | 라우팅 | `react-router` (최신 8.5.4) | FE-D03 |
| 프론트엔드 | 서버 상태 | `@tanstack/react-query` (최신 5.108.7) | FE-D04 |
| 프론트엔드 | 클라이언트 상태 | `zustand` (최신 5.1.0) | FE-D04 |
| 프론트엔드 | API 타입 생성 | `openapi-typescript` (최신 7.13.0) | FE-D05 |
| 프론트엔드 | 모바일 셸 | Capacitor `core`·`cli`·`android` (최신 9.1.1) | HLA 6.1.2 |
| 프론트엔드 | Capacitor 플러그인 1 | `app` 9.0.2, `browser` 9.0.2, `share` 9.0.2, `preferences` 9.0.2 | FE-D07 |
| 프론트엔드 | Capacitor 플러그인 2 | `local-notifications` 9.0.0, `filesystem` 9.0.0, `camera` 9.0.1(대체 경로) | FE-D07 |
| 프론트엔드 | 부품 테스트 | `vitest` (5.1.2), `@testing-library/react` (16.3.3), `jsdom` | FE-D16 |
| 프론트엔드 | E2E·접근성 | `@playwright/test` (1.66.0), `@axe-core/playwright` (4.14.1) | FE-D16, NFR-06 |
| 프론트엔드 | API Mock | `@stoplight/prism-cli` (5.16.0) | 가이드 10-2, 백엔드와 조율 |
| 프론트엔드 | 개발 포트 | 3000(임차인). 임대인 별도 실행은 3001 `[제안]` | `AGENTS.md` FRONTEND_PORT |
| 프론트엔드 | 안드로이드 빌드 | CI(ubuntu 러너)에서 APK. 이 맥에는 JDK 없음 | HLA 10장, `java -version` 실패 |

- Node: 가이드 서식 예시는 20.x이나 20.x는 공식 일정상 2026-04 수명 종료 예정으로 알고 있음 `[확인 필요: nodejs.org 일정]`  
- 위 판은 호환 검증 전 값임. `react-router` 8.x, TypeScript 7.x, `vite` 8.x의 서로 간 지원은 설치 때 확인 `[확인 필요]`  
- 프론트 환경변수 후보(값은 기록하지 않음): `VITE_TARGET`, `VITE_API_BASE_URL`, `VITE_KAKAO_CLIENT_ID`(공개값),  
  `VITE_KAKAO_APP_REDIRECT_URI` → 10-6 표의 프론트 행으로 architect가 옮김. 카카오 크리덴셜 상태는 `AGENTS.md` 기준 `미설정`  

---

## 부록 A. 설계서·프로토타입·API 불일치 표

### A-1. 프로토타입 ↔ API (기준: `prototype-v2-fixed` + 두 yaml)

| # | 어긋난 곳 | 프로토타입 | API·설계서 | 처리 제안 |
|---|---------|----------|----------|---------|
| A-01 | 흠 이름표 개수 | 7개(물 샘·안 빠짐 포함) | `DefectLabel` 6개(물 샘 없음) | API 항목 추가 요청 또는 "기타"+글. 아키 확인 |
| A-02 | 탈퇴 | 확인창까지(O-11) | API 없음, HLA는 미룰 후보 | 안내문만, 호출 없음. 컷 라인 |
| A-03 | 로그아웃 | 버튼만 | API 없음 | 앱에서 토큰만 지움. 서버 무효화 없음 |
| A-04 | 문의하기 | 버튼만 | 연락 수단 미정(uiux 15 #10) | 자리만 둠 |
| A-05 | 주소 검색 | "도로명 주소 검색" 버튼 | 주소는 문자열, 주소 검색 연동 없음 | 직접 입력 칸으로 대체 `[확인 필요]` |
| A-06 | 동의 | 개인정보 방침 링크만 | 로그인에 `consent` 3필드 필수 | N-01 신규 |
| A-07 | 앱 카카오 로그인 시작 | 시험 시트 | 앱용 인가 주소 발급 API 없음 | 앱이 만듦(FE-D08), API 추가 여부 확인 |
| A-08 | 올리기 상태·실패·재시도 | 범위 밖 | API·HLA에 있음 | N-02 신규 |
| A-09 | 선택 공간 | 창문 1개 | `SpaceCode` 선택 5개 | 5개 모두 진행판에 `[확인 필요]` |
| A-10 | 필수 공간 수 | `landlord-web` 3곳, `-v2-fixed` 4곳 | API·화면목록·uiux 4곳 | 4곳 기준, `landlord-web` 갱신 |
| A-11 | 링크 주소 모양 | `bangjeung.kr/r/{값}` | 서버 설명 `/l/{링크 값}` | 라우트 `/l/:linkToken`, 도메인 확인 |
| A-12 | 집주인 상태 단계 | 3칸(보냄·열람·응답) | 6단계(`VIEWED_NO_RESPONSE` 포함) | 6단계 → 3칸+문구 매핑표 작성. N-08 |
| A-13 | 응답 대상 | 공간별 + "남은 곳 모두" | `ResponseTarget`(ALL·ITEM) | ALL 1건 vs 항목 여러 건 `[확인 필요]` |
| A-14 | 이의 사진 촬영 날짜 | "사진에 적힌 촬영 날짜" 표시 | 요청은 `file`뿐, 날짜는 파일에 남긴다는 설명 | 캔버스로 만들면 날짜도 사라짐 `[확인 필요]` |
| A-15 | 응답 도착 알림 | `status2`가 알림처럼 보임 | 서버 알림 없음, 앱 열 때 조회 | 앱 열기·당겨서 새로고침으로 조회 |
| A-16 | 퇴거 진입점 | 알림에서만 진입 | uiux 15 #6 미해결 | N-10 |

### A-2. 설계서·문서 ↔ 현재 결정

| # | 어긋난 곳 | 내용 | 처리 제안 |
|---|---------|------|---------|
| A-17 | 색 기준 | `style-guide.md` 주색 `#1F5F7A` vs `app.css` `#1D3A6E` | 프로토타입 값 기준(FE-D13), 가이드 갱신 확인 |
| A-18 | React vs HTML/JS | ADR-011·6.1.2·14.2 vs PLATFORM=REACT | 7장 새 ADR로 대체 |
| A-19 | 사진 촬영 방식 | HLA `Camera.getPhoto` vs 프로토타입 인앱 카메라 | FE-D06 |
| A-20 | 설계서 폴더 | `docs/design/frontend/` 없음 | 0-2 |
| A-21 | GTM과 링크 값 | 프로토타입 GTM vs NFR-10 | FE-D15 |
| A-22 | Node 판 | HLA 미기재 | 10-5 |
| A-23 | 프로토타입 README | `-v2-fixed/README.md`에 `prototype-v2` 시절 문구가 남음 | 계약은 `CHANGES.md`·`app.js` 기준 |

### A-3. API에 있으나 화면이 따로 없는 엔드포인트(30개 중 4개)

| operationId | 이유 | 프론트 처리 |
|-------------|------|-----------|
| `handleLandlordKakaoCallback` | 카카오가 부르는 서버 복귀 주소(302) | 프론트 호출 없음. `?login=` 쿼리만 해석 |
| `checkHealth` | 운영 감시용 | 호출 안 함 |
| `readConfirmedRecord`·`readRecordOwner` | 서버 내부 계약, 바깥에서 부를 수 없음 | 호출 금지 |

- 집계: 공개 28개 중 프론트 호출 26개(기록 14 + 전달 12), 서버 복귀·감시 2개 + 내부 2개 = 4개. `recordLoginEvent`는 화면 없이 뒤에서 호출됨  

---

## 확인 필요 모음 (담당별)

| # | 질문 | 담당 |
|---|------|------|
| 1 | 인앱 카메라(`getUserMedia`) 채택, HLA 6.1.2 사진 처리 순서 수정 | 아키(홍길동) |
| 2 | 카카오 앱 돌아올 주소 방식·도메인·카카오 콘솔 형식 | 아키·DevOps |
| 3 | 앱용 인가 주소를 앱이 만드는 것에 대한 동의(API 추가 여부) | 아키·데브-백 |
| 4 | 흠 이름표 "물 샘·안 빠짐" API 반영 | 아키·데브-백 |
| 5 | 임대인 웹 최종본(필수 4곳 반영), 선택 공간 5개 노출, 주소 직접 입력 | 도그냥(서비스 기획) |
| 6 | 이의 사진 촬영 날짜 보존 방식, 응답 "남은 곳 모두"의 전송 형태 | 데브-백 |
| 7 | 임대인 웹에 GTM 제외 여부 | 아키·클로니 |
| 8 | Node 판, 폰트 이용 조건, S3 읽기 CORS | DevOps·클로니 |
| 9 | 프론트 담당 인원·시간표(R6), 12-12 저녁 점검 후 원안 복귀 기준 | 클로니·사용자 |
