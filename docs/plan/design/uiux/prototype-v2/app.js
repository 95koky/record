/* 방증 프로토타입 v2 — 한 파일 클릭형. 서버 없이 화면 상태만 흉내 냄 */
(function () {
  'use strict';

  /* ---------- 아이콘 ---------- */
  const P = {
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    home: '<path d="M4 11l8-6 8 6v8H4z"/><path d="M10 19v-5h4v5"/>',
    share: '<path d="M12 4v11M8 8l4-4 4 4"/><path d="M5 13v6h14v-6"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M20 16l-5-5-7 8"/>',
    pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    sparkle: '<path d="M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z"/>',
    flaw: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-5 8-5s6.5 1 8 5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>',
    refresh: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'
  };
  const ic = (n, cls) => `<svg class="i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  const img = n => `images/${n}.jpg`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 고정 자료 ---------- */
  const TAGS = ['얼룩', '긁힘', '곰팡이', '작동 안 됨', '냄새', '기타'];
  const SPACES = [
    { id: 'entry', name: '현관', req: true, parts: '문·도어락·신발장·바닥', img: 'entry', close: 'flaw-wall', tip: '문 앞에서 현관 전체가 보이게' },
    { id: 'room', name: '방(거실 포함)', short: '방', req: true, parts: '벽지·바닥·천장·콘센트', img: 'room', close: 'flaw-floor', tip: '방 입구에서 바닥까지 보이게', out: 'out-room' },
    { id: 'bath', name: '욕실', req: true, parts: '세면대·변기·배수구·실리콘·환풍기·타일', img: 'bath', close: 'flaw-mold', tip: '문 앞에서 욕실 전체가 보이게', out: 'out-bath' },
    { id: 'window', name: '창문', req: false, parts: '창틀·방충망·실리콘·곰팡이', img: 'window', close: 'flaw-wall', tip: '창 전체가 보이게' },
    { id: 'kitchen', name: '주방', req: false, parts: '싱크대·배수구·가스레인지·후드', img: 'kitchen', close: 'flaw-wall', tip: '싱크대와 조리대가 보이게' }
  ];
  const SP = Object.fromEntries(SPACES.map(s => [s.id, s]));
  const REQ = SPACES.filter(s => s.req);
  const sname = id => SP[id].short || SP[id].name;
  const HOUSE = { addr: '서울 관악구 봉천로12길 34', short: '봉천로12길 34' };
  const LINK = 'bangjeung.kr/r/k7QmX2pa9LwV4tRz8nBc1yHd6sJf3uEq';
  const T = { moveIn: '12월 9일', addUntil: '12월 14일', confirmed: '12월 9일 오후 3:42', sent: '12월 9일 오후 3:45', opened: '12월 9일 오후 7:12', answered: '12월 9일 오후 7:20' };

  /* ---------- 화면 목록 ---------- */
  const STEPS = [
    { ch: 1, id: 'welcome', t: '시작·카카오 로그인', s: 'REC-010 · 040', seed: 0 },
    { ch: 1, id: 'house', t: '집 정보 2칸', s: 'REC-030', seed: 0 },
    { ch: 1, id: 'home', t: '진행판', s: 'REC-060 · 100 · 120', seed: 1 },
    { ch: 1, id: 'camera', t: '공간 촬영', s: 'REC-070', seed: 1 },
    { ch: 1, id: 'spacecheck', t: '흠 있나요? 한 번 고르기', s: 'REC-060 · 110', seed: 2 },
    { ch: 1, id: 'detail', t: '상세 기록(이름표·100자)', s: 'REC-090', seed: 3 },
    { ch: 1, id: 'review', t: '최종확인', s: 'REC-130', seed: 4 },
    { ch: 1, id: 'sealed', t: '확정·집주인에게 알리기', s: 'REC-140 · DLV-010 · 020', seed: 5 },
    { ch: 1, id: 'status', t: '집주인 상태', s: 'DLV-090 · 100', seed: 6 },
    { ch: 2, id: 'link', t: '링크 첫 화면(로그인 전)', s: 'DLV-040 · REC-020', seed: 6 },
    { ch: 2, id: 'view', t: '기록 열람·응답', s: 'DLV-050 · 060 · 070', seed: 7 },
    { ch: 2, id: 'answered', t: '응답 완료', s: 'DLV-060', seed: 8 },
    { ch: 3, id: 'status2', t: '응답 도착', s: 'DLV-090', seed: 8 },
    { ch: 3, id: 'notify', t: '퇴거 한 달 전 알림', s: 'REC-190', seed: 8 },
    { ch: 3, id: 'outhome', t: '퇴거 진행판', s: 'REC-200 · 210', seed: 9 },
    { ch: 3, id: 'outcam', t: '퇴거 촬영(겹쳐 보기)', s: 'REC-200', seed: 9 },
    { ch: 3, id: 'compare', t: '입주·퇴거 나란히 비교', s: 'REC-220 · 230', seed: 10 }
  ];
  const CHAPTERS = { 1: ['입주 기록', '임차인 앱'], 2: ['집주인 확인', '임대인 웹'], 3: ['퇴거 비교', '임차인 앱'] };

  const WHY = {
    welcome: ['로그인은 앱을 처음 열 때 한 번. 찍은 뒤에 로그인을 요구하지 않음', '첫 화면에 서비스가 지키는 세 가지(빠짐없이·잃어버리지 않게·알렸다는 것까지)만 둠', '이름·전화번호는 받지 않고 카카오 계정 구분 번호만 받음'],
    house: ['촬영 전에 적는 칸은 집 주소·입주일 2칸뿐', '퇴거 예정일은 접어 두고 나중에 넣을 수 있음', '입주일이 오늘보다 뒤면 그 칸만 짚어 알려 줌'],
    home: ['맨 아래 버튼 하나가 "다음에 찍을 곳"을 알려 줌. 순서를 몰라도 따라가면 끝남', '채움은 초록 체크, 빈 곳은 점선 원. 색과 모양을 함께 씀', '선택 공간(창문·주방)은 필수 3곳을 채운 뒤에 한 번만 권함', '"필수만 찍으면 안전" 같은 말은 쓰지 않음'],
    camera: ['앱 안 카메라만 씀. 사진첩에서 고르는 버튼이 없음', '전체 사진부터 찍고, 흠이 있으면 가까이 사진을 더함', '한 공간 5장까지(전체 1 + 가까이 4)', '얼굴·우편물·서류가 찍히지 않게 안내가 늘 떠 있음'],
    spacecheck: ['공간 상태를 찍기 전이 아니라 전체 사진을 찍은 직후에 물음', '흠 없음이면 바로 마침, 흠 있음이면 가까이 찍기로 이어짐', '필수 3곳에는 "해당 없음"이 없음', '확정 전에는 다시 찍기 가능'],
    detail: ['순서: 사진 → 짧은 글(100자) → 흠 이름표', '이름표 한 번만 눌러도 끝. 글은 건너뛰어도 됨', '냄새·작동 안 됨은 사진으로 알기 어려워 글을 권함(강제 아님)'],
    review: ['채운 곳·사진 수·흠 수를 한 화면에', '찍지 않은 선택 공간 목록을 한 번 확인해야 확정 버튼이 켜짐', '"확정 뒤에는 고칠 수 없어요"가 확정 버튼 바로 위에 있음', '덧붙이기 마지막 날을 날짜로 보여 줌'],
    sealed: ['확정 화면과 보내기 화면을 하나로 합침. 잠근 직후 바로 알리기로 이어짐', '메시지는 고정 문구에 흠 목록만 채움. 사진·동호수·이름은 넣지 않음', '보내기는 휴대폰 공유하기로 내 손으로. 돌아오면 "보내셨나요?"를 물음'],
    status: ['앱 맨 위에 집주인 상태. 보냄 → 열람 → 응답 3칸으로 지금 위치를 보여 줌', '"집주인이 봤다"가 아니라 "링크를 연 계정"으로 씀', '"링크에 문제가 있나요?"는 카드 아래 작은 글씨로 늘 있음', '"집주인 화면으로 보기"로 내 기록이 어떻게 보이는지 확인'],
    link: ['로그인 전 화면에는 집 안 사진이 없고 동·호수를 가림', 'PRD 확정 6줄을 위에서 아래 순서 그대로. 카카오 로그인 버튼이 마지막', '첫 줄(보낸 사람·집)만 크게 보여 무슨 링크인지 바로 알게 함'],
    view: ['공간마다 사진·흠·응답 버튼을 한 묶음으로', '버튼 이름은 "받아 보았어요(내용 동의 아님)"와 "다른 의견 남기기"만', '맨 아래에서 남은 곳을 한 번에 응답할 수 있음', '다른 의견에는 글 300자와 사진첩 사진을 붙일 수 있음'],
    answered: ['남긴 응답은 지워지지 않음. 바꾸면 새 줄로 쌓임', '응답하면 임차인 앱에 바로 보인다는 것을 알려 줌'],
    status2: ['응답이 오면 상태 카드가 공간별 응답과 다른 의견 글을 보여 줌', '무응답을 동의로 표시하지 않음', '응답 뒤에는 새 링크 만들기·열람 계정 풀기가 막힘'],
    notify: ['서버가 보내는 알림이 아니라 앱이 미리 예약해 둔 휴대폰 알림', '퇴거 한 달 전과 퇴거 당일 두 번'],
    outhome: ['입주 때 흠을 남긴 곳이 맨 위에 옴', '공간 이름은 입주 때와 같아 짝지을 수 있음', '퇴거 기록도 확정하면 잠김(입주 기록과 따로)'],
    outcam: ['입주 때 같은 종류 사진을 반투명으로 겹쳐 보여 같은 각도로 맞춤', '겹침은 눈으로 맞추는 보조선. 찍힌 사진에는 들어가지 않음', '흠 있던 곳은 가까이 사진도 이어서 찍음'],
    compare: ['같은 공간·같은 종류끼리 왼쪽 입주, 오른쪽 퇴거', '한 공간씩 넘기며 퇴거 점검 자리에서 보여 줌', '나란히 놓기만 함. 책임·공제를 판단하는 말이 없음', '통상 손모 안내는 예시로만 보여 줌(선택 기능)']
  };

  /* ---------- 상태 ---------- */
  let S;
  function fresh() {
    return {
      screen: 'welcome',
      house: { addr: '', moveIn: '', moveOut: '', showOut: false },
      sp: Object.fromEntries(SPACES.map(s => [s.id, { status: null, photos: [] }])),
      cur: { space: 'entry', kind: 'full', photo: 0 },
      naChecked: false,
      confirmed: false,
      sent: null,
      ll: { opened: false, ans: {}, notes: {} },
      preview: false,
      out: { sp: { entry: [], room: [], bath: [] }, confirmed: false, ghost: true, cur: 'room', kind: 'full' },
      cmp: 'room',
      _pick: null
    };
  }
  function addPhoto(id, kind, extra) {
    const s = SP[id];
    S.sp[id].photos.push(Object.assign({ kind, img: kind === 'full' ? s.img : s.close, tag: null, memo: '' }, extra || {}));
  }
  function seed(level) {
    S = fresh();
    if (level >= 1) S.house = { addr: HOUSE.addr, moveIn: '2026-12-09', moveOut: '', showOut: false };
    if (level >= 2) { addPhoto('entry', 'full'); S.cur = { space: 'entry', kind: 'full', photo: 0 }; }
    if (level >= 3) {
      S.sp.entry.status = 'ok';
      addPhoto('room', 'full'); S.sp.room.status = 'flaw';
      addPhoto('room', 'close');
      S.cur = { space: 'room', kind: 'close', photo: 1 };
    }
    if (level >= 4) {
      S.sp.room.photos[1].tag = '긁힘'; S.sp.room.photos[1].memo = '거실 바닥 가운데 찍힘';
      addPhoto('bath', 'full'); addPhoto('bath', 'close', { tag: '곰팡이', memo: '천장 모서리' });
      S.sp.bath.status = 'flaw';
      addPhoto('window', 'full'); S.sp.window.status = 'ok';
    }
    if (level >= 5) { S.naChecked = true; S.confirmed = true; }
    if (level >= 6) S.sent = { via: '카카오톡', at: T.sent };
    if (level >= 7) S.ll.opened = true;
    if (level >= 8) {
      S.ll.ans = { entry: 'ack', room: 'ack', bath: 'op' };
      S.ll.notes = { bath: '입주 전 청소 때는 곰팡이가 없었던 것으로 압니다. 사진 붙여요.' };
    }
    if (level >= 10) {
      S.out.sp = { room: [{ kind: 'full', img: 'out-room' }, { kind: 'close', img: 'flaw-floor' }], bath: [{ kind: 'full', img: 'out-bath' }, { kind: 'close', img: 'flaw-mold' }], entry: [{ kind: 'full', img: 'entry' }] };
      S.out.confirmed = true;
    }
  }

  /* ---------- 계산 ---------- */
  const filled = id => S.sp[id].status === 'ok' || (S.sp[id].status === 'flaw' && S.sp[id].photos.length > 0);
  const reqDone = () => REQ.filter(s => filled(s.id)).length;
  const nextReq = () => REQ.find(s => !filled(s.id));
  const allPhotos = () => SPACES.reduce((n, s) => n + S.sp[s.id].photos.length, 0);
  const flawCount = () => SPACES.reduce((n, s) => n + S.sp[s.id].photos.filter(p => p.kind === 'close').length, 0);
  const notTaken = () => SPACES.filter(s => !s.req && !filled(s.id));
  const flawLines = () => {
    const out = [];
    SPACES.forEach(s => S.sp[s.id].photos.filter(p => p.kind === 'close').forEach(p => {
      out.push(`· ${sname(s.id)}: ${p.tag ? p.tag : '흠 사진 1장'}${p.memo ? '(' + p.memo.slice(0, 12) + ')' : ''}`);
    }));
    return out.length ? out.slice(0, 10).join('\n') + (out.length > 10 ? `\n외 ${out.length - 10}건` : '') : '흠으로 표시한 곳은 없어요';
  };
  const ansCount = () => REQ.filter(s => S.ll.ans[s.id]).length;

  /* ---------- 틀 ---------- */
  const $ = sel => document.querySelector(sel);
  function statusbar(dark) {
    return `<div class="notch"></div><div class="statusbar ${dark ? 'dark' : ''}"><span>9:41</span><span class="icons">
      <span style="width:17px;height:10px;clip-path:polygon(0 70%,25% 70%,25% 100%,0 100%,0 70%,33% 45%,58% 45%,58% 100%,33% 100%,33% 45%,66% 20%,91% 20%,91% 100%,66% 100%,66% 20%);background:currentColor"></span>
      <span style="width:24px;height:11px;border:1.5px solid currentColor;background:none;border-radius:3px;position:relative"><span style="position:absolute;inset:1.5px;right:5px;border-radius:1px;background:currentColor"></span></span></span></div>`;
  }
  function browser() {
    return `<div class="browser"><div class="urlbar">${ic('lock')}<span>bangjeung.kr/r/k7Qm…</span><span class="kt">카카오톡 인터넷 창</span></div></div>`;
  }
  function appbar(title, back, right) {
    return `<div class="appbar">${back ? `<button class="iconbtn" onclick="A.go('${back}')" aria-label="뒤로">${ic('left')}</button>` : '<span style="width:44px"></span>'}
      <div class="ttl">${title}</div>${right || ''}</div>`;
  }

  /* ---------- 화면 ---------- */
  const R = {};

  R.welcome = () => `${statusbar()}
    <div class="view"><div class="welcome">
      <div class="logo"><span class="mark">${ic('shield')}</span>방증</div>
      <div class="h1 mt32">입주 날 방 상태,<br>빠짐없이 남겨 두세요</div>
      <p class="body mt12">퇴거 정산 때 꺼내 보는 입주 기록이에요.</p>
      <div class="values">
        <div class="value"><span class="ic">${ic('list')}</span><div><b>빠짐없이</b><span>현관·방·욕실을 차례로 안내해요</span></div></div>
        <div class="value"><span class="ic">${ic('lock')}</span><div><b>잃어버리지 않게</b><span>찍는 대로 내 계정에 보관돼요</span></div></div>
        <div class="value"><span class="ic">${ic('eye')}</span><div><b>알렸다는 것까지</b><span>집주인이 열어 보면 기록이 남아요</span></div></div>
      </div>
    </div></div>
    <div class="dock clear"><div class="btns">
      <button class="btn kakao" onclick="A.go('house')">${ic('msg')}카카오로 시작하기</button>
      <p class="tiny" style="text-align:center">이름·전화번호는 받지 않아요 · <u>개인정보 처리방침</u></p>
    </div></div>`;

  R.house = () => {
    const h = S.house, ok = h.addr && h.moveIn;
    return `${statusbar()}${appbar('', 'welcome')}
    <div class="view"><div class="pad">
      <div class="h2 mt8">어느 집에 입주하세요?</div>
      <p class="small mt8">두 칸만 적으면 바로 찍기 시작해요.</p>
      <div class="field mt24"><label>집 주소</label>
        <button class="input ${h.addr ? 'filled' : 'empty'}" onclick="A.fill('addr')">${ic('pin')}${h.addr || '도로명 주소 검색'}</button>
        ${h.addr ? '<span class="tiny">동·호수는 집주인에게 보여 줄 때 가려져요</span>' : ''}
      </div>
      <div class="field mt20"><label>입주일</label>
        <button class="input ${h.moveIn ? 'filled' : 'empty'}" onclick="A.fill('moveIn')">${ic('cal')}${h.moveIn ? '2026년 12월 9일 (오늘)' : '날짜 고르기'}</button>
      </div>
      ${h.showOut ? `<div class="field mt20"><label>퇴거 예정일 <em>선택</em></label>
        <button class="input ${h.moveOut ? 'filled' : 'empty'}" onclick="A.fill('moveOut')">${ic('cal')}${h.moveOut ? '2028년 12월 9일' : '날짜 고르기'}</button>
        <span class="tiny">한 달 전과 당일에 휴대폰 알림을 맞춰 둬요</span></div>`
        : `<button class="row mt20 small" style="color:var(--primary);font-weight:600" onclick="A.set('house.showOut',true)">${ic('plus')}퇴거 예정일도 넣기 (선택)</button>`}
    </div></div>
    <div class="dock"><div class="hint">${ok ? '찍는 대로 계정에 보관돼요' : '주소와 입주일을 눌러 채워 보세요'}</div>
      <button class="btn primary" ${ok ? '' : 'disabled'} onclick="A.go('home')">기록 시작</button></div>`;
  };

  function spaceRow(s, isNext) {
    const st = S.sp[s.id], ph = st.photos, f = filled(s.id);
    const thumb = ph.length ? `<div class="thumb"><img src="${img(ph[0].img)}" alt=""><span class="cnt">${ph.length}</span></div>`
      : `<div class="thumb empty">${ic('camera')}</div>`;
    const flaws = ph.filter(p => p.kind === 'close').length;
    let chips = '<span class="chip">비어 있음</span>';
    if (st.status === 'ok') chips = `<span class="chip ok">${ic('check')}흠 없음</span>`;
    if (st.status === 'flaw') chips = `<span class="chip flaw">${ic('flaw')}흠 ${flaws}건</span>`;
    const mark = f ? `<span class="mark-ok">${ic('check')}</span>` : `<span class="mark-empty"></span>`;
    return `<button class="space ${isNext ? 'next' : ''}" onclick="A.openSpace('${s.id}')">${thumb}
      <div><div class="nm">${s.name}</div><div class="pt">${s.parts}</div><div class="st">${chips}</div></div>${mark}</button>`;
  }

  R.home = () => {
    const done = reqDone(), nx = nextReq();
    const opt = SPACES.filter(s => !s.req);
    const cta = nx
      ? `<button class="btn primary" onclick="A.shoot('${nx.id}')">${ic('camera')}${sname(nx.id)} 찍기</button>`
      : `<button class="btn primary" onclick="A.go('review')">최종확인으로</button>`;
    const optHtml = done < 3
      ? `<div class="collapsed"><span>창문·주방 등은 필수 3곳을 채운 뒤에 권해 드려요</span>${ic('lock')}</div>`
      : `<div class="note mt4" style="margin-bottom:10px">${ic('sparkle')}<span>필수 3곳을 채웠어요. 창문·주방도 남겨 둘까요?</span></div>
        <div class="optbox">${opt.map(s => {
          const st = S.sp[s.id];
          const right = filled(s.id) ? `<span class="chip ok">${ic('check')}채움</span>`
            : st.status === 'na' ? `<button class="chip" onclick="A.setNA('${s.id}',false)">해당 없음 · 되돌리기</button>`
            : `<span class="acts"><button class="btn small line" onclick="A.setNA('${s.id}',true)">해당 없음</button><button class="btn small secondary" onclick="A.shoot('${s.id}')">찍기</button></span>`;
          return `<div class="optrow"><div><div class="nm">${s.name}</div><div class="tiny">${s.parts}</div></div>${right}</div>`;
        }).join('')}</div>`;
    return `${statusbar()}
    <div class="view sub">
      <div class="homehead">
        <div class="eyebrow">입주 기록 · 확정 전</div>
        <div class="addr">${HOUSE.short}</div>
        <div class="meta"><span class="chip">${ic('cal')}입주 ${T.moveIn}</span><span class="chip navy">${ic('lock')}찍는 대로 계정에 보관</span></div>
        <div class="progress"><div class="label"><b>필수 3곳 중 <em>${done}곳</em> 채움</b><span class="tiny">사진 ${allPhotos()}장</span></div>
          <div class="segs">${REQ.map(s => `<span class="seg ${filled(s.id) ? 'on' : ''}"></span>`).join('')}</div></div>
      </div>
      <div class="sect"><h3>필수 3곳<span class="tiny">어느 곳이든 먼저 찍어도 돼요</span></h3>
        <div class="spaces">${REQ.map(s => spaceRow(s, nx && nx.id === s.id)).join('')}</div></div>
      <div class="sect" style="padding-bottom:20px"><h3>더 남길 곳 (선택)</h3>${optHtml}</div>
    </div>
    <div class="dock"><div class="hint">${nx ? `다음은 <b style="color:var(--ink)">${sname(nx.id)}</b>예요` : '필수 3곳을 모두 채웠어요'}</div>${cta}</div>`;
  };

  R.camera = () => {
    const c = S.cur, s = SP[c.space], ph = S.sp[c.space].photos;
    const scene = c.kind === 'full' ? s.img : s.close;
    const last = ph[ph.length - 1];
    const hasFull = ph.some(p => p.kind === 'full');
    return `<div class="cam">${statusbar(true)}
      <div class="top"><button class="iconbtn" onclick="A.go('home')" aria-label="닫기">${ic('x')}</button>
        <div class="ttl">${sname(c.space)} · ${c.kind === 'full' ? '전체' : '가까이'} 사진</div><div class="count">${ph.length}/5</div></div>
      <div class="finder"><img src="${img(scene)}" alt="">
        <div class="frame"><i></i><i></i><i></i><i></i></div>
        <div class="camtip">${c.kind === 'full' ? s.tip : '흠이 화면 가운데 오게 가까이'}</div>
        <div class="camprivacy">${ic('info')}얼굴·우편물·서류가 찍히지 않게</div>
        <div class="flash" id="flash"></div>
      </div>
      <div class="camctl">
        <div class="kinds"><button class="${c.kind === 'full' ? 'on' : ''}" onclick="A.kind('full')">전체</button><button class="${c.kind === 'close' ? 'on' : ''}" onclick="A.kind('close')">가까이</button></div>
        <div class="shutrow">
          <div class="lastshot">${last ? `<img src="${img(last.img)}" alt="">` : ''}</div>
          <button class="shutter" onclick="A.snap()" aria-label="찍기"><span></span></button>
          ${hasFull ? `<button class="camdone" onclick="A.go('${S.sp[c.space].status === 'flaw' ? 'detail' : 'spacecheck'}')">완료</button>` : '<span></span>'}
        </div>
      </div></div><div class="homebar light"></div>`;
  };

  R.spacecheck = () => {
    const id = S.cur.space, s = SP[id], st = S.sp[id];
    const full = st.photos.find(p => p.kind === 'full');
    const pick = S._pick;
    return `${statusbar()}${appbar(sname(id), 'home')}
    <div class="view"><div class="pad">
      <div class="photo" style="aspect-ratio:4/3"><img src="${img(full ? full.img : s.img)}" alt=""><span class="badge">전체</span><span class="time">${ic('check')}계정에 보관됨</span></div>
      <button class="tiny mt8 row" style="color:var(--ink-2)" onclick="A.retake()">${ic('refresh')}다시 찍기</button>
      <div class="h2 mt16">이 공간에 흠이 있나요?</div>
      <p class="small mt4">${s.parts}을 둘러보고 골라 주세요.</p>
      <div class="choice mt16">
        <button class="opt ${pick === 'ok' ? 'on' : ''}" onclick="A.pick('ok')"><span class="ic">${ic('check')}</span><div><b>흠 없음</b><span>전체 사진 한 장으로 마쳐요</span></div><span class="radio"></span></button>
        <button class="opt ${pick === 'flaw' ? 'on' : ''}" onclick="A.pick('flaw')"><span class="ic">${ic('flaw')}</span><div><b>흠 있음</b><span>흠을 가까이 한 장 더 찍어요</span></div><span class="radio"></span></button>
      </div>
      ${pick === 'ok' ? `<div class="field mt20"><label>짧은 메모 <em>선택</em></label>
        <textarea class="textarea" maxlength="100" placeholder="예: 도어락 새것으로 교체됨" oninput="A.count(this)"></textarea><div class="counter"><span id="cnt">0</span>/100</div></div>` : ''}
      <div style="height:16px"></div>
    </div></div>
    <div class="dock">${pick === 'flaw' ? `<button class="btn primary" onclick="A.toClose()">${ic('camera')}가까이 찍기</button>`
      : `<button class="btn primary" ${pick ? '' : 'disabled'} onclick="A.finishSpace()">${sname(id)} 마치기</button>`}</div>`;
  };

  R.detail = () => {
    const id = S.cur.space, st = S.sp[id];
    const i = Math.max(0, Math.min(S.cur.photo, st.photos.length - 1));
    const p = st.photos[i];
    const full = st.photos.length >= 5;
    return `${statusbar()}${appbar(`${sname(id)} · 흠 기록`, 'home')}
    <div class="view"><div class="pad">
      <div class="photo" style="aspect-ratio:4/3"><img src="${img(p.img)}" alt=""><span class="badge">${p.kind === 'full' ? '전체' : '가까이'}</span><span class="time">${ic('check')}계정에 보관됨</span></div>
      <div class="field mt20"><label>어떤 흠인지 짧게 <em>선택 · 건너뛰어도 돼요</em></label>
        <textarea class="textarea" maxlength="100" placeholder="예: 거실 바닥 가운데 찍힘" oninput="A.memo(this)">${esc(p.memo)}</textarea>
        <div class="counter"><span id="cnt">${p.memo.length}</span>/100</div></div>
      ${p.kind === 'close' ? `<div class="field mt12"><label>흠 이름표 <em>하나만 눌러도 돼요</em></label>
        <div class="tags">${TAGS.map(t => `<button class="tag ${p.tag === t ? 'on' : ''}" onclick="A.tag('${t}')">${p.tag === t ? ic('check') : ''}${t}</button>`).join('')}</div>
        ${p.tag === '냄새' || p.tag === '작동 안 됨' ? '<p class="tiny mt4">사진만으로는 알기 어려워요. 위에 한 줄 적어 두면 좋아요</p>' : ''}
      </div>` : ''}
      <div class="field mt20"><label>이 공간 사진 <em>${st.photos.length}/5</em></label>
        <div class="strip">${st.photos.map((q, k) => `<button class="s" onclick="A.photo(${k})" style="${k === i ? 'outline:2px solid var(--primary);outline-offset:1px' : ''}"><img src="${img(q.img)}" alt=""><span class="k">${q.kind === 'full' ? '전체' : '가까이'}</span></button>`).join('')}
        ${full ? '' : `<button class="s add" onclick="A.toClose()" aria-label="가까이 한 장 더">${ic('plus')}</button>`}</div></div>
      <div style="height:16px"></div>
    </div></div>
    <div class="dock"><div class="btns" style="grid-template-columns:1fr 1.4fr">
      <button class="btn line" ${full ? 'disabled' : ''} onclick="A.toClose()">한 장 더</button>
      <button class="btn primary" onclick="A.finishSpace()">${sname(id)} 마치기</button></div></div>`;
  };

  R.review = () => {
    const nt = notTaken(), done = reqDone(), missing = REQ.filter(s => !filled(s.id));
    const can = !missing.length && (nt.length === 0 || S.naChecked);
    return `${statusbar()}${appbar('최종확인', 'home')}
    <div class="view sub"><div class="pad">
      <div class="h2 mt8">확정하기 전에<br>한 번만 훑어보세요</div>
      <div class="stats mt16"><div class="stat"><b>${done}/3</b><span>필수 공간</span></div><div class="stat"><b>${allPhotos()}</b><span>사진</span></div><div class="stat"><b>${flawCount()}</b><span>흠</span></div></div>
      ${missing.length ? `<div class="note warn mt12">${ic('alert')}<span>${missing.map(s => sname(s.id)).join(', ')}이(가) 비어 있어요. 눌러서 바로 찍을 수 있어요</span></div>` : ''}
      <div class="small mt20" style="font-weight:700;color:var(--ink)">채운 곳</div>
      <div class="lines mt8">${SPACES.filter(s => filled(s.id)).map(s => {
        const ph = S.sp[s.id].photos, fl = ph.filter(p => p.kind === 'close');
        return `<div class="line"><div class="thumb"><img src="${img(ph[0].img)}" alt=""></div><div><b>${s.name}</b><div class="sm">사진 ${ph.length}장 · ${fl.length ? fl.map(p => p.tag || '흠 사진').join(', ') : '흠 없음'}</div></div><button class="iconbtn" onclick="A.openSpace('${s.id}')" aria-label="고치기">${ic('right')}</button></div>`;
      }).join('')}
      ${missing.map(s => `<div class="line"><div class="thumb empty">${ic('camera')}</div><div><b>${s.name}</b><div class="sm" style="color:var(--danger)">비어 있음</div></div><button class="btn small secondary" onclick="A.shoot('${s.id}')">찍기</button></div>`).join('')}</div>
      ${nt.length ? `<div class="small mt20" style="font-weight:700;color:var(--ink)">찍지 않은 선택 공간</div>
        <div class="lines mt8">${nt.map(s => `<div class="line"><div class="thumb">${ic('x')}</div><div><b>${s.name}</b><div class="sm">${S.sp[s.id].status === 'na' ? '해당 없음' : '찍지 않음'}</div></div><span></span></div>`).join('')}</div>
        <button class="check mt8 ${S.naChecked ? 'on' : ''}" onclick="A.set('naChecked',${!S.naChecked})"><span class="box">${S.naChecked ? ic('check') : ''}</span>찍지 않은 곳을 확인했어요. 이 곳들은 기록에 남지 않아요</button>` : ''}
      <div class="deadline mt12"><span class="small">확정 뒤 새 사진 덧붙이기</span><b>${T.addUntil}까지</b></div>
      <div style="height:16px"></div>
    </div></div>
    <div class="dock"><div class="hint" style="color:var(--ink);font-weight:600">확정 뒤에는 고칠 수 없어요</div>
      <button class="btn seal" ${can ? '' : 'disabled'} onclick="A.askSeal()">${ic('lock')}입주 기록 확정</button></div>`;
  };

  R.sealed = () => `${statusbar()}
    <div class="view"><div class="sealhead">
      <div class="sealicon">${ic('lock')}</div>
      <div class="h2">입주 기록을 잠갔어요</div>
      <p class="small mt4">${T.confirmed} 확정 · 방증 서버 시각 기준</p>
      <div class="row mt12" style="justify-content:center;gap:6px"><span class="chip">${ic('camera')}사진 ${allPhotos()}장</span><span class="chip">${ic('flaw')}흠 ${flawCount()}건</span></div>
    </div>
    <div class="pad mt16">
      <div class="h3">이제 집주인에게 알려 두세요</div>
      <p class="small mt4">집주인이 링크를 열면 열람한 기록이 남아요.</p>
      <div class="bubble mt12">안녕하세요, 새로 입주한 분이 보냈어요.
${HOUSE.addr} ${T.moveIn} 입주 기록을 공유드려요. 퇴거 정산 때 같이 꺼내 볼 수 있게 남겨 두었어요.

${flawLines()}

아래 링크에서 확인해 주시면 감사하겠습니다.
<span class="lk">${LINK.slice(0, 26)}…</span></div>
      <p class="tiny mt8">사진·동호수·내 이름은 메시지에 들어가지 않아요</p>
      <div style="height:16px"></div>
    </div></div>
    <div class="dock"><div class="btns">
      <button class="btn primary" onclick="A.share()">${ic('share')}공유하기로 보내기</button>
      <button class="btn ghost" onclick="A.later()">나중에 보내기</button></div></div>`;

  function tracker(stage) {
    const hm = t => t.replace('12월 9일 ', '');
    const nodes = [['보냄', S.sent ? hm(T.sent) : ''], ['열람', S.ll.opened ? hm(T.opened) : ''], ['응답', stage >= 3 ? hm(T.answered) : '']];
    const w = stage <= 1 ? 0 : stage === 2 ? 33.3 : 66.7;
    return `<div class="track"><span class="bar" style="width:${w}%"></span>${nodes.map((n, k) => {
      const reached = k + 1 <= stage, current = k + 1 === stage && stage < 3;
      return `<div class="tnode ${reached ? (current ? 'cur' : 'done') : ''}"><span class="dot">${reached && !current ? ic('check') : ''}</span>${n[0]}<small>${n[1] || ' '}</small></div>`;
    }).join('')}</div>`;
  }

  function statusCard() {
    const answered = ansCount() > 0, opened = S.ll.opened;
    const stage = !S.sent && !opened ? 0 : answered ? 3 : opened ? 2 : 1;
    const hasOp = Object.values(S.ll.ans).includes('op');
    const now = stage === 0 ? '아직 안 보냄' : stage === 1 ? '보냄 · 아직 열람 안 함' : stage === 2 ? '열람함 · 응답 기다리는 중 (열람 1일째)' : hasOp ? '다른 의견이 있어요' : '링크를 연 계정이 받아 보았어요';
    let body;
    if (stage === 0) body = `<p class="small mt8">집주인에게 링크를 보내면 열람 여부가 여기에 보여요.</p><button class="btn primary mt12" onclick="A.go('sealed')">${ic('share')}보내기</button>`;
    else {
      body = tracker(stage);
      if (stage === 1) body += `<p class="tiny mt12">${T.sent} ${S.sent.via}로 보냈다고 남김</p>`;
      if (stage >= 2) body += `<p class="tiny mt12">링크를 연 카카오 계정이 열람함 (실제 집주인인지는 확인하지 않음)</p>`;
      if (stage === 3) body += `<div class="resp">${REQ.map(s => {
        const a = S.ll.ans[s.id];
        return `<div class="r"><b>${sname(s.id)}</b>${a === 'ack' ? `<span class="chip navy">${ic('check')}받아 보았어요</span>` : a === 'op' ? `<span class="chip flaw">${ic('msg')}다른 의견</span>` : '<span class="chip">응답 없음</span>'}
          ${a === 'op' && S.ll.notes[s.id] ? `<p>“${esc(S.ll.notes[s.id])}”</p>` : ''}</div>`;
      }).join('')}</div><p class="tiny mt8">받아 보았어요는 내용에 동의한다는 뜻이 아니에요</p>`;
      body += `<div class="acts"><button class="btn small line" style="width:100%" onclick="A.share()">${ic('share')}다시 보내기</button><button class="btn small secondary" style="width:100%" onclick="A.preview()">${ic('eye')}집주인 화면 보기</button></div>
        <button class="trouble" onclick="A.trouble()">링크에 문제가 있나요?</button>`;
    }
    return `<div class="statuscard"><div class="lbl"><span>집주인 상태</span>${stage >= 2 ? '<span class="tiny">방금 새로 고침</span>' : ''}</div><div class="now">${now}</div>${body}</div>`;
  }

  function statusScreen(after) {
    const thumbs = SPACES.filter(s => filled(s.id)).map(s => `<span class="s"><img src="${img(S.sp[s.id].photos[0].img)}" alt=""></span>`).join('');
    return `${statusbar()}
    <div class="view sub">
      <div class="homehead" style="padding-bottom:14px"><div class="eyebrow">입주 기록 · 확정됨</div><div class="addr">${HOUSE.short}</div></div>
      <div class="pad mt12">${statusCard()}
        <div class="card pad16 mt12"><div class="locked"><span class="ic">${ic('lock')}</span><div style="flex:1"><b style="font-size:15px">내 입주 기록</b><div class="tiny">${T.confirmed} 확정 · 고칠 수 없게 잠김</div></div>${ic('right')}</div>
          <div class="strip mt12">${thumbs}</div></div>
        ${after ? `<div class="card pad16 mt12"><div class="locked"><span class="ic">${ic('bell')}</span><div style="flex:1"><b style="font-size:15px">퇴거 알림 예약됨</b><div class="tiny">퇴거 한 달 전·당일에 휴대폰이 알려 줘요</div></div><button class="btn small secondary" onclick="A.go('notify')">2년 뒤로</button></div></div>`
        : `<div class="card pad16 mt12"><div class="locked"><span class="ic">${ic('plus')}</span><div style="flex:1"><b style="font-size:15px">살아 보니 보이는 흠</b><div class="tiny">${T.addUntil}까지 사진을 덧붙일 수 있어요</div></div><button class="btn small secondary" onclick="A.toast('추가 기록은 이번 범위 밖이에요')">덧붙이기</button></div></div>`}
        <div style="height:16px"></div>
      </div></div>
    <div class="tabbar"><button class="on">${ic('home')}홈</button><button onclick="A.toast('기록 모아 보기는 이번 범위 밖이에요')">${ic('image')}기록</button><button onclick="A.toast('내 정보는 이번 범위 밖이에요')">${ic('user')}내 정보</button></div>`;
  }
  R.status = () => statusScreen(false);
  R.status2 = () => statusScreen(true);

  R.link = () => `${statusbar()}${browser()}
    <div class="view">
      <div class="webhead"><div class="logo"><span class="mark">${ic('shield')}</span>방증</div><span class="chip for">집주인용</span></div>
      <div class="hero"><div class="from">새로 입주한 분이 보냈어요</div><div class="t">입주 날 집 상태를<br>기록해 공유했어요</div>
        <div class="ad">${ic('pin')}<div>${HOUSE.addr}<small>동·호수는 가려져 있어요</small></div></div></div>
      <div class="sixlines">
        <div class="sixline"><span class="ic">${ic('eye')}</span><p>입주 날 집 상태를 같이 봐 두면, 퇴거 때 같은 사진을 보고 이야기할 수 있어요</p></div>
        <div class="sixline"><span class="ic">${ic('check')}</span><p>확인 버튼은 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요</p></div>
        <div class="sixline"><span class="ic">${ic('lock')}</span><p>이 기록은 처음 로그인한 카카오 계정 1개에서만 열려요. 기록을 받으실 분의 계정으로 로그인해 주세요.<small>보내신 분은 앱의 '집주인 화면으로 보기'에서 확인할 수 있어요</small></p></div>
        <div class="sixline"><span class="ic">${ic('info')}</span><p>로그인은 카카오 계정 기준이며, 방증은 실제 집주인인지 확인하지 않아요</p></div>
      </div>
      <div class="pad mt8"><button class="btn kakao" onclick="A.kakao()">${ic('msg')}카카오로 로그인하고 보기</button></div>
      <div class="webfoot"><a>개인정보 처리방침</a><a>문의하기</a></div>
      <div style="height:24px"></div>
    </div>`;

  function rsect(s) {
    const ph = S.sp[s.id].photos, a = S.ll.ans[s.id], pv = S.preview;
    const fl = ph.filter(p => p.kind === 'close');
    const grid = ph.map(p => `<div class="photo ${ph.length === 1 ? 'wide' : ''}"><img src="${img(p.img)}" alt=""><span class="badge">${p.kind === 'full' ? '전체' : '가까이'}</span></div>`).join('');
    const notes = fl.map(p => `<div class="flawnote"><span class="chip flaw">${ic('flaw')}${p.tag || '흠 사진'}</span><span class="small">${esc(p.memo || '')}</span></div>`).join('');
    let ans;
    if (a && !pv) ans = `<div class="ansdone">${a === 'ack' ? `${ic('check')}<b>받아 보았어요</b><span class="tiny">내용 동의 아님</span>` : `${ic('msg')}<b>다른 의견을 남겼어요</b>`}<button onclick="A.opinion('${s.id}')">바꾸기</button></div>`;
    else ans = `<div class="ansrow"><button class="btn line" ${pv ? 'disabled' : ''} onclick="A.ack('${s.id}')" style="flex-direction:column;gap:0;line-height:1.25">받아 보았어요<span style="font-size:11px;font-weight:500">(내용 동의 아님)</span></button><button class="btn line" ${pv ? 'disabled' : ''} onclick="A.opinion('${s.id}')">다른 의견 남기기</button></div>`;
    return `<div class="rsect"><div class="hd"><b>${s.name}</b>${fl.length ? `<span class="chip flaw">흠 ${fl.length}건</span>` : `<span class="chip ok">${ic('check')}흠 없음</span>`}</div>
      <div class="pgrid">${grid}</div>${notes}${ans}</div>`;
  }

  R.view = () => {
    const pv = S.preview, left = REQ.filter(s => !S.ll.ans[s.id]).length;
    const extra = SPACES.filter(s => !s.req && filled(s.id));
    return `${statusbar()}${pv ? '' : browser()}
    ${pv ? `<div class="previewbar">${ic('eye')}내 기록이에요. 집주인에게는 이렇게 보여요<button onclick="A.endPreview()">닫기</button></div>` : ''}
    <div class="view sub">
      <div class="rechead" style="background:#fff">
        <div class="eyebrow">새로 입주한 분의 입주 기록</div>
        <div class="h2 mt4">${HOUSE.addr}</div>
        <div class="meta"><span class="chip">${ic('cal')}입주 ${T.moveIn}</span><span class="chip navy">${ic('lock')}${T.confirmed} 확정</span></div>
        <div class="note mt12">${ic('info')}<span>확인 버튼은 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요</span></div>
      </div>
      ${REQ.map(rsect).join('')}
      ${extra.map(rsect).join('')}
      <div class="webfoot"><a>링크에 문제가 있나요?</a><a>문의하기</a></div>
      <div style="height:12px"></div>
    </div>
    ${pv ? '' : `<div class="dock"><div class="hint">필수 3곳 중 ${3 - left}곳 응답</div>
      ${left ? `<button class="btn primary" onclick="A.ackAll()">남은 ${left}곳 모두 받아 보았어요</button>` : `<button class="btn primary" onclick="A.go('answered')">응답 마치기</button>`}</div>`}`;
  };

  R.answered = () => `${statusbar()}${browser()}
    <div class="view"><div class="sealhead"><div class="sealicon" style="background:var(--success);box-shadow:0 0 0 8px var(--success-soft)">${ic('check')}</div>
      <div class="h2">응답을 남겼어요</div><p class="small mt4">보낸 분의 앱에 바로 보여요</p></div>
      <div class="pad mt16"><div class="lines" style="box-shadow:none;border:1px solid var(--line)">${REQ.map(s => {
        const a = S.ll.ans[s.id];
        return `<div class="line"><div class="thumb"><img src="${img(S.sp[s.id].photos[0].img)}" alt=""></div><div><b>${s.name}</b><div class="sm">${a === 'ack' ? '받아 보았어요 (내용 동의 아님)' : '다른 의견 남김'}</div></div><span class="tiny">${T.answered.replace('12월 9일 ', '')}</span></div>`;
      }).join('')}</div>
      <div class="note plain mt12">${ic('info')}<span>남긴 응답은 지워지지 않아요. 바꾸면 새 줄로 쌓이고, 보낸 분에게도 이전 응답이 함께 보여요</span></div></div></div>
    <div class="dock"><button class="btn line" onclick="A.go('view')">기록 다시 보기</button></div>`;

  R.notify = () => `<div class="lock"><div class="notch"></div>
      <div class="date">12월 9일 토요일</div><div class="clock">9:00</div>
      <div class="skip">2년이 지났어요 · 퇴거 한 달 전</div>
      <button class="noti" onclick="A.go('outhome')"><span class="ai">${ic('shield')}</span><div><div class="hd">방증<span>지금</span></div>
        <p>퇴거가 한 달 남았어요. 입주 기록을 꺼내 보고, 퇴거 날 같은 자리에서 찍어 두세요.</p></div></button>
      <p class="tiny" style="color:rgba(255,255,255,.7);margin-top:auto;margin-bottom:40px">알림을 눌러 보세요</p></div><div class="homebar light"></div>`;

  const outOrder = () => ['room', 'bath', 'entry'];
  const outNeed = id => S.sp[id].photos.some(p => p.kind === 'close') ? 2 : 1;
  const outFilled = id => (S.out.sp[id] || []).length >= outNeed(id);
  R.outhome = () => {
    const order = outOrder(), done = order.filter(outFilled).length, nx = order.find(id => !outFilled(id));
    return `${statusbar()}
    <div class="view sub">
      <div class="homehead"><div class="eyebrow">퇴거 기록 · 확정 전</div><div class="addr">${HOUSE.short}</div>
        <div class="meta"><span class="chip">${ic('cal')}퇴거 28년 12월 9일</span><span class="chip navy">${ic('lock')}입주 기록은 그대로 잠겨 있어요</span></div>
        <div class="progress"><div class="label"><b>3곳 중 <em>${done}곳</em> 찍음</b></div><div class="segs">${order.map(id => `<span class="seg ${outFilled(id) ? 'on' : ''}"></span>`).join('')}</div></div></div>
      <div class="sect"><h3>입주 때 흠을 남긴 곳부터</h3><div class="spaces">${order.map(id => {
        const inP = S.sp[id].photos[0], o = S.out.sp[id] || [], f = outFilled(id);
        const fl = S.sp[id].photos.filter(p => p.kind === 'close');
        return `<button class="space ${nx === id ? 'next' : ''}" onclick="A.outShoot('${id}')">
          <div class="thumb"><img src="${img(o.length ? o[0].img : inP.img)}" alt="" style="${o.length ? '' : 'opacity:.45'}"></div>
          <div><div class="nm">${SP[id].name}</div><div class="pt">입주 때 ${fl.length ? fl.map(p => p.tag || '흠').join(', ') : '흠 없음'}</div>
          <div class="st">${f ? `<span class="chip ok">${ic('check')}퇴거 사진 ${o.length}장</span>` : `<span class="chip">입주 사진 겹쳐 찍기</span>`}</div></div>
          ${f ? `<span class="mark-ok">${ic('check')}</span>` : '<span class="mark-empty"></span>'}</button>`;
      }).join('')}</div></div>
    </div>
    <div class="dock">${nx ? `<button class="btn primary" onclick="A.outShoot('${nx}')">${ic('camera')}${sname(nx)} 찍기</button>`
      : `<div class="hint" style="color:var(--ink);font-weight:600">확정 뒤에는 고칠 수 없어요</div><button class="btn seal" onclick="A.outSeal()">${ic('lock')}퇴거 기록 확정하고 비교 보기</button>`}</div>`;
  };

  R.outcam = () => {
    const id = S.out.cur, k = S.out.kind, s = SP[id];
    const inP = S.sp[id].photos.find(p => p.kind === k) || S.sp[id].photos[0];
    const scene = k === 'full' ? (s.out || s.img) : s.close;
    const o = S.out.sp[id] || [];
    return `<div class="cam">${statusbar(true)}
      <div class="top"><button class="iconbtn" onclick="A.go('outhome')" aria-label="닫기">${ic('x')}</button>
        <div class="ttl">퇴거 · ${sname(id)} ${k === 'full' ? '전체' : '가까이'}</div><div class="count">${o.length}/${outNeed(id)}</div></div>
      <div class="finder"><img src="${img(scene)}" alt="">
        ${S.out.ghost ? `<img class="ghost" src="${img(inP.img)}" alt="">` : ''}
        <div class="frame"><i></i><i></i><i></i><i></i></div>
        <div class="camtip">${k === 'full' ? '입주 사진과 겹치게 맞춰 찍어요' : '입주 때 흠 자리를 같은 거리에서'}</div>
        <button class="ghosttoggle ${S.out.ghost ? '' : 'off'}" onclick="A.ghost()"><span class="dot"></span>입주 사진 겹쳐 보기 ${S.out.ghost ? '켬' : '끔'}</button>
        <div class="camprivacy">${ic('info')}겹친 사진은 찍힌 사진에 들어가지 않아요</div>
        <div class="flash" id="flash"></div>
      </div>
      <div class="camctl"><div class="kinds"><button class="${k === 'full' ? 'on' : ''}">전체</button><button class="${k === 'close' ? 'on' : ''}">가까이</button></div>
        <div class="shutrow"><div class="lastshot"><img src="${img(inP.img)}" alt=""></div><button class="shutter" onclick="A.outSnap()" aria-label="찍기"><span></span></button><span class="tiny" style="color:rgba(255,255,255,.75);justify-self:end;text-align:right">왼쪽은<br>입주 사진</span></div>
      </div></div><div class="homebar light"></div>`;
  };

  R.compare = () => {
    const id = S.cmp, inP = S.sp[id].photos, o = S.out.sp[id] || [];
    const order = outOrder(), idx = order.indexOf(id);
    const kinds = ['full', 'close'].filter(k => inP.some(p => p.kind === k) || o.some(p => p.kind === k));
    const a = S.ll.ans[id];
    return `${statusbar()}${appbar('입주·퇴거 비교', 'status2', `<button class="iconbtn" style="margin-left:-44px" onclick="A.toast('PDF 저장은 선택 기능이에요')" aria-label="PDF로 저장">${ic('share')}</button>`)}
    <div class="view sub" style="padding-top:4px">
      <div class="segtabs">${order.map(k => `<button class="${k === id ? 'on' : ''}" onclick="A.cmp('${k}')">${sname(k)}</button>`).join('')}</div>
      ${kinds.map(k => {
        const l = inP.find(p => p.kind === k), r = o.find(p => p.kind === k);
        return `<div class="pair"><div class="hd"><span>${k === 'full' ? '전체' : '가까이'}</span>${k === 'close' && l && l.tag ? `<span class="chip flaw">${ic('flaw')}입주 때 ${l.tag}</span>` : ''}</div>
          <div class="two">${l ? `<div class="photo"><img src="${img(l.img)}" alt=""></div>` : '<div class="nopair">입주 기록 없음</div>'}${r ? `<div class="photo"><img src="${img(r.img)}" alt=""></div>` : '<div class="nopair">퇴거 사진 없음</div>'}</div>
          <div class="cap"><span>입주 · 26.12.9</span><span>퇴거 · 28.12.9</span></div>
          ${k === 'close' && l && l.memo ? `<p class="small mt8">입주 때 메모: “${esc(l.memo)}”</p>` : ''}</div>`;
      }).join('')}
      ${a ? `<div class="pair"><div class="hd"><span>입주 때 집주인 응답</span>${a === 'ack' ? `<span class="chip navy">받아 보았어요</span>` : `<span class="chip flaw">다른 의견</span>`}</div>${S.ll.notes[id] ? `<p class="small mt8">“${esc(S.ll.notes[id])}”</p>` : ''}</div>` : ''}
      <div class="pad mt12"><div class="note plain">${ic('info')}<span>사진을 나란히 놓기만 해요. 달라진 곳의 책임이나 공제 여부를 판단하지 않아요</span></div>
        <button class="row small mt12" style="color:var(--primary);font-weight:600" onclick="A.wear()">${ic('info')}통상 손모 안내 보기</button></div>
      <div style="height:16px"></div>
    </div>
    <div class="dock"><div class="btns" style="grid-template-columns:1fr 1fr">
      <button class="btn line" ${idx === 0 ? 'disabled' : ''} onclick="A.cmp('${order[idx - 1] || id}')">이전 공간</button>
      <button class="btn primary" ${idx === order.length - 1 ? 'disabled' : ''} onclick="A.cmp('${order[idx + 1] || id}')">다음 공간 ${idx + 1}/${order.length}</button></div></div>`;
  };

  /* ---------- 창 ---------- */
  function overlay(html, center) {
    close();
    const d = document.createElement('div');
    d.className = 'scrim' + (center ? ' center' : '');
    d.id = 'ov';
    d.innerHTML = html;
    d.addEventListener('click', e => { if (e.target === d) close(); });
    $('#screen').appendChild(d);
  }
  function close() { const o = $('#ov'); if (o) o.remove(); }
  let tt;
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; $('#screen').appendChild(t); }
    t.innerHTML = ic('check') + esc(msg);
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 1800);
  }
  function loading(msg, ms, then) {
    const d = document.createElement('div');
    d.className = 'loading'; d.innerHTML = `<div class="spin"></div>${msg}`;
    $('#screen').appendChild(d);
    setTimeout(() => { d.remove(); then(); }, ms);
  }

  /* ---------- 그리기 ---------- */
  function render() {
    const scr = S.screen;
    $('#screen').innerHTML = (R[scr] || R.welcome)() + (scr.includes('cam') || scr === 'notify' ? '' : '<div class="homebar"></div>');
    const st = STEPS.find(x => x.id === scr);
    document.querySelectorAll('.step').forEach(b => b.classList.toggle('on', b.dataset.id === scr));
    $('#why').innerHTML = st ? `<h3>${st.t} — 이렇게 짰어요</h3><ul>${(WHY[scr] || []).map(x => `<li>${x}</li>`).join('')}</ul><div class="refs">근거 유저스토리: UFR-${st.s}</div>` : '';
    const v = document.querySelector('.view'); if (v) v.scrollTop = 0;
  }
  function buildGuide() {
    let h = '';
    [1, 2, 3].forEach(ch => {
      h += `<div class="chapter"><h2>${ch}. ${CHAPTERS[ch][0]} <span class="who">${CHAPTERS[ch][1]}</span></h2>`;
      STEPS.forEach((s, i) => {
        if (s.ch !== ch) return;
        h += `<button class="step" data-id="${s.id}" onclick="A.jump('${s.id}')"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="t">${s.t}</span><span class="s">${s.s}</span></button>`;
      });
      h += '</div>';
    });
    $('#steps').innerHTML = h;
  }

  /* ---------- 동작 ---------- */
  const A = window.A = {
    go(id) { close(); S._pick = null; if (id !== 'view') S.preview = false; S.screen = id; render(); },
    jump(id) {
      const st = STEPS.find(x => x.id === id);
      seed(st.seed);
      S.screen = id; render();
    },
    reset() { seed(0); render(); },
    set(path, val) {
      const k = path.split('.'); let o = S;
      while (k.length > 1) o = o[k.shift()];
      o[k[0]] = val; render();
    },
    fill(f) {
      if (f === 'addr') S.house.addr = HOUSE.addr;
      if (f === 'moveIn') S.house.moveIn = '2026-12-09';
      if (f === 'moveOut') S.house.moveOut = '2028-12-09';
      render();
    },
    toast,
    openSpace(id) {
      const st = S.sp[id];
      S.cur.space = id;
      if (!st.photos.length) return A.shoot(id);
      if (st.status === 'flaw') {
        const k = st.photos.findIndex(p => p.kind === 'close');
        S.cur.photo = k < 0 ? 0 : k; S.screen = 'detail';
      } else { S._pick = st.status; S.screen = 'spacecheck'; }
      render();
    },
    shoot(id) { close(); S.cur = { space: id, kind: 'full', photo: 0 }; S.screen = 'camera'; render(); },
    kind(k) { S.cur.kind = k; render(); },
    snap() {
      const c = S.cur, st = S.sp[c.space];
      if (st.photos.length >= 5) return toast('이 공간은 5장까지 남길 수 있어요');
      const f = $('#flash'); if (f) { f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
      addPhoto(c.space, c.kind);
      setTimeout(() => {
        if (c.kind === 'close') { st.status = 'flaw'; S.cur.photo = st.photos.length - 1; S.screen = 'detail'; }
        else if (st.status === 'flaw') { S.cur.photo = st.photos.length - 1; S.screen = 'detail'; }
        else { S._pick = st.status; S.screen = 'spacecheck'; }
        render();
      }, 380);
    },
    retake() {
      const st = S.sp[S.cur.space];
      st.photos = st.photos.filter(p => p.kind !== 'full'); st.status = null;
      A.shoot(S.cur.space);
    },
    pick(v) { S._pick = v; render(); },
    count(el) { $('#cnt').textContent = el.value.length; },
    toClose() { S.sp[S.cur.space].status = 'flaw'; S.cur.kind = 'close'; S.screen = 'camera'; render(); },
    finishSpace() {
      const id = S.cur.space, st = S.sp[id];
      if (S.screen === 'spacecheck') st.status = S._pick;
      S._pick = null;
      S.screen = 'home'; render();
      toast(`${sname(id)} 채움 · 계정에 보관됐어요`);
    },
    memo(el) { const p = S.sp[S.cur.space].photos[S.cur.photo]; p.memo = el.value; $('#cnt').textContent = el.value.length; },
    tag(t) { const p = S.sp[S.cur.space].photos[S.cur.photo]; p.tag = p.tag === t ? null : t; render(); },
    photo(k) { S.cur.photo = k; render(); },
    setNA(id, on) { S.sp[id].status = on ? 'na' : null; render(); },
    askSeal() {
      overlay(`<div class="sheet"><div class="grab"></div><div class="h2">입주 기록을 확정할까요?</div>
        <p class="body mt8">확정하면 사진과 입주일을 고칠 수 없어요. ${T.addUntil}까지는 새 사진을 <b>덧붙이기</b>만 할 수 있어요.</p>
        <div style="display:grid;gap:8px;margin-top:24px"><button class="btn seal" onclick="A.seal()">${ic('lock')}확정하기</button><button class="btn ghost" onclick="A.close()">돌아가기</button></div></div>`);
    },
    seal() { close(); loading('확정하는 중', 1200, () => { S.confirmed = true; S.screen = 'sealed'; render(); }); },
    close,
    share() {
      overlay(`<div class="sheet sharesheet"><div class="grab"></div><div class="small" style="font-weight:700;color:var(--ink)">공유하기</div>
        <div class="apps"><button class="app" onclick="A.shared('카카오톡')"><span class="ai" style="background:var(--kakao);color:var(--kakao-ink)">TALK</span>카카오톡</button>
        <button class="app" onclick="A.shared('문자')"><span class="ai" style="background:var(--success-soft);color:var(--success)">${ic('msg')}</span>문자</button>
        <button class="app" onclick="A.toast('링크를 복사했어요')"><span class="ai" style="background:var(--bg-sub);color:var(--ink-2)">${ic('link')}</span>링크 복사</button>
        <button class="app" onclick="A.close()"><span class="ai" style="background:var(--bg-sub);color:var(--ink-2)">${ic('x')}</span>닫기</button></div>
        <p class="tiny mt12">받는 사람은 카카오톡이나 문자에서 직접 골라요. 방증은 집주인 번호를 받지 않아요</p></div>`);
    },
    shared(via) {
      close();
      loading(`${via}에서 보내는 중 (시험용)`, 900, () => {
        overlay(`<div class="dialog"><div class="h3">집주인에게 보내셨나요?</div><p class="small mt8">보냈다고 남기면 집주인 상태를 보여 드려요. 이 표시는 내가 직접 남기는 기록이에요.</p>
          <div style="display:grid;gap:8px;margin-top:20px"><button class="btn primary" onclick="A.sentOk('${via}')">보냈어요</button><button class="btn ghost" onclick="A.later()">아직 안 보냈어요</button></div></div>`, true);
      });
    },
    sentOk(via) { close(); S.sent = { via, at: T.sent }; S.screen = ansCount() ? 'status2' : 'status'; render(); toast('보냈다고 남겼어요'); },
    later() { close(); if (!S.ll.opened) S.sent = null; S.screen = ansCount() ? 'status2' : 'status'; render(); },
    preview() { S.preview = true; S.screen = 'view'; render(); },
    endPreview() { S.preview = false; S.screen = ansCount() ? 'status2' : 'status'; render(); },
    trouble() {
      const locked = ansCount() > 0;
      overlay(`<div class="sheet"><div class="grab"></div><div class="h3">링크에 문제가 있나요?</div>
        <div class="lines mt12" style="box-shadow:none;border:1px solid var(--line)">
          <button class="line" style="width:100%;text-align:left" ${locked ? 'disabled' : ''} onclick="A.toast('열람 계정을 풀었어요(시험용)')"><span class="thumb">${ic('user')}</span><div><b style="${locked ? 'color:var(--ink-3)' : ''}">집주인이 아닌 사람이 먼저 열었어요</b><div class="sm">열람 계정 풀기 · 같은 링크를 다시 써요</div></div>${ic('right')}</button>
          <button class="line" style="width:100%;text-align:left" ${locked ? 'disabled' : ''} onclick="A.toast('새 링크를 만들었어요(시험용)')"><span class="thumb">${ic('link')}</span><div><b style="${locked ? 'color:var(--ink-3)' : ''}">링크를 잘못 보냈어요</b><div class="sm">새 링크 만들기 · 지금 링크는 못 쓰게 돼요</div></div>${ic('right')}</button></div>
        ${locked ? '<p class="tiny mt8">집주인이 이미 응답해서 링크를 바꿀 수 없어요</p>' : ''}</div>`);
    },
    kakao() {
      overlay(`<div class="sheet kakaosheet"><div class="kh">${ic('msg')}kakao 로그인</div><div class="h3">방증에 카카오 계정으로 로그인</div>
        <ul><li>${ic('check')}카카오 계정 구분 번호만 받아요</li><li>${ic('check')}이름·전화번호·친구 목록은 받지 않아요</li><li>${ic('check')}로그인한 계정 1개에만 이 기록이 열려요</li></ul>
        <button class="btn kakao" onclick="A.llIn()">동의하고 계속하기</button><button class="btn ghost mt8" onclick="A.close()">취소</button></div>`);
    },
    llIn() { close(); S.ll.opened = true; S.screen = 'view'; render(); toast('로그인했어요. 열람이 기록됐어요'); },
    ack(id) { S.ll.ans[id] = 'ack'; render(); },
    ackAll() { REQ.forEach(s => { if (!S.ll.ans[s.id]) S.ll.ans[s.id] = 'ack'; }); render(); },
    opinion(id) {
      overlay(`<div class="sheet"><div class="grab"></div><div class="h3">${sname(id)} · 다른 의견 남기기</div>
        <p class="small mt4">남긴 의견은 지울 수 없고, 바꾸면 새 줄로 쌓여요</p>
        <textarea id="opTxt" class="textarea mt12" maxlength="300" placeholder="다르게 본 점을 적어 주세요" oninput="document.getElementById('opc').textContent=this.value.length">${esc(S.ll.notes[id] || '')}</textarea>
        <div class="counter"><span id="opc">${(S.ll.notes[id] || '').length}</span>/300</div>
        <div class="attach mt8" id="att"><button class="add" onclick="A.attach()">${ic('image')}</button><span class="tiny">사진첩에서 붙이기 (선택)</span></div>
        <button class="btn primary mt20" onclick="A.opSave('${id}')">다른 의견 남기기</button></div>`);
    },
    attach() { const a = $('#att .add'); if (a) a.outerHTML = '<span class="s"><img src="images/flaw-wall.jpg" alt=""></span>'; },
    opSave(id) {
      const t = $('#opTxt').value.trim();
      S.ll.ans[id] = 'op'; S.ll.notes[id] = t || '사진으로 대신해요';
      close(); render(); toast('다른 의견을 남겼어요');
    },
    outShoot(id) { S.out.cur = id; S.out.kind = (S.out.sp[id] || []).length ? 'close' : 'full'; S.screen = 'outcam'; render(); },
    ghost() { S.out.ghost = !S.out.ghost; render(); },
    outSnap() {
      const id = S.out.cur, k = S.out.kind, s = SP[id];
      const f = $('#flash'); if (f) { f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
      (S.out.sp[id] = S.out.sp[id] || []).push({ kind: k, img: k === 'full' ? (s.out || s.img) : s.close });
      setTimeout(() => {
        if (k === 'full' && outNeed(id) === 2) { S.out.kind = 'close'; render(); toast('입주 때 흠 자리도 가까이 찍어요'); }
        else { S.screen = 'outhome'; render(); toast(`${sname(id)} 퇴거 사진을 남겼어요`); }
      }, 380);
    },
    outSeal() {
      overlay(`<div class="sheet"><div class="grab"></div><div class="h2">퇴거 기록을 확정할까요?</div><p class="body mt8">확정하면 퇴거 사진도 고칠 수 없어요. 확정한 뒤 입주·퇴거 비교가 열려요.</p>
        <div style="display:grid;gap:8px;margin-top:24px"><button class="btn seal" onclick="A.outSealGo()">${ic('lock')}확정하기</button><button class="btn ghost" onclick="A.close()">돌아가기</button></div></div>`);
    },
    outSealGo() { close(); loading('확정하는 중', 1000, () => { S.out.confirmed = true; S.cmp = 'room'; S.screen = 'compare'; render(); }); },
    cmp(id) { S.cmp = id; render(); },
    wear() {
      overlay(`<div class="sheet"><div class="grab"></div><div class="h3">통상 손모 안내</div><p class="small mt4">일반적인 예시예요. 실제 판단을 대신하지 않아요.</p>
        <div class="lines mt12" style="box-shadow:none;border:1px solid var(--line)">
        <div class="line" style="grid-template-columns:1fr"><div><b>살면서 생기는 자연스러운 닳음 (예)</b><div class="sm">햇빛에 바랜 벽지, 가구 자리의 눌린 자국, 오래 써서 헐거워진 손잡이</div></div></div>
        <div class="line" style="grid-template-columns:1fr"><div><b>그 밖의 훼손 (예)</b><div class="sm">못을 많이 박은 구멍, 물건을 떨어뜨려 깨진 타일, 반려동물이 긁은 문</div></div></div></div>
        <button class="btn line mt20" onclick="A.close()">닫기</button></div>`);
    }
  };

  seed(0);
  buildGuide();
  render();
})();
