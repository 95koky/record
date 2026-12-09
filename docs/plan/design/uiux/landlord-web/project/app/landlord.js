/* 방증 임대인 웹 — 시험용 화면 묶음
   근거: userstory.md UFR-DLV-040 ~ 080, UFR-REC-020 / prototype-v2 app.js의 집주인 화면(R.link ~ R.answered)
   쓰는 법: Bangjeung.mount(요소, { start: 'link', scenario: 'first', controls: true, seed: 0 }) */
(function () {
  var P = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M20 16l-5-5-7 8"/>',
    pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    flaw: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-5 8-5s6.5 1 8 5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>'
  };
  function ic(n) { return '<svg class="lw-i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* 사진 주소: 아티팩트 안에서는 /_blob/…, 사이트로 올릴 때는 페이지가 window.BANGJEUNG_IMAGES로 바꿔 줌 */
  var IMG = window.BANGJEUNG_IMAGES || {
    entry: '/_blob/b0bd766420d9b5ac957c1dd5c4229552', room: '/_blob/8e2e23a329f379057b58dff436028bd2',
    bath: '/_blob/d2d5b4ca133c9366ae84cc6b9e8ec7ba', window: '/_blob/74af456d0816e463270d765a918a5a3c',
    floor: '/_blob/59b391bfa580e5f6d483b5096668459c', mold: '/_blob/cf7b710b52472dfb285d39433511f70b',
    wall: '/_blob/0e8015a20cc1cec8288b5ba01e92803b'
  };
  var HOUSE = { addr: '서울 관악구 봉천로12길 34', hidden: '동·호수는 가려져 있어요' };
  var T = { moveIn: '12월 9일', confirmed: '12월 9일 오후 3:42' };
  /* 임차인이 확정한 입주 기록(예시) */
  var SPACES = [
    { id: 'entry', name: '현관', req: true, photos: [{ img: 'entry', kind: '전체', at: '오후 3:08' }], flaws: [] },
    { id: 'room', name: '방(거실 포함)', req: true, photos: [{ img: 'room', kind: '전체', at: '오후 3:15' }, { img: 'floor', kind: '가까이', at: '오후 3:16' }], flaws: [{ tag: '긁힘', memo: '거실 바닥 가운데 찍힘' }] },
    { id: 'bath', name: '욕실', req: true, photos: [{ img: 'bath', kind: '전체', at: '오후 3:24' }, { img: 'mold', kind: '가까이', at: '오후 3:25' }], flaws: [{ tag: '곰팡이', memo: '천장 모서리' }] },
    { id: 'window', name: '창문', req: false, photos: [{ img: 'window', kind: '전체', at: '오후 3:31' }], flaws: [] }
  ];
  var ADD = { id: 'add1', space: 'window', day: 3, img: 'wall', tag: '기타', memo: '비 온 뒤 창틀 아래로 물이 샘', reason: '살아 보니 알게 됨' };
  /* 응답을 받는 항목: 필수 3곳 + 추가 기록 1건 (선택 공간은 열람만) */
  var ITEMS = [
    { id: 'entry', name: '현관', thumb: 'entry', sub: '흠 없음' },
    { id: 'room', name: '방(거실 포함)', thumb: 'room', sub: '긁힘' },
    { id: 'bath', name: '욕실', thumb: 'bath', sub: '곰팡이' },
    { id: 'add1', name: '추가 기록 · 창문', thumb: 'wall', sub: '입주 3일째 · 물이 샘', add: true }
  ];
  var ORIG = { entry: 'entry', room: 'floor', bath: 'mold', add1: 'wall' };
  var LLIMG = { entry: 'entry', room: 'room', bath: 'bath', add1: 'window' };
  var SCEN = { first: '처음 연 계정', other: '다른 계정', revoked: '닫힌 링크', owner: '보낸 분 본인' };
  var SCREENS = { link: '16 첫 화면', blocked: '17 열 수 없음', view: '18 기록 열람', respond: '19 확인 남기기', answered: '20 응답 완료' };

  function mount(el, opts) {
    opts = opts || {};
    var clock = 19 * 60 + 20;
    function now() { var h = Math.floor(clock / 60), m = clock % 60; clock += 3; return '오후 ' + (h - 12) + ':' + (m < 10 ? '0' : '') + m; }
    var S;
    function reset(scenario, screen) {
      clock = 19 * 60 + 20;
      S = { scenario: scenario || opts.scenario || 'first', screen: screen || opts.start || 'link', ans: {}, hist: {}, notes: {}, llphoto: {}, sheet: null, draft: null };
      if (S.scenario === 'revoked' && S.screen !== 'blocked') S.screen = 'blocked';
      if (S.scenario === 'other' && S.screen !== 'link') S.screen = 'blocked';
      if (opts.seed >= 1) { S.ans = { entry: 'ack', room: 'ack', bath: 'op', add1: 'ack' }; S.notes.bath = '입주 전 청소 때 곰팡이를 지웠어요. 다시 확인해 보고 싶어요'; S.llphoto.bath = { img: 'bath', date: '2026-11-28' }; S.at = { entry: '오후 7:20', room: '오후 7:20', bath: '오후 7:23', add1: '오후 7:26' }; clock = 19 * 60 + 29; }
      if (opts.seed >= 2) { S.hist.room = [{ a: 'op', at: '오후 7:14' }]; }
      if (!S.at) S.at = {};
    }
    reset();
    var owner = function () { return S.scenario === 'owner'; };
    var reqLeft = function () { return ITEMS.filter(function (i) { return !S.ans[i.id]; }).length; };
    function ansLabel(a) { return a === 'ack' ? '받아 보았어요 (내용 동의 아님)' : '다른 의견 남김'; }

    function head() {
      return '<header class="lw-head"><div class="lw-head-in"><span class="lw-logo"><span class="mark">' + ic('shield') + '</span>방증</span><span class="lw-chip navy">집주인용</span></div></header>';
    }
    function foot(a) { return '<div class="lw-foot"><button data-act="privacy">개인정보 처리방침</button><button data-act="ask">' + (a || '문의하기') + '</button></div>'; }
    function test() {
      if (!opts.controls) return '';
      var sc = Object.keys(SCEN).map(function (k) { return '<button data-act="scen" data-v="' + k + '" class="' + (S.scenario === k ? 'on' : '') + '">' + SCEN[k] + '</button>'; }).join('');
      return '<div class="lw-test" role="region" aria-label="시험 조작판"><div class="in"><b>시험 조작판</b><span>링크를 연 사람:</span>' + sc + '<span class="sep"></span><button data-act="restart">처음부터</button><span class="lw-tiny">지금: ' + SCREENS[S.screen] + '</span></div></div>';
    }

    /* 16 링크 첫 화면(로그인 전) — 6줄 문구는 PRD FR-17 확정안 그대로 */
    function rLink() {
      return '<div class="lw-page plain">' + test() + head() + '<main class="lw-col">' +
        '<div class="lw-hero">' + (opts.numbers ? '<span class="lw-tiny" style="color:#fff;opacity:.8">①</span>' : '') + '<div class="from">새로 입주한 분이 보냈어요</div><div class="t">입주 날 집 상태를<br>기록해 공유했어요</div>' +
        '<div class="ad">' + ic('pin') + '<div>' + HOUSE.addr + '<small>' + HOUSE.hidden + '</small></div></div></div>' +
        '<div class="lw-lines">' +
        line('②', 'eye', '입주 날 집 상태를 같이 봐 두면, 퇴거 때 같은 사진을 보고 이야기할 수 있어요') +
        line('③', 'check', '확인 버튼은 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요') +
        line('④', 'lock', '이 기록은 처음 로그인한 카카오 계정 1개에서만 열려요. 기록을 받으실 분의 계정으로 로그인해 주세요.<small>보내신 분은 앱의 \'집주인 화면으로 보기\'에서 확인할 수 있어요</small>') +
        line('⑤', 'info', '로그인은 카카오 계정 기준이며, 방증은 실제 집주인인지 확인하지 않아요') +
        '</div><div class="lw-pad lw-mt8">' + (opts.numbers ? '<span class="lw-tiny">⑥</span>' : '') + '<button class="lw-btn kakao lw-mt4" data-act="kakao">' + ic('msg') + '카카오로 로그인하고 보기</button></div>' +
        foot() + '</main></div>';
    }
    function line(n, i, t) { return '<div class="lw-line"><span class="ic">' + ic(i) + '</span><p>' + (opts.numbers ? '<span class="n">' + n + '</span>' : '') + t + '</p></div>'; }

    /* 17 열 수 없음 */
    function rBlocked() {
      var other = S.scenario !== 'revoked';
      var rows = other
        ? row('msg', '받으실 분이 맞다면', '보내신 분께 "열람 계정 풀기"를 부탁해 주세요. 같은 링크로 다시 열 수 있어요') + row('user', '계정을 잘못 골랐다면', '처음 로그인한 카카오 계정으로 다시 로그인해 주세요')
        : row('link', '새 링크를 받으셨나요?', '가장 최근에 받은 메시지의 링크로 열어 주세요') + row('msg', '받은 링크가 이것뿐이라면', '보내신 분께 새 링크를 부탁해 주세요');
      return '<div class="lw-page plain">' + test() + head() + '<main class="lw-col">' +
        '<div class="lw-center"><div class="lw-bigicon">' + ic(other ? 'user' : 'link') + '</div>' +
        '<h1 class="lw-title">' + (other ? '이 링크는 다른 계정에서<br>이미 열었어요' : '열 수 없는 링크예요') + '</h1>' +
        '<p class="lw-small lw-mt8">' + (other ? '처음 로그인한 카카오 계정 1개에서만 열려요. 지금 로그인한 계정은 그 계정이 아니에요. 보낸 분께 알려 주세요.' : '보내신 분이 새 링크를 만들었거나, 없는 주소예요.') + '</p></div>' +
        '<div class="lw-pad lw-mt16"><div class="lw-list">' + rows + '</div><p class="lw-tiny lw-mt12">집 안 사진과 주소는 열 수 있는 계정에만 보여요</p>' +
        (other ? '<button class="lw-btn kakao lw-mt16" data-act="kakao">' + ic('msg') + '다른 카카오 계정으로 로그인</button>' : '') + '</div>' +
        foot() + '</main></div>';
    }
    function row(i, b, s) { return '<div class="lw-row"><span class="th">' + ic(i) + '</span><div><b>' + b + '</b><div class="sm">' + s + '</div></div><span></span></div>'; }

    /* 18 기록 열람 */
    function photo(p, wide, extra) { return '<div class="lw-photo' + (wide ? ' wide' : '') + (extra || '') + '"><img src="' + IMG[p.img] + '" alt="' + esc(p.alt || p.kind + ' 사진') + '"><span class="badge' + (p.badgeCls || '') + '">' + p.kind + '</span>' + (p.at ? '<span class="time">' + p.at + '</span>' : '') + '</div>'; }
    function myAns(id) {
      var a = S.ans[id]; if (!a) return '';
      return '<div class="lw-myans ' + (a === 'op' ? 'op' : '') + '">' + ic(a === 'ack' ? 'check' : 'msg') + '<span>내 응답: <b>' + (a === 'ack' ? '받아 보았어요' : '다른 의견') + '</b> · ' + (S.at[id] || '') + '</span></div>';
    }
    function sect(s) {
      var one = s.photos.length === 1;
      var grid = s.photos.map(function (p) { return photo(p, one); }).join('');
      var fl = s.flaws.map(function (f) { return '<div class="lw-flaw"><span class="lw-chip flaw">' + ic('flaw') + f.tag + '</span><span>' + esc(f.memo) + '</span></div>'; }).join('');
      var add = '';
      if (s.id === ADD.space) {
        add = '<div class="lw-addblock"><div class="hd"><span class="lw-chip add">' + ic('plus') + '추가 기록 · 입주 ' + ADD.day + '일째</span><span class="lw-tiny">입주 날 확정분과 따로</span></div>' +
          '<div class="lw-pgrid">' + photo({ img: ADD.img, kind: '추가', badgeCls: ' add', at: '12월 12일' }, true) + '</div>' +
          '<div class="lw-flaw"><span class="lw-chip flaw">' + ic('flaw') + ADD.tag + '</span><span>' + esc(ADD.memo) + ' · ' + ADD.reason + '</span></div>' + myAns(ADD.id) + '</div>';
      }
      var head = s.flaws.length ? '<span class="lw-chip flaw">흠 ' + s.flaws.length + '건</span>' : '<span class="lw-chip ok">' + ic('check') + '흠 없음</span>';
      return '<section class="lw-sect"><div class="hd"><b>' + s.name + '</b>' + head + (s.req ? '' : '<span class="lw-tiny right">선택 공간</span>') + '</div>' +
        '<div class="lw-pgrid">' + grid + '</div>' + fl + (s.req ? myAns(s.id) : '') + add + '</section>';
    }
    function previewBar() { return owner() ? '<div class="lw-previewbar"><div class="in">' + ic('eye') + '내 기록이에요. 집주인에게는 이렇게 보여요</div></div>' : ''; }
    function rView() {
      var left = reqLeft();
      var dock = owner()
        ? '<div class="hint">보낸 분 본인은 응답할 수 없어요. 열람으로도 세지 않아요</div><button class="lw-btn primary" disabled>확인 남기러 가기</button>'
        : '<div class="hint">' + (left === ITEMS.length ? '사진을 다 보셨나요?' : (ITEMS.length - left) + ' / ' + ITEMS.length + '건 응답함') + '</div><button class="lw-btn primary" data-act="go" data-v="' + (left ? 'respond' : 'answered') + '">' + (left ? '확인 남기러 가기' : '남긴 응답 보기') + '</button>';
      return '<div class="lw-page">' + test() + head() + previewBar() + '<main class="lw-col view">' +
        '<div class="lw-rechead"><div class="in"><div class="lw-eyebrow">새로 입주한 분의 입주 기록</div><h1 class="lw-title lw-mt4">' + HOUSE.addr + '</h1>' +
        '<div class="lw-chips"><span class="lw-chip">' + ic('cal') + '입주 ' + T.moveIn + '</span><span class="lw-chip navy">' + ic('lock') + T.confirmed + ' 확정</span><span class="lw-chip add">' + ic('plus') + '추가 기록 1건</span></div>' +
        '<div class="lw-note lw-mt12">' + ic('info') + '<span>다 보신 뒤 맨 아래에서 공간마다 "받아 보았어요" 또는 "다른 의견"을 남길 수 있어요. 남기지 않아도 동의로 보지 않아요</span></div></div></div>' +
        '<div class="lw-sects">' + SPACES.map(sect).join('') + '</div>' + foot('링크에 문제가 있나요?') + '</main>' +
        '<div class="lw-dock"><div class="lw-dock-in">' + dock + '</div></div></div>';
    }

    /* 19 확인·다른 의견 남기기 */
    function rRespond() {
      var left = reqLeft();
      var cards = ITEMS.map(function (it) {
        var a = S.ans[it.id];
        var body = a
          ? '<div class="lw-ansdone">' + (a === 'ack' ? '<span style="color:var(--success)">' + ic('check') + '</span><b>받아 보았어요</b><span class="lw-tiny">내용 동의 아님</span>' : '<span style="color:var(--warn)">' + ic('msg') + '</span><b>다른 의견을 남겼어요</b>') + '<button data-act="change" data-v="' + it.id + '">바꾸기</button></div>' +
            (a === 'op' && S.notes[it.id] ? '<p class="lw-small lw-mt8">“' + esc(S.notes[it.id]) + '”</p>' : '')
          : '<div class="lw-ansrow"><button class="lw-btn line stack" data-act="ack" data-v="' + it.id + '">받아 보았어요<span class="sub">(내용 동의 아님)</span></button><button class="lw-btn line" data-act="opinion" data-v="' + it.id + '">다른 의견 남기기</button></div>';
        return '<div class="lw-card' + (it.add ? '" style="border:1.5px dashed var(--add-line);box-shadow:none' : '') + '"><div class="top"><span class="th"><img src="' + IMG[it.thumb] + '" alt=""></span><div><b>' + it.name + '</b><div class="lw-tiny">' + it.sub + '</div></div>' + (it.add ? '<span class="lw-chip add" style="margin-left:auto">추가 기록</span>' : '') + '</div>' + body + '</div>';
      }).join('');
      return '<div class="lw-page">' + test() + head() + '<main class="lw-col">' +
        '<div class="lw-pad lw-mt16"><button class="lw-btn ghost sm" data-act="go" data-v="view" style="padding:0">' + ic('left') + '기록으로 돌아가기</button>' +
        '<h1 class="lw-title lw-mt8">확인 남기기</h1>' +
        '<div class="lw-note lw-mt12">' + ic('info') + '<span>"받아 보았어요"는 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요</span></div>' +
        '<div style="display:grid;gap:12px" class="lw-mt16">' + cards + '</div><div style="height:16px"></div></div>' + foot() + '</main>' +
        '<div class="lw-dock"><div class="lw-dock-in"><div class="hint">' + (ITEMS.length - left) + ' / ' + ITEMS.length + '건 응답함</div>' +
        (left ? '<button class="lw-btn primary" data-act="ackAll">남은 ' + left + '건 모두 받아 보았어요</button>' : '<button class="lw-btn primary" data-act="go" data-v="answered">응답 마치기</button>') + '</div></div></div>';
    }

    /* 20 응답 완료와 다시 보기 */
    function rAnswered() {
      var rows = ITEMS.map(function (it) {
        var a = S.ans[it.id], h = S.hist[it.id] || [];
        return '<div class="lw-row"><span class="th"><img src="' + IMG[it.thumb] + '" alt=""></span><div><b>' + it.name + '</b><div class="sm">' + (a ? ansLabel(a) : '응답 안 함') + (a ? ' · ' + (S.at[it.id] || '') : '') + '</div>' +
          (a === 'op' && S.notes[it.id] ? '<div class="sm">“' + esc(S.notes[it.id]) + '”</div>' : '') +
          h.slice().reverse().map(function (x) { return '<div class="old">이전: ' + ansLabel(x.a) + ' · ' + x.at + '</div>'; }).join('') +
          '</div><button class="lw-btn line sm" data-act="change" data-v="' + it.id + '">바꾸기</button></div>';
      }).join('');
      return '<div class="lw-page plain">' + test() + head() + '<main class="lw-col">' +
        '<div class="lw-center"><div class="lw-bigicon ok">' + ic('check') + '</div><h1 class="lw-title">응답을 남겼어요</h1><p class="lw-small lw-mt4">보낸 분이 앱을 열면 보여요</p></div>' +
        '<div class="lw-pad lw-mt16"><div class="lw-list">' + rows + '</div>' +
        '<div class="lw-note plain lw-mt12">' + ic('info') + '<span>남긴 응답은 지울 수 없어요. 바꾸면 새 줄로 쌓이고, 보낸 분에게도 이전 응답이 함께 보여요</span></div>' +
        '<button class="lw-btn line lw-mt16" data-act="go" data-v="view">기록 다시 보기</button></div>' + foot() + '</main></div>';
    }

    /* 아래에서 올라오는 창 */
    function sheet() {
      if (!S.sheet) return '';
      var k = S.sheet, body = '';
      if (k === 'kakao') {
        body = '<div class="lw-kakao-mock"><div class="bar"><span>K</span>카카오 로그인 (시험용 화면)</div>' +
          '<p class="lw-small lw-mt12">실제 서비스에서는 카카오 로그인 화면으로 넘어갔다가, 로그인을 마치면 방금 보던 링크로 돌아와요.</p>' +
          '<p class="lw-small lw-mt8">방증은 카카오 계정 구분 번호만 받아요. 이름·전화번호는 받지도 보여 주지도 않아요.</p></div>' +
          '<button class="lw-btn kakao lw-mt16" data-act="login">로그인 마치기</button><button class="lw-btn ghost lw-mt8" data-act="loginCancel">취소</button>';
      } else if (k === 'opinion') {
        var d = S.draft, it = item(d.id), lp = d.photo;
        body = '<h2 class="lw-title" style="font-size:18px">다른 의견 남기기 · ' + it.name + '</h2>' +
          '<p class="lw-small lw-mt4">다르게 본 곳을 적어 주세요. 입주 기록은 바뀌지 않고, 보낸 분 앱에 의견이 따로 보여요</p>' +
          '<label class="lw-tiny lw-mt16" style="display:block" for="lw-op">의견 (300자까지)</label>' +
          '<textarea id="lw-op" class="lw-ta lw-mt4" maxlength="300" placeholder="예) 입주 전 청소 때 곰팡이를 지웠어요. 다시 확인해 보고 싶어요">' + esc(d.text) + '</textarea><div class="lw-count"><span data-count>' + d.text.length + '</span> / 300</div>' +
          '<div class="lw-mt12"><b style="font-size:14px">사진 붙이기 (선택)</b><p class="lw-tiny lw-mt4">얼굴·우편물·서류가 찍히지 않게 해 주세요</p></div>' +
          (lp
            ? '<div class="lw-pair"><figure>' + photo({ img: ORIG[d.id], kind: '입주 사진' }, false) + '<figcaption>임차인 입주 사진 · ' + T.moveIn + '</figcaption></figure>' +
              '<figure>' + photo({ img: lp.img, kind: '집주인 사진' }, false, ' ll') + '<figcaption>' + (lp.date ? '사진에 적힌 촬영 날짜: ' + lp.date : '촬영 날짜 알 수 없음') + '<br>집주인이 올린 사진이며 방증이 날짜를 확인하지 않음</figcaption></figure></div>' +
              '<button class="lw-btn ghost sm" data-act="unphoto">사진 빼기</button>'
            : '<div class="lw-pick"><button class="lw-btn line sm" style="width:100%" data-act="pick" data-v="date">' + ic('image') + '사진첩에서 고르기 (촬영 날짜 있는 사진)</button><button class="lw-btn line sm" style="width:100%" data-act="pick" data-v="nodate">' + ic('image') + '사진첩에서 고르기 (촬영 날짜 없는 사진)</button><p class="lw-tiny">시험용: 두 경우의 날짜 문구를 비교해 보세요</p></div>') +
          '<button class="lw-btn primary lw-mt16" data-act="opSave">의견 남기기</button><button class="lw-btn ghost lw-mt8" data-act="close">닫기</button>';
      } else if (k === 'change') {
        var cur = S.ans[S.draft.id], it2 = item(S.draft.id);
        body = '<h2 class="lw-title" style="font-size:18px">응답 바꾸기 · ' + it2.name + '</h2>' +
          '<p class="lw-small lw-mt4">지금 응답: ' + ansLabel(cur) + '. 바꿔도 이전 응답은 지워지지 않고 줄 그은 채로 남아요</p>' +
          (cur === 'op' ? '<button class="lw-btn line stack lw-mt16" data-act="ackChange">받아 보았어요<span class="sub">(내용 동의 아님)</span></button>' : '<button class="lw-btn line lw-mt16" data-act="opinion" data-v="' + S.draft.id + '">다른 의견 남기기</button>') +
          '<button class="lw-btn ghost lw-mt8" data-act="close">그대로 두기</button>';
      } else if (k === 'privacy') {
        body = '<h2 class="lw-title" style="font-size:18px">집주인용 개인정보 안내 (요약)</h2>' +
          '<ul class="lw-small lw-mt12" style="padding-left:18px;margin-bottom:0"><li>받는 것: 카카오 계정 구분 번호, 열람 시각과 횟수, 남긴 응답·의견·사진</li><li>쓰는 곳: 이 링크를 한 계정에만 열고, 보낸 분에게 열람·응답을 보여 줌</li><li>사진 위치값은 지우고 촬영 날짜만 남김</li><li>보관 기간·지우기 요청 방법: 팀에서 정하는 중(문의하기로 받음)</li></ul>' +
          '<button class="lw-btn line lw-mt16" data-act="close">닫기</button>';
      }
      return '<div class="lw-scrim" data-act="scrim"><div class="lw-sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + body + '</div></div>';
    }
    function item(id) { return ITEMS.filter(function (i) { return i.id === id; })[0]; }

    var toastTimer;
    function toast(t) {
      var old = el.querySelector('.lw-toast'); if (old) old.remove();
      var d = document.createElement('div'); d.className = 'lw-toast'; d.textContent = t; el.appendChild(d);
      clearTimeout(toastTimer); toastTimer = setTimeout(function () { d.remove(); }, 2400);
    }
    function render() {
      var R = { link: rLink, blocked: rBlocked, view: rView, respond: rRespond, answered: rAnswered }[S.screen];
      el.innerHTML = R() + sheet();
      var ta = el.querySelector('#lw-op');
      if (ta) ta.addEventListener('input', function () { S.draft.text = ta.value; el.querySelector('[data-count]').textContent = ta.value.length; });
    }
    function setAns(id, a, note) {
      if (S.ans[id] === a && a === 'ack') return; /* 두 번 눌러도 1줄 */
      if (S.ans[id]) { (S.hist[id] = S.hist[id] || []).push({ a: S.ans[id], at: S.at[id] }); }
      S.ans[id] = a; S.at[id] = now();
      if (a === 'op') S.notes[id] = note; else delete S.notes[id];
    }
    function go(s) { S.screen = s; S.sheet = null; render(); window.scrollTo(0, 0); }

    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || !el.contains(b)) return;
      var act = b.getAttribute('data-act'), v = b.getAttribute('data-v');
      if (act === 'scrim') { if (e.target === b) { S.sheet = null; render(); } return; }
      if (b.disabled) return;
      switch (act) {
        case 'scen': reset(v, v === 'revoked' ? 'blocked' : 'link'); render(); break;
        case 'restart': reset(S.scenario, S.scenario === 'revoked' ? 'blocked' : 'link'); render(); break;
        case 'kakao': S.sheet = 'kakao'; render(); break;
        case 'loginCancel': S.sheet = null; render(); toast('로그인을 취소했어요. 다시 로그인할 수 있어요'); break;
        case 'login':
          if (S.scenario === 'other' && S.screen === 'link') go('blocked');
          else { if (S.scenario === 'other') S.scenario = 'first'; go('view'); toast(owner() ? '보낸 분 본인 계정이라 열람으로 세지 않아요' : '로그인했어요 · 이 링크는 이제 이 계정에서만 열려요'); }
          break;
        case 'go': go(v); break;
        case 'ack': setAns(v, 'ack'); render(); break;
        case 'ackAll': ITEMS.forEach(function (i) { if (!S.ans[i.id]) setAns(i.id, 'ack'); }); go('answered'); break;
        case 'opinion': S.draft = { id: v, text: S.notes[v] || '', photo: S.llphoto[v] || null }; S.sheet = 'opinion'; render(); break;
        case 'pick': S.draft.photo = { img: LLIMG[S.draft.id], date: v === 'date' ? '2026-11-30' : null }; render(); break;
        case 'unphoto': S.draft.photo = null; render(); break;
        case 'opSave':
          if (!S.draft.text.trim()) { toast('다르게 본 내용을 한 줄 적어 주세요'); break; }
          if (S.draft.photo) S.llphoto[S.draft.id] = S.draft.photo; else delete S.llphoto[S.draft.id];
          setAns(S.draft.id, 'op', S.draft.text.trim()); S.sheet = null; render(); toast('의견을 남겼어요. 입주 기록은 그대로예요'); break;
        case 'change': S.draft = { id: v }; S.sheet = 'change'; render(); break;
        case 'ackChange': setAns(S.draft.id, 'ack'); S.sheet = null; render(); toast('바꿨어요. 이전 응답은 줄 그은 채로 남아요'); break;
        case 'close': S.sheet = null; render(); break;
        case 'privacy': S.sheet = 'privacy'; render(); break;
        case 'ask': toast('문의 창을 열었어요 (시험용)'); break;
      }
    });
    render();
    return { go: go, state: function () { return S; } };
  }

  window.Bangjeung = { mount: mount, icon: ic };
})();
