# delivery-service 패키지 구조

Layered Architecture (DIP). 의존 방향은 presentation·infrastructure → application → domain 하나뿐임.  
구현체 생성·주입은 `app/bootstrap.py`에서만 함.

```text
delivery-service/
├── alembic.ini, alembic/              # 관리자 계정(DB_ADMIN_DSN)으로 적용, 이력 표는 dlv.alembic_version
│   └── versions/0001_create_dlv_tables.py   # 설계서 2 ~ 5장 SQL(표·인덱스·트리거·권한)
├── run_api.py                         # 단독 실행(SERVER_PORT, 기본 8000)
├── app/
│   ├── bootstrap.py                   # 설정 → 구현체 → 서비스 조립(유일한 조립 지점)
│   ├── domain/                        # 표준 라이브러리만 사용
│   │   ├── models.py                  # 열거형·불변 값(ShareLink, DeliveryLine, ResponseLine, ...)
│   │   ├── link_rules.py              # 링크 값 생성·형식, 로그인 state
│   │   ├── view_rules.py              # 열람 판정(본인 미리보기·묶기·같은/다른 계정)
│   │   ├── stage_rules.py             # 6단계 계산(한국 날짜 달력, 6일째 0시 '응답 없음')
│   │   ├── response_rules.py          # 응답 입력 규칙(글자 수, 사진 키 접두어)
│   │   ├── message_rules.py           # 메시지 초안 문구
│   │   └── landing_rules.py           # 첫 화면 고정 문구, 주소 가림, 미리보기 접속 판별
│   ├── application/
│   │   ├── ports.py                   # RecordReaderPort, DeliveryRepositoryPort, PhotoStoragePort,
│   │   │                              # ClockPort, AccessTokenVerifierPort, LoginUrlPort
│   │   ├── models.py                  # DTO, 스냅샷, ErrorCode(27)·ERROR_STATUS, DeliveryError
│   │   ├── services.py                # DeliveryServices(묶음)
│   │   ├── member_auth_service.py     # 로그인 확인
│   │   ├── link_service.py            # 링크·보냄·새 링크·계정 풀기
│   │   ├── viewer_service.py          # 링크 열기·로그인·열람·본인 미리보기
│   │   ├── status_service.py          # 임대인 상태
│   │   ├── response_service.py        # 이의 사진·확인/이의
│   │   └── service_support.py         # 같은 요청 키 판정, 읽기 주소 발급, 응답 변환
│   ├── infrastructure/                # 포트 구현(명시 상속)
│   │   ├── settings.py                # Settings, ApiSettings, MigrationSettings
│   │   ├── database.py                # 엔진(psycopg 3 고정)
│   │   ├── sql_delivery_repository.py # SqlDeliveryRepository(SQLAlchemy Core text)
│   │   ├── in_process_record_reader.py# InProcessRecordReader(기록 서비스 읽기 함수 2개 번역)
│   │   ├── object_photo_storage.py    # ObjectPhotoStorage(S3)
│   │   ├── jwt_access_token_verifier.py
│   │   ├── kakao_login_url_builder.py # 주소만 조립(호출 없음)
│   │   └── clocks.py                  # KstClock, FixedClock
│   └── presentation/
│       ├── api.py                     # create_router, create_app, 오류 처리기, 접속 기록 링크 값 가림
│       ├── request_guard.py           # 로그인(Bearer·쿠키), 요청 키 형식
│       ├── share_link_router.py       # 창구 4개
│       ├── landlord_status_router.py  # 창구 2개
│       ├── landlord_access_router.py  # 창구 4개
│       └── landlord_response_router.py# 창구 2개
└── tests/                             # 가짜 포트(fakes.py)는 tests 안에만 둠
```

기록 서비스와의 연결은 `RecordReaderPort` 하나뿐이며 기록 서비스 코드를 import하지 않음(`tests/test_import_rules.py`가 검사).
