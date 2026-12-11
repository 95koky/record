# record-service 패키지 구조

Layered Architecture (DIP). 의존 방향은 presentation·infrastructure → application → domain 하나뿐임.  
구현체 생성·주입은 `app/bootstrap.py`에서만 함. `app/` 안 import는 모두 상대 경로임.

```text
record-service/
├── alembic.ini, alembic/              # 관리자 계정(DB_ADMIN_DSN)으로 적용, 이력 표는 rec.alembic_version
│   └── versions/0001_create_rec_tables.py   # 설계서 SQL(표 7개·인덱스·트리거·함수·권한)
├── run_api.py                         # 단독 실행(SERVER_PORT, 기본 8000)
├── app/
│   ├── bootstrap.py                   # 설정 → 구현체 → 서비스 조립(유일한 조립 지점), create_record_read_adapter
│   ├── domain/                        # 표준 라이브러리만 사용
│   │   ├── models.py                  # 열거형·불변 값(Record, Photo, SpaceEntry, Confirmation, ...)
│   │   ├── house_rules.py             # 미래 입주일 판정, 퇴거 알림 날짜 3개
│   │   ├── capture_rules.py           # 필수 공간 4곳, 5장 상한, 지문값 대조, 채움 판정, 늦게 올라감
│   │   ├── progress_rules.py          # 공간 진행 상태 만들기, 덧붙이기 마감(입주일+7일 0시), 몇째 날
│   │   ├── confirm_rules.py           # 확정 검사(필수 빠짐·불일치·파일 없음), 추가 사진 검사
│   │   ├── compare_rules.py           # 입주·퇴거 짝짓기
│   │   └── auth_rules.py              # 동의 검사, 다음 화면, 임대인 state 검사·이동 경로
│   ├── application/
│   │   ├── ports.py                   # IdentityProviderPort, MemberRepositoryPort, RecordRepositoryPort,
│   │   │                              # PhotoStoragePort, ImageInspectorPort, ClockPort, IdGeneratorPort,
│   │   │                              # AuthTokenPort, AlertPort
│   │   ├── models.py                  # DTO(camelCase), ErrorCode(27)·ERROR_STATUS, RecordError, ServicePolicy
│   │   ├── services.py                # RecordServices(묶음)
│   │   ├── access.py                  # 주인 확인(404→403), 사진 화면용 변환(읽기 주소 포함)
│   │   ├── auth_service.py            # 앱 로그인, 임대인 웹 돌아오기, 로그인 확인
│   │   ├── house_service.py           # 집 정보, 퇴거 예정일
│   │   ├── capture_service.py         # 공간 상태, 사진 올리기, 상세 기록, 지우기
│   │   ├── progress_service.py        # 진행판, 최종확인
│   │   ├── confirm_service.py         # 확정(같은 요청 키 재생 포함)
│   │   ├── addition_service.py        # 추가 기록
│   │   ├── archive_service.py         # 모아 보기, 원본 읽기 주소
│   │   ├── compare_service.py         # 입주·퇴거 나란히 보기
│   │   ├── record_query_service.py    # 기록 읽기 포트 뒤쪽 조회(확정 기록·주인)
│   │   └── health_service.py          # DB·사진 저장소 확인
│   ├── infrastructure/                # 포트 구현(명시 상속)
│   │   ├── settings.py                # Settings, ApiSettings
│   │   ├── database.py                # 엔진(psycopg 3 고정), DSN 변환
│   │   ├── sql_member_repository.py   # SQLAlchemy Core text() 직접 SQL
│   │   ├── sql_record_repository.py   # 기록 행 잠금(FOR UPDATE), 트리거 거절 번역
│   │   ├── kakao_identity_gateway.py  # EXT-01 (httpx)
│   │   ├── object_photo_storage.py    # EXT-02 (boto3, Pillow 작은 사본)
│   │   ├── messenger_alert_gateway.py # EXT-03 (웹훅, 별도 스레드)
│   │   ├── pillow_image_inspector.py  # 파일 종류·위치값(EXIF GPS) 검사
│   │   ├── jwt_auth_token.py          # HS256 발급·확인(서비스 시계로 만료 판단)
│   │   ├── uuid_id_generator.py
│   │   └── clocks.py                  # KstClock, FixedClock
│   └── presentation/
│       ├── api.py                     # create_router, create_app, 오류 처리기(400 변환·traceId)
│       ├── request_guard.py           # 로그인(Bearer·쿠키), 요청 키 형식, 응답 JSON 변환
│       ├── auth_router.py             # 창구 2개
│       ├── house_router.py            # 창구 2개
│       ├── capture_router.py          # 창구 4개
│       ├── progress_router.py         # 창구 2개
│       ├── confirm_router.py          # 창구 2개
│       ├── archive_router.py          # 창구 3개
│       ├── health_router.py           # 창구 1개
│       └── record_read_adapter.py     # 기록 읽기 포트 어댑터(내부 계약 2개, HTTP 경로 없음)
└── tests/                             # 가짜 포트(fakes.py)는 tests 안에만 둠
```

전달확인 서비스와의 연결은 기록 읽기 포트 하나뿐이며 서로의 코드를 import하지 않음(`tests/test_import_rules.py`가 검사).
