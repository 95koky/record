# 캐시 데이터베이스 설계서

- 작성: 아키(소프트웨어 아키텍트) / 2026-12-11 / 설계 Phase 2 Step 4 데이터 설계  
- 입력: `docs/design/logical-architecture.md` "캐싱 전략", `docs/design/pattern-definition.md`(Cache-Aside 4.70점, Phase 3)

## 데이터설계 요약

| 항목 | 내용 |
|------|------|
| MVP 캐시 | **없음**. Redis를 만들지 않고 연결 설정도 두지 않음 |
| 근거 | 동시 20명 규모(NFR-15)에서 효과 없음, 사진 읽기는 짧은 기한 주소(Valet Key)로 서버를 거치지 않음(P8 YAGNI) |
| 도입 조건 | 임대인 열람 화면 첫 화면이 3초(NFR-02)를 넘길 때(Phase 3) |
| 도입 때 방식 | Redis 7.x, Cache-Aside, database 번호로 서비스별 분리 |
| Key Naming | `{domain}:{entity}:{id}` |
| AI 응답 캐시 | MVP AI 없음, Phase 3 확장 자리(DB 3 예약) |

## 1. MVP 결정

- 같은 요청 키 결과, 로그인 상태, 링크 상태는 모두 PostgreSQL에 둠(`record-service.md`, `delivery-service.md`).  
  캐시에 두면 장애 때 중복 확정·중복 응답을 막는 근거가 사라지므로 MVP에서도 DB가 원본임
- 로그인 정보는 서명된 토큰(AuthTokenPort)이라 서버 세션 저장소가 필요 없음
- 전파가 끊긴 사진 임시 보관은 앱 안(클라이언트) 몫이며 서버 캐시가 아님

## 2. Redis Database 할당표(예약, MVP 미구성)

| Database | 서비스 | 용도 | 상태 |
|:--------:|--------|------|------|
| DB 0 | 공통 영역 | 서비스 간 공유 데이터(현재 후보 없음) | 예약 |
| DB 1 | record-service | 확정 기록 읽기 결과 | 예약(Phase 3) |
| DB 2 | delivery-service | 임대인 열람 화면용 확정 기록 Snapshot | 예약(Phase 3) |
| DB 3 | AI Pipeline | AI 응답 캐시 | 예약(MVP AI 없음, Phase 3 확장 자리) |
| DB 4 ~ 14 | 예비 | 향후 확장 | 미사용 |
| DB 15 | 예비 | 긴급 백업·이전 작업 | 미사용 |

## 3. 도입 때 후보 키 설계(Phase 3)

### 3.1 record-service (DB 1)

| 캐시 키 패턴 | 값 | TTL | 무효화 |
|-------------|----|-----|-------|
| `record:confirmed:{recordId}:{scope}` | 확정 기록 읽기 결과(내부 계약 모양, scope = SUMMARY·FULL) | 24시간 | 추가 기록 등록·퇴거 확정 때 삭제 |
| `record:owner:{recordId}` | 주인 회원 번호 + 입주 확정 여부 | 24시간 | 입주 확정 때 삭제 |

- 확정 기록은 바뀌지 않아 무효화 대상이 "추가 기록 등록·퇴거 확정" 두 곳뿐임
- 사진 읽기 주소(Valet Key URL)는 기한이 짧고 요청자마다 발급하므로 캐시하지 않음

### 3.2 delivery-service (DB 2)

| 캐시 키 패턴 | 값 | TTL | 무효화 |
|-------------|----|-----|-------|
| `delivery:snapshot:{recordId}` | 열람 화면용 확정 기록 Snapshot | 10분 | 짧은 TTL로만 맞춤. 기록 → 전달확인 호출이 없어 즉시 무효화 불가(필요하면 Phase 3 이벤트) |

- 링크 상태·열람·응답 줄은 캐시하지 않음. 묶기·폐기 판정이 조건부 갱신이라 DB를 직접 봐야 함

### 3.3 AI Pipeline (DB 3)

- MVP AI 없음. Phase 3 자동 비교 도입 때 `ai:response:{기능}:{해시}` 패턴과 TTL을 AI 엔지니어가 정함.  
  확정 사진은 바뀌지 않아 결과를 DB에 저장하는 방식이 먼저 검토 대상임(논리 아키텍처 "AI 응답 캐시")

## 4. 설정(도입 때)

- Python/FastAPI 서비스 공통 환경변수: `REDIS_HOST`, `REDIS_PORT`, `REDIS_DATABASE`(서비스별 번호)
- 환경변수 로딩은 `app/infrastructure/settings.py`에서만 하고 `bootstrap.py`가 캐시 어댑터에 주입
- 비밀번호 등 비밀값은 설계서·코드에 적지 않고 환경변수 이름만 둠
- 캐시 어댑터는 새 포트 뒤에 두어 서비스 코드는 캐시 유무를 모르게 함(DIP). 캐시 장애 때는 DB로 바로 읽음
