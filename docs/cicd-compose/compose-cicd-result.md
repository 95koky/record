# Compose CI/CD 결과서

## 구성
| 항목 | 값 |
|------|-----|
| workflow | `.github/workflows/compose-cicd.yaml` |
| 트리거 | push to master (`paths` 포함 경로 변경 시), 수동 실행(skip_checks) |
| 배포 대상 | bangjeung (15.165.159.58) `~/workspace/record` |
| 서비스 주소 | https://15-165-159-58.nip.io |
| BACKEND_STACK | PYTHON |
| TEST_MODE | true |

- `paths` 포함 경로: record-service, delivery-service, server, run_server.py, frontend, db/init, test-data, deployment,  
  .dockerignore, workflow 파일. 마지막 줄 `'!**/*.md'`로 문서만 바뀐 push는 제외
- 배포 담당 계정에 저장소 관리자 권한이 없어, 소유자(팀원)가 키·Secrets·Variables를 직접 등록함

## 파이프라인 단계
verify(Python 3.15·uv 의존성 → 문법 검사 → 시험용 PostgreSQL 18 준비(스키마·계정·마이그레이션) →
백엔드 시험 → Node 22 프론트 시험·임대인 웹 빌드·번들 검사) → deploy(SSH → git fetch·ff-only → deploy.sh) → 스모크 테스트

- 백엔드 시험: record-service → delivery-service → 시험 데이터 적재 → server 시험(시험용 DB에만 적재)
- 프론트엔드: `npm test`, `npm run build:landlord`, `npm run check:landlord-bundle`
- 스모크: `/` 200, `/l/x` 200, `/api/health` 200과 `"status":"UP"`
- 로컬 사전 검증 시험 건수: record-service 96, delivery-service 83, server 38, frontend 186 (모두 통과)

## 첫 실행 결과
| 시도 | 실행 | 결과 | 원인·조치 |
|------|------|------|-----------|
| 1/10 | 49235390946 (커밋 86b93ef) | 실패 (verify 성공 1분 13초, 스모크 단계 실패) | `PUBLIC_URL` 변수 끝에 `/`가 있어 `//api/health`가 404 |
| 2/10 | 49235694009 (커밋 9926ebf) | 성공 (총 1분 57초, verify 1분 29초, deploy 20초) | 스모크에서 `PUBLIC_URL`의 끝 `/`를 제거하도록 수정 |

| 항목 | 값 |
|------|-----|
| 실행 URL | https://github.com/95koky/record/actions/runs/49235694009 |
| 결과·소요 시간 | success, 1분 57초 |
| 배포 커밋 | 9926ebf |

- 1회차는 서버 반영(deploy.sh)까지 성공했고 스모크만 실패했음. 컨테이너가 이미 같은 이미지라 재생성 없이 유지됨

## 등록한 Secrets·Variables (값 제외)
- Secrets: VM_SSH_KEY, VM_KNOWN_HOSTS
- Variables: VM_HOST, VM_USER, VM_APP_DIR, PUBLIC_URL

## 배포 키 경위
- 처음에 배포 담당이 만든 키(`record-cicd`)를 VM에 등록했으나, 관리자 권한이 없어 Secrets 등록이 불가했음
- 소유자(팀원)가 자기 컴퓨터에서 키를 새로 만들어 VM에 등록하고 Secrets·Variables를 직접 등록함. 실행은 이 소유자 키로 수행됨
- 배포 담당이 만든 키는 VM에서 제거하고 로컬 파일도 삭제함 (클로니 보고)

## 확인 결과 (2026-12-14, 시도 2 성공 후)
| 항목 | 결과 |
|------|------|
| VM HEAD = origin/master | 9926ebf 일치 |
| VM `.git/config`의 `x-access-token` | 0건, origin은 토큰 없는 https 주소 |
| `curl -I` 서비스 주소 | 200 |
| `/api/health` | `"status":"UP"` (database UP, photoStore UP) |
| 컨테이너 | gateway·landlord-web·postgres·seaweedfs·server 정상 |
| 운영 DB | rec.member 1건, rec.record 1건, dlv.share_link 0건 (시험 계정 9명이 다시 들어가지 않음) |

## 운영
| 작업 | 방법 |
|------|------|
| 수동 재배포 | `gh workflow run compose-cicd.yaml` (검증 생략: `-f skip_checks=true`) |
| 롤백 | `git revert {커밋}` → push (파이프라인이 이전 상태로 재배포) |
| 환경파일 변경 | 로컬 `deployment/compose/env/` 수정 → scp → VM에서 `bash deployment/compose/scripts/deploy.sh` |
| 배포 키 교체 | 새 키 생성 → VM 등록 → `VM_SSH_KEY` 재등록 → 이전 공개키를 `authorized_keys`에서 삭제 |

## 미확인·유의
- `docs/`·`*.md`만 바뀐 push는 파이프라인이 실행되지 않음 (의도된 동작)
- 시험 데이터 적재(`test-data/load.py`)는 deploy.sh에 넣지 않음. 운영 DB에 시험 계정이 들어갈 위험을 막기 위함
- 운영 DB의 회원·기록 1건은 이 작업 전의 상태이며, 시험 데이터가 아님을 건수(9명이 아님)로만 판단함
- 첫 실행의 verify 단계 시험 건수는 러너 로그의 성공 여부로만 확인함 (건수 상세 미확인)
