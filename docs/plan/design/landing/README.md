# 방증(房證) - 홍보용 랜딩페이지

- 작성일: 2026-12-09 / 작성: 클로니(오케스트레이터)  
- 폴더 구성  
  - `project/`: 디자인 시스템과 미리보기(`components/LandingPage/preview.html`). 디자인 도구 전용 사진 주소를 써서  
    밖에 올리면 사진이 깨짐  
  - `site/`: 실제로 올리는 독립 사이트 파일(`index.html` + `images/`). 고칠 때는 이 파일을 고침

## 주소

| 구분 | 주소 |
|------|------|
| 랜딩페이지 | https://bangjeung.netlify.app |
| 프로토타입(같은 사이트 안) | https://bangjeung.netlify.app/prototype/ |
| Netlify 관리 화면 | https://app.netlify.com/projects/bangjeung |
| Supabase 관리 화면(신청 저장소) | https://supabase.com/dashboard/project/khlmwpujaocntunulkuu |

## 시험판 신청 저장

- 랜딩 마지막 띠의 이메일 칸 + 동의 체크 → Supabase의 `trial_applications` 표에 저장됨  
- 방문자는 신청을 넣기만 가능. 신청 목록 읽기는 막혀 있음(같은 이메일 중복·동의 없는 신청도 막힘)  
- 신청 목록 보기: Supabase 관리 화면 → Table Editor → `trial_applications`  
- 시험 기간이 끝나면 신청 이메일을 지움(페이지에 그렇게 안내함)

## 변경 시 재배포 방법

> 랜딩과 프로토타입은 Netlify 사이트 하나(`bangjeung`)에 함께 올라감.  
> 둘 중 하나만 고쳐도 아래 순서로 두 페이지를 한꺼번에 다시 올림

1. 파일 고치기  
   - 랜딩: `docs/plan/design/landing/site/index.html`, 사진은 `landing/site/images/`  
   - 프로토타입: `docs/plan/design/uiux/prototype-v2-fixed/`의 `index.html`·`app.css`·`app.js`·`images/`  
     (2026-12-10부터 수정안을 올림. 원본 `prototype-v2`는 사이트에 올리지 않음)
2. 올릴 묶음 만들기: 프로젝트 맨 위 폴더에서 Git Bash로 아래 명령 실행  
   (공개용 키는 원래 웹페이지에 드러나는 값이라 적어 둠. 관리자용 키는 절대 넣지 않음)

   ```bash
   SUPABASE_URL=https://khlmwpujaocntunulkuu.supabase.co \
   SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtobG13cHVqYW9jbnR1bnVsa3V1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTg5MTgsImV4cCI6MjExMjM3NDkxOH0.TETbQh811bdgbxA6-N-xslvAjefF1JqJPATm4XafLG0 \
   bash deploy/build.sh
   ```

   - 끝나면 `built: deploy/dist, deploy/dist.zip` 표시됨. `deploy/dist.zip`이 올릴 파일임  
   - 압축은 반드시 이 명령으로 만듦. 윈도우 탐색기·PowerShell로 만든 압축은 Netlify가 거절함  
     ("separates folders with backslashes" 오류)
3. Netlify에 올리기  
   - https://app.netlify.com/projects/bangjeung 접속(팀 계정 로그인)  
   - 오른쪽 위 **Drop new files** → `deploy/dist.zip` 선택  
   - "Publish these files as a new version?" 창에서 **Publish new version** 클릭  
   - 왼쪽에 `Dropped dist.zip`이 **Live**·**Published**로 바뀌면 끝
4. 확인하기  
   - https://bangjeung.netlify.app 과 https://bangjeung.netlify.app/prototype/ 열어 바뀐 내용 확인  
   - 혹시 로그인 화면이 나오면 Netlify 프로젝트 화면의 **Share** → Who can see it을 **Public**으로 둠
5. 되돌리기: 잘못 올렸으면 Netlify 프로젝트 화면의 **Activity**에서 이전 판을 골라 다시 Live로 되돌림

- 2026-12-09 위 2 ~ 4번을 실제로 한 번 돌려 정상 게시 확인함(두 주소 모두 응답 200)
