# 방증(房證) - 임대인 웹 프로토타입

- 작성일: 2026-12-09 / 작성: 클로니(오케스트레이터)  
- 기준 문서: `../../userstory.md` UFR-DLV-040 ~ 080, UFR-REC-020 / `../../화면목록.md` 16 ~ 20번  
- 모양 출처: `../prototype-v2`(휴대폰 틀 안 집주인 화면)의 색·글꼴·문구  
- 집주인이 카카오톡 링크로 여는 웹 화면 5장을 휴대폰·컴퓨터 화면 그대로 눌러 볼 수 있게 만든 시험판임  

## 1. 주소

| 구분 | 주소 |
|------|------|
| 임대인 웹(사이트) | https://bangjeung.netlify.app/landlord/ |
| 디자인 시스템(화면 견본·규칙) | https://claude.ai/artifact/1kjmZbuaKYCPr9zEQyHEmG |

- 맨 위 노란 점선 띠 "시험 조작판"에서 링크를 연 사람을 바꿔 봄  
  (처음 연 계정 / 다른 계정 / 닫힌 링크 / 보낸 분 본인). 실제 화면에는 없는 띠임  
- 카카오 로그인·서버는 연결하지 않음. 로그인 창은 시험용 화면임

## 2. 폴더

| 경로 | 내용 |
|------|------|
| `project/` | 디자인 시스템에 올린 파일(색·글꼴 규칙, 화면 견본, 설명) |
| `project/app/landlord.js` | 화면 5장의 동작 전체. 사이트와 디자인 시스템이 같이 씀 |
| `project/components/bundle.css` | 공통 모양 |
| `site/` | 사이트용 첫 페이지(`index.html`)와 색 변수(`tokens.css`) |

- 사진은 `../prototype-v2/images/`의 7장을 묶을 때 복사함  

## 3. 고친 뒤 다시 올리는 법

- 랜딩·임차인 프로토타입과 같은 Netlify 사이트(`bangjeung`)에 함께 올라감  
- 순서는 `../prototype-v2/README.md` 10번과 같음: `bash deploy/build.sh` → Netlify **Drop new files**에  
  `deploy/dist.zip` → **Publish new version**  
- 디자인 시스템 쪽에도 반영하려면 `project/`의 바뀐 파일을 다시 올려야 함  

- 2026-12-09 사이트 게시 확인: `/landlord/` 파일 11개 모두 응답 200, 로그인 → 열람 → 응답 → 바꾸기 흐름 동작 확인
