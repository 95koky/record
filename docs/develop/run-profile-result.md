# 실행 프로파일 결과서

- 작성: 데브-백 / 2026-12-11 / develop Phase 1 Step 6  
- 가이드: `resources/guides/develop/run-profile-python.md`

## 1. 만든 파일

| 파일 | 설명 |
|------|------|
| `record-service/.run/record-service.run.xml` | 기록 서비스 실행 프로파일(SERVER_PORT 8001) |
| `delivery-service/.run/delivery-service.run.xml` | 전달확인 서비스 실행 프로파일(SERVER_PORT 8002) |
| `tools/make-local-env.sh` | `.env.example`을 복사해 로컬 비밀을 채워 `.env`를 만드는 스크립트 |
| `.env` (로컬 전용, 커밋 금지) | `.gitignore`의 `.env` 규칙으로 제외됨을 `git check-ignore`로 확인 |

## 2. 가이드 템플릿과 다르게 한 점

- 포트: 설계는 "한 배포 단위(서버 1개, 포트 8000)에 두 서비스를 조립"(dev-plan C-17, 부록 A-7)임.  
  지금은 서비스별 `run_api.py`가 `SERVER_PORT`를 읽으므로 포트 충돌을 피하려고 **단독 실행 확인용**으로  
  record-service 8001, delivery-service 8002를 씀. 서버 1개(8000) 실행은 Phase 2/Step 1에서 `run_server.py`가  
  생기면 그 프로파일을 추가함(이번에는 없음).  
- DB: 템플릿의 `DB_HOST·DB_PORT·DB_NAME·DB_USERNAME·DB_PASSWORD` 대신 `settings.py`가 읽는 DSN 한 개를 씀  
  (`REC_DB_DSN`, `DLV_DB_DSN`). 호스트·포트·DB 이름·계정은 파일에 그대로 두고(백킹서비스 결과서와 일치:  
  `localhost:5432/bangjeung`, 계정 `rec_app`·`dlv_app`), 비밀번호만 `${REC_APP_PASSWORD}`·`${DLV_APP_PASSWORD}`로 참조함.  
- 템플릿의 `JWT_*` 대신 `TOKEN_SIGNING_KEY`·`TOKEN_TTL_SECONDS`를 씀(settings.py 이름). 두 파일 모두  
  `${TOKEN_SIGNING_KEY}`를 참조하므로 같은 값이 주입됨.  
- Redis·MQ·AI 카테고리는 사용하지 않아 넣지 않음(결과서 1장).  
- 외부 연동 값(`PHOTO_BUCKET`, `KAKAO_*`, `MESSENGER_WEBHOOK_URL`)은 `${...}` 참조임. 숫자·주소 등 비밀이 아닌  
  값(`READ_URL_TTL_SECONDS` 600 포함)은 `.env.example` 기본값을 그대로 적음.

## 3. 확인한 것 (실제 실행)

| 확인 | 결과 |
|------|------|
| XML 파싱 | 두 파일 모두 통과(env 개수: record 17, delivery 12) |
| `run-backend.py --list` | 두 서비스 인식: `record-service port=8001`, `delivery-service port=8002`, 각각 `run=python .../run_api.py` |
| settings.py 필수 필드 ↔ 프로파일 | 프로파일 값을 풀어 넣고 확인: record 필수 12개 전부, delivery 필수 8개 전부 프로파일에 있음 |
| `load_settings()` | 두 서비스 모두 ValidationError 없이 통과 |
| DB 접속 | 프로파일 DSN으로 접속해 `select current_user` 결과가 record는 `rec_app`, delivery는 `dlv_app`(실행 중인 `bangjeung-postgres`) |
| 기동 → `/health` | `localhost:8001/health` → `{"status":"UP"}` 200, `localhost:8002/health` → `{"status":"UP"}` 200 |
| 중지 | `--stop` 후 8001·8002 포트가 비어 있음(`lsof`). PostgreSQL·Prism 컨테이너는 그대로 둠 |
| 비밀값 | 두 XML에 비밀번호·키 값 없음(`${...}` 참조만). `.env` 권한 600, git 추적 대상 아님 |

## 4. 확인하지 못한 것 / 알아둘 점

- **`/health`는 `ApiSettings`만 읽음.** 200이 곧 DB 연결이나 전체 설정 통과를 뜻하지 않음. 그래서 위 표의  
  `load_settings()`·DB 접속은 `/health`와 별도로, 같은 프로파일 환경으로 venv Python을 실행해 따로 확인함.  
- **Alembic 마이그레이션은 적용하지 않음.** 마이그레이션 스크립트가 아직 없음(Phase 2/Step 1).  
  현재 DB의 테이블은 `db/init`이 만든 것이며, 정리 방법은 `backing-service-result.md` 1장 참고.  
- 외부 연동은 확인하지 못함: `KAKAO_*`·`PHOTO_BUCKET`·`MESSENGER_WEBHOOK_URL` 값은 `.env`에서 비어 있음  
  (가짜 값을 넣지 않음). 카카오·S3·Slack 호출은 이번에 시험하지 않음.  
- `.env`를 셸에 `set -a; . ./.env`로 읽으면 비어 있는 `FIXED_NOW`가 빈 문자열(`""`)로 들어감. `/health`에는  
  영향이 없으나, Phase 2에서 고정 시계를 쓸 때 빈 값을 "없음"으로 처리하는지 확인해야 함.  
- `MESSENGER_WEBHOOK_URL`은 `run-backend.py`가 `${VAR}`가 비어 있거나 없으면 빈 문자열로 바꿔 넣으므로,  
  record 프로파일은 항상 빈 문자열을 주입함. 이 필드는 "값 없음(None)이면 알림 전송 안 함"인데 빈 문자열은  
  그 조건을 깨뜨림. Phase 2에서 빈 값을 "없음"으로 처리해야 함(이번 게이트에는 영향 없음).  
- 서버 1개(8000) 실행 프로파일은 아직 없음(위 2장).  
- `run-backend.py`는 프로젝트 루트에 `logs/`를 만들고 `.gitignore`에 없음. 이번 확인 후 `logs/`를 지웠으며,  
  다음에 실행하면 다시 생기므로 커밋하지 않도록 주의함(또는 `.gitignore`에 `logs/` 추가 필요).

## 5. 실행 방법 (이 PC)

```bash
tools/make-local-env.sh                 # .env가 없을 때만 생성. 이미 있으면 덮어쓰지 않음
set -a; . ./.env; set +a                # 비밀번호 환경변수를 셸에 올림
python3 {NPD_PLUGIN_DIR}/resources/tools/customs/general/run-backend.py --config-dir . --delay 5
python3 {NPD_PLUGIN_DIR}/resources/tools/customs/general/run-backend.py --config-dir . --stop
```

- 새 PC에서 `tools/make-local-env.sh`를 새 값으로 만들면, 이미 떠 있는 DB 컨테이너(옛 비밀번호)와 맞지 않음.  
  이 경우 `docker compose down -v` 후 다시 기동해야 함(데이터 초기화).  
- 이번에는 떠 있던 DB와 맞추려고 시드 파일 인자로 DB 비밀번호 3개를 가져와 `.env`를 만듦.
