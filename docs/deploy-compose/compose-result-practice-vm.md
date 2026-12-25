# Compose 배포 결과서 — 개인 실습 VM

> **실습 배포는 삭제한 것이 아니며 남겨 둠(2026-12-26 사용자 확인).** 12-15에 "삭제함"이라고 적었던 것을 바로잡음.  
> 다만 2026-12-26 확인 때 아래 주소는 응답하지 않음(80, 443). 원인은 확인하지 못함.  
> 이 컴퓨터의 접속 설정(`Host 95koky`)과 접속 키 파일은 12-15에 지워서, 다시 들어가려면 키가 필요함

> 팀 배포(bangjeung, `compose-result.md`)와 별개인 개인 실습용 두 번째 배포. 2026-12-14 수행.  
> 팀 VM·AGENTS.md `### deploy-compose` 기록은 건드리지 않음

## 구성 환경

- VM: 95koky (3.37.174.38, AWS EC2, ubuntu, Ubuntu 26.04, 8 vCPU / 30GB / 28GB)
- Docker 29.1.3, compose 2.40.3 (Ubuntu 패키지 docker.io·docker-compose-v2)
- 접속 주소: https://3-37-174-38.nip.io (사진 저장소: https://s3.3-37-174-38.nip.io)
- 인증서: Let's Encrypt 1장(두 도메인), 갱신 cron 매주 월 03:00(root crontab)
- 소스: 커밋 3e0c47a를 VM에 clone, VM 경로 `~/workspace/record`

## 팀 배포와 다르게 한 점

- 도메인이 설정 파일에 박혀 있어 VM 작업본에서만 `15-165-159-58` → `3-37-174-38`로 바꿈  
  (compose 별칭, nginx, snippets, templates, env.example, runtime-env.js)
- 위 변경은 VM 안에서만 커밋(3f9c26b 도메인·HTTP 단계, 1620387 HTTPS 전환), 푸시 안 함  
  → VM에서 `git pull` 시 충돌 가능. 받을 때는 `git pull --rebase`로 VM 커밋을 위에 다시 얹음
- 비밀값은 VM에서 새로 만듦(팀 VM과 다름). 카카오 2개 값만 로컬 .env에서 임시 파일로 옮긴 뒤 삭제

## 확인 결과 (로컬 PC에서)

| 항목 | 결과 |
|------|------|
| `http://…/` | 301 (https로) |
| `https://…/` | 200 |
| `/api/health` | 200, database UP, photoStore UP |
| `/runtime-env.js` | 200, 앱 돌아올 주소가 새 도메인 |
| `/api/docs` | 404 |
| s3 도메인 서명 없는 요청 | 403 |
| compose ps | postgres·seaweedfs·server·landlord-web healthy, gateway Up, migrate Exited (0) |
| 시험 데이터 | 회원 9명·기록 7건·사진 정보 62건 |

## 미확인·남은 일

- 카카오 로그인: 카카오 개발자 콘솔에 새 리다이렉트 주소 2개를 등록해야 동작함(미등록 상태로 미확인)  
  `https://3-37-174-38.nip.io/api/auth/kakao/web-callback`, `https://3-37-174-38.nip.io/app/kakao-callback`  
  웹 도메인 `https://3-37-174-38.nip.io` 도 등록 필요
- 안드로이드 앱은 팀 서버 주소로 빌드돼 있어 이 VM을 쓰지 않음
- 브라우저 화면 동작, 사진 올리기, 인증서 자동 갱신 실행은 확인하지 않음
