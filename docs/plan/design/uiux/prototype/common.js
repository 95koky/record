/* ==========================================================================
   방증(房證) 프로토타입 공통 스크립트  common.js
   - 프레임워크 없음. 서버 없이 file://로 열어 동작. 화면마다 <script src="common.js" defer></script> 로 넣는다.
     (defer 필수: 화면 틀·안내창이 안쪽 내용을 감싸므로 내용이 만들어진 뒤 실행되어야 함)
   - 모든 이름은 전역 BZ 한 개 아래에 있다. 샘플 사람·집·사진·날짜는 여기에서 한 번만 정의한다.
   - 기준: uiux.md 2.2(화면 20장), 5장(안내창), 6장(컴포넌트), 7장(접근성), style-guide.md
   ========================================================================== */
(function () {
  'use strict';
  if (window.BZ) { return; }

  var BZ = {};
  window.BZ = BZ;

  /* ------------------------------------------------------------------
     0. 작은 도구
     ------------------------------------------------------------------ */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  BZ.esc = esc;

  BZ.fmt = {
    /* '2026-12-10T15:12' -> '12월 10일 오후 3:12' */
    dateTime: function (iso) {
      if (!iso) { return ''; }
      var d = new Date(iso);
      var h = d.getHours();
      return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + (h < 12 ? '오전' : '오후') + ' ' + ((h % 12) || 12) + ':' + pad(d.getMinutes());
    },
    /* '2026-12-09' -> '2026년 12월 9일' */
    date: function (iso) {
      if (!iso) { return ''; }
      var p = String(iso).slice(0, 10).split('-');
      return Number(p[0]) + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일';
    },
    /* '2026-12-14' -> '12월 14일' */
    short: function (iso) {
      if (!iso) { return ''; }
      var p = String(iso).slice(0, 10).split('-');
      return Number(p[1]) + '월 ' + Number(p[2]) + '일';
    },
    /* '2026-12-09T18:42' -> '2026-12-09 오후 6:42' */
    stamp: function (iso) {
      if (!iso) { return ''; }
      var d = new Date(iso), h = d.getHours();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + (h < 12 ? '오전' : '오후') + ' ' + ((h % 12) || 12) + ':' + pad(d.getMinutes());
    },
    addDays: function (iso, n) {
      var p = String(iso).slice(0, 10).split('-');
      var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
  };

  /* ------------------------------------------------------------------
     1. 샘플 데이터 (모든 화면이 같은 값을 쓴다)
     ------------------------------------------------------------------ */
  BZ.images = {
    entrance: 'images/현관.png',
    room: 'images/방.png',
    bathroom: 'images/욕실.png',
    window: 'images/창문.png',
    kitchen: 'images/주방.png',
    flawWallpaper: 'images/흠-벽지.png',
    flawMold: 'images/흠-욕실곰팡이.png',
    flawScratch: 'images/흠-바닥긁힘.png',
    exitRoom: 'images/퇴거-방.png',
    exitBathroom: 'images/퇴거-욕실.png'
  };

  /* 임차인 앱 15장(1~15), 임대인 웹 5장(16~20). 이름·번호는 uiux.md 2.2 그대로.
     화면 파일 이름 = 두 자리 번호 + '-' + name + '.html'. 이동은 항상 번호로 한다: BZ.navigateTo(4) */
  BZ.screens = [
    { n: 1, name: '앱 첫 화면·카카오 로그인', who: 'tenant' },
    { n: 2, name: '입주 정보 입력', who: 'tenant' },
    { n: 3, name: '먼저 볼 곳 안내', who: 'tenant' },
    { n: 4, name: '진행판(기록 홈)', who: 'tenant' },
    { n: 5, name: '공간 촬영', who: 'tenant' },
    { n: 6, name: '상세 기록', who: 'tenant' },
    { n: 7, name: '최종확인', who: 'tenant' },
    { n: 8, name: '확정 완료', who: 'tenant' },
    { n: 9, name: '메시지 초안·보내기', who: 'tenant' },
    { n: 10, name: '집주인 상태 카드(상세)', who: 'tenant' },
    { n: 11, name: '기록 모아 보기', who: 'tenant' },
    { n: 12, name: '추가 기록', who: 'tenant' },
    { n: 13, name: '내 정보·설정', who: 'tenant' },
    { n: 14, name: '퇴거 촬영', who: 'tenant' },
    { n: 15, name: '입주·퇴거 나란히 비교', who: 'tenant' },
    { n: 16, name: '링크 첫 화면(로그인 전)', who: 'landlord' },
    { n: 17, name: '카카오 로그인과 열 수 없음 안내', who: 'landlord' },
    { n: 18, name: '기록 열람', who: 'landlord' },
    { n: 19, name: '확인·다른 의견 남기기', who: 'landlord' },
    { n: 20, name: '응답 완료와 다시 보기', who: 'landlord' }
  ].map(function (s) {
    s.file = pad(s.n) + '-' + s.name + '.html';
    return s;
  });

  BZ.screenByNumber = function (n) {
    n = Number(n);
    for (var i = 0; i < BZ.screens.length; i++) { if (BZ.screens[i].n === n) { return BZ.screens[i]; } }
    return null;
  };
  /* 번호(4 또는 '04') 또는 파일 이름을 받아 이동할 주소(한글 인코딩됨)를 돌려줌 */
  BZ.href = function (target) {
    var file = target;
    if (typeof target === 'number' || /^\d{1,2}$/.test(String(target))) {
      var s = BZ.screenByNumber(target);
      if (!s) { throw new Error('화면 번호를 찾을 수 없음: ' + target); }
      file = s.file;
    }
    return encodeURI(file);
  };
  BZ.currentScreen = function () {
    var f = '';
    try { f = decodeURIComponent(location.pathname.split('/').pop() || ''); } catch (e) { f = ''; }
    var m = /^(\d{2})-/.exec(f);
    return m ? BZ.screenByNumber(Number(m[1])) : null;
  };

  BZ.sample = {
    tenant: { name: '한소담', age: 28, note: '임차인 대표 인물(가명). 앱 화면에는 이름을 보이지 않음' },
    /* 집주인은 가상 계정. 임차인 화면에는 이름·닉네임을 보이지 않고, 임대인 웹 로그인 직후 화면에만 쓸 수 있음 */
    landlord: { kakaoDisplayName: '이집주(가상 계정)', note: '실제 임대인인지 확인하지 않음' },
    house: {
      address: '서울 가상구 방증로 12',
      addressMasked: '서울 가상구 방증로 12',            /* 동·호수는 입력하지도 않고 가려져 있음 */
      moveIn: '2026-12-09',
      extraDeadline: '2026-12-14',                       /* 입주일 + 5일(서비스 규칙, 법으로 정한 기한 아님) */
      moveOutPlanned: '2028-12-08',                      /* 13번 화면 기준. 15번 화면의 퇴거 사진 날짜도 같은 날 */
      link: 'https://bangjeung.example/l/a1b2c3'         /* 가상 링크 */
    },
    confirmedAt: '2026-12-09T18:42',
    sentAt: '2026-12-09T19:05',
    sentVia: '카카오톡 공유',
    landlordTimes: { firstOpenedAt: '2026-12-10T15:12', lastOpenedAt: '2026-12-11T09:40' },
    exitDate: '2028-12-08'
  };

  /* 공간 목록: 필수 3곳(현관·방·욕실) + 선택 공간. 이름은 고정 목록(퇴거 때 같은 이름으로 짝짓기 위해) */
  BZ.spaces = [
    { id: 'entrance', name: '현관', required: true, image: BZ.images.entrance },
    { id: 'room', name: '방(거실 포함)', required: true, image: BZ.images.room },
    { id: 'bathroom', name: '욕실', required: true, image: BZ.images.bathroom },
    { id: 'window', name: '창문', required: false, image: BZ.images.window },
    { id: 'kitchen', name: '주방', required: false, image: BZ.images.kitchen },
    { id: 'otherRoom', name: '다른 방', required: false, image: BZ.images.room },
    { id: 'veranda', name: '베란다', required: false, image: null },
    { id: 'closet', name: '붙박이장·옷장', required: false, image: null },
    { id: 'items', name: '집에 딸린 물건(에어컨·냉장고 등)', required: false, image: null }
  ];
  BZ.spaceById = function (id) {
    for (var i = 0; i < BZ.spaces.length; i++) { if (BZ.spaces[i].id === id) { return BZ.spaces[i]; } }
    return null;
  };
  BZ.requiredSpaces = function () { return BZ.spaces.filter(function (s) { return s.required; }); };
  BZ.optionalSpaces = function () { return BZ.spaces.filter(function (s) { return !s.required; }); };

  BZ.tags = ['얼룩', '긁힘', '곰팡이', '작동 안 됨', '냄새', '기타'];   /* 흠 이름표 6개 */
  BZ.photoKinds = ['전체', '가까이'];
  /* 촬영 안내 한 줄(레퍼런스 반영, 2026-12-09 클로니 전달). 5번 화면 카메라 아래에 씀 */
  BZ.hints = { shoot: '문 앞에서 전체부터 찍고, 흠은 가까이 한 장 더', privacy: '얼굴·우편물·서류가 찍히지 않게 조심해 주세요' };
  BZ.maxPhotos = 5;                                                      /* 공간당 사진 상한 */

  /* 집주인 상태 6단계 (uiux 4.6). 문구는 그대로. "동의·인정·승인"이라는 말을 쓰지 않음 */
  BZ.landlordStatuses = [
    { level: 1, key: 'notSent', title: '아직 안 보냄', icon: 'send', tone: 'warning', step: '안 보냄' },
    { level: 2, key: 'sent', title: '보냄, 아직 열람 안 함', icon: 'send-fill', tone: 'info', step: '보냄' },
    { level: 3, key: 'opened', title: '열람함 · 응답 기다리는 중', icon: 'eye', tone: 'info', step: '열람' },
    { level: 4, key: 'noReply', title: '열람함 · 응답 없음 (5일 지남)', icon: 'eye', tone: 'info', step: '열람' },
    { level: 5, key: 'ack', title: '링크를 연 계정이 받아 보았어요', icon: 'eye-check', tone: 'success', step: '응답' },
    { level: 6, key: 'objection', title: '임대인이 다르게 본 곳이 있어요. 내용을 확인해 보세요', icon: 'chat', tone: 'warning', step: '응답' }
  ];
  BZ.landlordStatusByLevel = function (n) { return BZ.landlordStatuses[Number(n) - 1] || null; };

  /* 사진 한 장 모양: { id, kind:'전체'|'가까이', src, tag, note, takenAt, upload:'done'|'uploading'|'pending'|'error' } */
  var _pid = 0;
  function photo(kind, src, tag, note, upload, takenAt) {
    _pid += 1;
    return { id: 'p' + _pid, kind: kind, src: src, tag: tag || '', note: note || '', takenAt: takenAt || '2026-12-09', upload: upload || 'done' };
  }
  /* 확정한 입주 기록 샘플: 현관 3 + 방 3 + 욕실 3 + 창문 2 = 사진 11장, 흠 3건, 베란다 해당 없음 */
  BZ.sampleRecord = function () {
    _pid = 0;
    return {
      entrance: { na: false, photos: [photo('전체', BZ.images.entrance), photo('가까이', BZ.images.flawScratch, '긁힘', '현관 바닥 중앙 긁힘'), photo('전체', BZ.images.entrance)] },
      room: { na: false, photos: [photo('전체', BZ.images.room), photo('가까이', BZ.images.flawWallpaper, '얼룩', '창가 벽지 얼룩'), photo('전체', BZ.images.room)] },
      bathroom: { na: false, photos: [photo('전체', BZ.images.bathroom), photo('가까이', BZ.images.flawMold, '곰팡이', '욕실 천장 모서리 곰팡이'), photo('전체', BZ.images.bathroom)] },
      window: { na: false, photos: [photo('전체', BZ.images.window), photo('전체', BZ.images.window)] },
      kitchen: { na: false, photos: [] },
      otherRoom: { na: false, photos: [] },
      veranda: { na: true, photos: [] },
      closet: { na: false, photos: [] },
      items: { na: false, photos: [] }
    };
  };
  BZ.sampleExtras = function () {
    return [{ id: 'x1', space: 'bathroom', day: 3, kind: '가까이', src: BZ.images.flawMold, tag: '작동 안 됨', note: '샤워기 연결부에서 물이 샘', lateNote: '입주 3일째 사용하다 알게 됨', addedAt: '2026-12-11T20:10', upload: 'done' }];
  };
  /* 퇴거 기록 샘플: 입주 때 사진이 있는 공간 중 방·욕실만 먼저 찍은 모양 */
  BZ.sampleExitPhotos = function () {
    return {
      room: [photo('전체', BZ.images.exitRoom, '', '', 'done', BZ.sample.exitDate)],
      bathroom: [photo('전체', BZ.images.exitBathroom, '', '', 'done', BZ.sample.exitDate)]
    };
  };

  /* ------------------------------------------------------------------
     2. 앱 상태 저장·읽기 (localStorage + window.name 보조)
        file://에서 브라우저가 파일마다 저장소를 따로 주는 경우를 대비해 window.name에도 같은 값을 둔다.
     ------------------------------------------------------------------ */
  var STATE_KEY = 'bz.state.v1';
  var PAGE_KEY = 'bz.pageData.v1';
  var FORM_PREFIX = 'bz.form.v1.';
  var NAME_PREFIX = 'bzstore:';

  function nameStore() {
    try {
      if (window.name && window.name.indexOf(NAME_PREFIX) === 0) { return JSON.parse(window.name.slice(NAME_PREFIX.length)) || {}; }
    } catch (e) { /* 무시 */ }
    return {};
  }
  function readRaw(key) {
    var v = null;
    try { v = window.localStorage.getItem(key); } catch (e) { v = null; }
    if (v == null) { var ns = nameStore(); v = ns[key] != null ? ns[key] : null; }
    return v;
  }
  function writeRaw(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* 저장소를 못 쓰면 window.name만 씀 */ }
    var ns = nameStore();
    ns[key] = value;
    try { window.name = NAME_PREFIX + JSON.stringify(ns); } catch (e2) { /* 무시 */ }
  }
  function removeRaw(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* 무시 */ }
    var ns = nameStore();
    delete ns[key];
    try { window.name = NAME_PREFIX + JSON.stringify(ns); } catch (e2) { /* 무시 */ }
  }

  BZ.defaultState = function () {
    return {
      /* 임차인 앱 */
      loggedIn: false,
      consent: { age: false, privacy: false },
      house: { address: '', moveIn: '', moveOut: '' },
      spaces: {},                 /* { entrance: { na:false, photos:[...] }, ... } 비어 있으면 모두 '비어 있음' */
      introSeen: false,
      confirmed: false,
      confirmedAt: null,
      extras: [],                 /* 입주 5일 안 추가 기록 */
      sent: { done: false, via: '', at: null },
      landlordStatus: 1,          /* 1 ~ 6, BZ.landlordStatuses */
      landlord: { loggedIn: false, firstOpenedAt: null, lastOpenedAt: null, openDay: 0, responses: [] },
      exit: { started: false, photos: {}, confirmed: false, confirmedAt: null },
      notifications: null,        /* null 아직 안 물음 / true 허용 / false 거절 */
      offline: false              /* 시험용: 인터넷 끊김 띠(D-8) 보기 */
    };
  };

  BZ.getState = function () {
    var raw = readRaw(STATE_KEY), st = null;
    if (raw) { try { st = JSON.parse(raw); } catch (e) { st = null; } }
    var base = BZ.defaultState();
    if (!st) { return base; }
    for (var k in base) { if (!(k in st)) { st[k] = base[k]; } }
    return st;
  };
  /* BZ.setState({ confirmed: true })  또는  BZ.setState(function (s) { s.house.address = '...'; }) */
  BZ.setState = function (patch) {
    var s = BZ.getState();
    if (typeof patch === 'function') { patch(s); } else { for (var k in patch) { s[k] = patch[k]; } }
    writeRaw(STATE_KEY, JSON.stringify(s));
    document.dispatchEvent(new CustomEvent('bz:statechange', { detail: s }));
    return s;
  };
  /* "처음 상태로 되돌리기": 앱 상태, 전달 데이터, 저장된 폼 값을 모두 지움 */
  BZ.resetState = function () {
    removeRaw(STATE_KEY);
    removeRaw(PAGE_KEY);
    try {
      var keys = [];
      for (var i = 0; i < window.localStorage.length; i++) { keys.push(window.localStorage.key(i)); }
      keys.forEach(function (k) { if (k && k.indexOf(FORM_PREFIX) === 0) { window.localStorage.removeItem(k); } });
    } catch (e) { /* 무시 */ }
    var ns = nameStore();
    Object.keys(ns).forEach(function (k) { if (k.indexOf(FORM_PREFIX) === 0) { delete ns[k]; } });
    try { window.name = NAME_PREFIX + JSON.stringify(ns); } catch (e2) { /* 무시 */ }
    document.dispatchEvent(new CustomEvent('bz:statechange', { detail: BZ.getState() }));
  };

  /* --- 상태에서 뽑아 쓰는 값 --- */
  BZ.spaceData = function (id) {
    var st = BZ.getState();
    return st.spaces[id] || { na: false, photos: [] };
  };
  /* 'empty' 비어 있음 / 'filled' 채움 / 'pending' 찍었지만 아직 올라가지 않음(채움으로 세지 않음) / 'na' 해당 없음 */
  BZ.spaceState = function (id) {
    var d = BZ.spaceData(id);
    if (d.na) { return 'na'; }
    if (d.photos.some(function (p) { return p.upload === 'done'; })) { return 'filled'; }
    if (d.photos.length) { return 'pending'; }
    return 'empty';
  };
  BZ.spacePendingCount = function (id) {
    return BZ.spaceData(id).photos.filter(function (p) { return p.upload !== 'done'; }).length;
  };
  BZ.spaceFlawCount = function (id) {
    return BZ.spaceData(id).photos.filter(function (p) { return p.tag; }).length;
  };
  /* 올라가지 않은 사진 수(입주 + 추가 + 퇴거 전체) */
  BZ.pendingCount = function () {
    var st = BZ.getState(), n = 0;
    Object.keys(st.spaces).forEach(function (id) { n += st.spaces[id].photos.filter(function (p) { return p.upload !== 'done'; }).length; });
    st.extras.forEach(function (x) { if (x.upload !== 'done') { n += 1; } });
    Object.keys(st.exit.photos).forEach(function (id) { n += st.exit.photos[id].filter(function (p) { return p.upload !== 'done'; }).length; });
    return n;
  };
  /* 필수 3곳 진행 { total, filled, missing:[공간], done } */
  BZ.requiredProgress = function () {
    var req = BZ.requiredSpaces();
    var filled = req.filter(function (s) { return BZ.spaceState(s.id) === 'filled'; });
    var missing = req.filter(function (s) { return BZ.spaceState(s.id) !== 'filled'; });
    return { total: req.length, filled: filled.length, missing: missing, done: missing.length === 0 };
  };
  /* 퇴거 진행: 입주 때 사진이 있는 공간 기준 */
  BZ.exitProgress = function () {
    var st = BZ.getState();
    var targets = BZ.spaces.filter(function (s) { return BZ.spaceData(s.id).photos.length > 0; });
    var done = targets.filter(function (s) { return (st.exit.photos[s.id] || []).some(function (p) { return p.upload === 'done'; }); });
    return { total: targets.length, filled: done.length, targets: targets, done: targets.length > 0 && done.length === targets.length };
  };
  BZ.counts = function () {
    var st = BZ.getState(), spaces = 0, photos = 0, flaws = 0, na = [];
    BZ.spaces.forEach(function (s) {
      var d = st.spaces[s.id] || { na: false, photos: [] };
      if (BZ.spaceState(s.id) === 'filled') { spaces += 1; }
      if (d.na) { na.push(s.name); }
      photos += d.photos.length;
      flaws += d.photos.filter(function (p) { return p.tag; }).length;
    });
    return { filledSpaces: spaces, missingRequired: BZ.requiredProgress().missing.length, photos: photos, flaws: flaws, naNames: na };
  };
  /* 흠 목록(메시지 초안용). [{ space, tag, note }] */
  BZ.flawList = function () {
    var st = BZ.getState(), out = [];
    BZ.spaces.forEach(function (s) {
      ((st.spaces[s.id] || { photos: [] }).photos).forEach(function (p) {
        if (p.tag) { out.push({ space: s.name, tag: p.tag, note: p.note }); }
      });
    });
    return out;
  };
  BZ.extraDeadline = function () {
    var st = BZ.getState();
    return BZ.fmt.addDays(st.house.moveIn || BZ.sample.house.moveIn, 5);
  };

  /* --- 상태 바꾸기 도우미(화면 개발자가 직접 JSON을 만지지 않게) --- */
  /* 사진 추가. 돌려주는 값: 만든 사진 */
  BZ.addPhoto = function (spaceId, opts) {
    opts = opts || {};
    var sp = BZ.spaceById(spaceId);
    var made = null;
    BZ.setState(function (s) {
      var d = s.spaces[spaceId] || (s.spaces[spaceId] = { na: false, photos: [] });
      if (d.photos.length >= BZ.maxPhotos) { return; }
      made = {
        id: 'p' + Date.now() + Math.floor(Math.random() * 1000),
        kind: opts.kind || '전체',
        src: opts.src || (sp && sp.image) || BZ.images.room,
        tag: opts.tag || '', note: opts.note || '',
        takenAt: opts.takenAt || BZ.sample.house.moveIn,
        upload: opts.upload || 'done'
      };
      d.photos.push(made);
      d.na = false;
    });
    return made;
  };
  BZ.updatePhoto = function (spaceId, photoId, patch) {
    BZ.setState(function (s) {
      var d = s.spaces[spaceId]; if (!d) { return; }
      d.photos.forEach(function (p) { if (p.id === photoId) { for (var k in patch) { p[k] = patch[k]; } } });
    });
  };
  BZ.removePhoto = function (spaceId, photoId) {
    if (BZ.getState().confirmed) { return false; }          /* 확정 뒤에는 고치거나 지울 수 없음 */
    BZ.setState(function (s) { var d = s.spaces[spaceId]; if (d) { d.photos = d.photos.filter(function (p) { return p.id !== photoId; }); } });
    return true;
  };
  BZ.setSpaceNA = function (spaceId, na) {
    BZ.setState(function (s) {
      var d = s.spaces[spaceId] || (s.spaces[spaceId] = { na: false, photos: [] });
      d.na = !!na;
    });
  };
  /* 올라가지 않은 사진을 모두 올림(다시 올리기). 연결이 끊긴 상태면 올리지 못함 */
  BZ.retryUploads = function () {
    if (BZ.getState().offline) { BZ.toast('인터넷이 연결되지 않았어요. 연결되면 자동으로 올려요'); return false; }
    BZ.setState(function (s) {
      Object.keys(s.spaces).forEach(function (id) { s.spaces[id].photos.forEach(function (p) { p.upload = 'done'; }); });
      s.extras.forEach(function (x) { x.upload = 'done'; });
      Object.keys(s.exit.photos).forEach(function (id) { s.exit.photos[id].forEach(function (p) { p.upload = 'done'; }); });
    });
    BZ.toast('사진을 올렸어요');
    return true;
  };
  /* 입주 기록 확정(되돌릴 수 없음). 상태: 아직 안 보냄 */
  BZ.confirmRecord = function () {
    BZ.setState({ confirmed: true, confirmedAt: BZ.sample.confirmedAt, landlordStatus: 1 });
  };
  BZ.markSent = function (via) {
    BZ.setState(function (s) { s.sent = { done: true, via: via || BZ.sample.sentVia, at: BZ.sample.sentAt }; if (s.landlordStatus < 2) { s.landlordStatus = 2; } });
  };
  /* 시험용: 집주인 상태를 단계(1 ~ 6)로 바로 바꿈 */
  BZ.setLandlordStatus = function (level) {
    level = Number(level);
    BZ.setState(function (s) {
      s.landlordStatus = level;
      if (level >= 2) { s.sent = s.sent.done ? s.sent : { done: true, via: BZ.sample.sentVia, at: BZ.sample.sentAt }; }
      if (level >= 3) { s.landlord.firstOpenedAt = BZ.sample.landlordTimes.firstOpenedAt; s.landlord.lastOpenedAt = BZ.sample.landlordTimes.lastOpenedAt; s.landlord.openDay = s.landlord.openDay || 2; }
      if (level === 4) { s.landlord.openDay = 5; }
    });
  };
  BZ.landlordLogin = function () {
    BZ.setState(function (s) {
      s.landlord.loggedIn = true;
      if (!s.landlord.firstOpenedAt) { s.landlord.firstOpenedAt = BZ.sample.landlordTimes.firstOpenedAt; s.landlord.lastOpenedAt = BZ.sample.landlordTimes.lastOpenedAt; s.landlord.openDay = 1; }
      if (s.landlordStatus < 3) { s.landlordStatus = 3; }
    });
  };
  /* 집주인 응답 한 줄 쌓기(지우기 없음). resp: { space:'bathroom'|'all', type:'ack'|'objection', text, photo } */
  BZ.addResponse = function (resp) {
    BZ.setState(function (s) {
      var d = new Date();
      var iso = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      /* 프로토타입의 지금: 샘플 시각(링크 열람 12월 11일 09:40)보다 뒤여야 앞뒤가 맞으므로 실제 시계 대신 고정 시각 + 응답 수만큼 분 */
      var n = s.landlord.responses.length;
      iso = '2026-12-11T10:' + pad(15 + (n % 40));
      s.landlord.responses.push({ at: resp.at || iso, space: resp.space || 'all', type: resp.type, text: resp.text || '', photo: resp.photo || null });
      s.landlordStatus = resp.type === 'objection' ? 6 : (s.landlordStatus === 6 ? 6 : 5);
    });
  };
  BZ.responseSpaceName = function (id) {
    if (id === 'all') { return '전체'; }
    var sp = BZ.spaceById(id);
    return sp ? sp.name.replace(/\(.*\)/, '') : id;
  };
  BZ.responseTypeLabel = function (type) { return type === 'objection' ? '다른 의견' : '받아 보았어요(내용 동의 아님)'; };

  /* 입주·퇴거 짝짓기. 같은 공간·같은 종류(전체/가까이)끼리 순서대로. 짝이 없는 칸은 null */
  BZ.comparePairs = function (spaceId) {
    var st = BZ.getState();
    var before = (st.spaces[spaceId] || { photos: [] }).photos;
    var after = (st.exit.photos[spaceId] || []);
    var out = [];
    BZ.photoKinds.forEach(function (kind) {
      var b = before.filter(function (p) { return p.kind === kind; });
      var a = after.filter(function (p) { return p.kind === kind; });
      var n = Math.max(b.length, a.length);
      for (var i = 0; i < n; i++) { out.push({ kind: kind, before: b[i] || null, after: a[i] || null }); }
    });
    return out;
  };

  /* 메시지 초안(화면 9). 흠 목록 최대 10건, 넘으면 "외 n건". 사진·동호수·전화번호·임차인 이름은 넣지 않음 */
  BZ.draftMessage = function (type) {
    var st = BZ.getState();
    var flaws = BZ.flawList(), shown = flaws.slice(0, 10), rest = flaws.length - shown.length;
    var lines = [];
    if (type === 'extra') {
      lines.push('새로 입주한 분이 보냈어요');
      lines.push('며칠 써 보며 알게 된 곳을 덧붙였어요.');
    } else {
      lines.push('새로 입주한 분이 보냈어요');
      lines.push('입주 날 집 상태를 남겼어요.');
    }
    lines.push('집: ' + (st.house.address || BZ.sample.house.address));
    lines.push('날짜: ' + BZ.fmt.date(st.house.moveIn || BZ.sample.house.moveIn));
    var flawLines = [];
    if (type === 'extra') {
      st.extras.filter(function (x) { return x.registered !== false; }).forEach(function (x) { flawLines.push((BZ.spaceById(x.space) || { name: '' }).name.replace(/\(.*\)/, '') + ': ' + (x.tag || '흠 사진 1장') + (x.note ? '(' + x.note + ')' : '')); });
      if (!flawLines.length) { flawLines.push('흠으로 표시한 곳은 없어요'); }
    } else if (!shown.length) {
      flawLines.push('흠으로 표시한 곳은 없어요');
    } else {
      shown.forEach(function (f) { flawLines.push(f.space.replace(/\(.*\)/, '') + ': ' + (f.tag || '흠 사진 1장') + (f.note ? '(' + f.note + ')' : '')); });
      if (rest > 0) { flawLines.push('외 ' + rest + '건'); }
    }
    return { head: lines, flawTitle: '흠으로 표시한 곳', flaws: flawLines, tail: '퇴거 정산 때 꺼내 보는 기록이에요', link: BZ.sample.house.link };
  };

  /* 처음 상태 외에 화면별로 바로 볼 수 있는 상태 */
  BZ.presets = [
    { id: 'initial', label: '처음 상태(로그인 전)' },
    { id: 'start', label: '로그인·입주 정보 입력 끝, 사진 없음' },
    { id: 'midway', label: '촬영 중(필수 3곳 중 2곳, 올라가지 않은 사진 2장)' },
    { id: 'ready', label: '필수 3곳 채움, 확정 전' },
    { id: 'confirmed', label: '확정함 · 아직 안 보냄(상태 1)' },
    { id: 'sent', label: '보냄 · 아직 열람 안 함(상태 2)' },
    { id: 'opened', label: '열람함 · 응답 기다리는 중(상태 3)' },
    { id: 'extra', label: '추가 기록 있음 · 열람함(상태 3)' },
    { id: 'noreply', label: '열람함 · 응답 없음 5일 지남(상태 4)' },
    { id: 'ack', label: '받아 보았음(상태 5)' },
    { id: 'objection', label: '다른 의견 있음(상태 6)' },
    { id: 'exit-start', label: '퇴거 촬영 시작(상태 3 + 퇴거 사진 일부)' },
    { id: 'exit-done', label: '퇴거 확정함(비교 화면 열림)' },
    { id: 'landlord-in', label: '집주인 웹: 카카오 로그인 뒤(링크 보낸 상태)' }
  ];
  BZ.applyPreset = function (id) {
    var s = BZ.defaultState();
    var order = ['initial', 'start', 'midway', 'ready', 'confirmed', 'sent', 'opened', 'extra', 'noreply', 'ack', 'objection', 'exit-start', 'exit-done', 'landlord-in'];
    var idx = order.indexOf(id);
    if (idx < 0) { throw new Error('알 수 없는 상태: ' + id); }
    if (idx >= 1) {
      s.loggedIn = true; s.consent = { age: true, privacy: true };
      s.house = { address: BZ.sample.house.address, moveIn: BZ.sample.house.moveIn, moveOut: BZ.sample.house.moveOutPlanned };
      s.introSeen = true;
    }
    var rec = BZ.sampleRecord();
    if (id === 'midway') {
      s.spaces.entrance = rec.entrance; s.spaces.room = { na: false, photos: rec.room.photos.slice(0, 2) };
      s.spaces.window = { na: false, photos: [photo('전체', BZ.images.window, '', '', 'pending'), photo('전체', BZ.images.window, '', '', 'pending')] };
    }
    if (idx >= 3) { s.spaces = rec; }
    if (idx >= 4) { s.confirmed = true; s.confirmedAt = BZ.sample.confirmedAt; s.landlordStatus = 1; }
    if (idx >= 5) { s.sent = { done: true, via: BZ.sample.sentVia, at: BZ.sample.sentAt }; s.landlordStatus = 2; }
    if (idx >= 6) { s.landlordStatus = 3; s.landlord.firstOpenedAt = BZ.sample.landlordTimes.firstOpenedAt; s.landlord.lastOpenedAt = BZ.sample.landlordTimes.lastOpenedAt; s.landlord.openDay = 2; }
    if (id === 'extra' || id === 'noreply' || id === 'ack' || id === 'objection' || idx >= 11) { s.extras = BZ.sampleExtras(); }
    if (id === 'noreply') { s.landlordStatus = 4; s.landlord.openDay = 5; }
    if (id === 'ack') { s.landlordStatus = 5; s.landlord.loggedIn = true; s.landlord.responses = [{ at: '2026-12-10T15:30', space: 'all', type: 'ack', text: '', photo: null }]; }
    if (id === 'objection') {
      s.landlordStatus = 6; s.landlord.loggedIn = true;
      s.landlord.responses = [
        { at: '2026-12-10T15:30', space: 'entrance', type: 'ack', text: '', photo: null },
        { at: '2026-12-11T09:40', space: 'bathroom', type: 'objection', text: '입주 때부터 배수가 느렸어요', photo: { src: BZ.images.flawMold, takenAt: '2026-11-30' } }
      ];
    }
    if (id === 'exit-start') { s.exit = { started: true, photos: { room: BZ.sampleExitPhotos().room }, confirmed: false, confirmedAt: null }; }
    if (id === 'exit-done') { s.exit = { started: true, photos: BZ.sampleExitPhotos(), confirmed: true, confirmedAt: '2028-12-08T14:20' }; }
    if (id === 'landlord-in') { s.landlordStatus = 3; s.landlord.loggedIn = true; }
    BZ.setState(s);
    return s;
  };

  /* ------------------------------------------------------------------
     3. 화면 이동과 전달 데이터, 폼 자동 저장
        화면 파일에는 반드시 번호로 이동: BZ.navigateTo(5, { space: 'bathroom' })
     ------------------------------------------------------------------ */
  BZ.navigateTo = function (target, data) {
    if (data !== undefined) {
      writeRaw(PAGE_KEY, JSON.stringify({ to: String(target), from: (BZ.currentScreen() || {}).n || null, data: data }));
    } else {
      removeRaw(PAGE_KEY);
    }
    window.location.href = BZ.href(target);
  };
  window.navigateTo = BZ.navigateTo;
  /* 받은 데이터(없으면 null). 읽어도 지워지지 않으므로 새로고침해도 유지됨. 다 쓰면 clearPageData() */
  BZ.getPageData = function () {
    var raw = readRaw(PAGE_KEY);
    if (!raw) { return null; }
    try { return JSON.parse(raw).data; } catch (e) { return null; }
  };
  BZ.getPageFrom = function () {
    var raw = readRaw(PAGE_KEY);
    if (!raw) { return null; }
    try { return JSON.parse(raw).from; } catch (e) { return null; }
  };
  BZ.clearPageData = function () { removeRaw(PAGE_KEY); };
  window.getPageData = BZ.getPageData;
  window.clearPageData = BZ.clearPageData;

  /* 폼 값 자동 저장·복원. 오류가 나도 적은 값을 지우지 않기 위해 씀(UFR-REC-030). 칸에는 name 또는 id가 있어야 함 */
  function formFields(form) {
    return Array.prototype.slice.call(form.querySelectorAll('input, textarea, select')).filter(function (el) {
      return (el.name || el.id) && el.type !== 'button' && el.type !== 'submit' && el.type !== 'file';
    });
  }
  BZ.saveFormData = function (formId) {
    var form = document.getElementById(formId);
    if (!form) { return; }
    var data = {};
    formFields(form).forEach(function (el) {
      var key = el.name || el.id;
      if (el.type === 'checkbox') { data[key] = el.checked; }
      else if (el.type === 'radio') { if (el.checked) { data[key] = el.value; } }
      else { data[key] = el.value; }
    });
    writeRaw(FORM_PREFIX + formId, JSON.stringify(data));
    /* 입력할 때마다 자동 저장되도록 한 번만 연결 */
    if (!form.__bzAutoSave) {
      form.__bzAutoSave = true;
      var h = function () { BZ.saveFormData(formId); };
      form.addEventListener('input', h);
      form.addEventListener('change', h);
    }
  };
  BZ.restoreFormData = function (formId) {
    var form = document.getElementById(formId);
    if (!form) { return null; }
    var raw = readRaw(FORM_PREFIX + formId), data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (e) { data = null; } }
    if (data) {
      formFields(form).forEach(function (el) {
        var key = el.name || el.id;
        if (!(key in data)) { return; }
        if (el.type === 'checkbox') { el.checked = !!data[key]; }
        else if (el.type === 'radio') { el.checked = (el.value === data[key]); }
        else { el.value = data[key]; }
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    /* 복원 뒤에도 자동 저장이 이어지게 함 */
    if (!form.__bzAutoSave) {
      form.__bzAutoSave = true;
      var h = function () { BZ.saveFormData(formId); };
      form.addEventListener('input', h);
      form.addEventListener('change', h);
    }
    return data;
  };
  window.saveFormData = BZ.saveFormData;
  window.restoreFormData = BZ.restoreFormData;

  /* ------------------------------------------------------------------
     4. 아이콘 (선 2px 둥근 스타일. 아이콘만 단독으로 쓰지 않음 → label을 주거나 옆에 글자)
     ------------------------------------------------------------------ */
  var ICONS = {
    'check-circle-fill': '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M7.5 12.5l3 3 6-7" stroke="#fff"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'circle-dashed': '<circle cx="12" cy="12" r="9" stroke-dasharray="3.2 3.2"/>',
    'minus-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
    'cloud-off': '<path d="M7 18.5h9.5a4 4 0 0 0 1-7.9A5.6 5.6 0 0 0 6.9 9.4 4.6 4.6 0 0 0 7 18.5z"/><path d="M12 16v-5M9.8 12.9L12 10.7l2.2 2.2"/><path d="M4 4l16 16"/>',
    'lock': '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    'x-circle': '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    'camera': '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
    'warning': '<path d="M12 3.5l10 17.5H2z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
    'chevron-right': '<path d="M9 6l6 6-6 6"/>',
    'chevron-left': '<path d="M15 6l-6 6 6 6"/>',
    'help': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1 1-1.1 1.8"/><path d="M12 17h.01"/>',
    'send': '<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>',
    'send-fill': '<path d="M21 3L3 10.5l7 3 3 7z" fill="currentColor"/><path d="M10 13.5L21 3"/>',
    'eye': '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-check': '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.6"/>',
    'chat': '<path d="M4 5h16v11H9.5L4 20z"/>',
    'record': '<path d="M7 4h10a1 1 0 0 1 1 1v15H6V5a1 1 0 0 1 1-1z"/><path d="M9 9h6M9 13h6"/>',
    'grid': '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    'person': '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'close': '<path d="M6 6l12 12M18 6L6 18"/>',
    'spinner': '<path d="M12 3a9 9 0 1 0 9 9"/>',
    'image': '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M5 18l5-5 3 3 3-3 3 3"/>'
  };
  BZ.icon = function (name, opts) {
    opts = opts || {};
    var size = opts.size || 24;
    var body = ICONS[name] || ICONS.info;
    var a11y = opts.label ? ' role="img" aria-label="' + esc(opts.label) + '"' : ' aria-hidden="true" focusable="false"';
    return '<svg class="icon' + (opts.cls ? ' ' + opts.cls : '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + a11y + '>' + body + '</svg>';
  };
  BZ.iconNames = Object.keys(ICONS);

  /* ------------------------------------------------------------------
     5. 컴포넌트 공통 바탕
     ------------------------------------------------------------------ */
  function BZEl() { return Reflect.construct(HTMLElement, [], this.constructor); }
  BZEl.prototype = Object.create(HTMLElement.prototype);
  BZEl.prototype.constructor = BZEl;
  Object.setPrototypeOf(BZEl, HTMLElement);
  BZEl.prototype.connectedCallback = function () {
    this._on = true;
    this.render();
    if (this.constructor.stateful) {
      var self = this;
      this._h = function () { self.render(); };
      document.addEventListener('bz:statechange', this._h);
    }
  };
  BZEl.prototype.disconnectedCallback = function () {
    this._on = false;
    if (this._h) { document.removeEventListener('bz:statechange', this._h); this._h = null; }
  };
  BZEl.prototype.attributeChangedCallback = function () { if (this._on) { this.render(); } };
  BZEl.prototype.render = function () {};
  BZEl.prototype.attr = function (name, dflt) { var v = this.getAttribute(name); return v == null ? dflt : v; };
  function define(tag, proto, opts) {
    opts = opts || {};
    function C() { return Reflect.construct(BZEl, [], C); }
    C.prototype = Object.create(BZEl.prototype);
    C.prototype.constructor = C;
    Object.setPrototypeOf(C, BZEl);
    for (var k in proto) { C.prototype[k] = proto[k]; }
    C.attrs = opts.attrs || [];
    C.stateful = !!opts.stateful;
    Object.defineProperty(C, 'observedAttributes', { get: function () { return this.attrs; } });
    if (!customElements.get(tag)) { customElements.define(tag, C); }
    return C;
  }
  function frameKind(el) {
    var f = el.closest ? el.closest('app-frame') : null;
    return (f && f.getAttribute('kind')) || document.documentElement.getAttribute('data-kind') || 'tenant';
  }
  function go(target, data) { BZ.navigateTo(target, data); }

  /* ------------------------------------------------------------------
     6. 안내창 · 아래에서 올라오는 창 · 알림 띠
     ------------------------------------------------------------------ */
  var overlayDepth = 0;
  function focusables(root) {
    return Array.prototype.slice.call(root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(function (e) { return !e.hidden && e.offsetParent !== null; });
  }
  /* 한 번 열고 닫는 안내창/시트를 만든다. el은 <app-dialog>/<app-sheet> 또는 같은 메서드를 가진 것 */
  function openOverlay(el, type) {
    if (el._open) { return el._promise; }
    el._open = true;
    el._last = 'dismiss';
    var title = el.getAttribute('title') || '';
    var isSheet = type === 'sheet';
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.setAttribute('data-type', type);
    var uid = 'ov' + Math.floor(Math.random() * 1e8);
    var panel = document.createElement('div');
    panel.className = isSheet ? 'sheet' : 'dialog';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    if (title) { panel.setAttribute('aria-labelledby', uid + 't'); } else { panel.setAttribute('aria-label', el.getAttribute('aria-label') || '안내'); }
    panel.tabIndex = -1;
    if (isSheet) {
      panel.innerHTML = '<div class="sheet__grip" aria-hidden="true"></div><div class="sheet__head">' +
        (title ? '<h2 class="sheet__title" id="' + uid + 't">' + esc(title) + '</h2>' : '<span></span>') +
        '<button type="button" class="sheet__close" data-close aria-label="닫기">' + BZ.icon('close') + '</button></div><div class="sheet__body stack"></div>';
    } else {
      panel.innerHTML = (title ? '<h2 class="dialog__title" id="' + uid + 't">' + esc(title) + '</h2>' : '') + '<div class="dialog__body"></div>';
    }
    var body = panel.querySelector(isSheet ? '.sheet__body' : '.dialog__body');
    el._parking = [];
    var kids = Array.prototype.slice.call(el.childNodes);
    var actions = null;
    kids.forEach(function (n) {
      el._parking.push(n);
      if (n.nodeType === 1 && n.hasAttribute('data-actions')) { actions = n; } else { body.appendChild(n); }
    });
    if (actions) { actions.classList.add('dialog__actions'); if (isSheet) { actions.classList.remove('dialog__actions'); actions.classList.add('stack--s'); } panel.appendChild(actions); }
    ov.appendChild(panel);
    document.body.appendChild(ov);
    document.body.classList.add('has-overlay');
    overlayDepth += 1;
    el._ov = ov; el._panel = panel;
    el._returnFocus = document.activeElement;
    var dismissible = !el.hasAttribute('static');
    ov.addEventListener('click', function (e) {
      if (e.target === ov && dismissible) { closeOverlay(el, 'dismiss'); return; }
      var a = e.target.closest ? e.target.closest('[data-action], [data-close]') : null;
      if (!a || !panel.contains(a)) { return; }
      if (a.hasAttribute('disabled') || a.getAttribute('aria-disabled') === 'true') { return; }
      var act = a.getAttribute('data-action') || 'close';
      el.dispatchEvent(new CustomEvent('bz-action', { detail: { action: act }, bubbles: true }));
      if (a.hasAttribute('data-close') || a.hasAttribute('data-action')) { closeOverlay(el, act); }
    });
    el._keyh = function (e) {
      if (e.key === 'Escape' && dismissible) { e.preventDefault(); closeOverlay(el, 'dismiss'); return; }
      if (e.key === 'Tab') {
        var f = focusables(panel);
        if (!f.length) { e.preventDefault(); panel.focus(); return; }
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', el._keyh);
    var f0 = focusables(panel);
    var pref = panel.querySelector('[data-autofocus]');
    (pref || f0[0] || panel).focus();
    el._promise = new Promise(function (res) { el._resolve = res; });
    return el._promise;
  }
  function closeOverlay(el, action) {
    if (!el._open) { return; }
    el._open = false;
    document.removeEventListener('keydown', el._keyh);
    /* 안쪽 내용을 원래 자리로 되돌림(다시 열 수 있게) */
    (el._parking || []).forEach(function (n) { el.appendChild(n); });
    if (el._actionsNode) { el.appendChild(el._actionsNode); }
    if (el._ov && el._ov.parentNode) { el._ov.parentNode.removeChild(el._ov); }
    overlayDepth = Math.max(0, overlayDepth - 1);
    if (!overlayDepth) { document.body.classList.remove('has-overlay'); }
    var rf = el._returnFocus;
    if (rf && rf.focus && document.contains(rf)) { try { rf.focus(); } catch (e) { /* 무시 */ } }
    el.dispatchEvent(new CustomEvent('bz-close', { detail: { action: action }, bubbles: true }));
    if (el._resolve) { el._resolve(action); }
  }

  /* <app-dialog id title static> 안쪽 내용 <div data-actions> 버튼들 </div> </app-dialog> */
  define('app-dialog', {
    connectedCallback: function () { this.hidden = true; this.style.display = 'none'; },
    open: function () { return openOverlay(this, 'dialog'); },
    close: function (a) { closeOverlay(this, a || 'close'); }
  });
  /* <app-sheet id title> */
  define('app-sheet', {
    connectedCallback: function () { this.hidden = true; this.style.display = 'none'; },
    open: function () { return openOverlay(this, 'sheet'); },
    close: function (a) { closeOverlay(this, a || 'close'); }
  });

  /* 코드로 만드는 안내창. BZ.dialog({ title, body:'글 또는 HTML', actions:[{ id, label, kind:'primary|secondary|confirm' }], static:true, type:'dialog|sheet' }) → Promise(눌린 id, 바깥을 눌러 닫으면 'dismiss') */
  BZ.dialog = function (o) {
    var type = o.type === 'sheet' ? 'sheet' : 'dialog';
    var el = document.createElement(type === 'sheet' ? 'app-sheet' : 'app-dialog');
    if (o.title) { el.setAttribute('title', o.title); }
    if (o.static) { el.setAttribute('static', ''); }
    if (o.label) { el.setAttribute('aria-label', o.label); }
    var html = '<div>' + (o.html ? o.body : '<p>' + esc(o.body || '') + '</p>') + '</div>';
    if (o.actions && o.actions.length) {
      html += '<div data-actions>' + o.actions.map(function (a) {
        var cls = a.kind === 'secondary' ? 'btn btn--secondary' : (a.kind === 'confirm' ? 'btn btn--confirm' : (a.kind === 'text' ? 'btn btn--text' : 'btn'));
        var dis = a.disabled ? ' disabled' : '';
        return '<button type="button" class="' + cls + '" data-action="' + esc(a.id) + '"' + dis + (a.primary ? ' data-autofocus' : '') + '>' + esc(a.label) + '</button>';
      }).join('') + '</div>';
    }
    el.innerHTML = html;
    document.body.appendChild(el);
    var p = el.open();
    p.then(function () { if (el.parentNode) { el.parentNode.removeChild(el); } });
    return p;
  };

  /* 같이 쓰는 안내창 D-1 ~ D-10 (uiux 5장). 큰따옴표 문구는 고정 문구이며 그대로 씀. (제안) 표시는 설계서에서 새로 쓴 문구 */
  BZ.notices = {
    'D-1': { type: 'dialog', body: '사진을 올리지 못했어요. 찍은 사진은 이 휴대폰에 남아 있어요', actions: [{ id: 'later', label: '나중에', kind: 'secondary' }, { id: 'retry', label: '다시 올리기', primary: true }] },
    'D-2': { type: 'banner', text: '연결 상태가 좋지 않아 아직 올라가지 않은 사진이 {n}장 있어요. 앱을 지우면 이 사진은 사라져요', action: '다시 올리기' },
    'D-3': { type: 'dialog', body: '퇴거·집주인 확인 알림을 드려요', actions: [{ id: 'later', label: '나중에', kind: 'secondary' }, { id: 'allow', label: '허용하기', primary: true }] },
    'D-4': { type: 'dialog', body: '확정 뒤 덧붙이기 기간이 없어요', actions: [{ id: 'ok', label: '알겠어요', primary: true }] },
    'D-5': { type: 'dialog', static: true, body: '확정 뒤에는 고칠 수 없어요', actions: [{ id: 'back', label: '돌아가서 고치기', kind: 'secondary' }, { id: 'confirm', label: '확정하기', kind: 'confirm' }] },
    'D-6': { type: 'sheet', title: '개인정보 처리방침', body: '요약: 카카오에서 받는 것은 계정 구분 번호 1개뿐이에요. 촬영 위치는 읽지도 저장하지도 않아요', note: '방침 전문은 프로토타입에 담지 않았어요', actions: [{ id: 'close', label: '닫기', kind: 'secondary' }] },
    'D-7': { type: 'sheet', title: '링크에 문제가 있나요?' },
    'D-8': { type: 'banner', text: '인터넷이 연결되지 않았어요. 찍은 사진은 이 휴대폰에 남아 있어요. 연결되면 자동으로 올려요', landlordText: '인터넷이 연결되지 않았어요. 인터넷이 연결되면 다시 시도해 주세요' },
    'D-9': { type: 'dialog', body: '집주인이 이미 응답해서 링크를 바꿀 수 없어요', actions: [{ id: 'close', label: '닫기', kind: 'secondary' }] },
    'D-10': { type: 'dialog', body: '이 공간은 5장까지 남길 수 있어요', actions: [{ id: 'ok', label: '알겠어요', primary: true }] },
    /* 목록 밖 후보(uiux 5.2) */
    'camera': { type: 'dialog', body: '집 상태를 찍어요', actions: [{ id: 'ok', label: '확인', primary: true }] },
    'sent-check': { type: 'dialog', title: '보내셨나요?', body: '', actions: [{ id: 'notyet', label: '아직 안 보냈어요', kind: 'secondary' }, { id: 'sent', label: '보냈어요', primary: true }] },
    'new-link-confirm': { type: 'dialog', static: true, body: '지금 링크는 다시 살릴 수 없어요', actions: [{ id: 'cancel', label: '취소', kind: 'secondary' }, { id: 'ok', label: '새 링크 만들기', primary: true }] }
  };
  /* BZ.openNotice('D-5') → Promise('confirm' | 'back' | 'dismiss' ...). D-7은 눌린 항목 'unlock' 또는 'new-link'를 돌려줌 */
  BZ.openNotice = function (id, opts) {
    opts = opts || {};
    var n = BZ.notices[id];
    if (!n) { throw new Error('없는 안내창: ' + id); }
    if (n.type === 'banner') { throw new Error(id + '는 안내창이 아니라 맨 위 띠입니다. <app-banner kind="' + (id === 'D-2' ? 'upload' : 'offline') + '">를 쓰세요'); }
    if (id === 'D-7') {
      var answered = BZ.getState().landlordStatus >= 5;          /* 집주인이 이미 응답하면 두 항목을 누를 수 없음 */
      var items = [{ id: 'unlock', label: '집주인이 아닌 사람이 먼저 열었어요' }, { id: 'new-link', label: '링크를 잘못 보냈어요' }];
      var html = '<div class="option-list">' + items.map(function (it) {
        return '<button type="button" class="option-list__item" data-action="' + it.id + '"' + (answered ? ' disabled aria-disabled="true"' : '') + '><span>' + esc(it.label) + '</span>' + BZ.icon('chevron-right') + '</button>';
      }).join('') + '</div>' +
        (answered ? '<p class="note note--info" role="note">' + BZ.icon('info', { size: 20 }) + '<span class="note__body">집주인이 이미 응답해서 링크를 바꿀 수 없어요</span></p>'
          : '<p class="text-body2 text-sub">퍼진 링크는 계정 풀기가 아니라 새 링크 만들기를 써 주세요</p>');
      return BZ.dialog({ type: 'sheet', title: n.title, body: html, html: true }).then(function (a) {
        if (a === 'new-link') { return BZ.openNotice('new-link-confirm').then(function (b) { return b === 'ok' ? 'new-link' : 'dismiss'; }); }
        return a;
      });
    }
    var body = n.body;
        var htmlBody = ((opts.body || body) ? '<p>' + esc(opts.body || body) + '</p>' : '') + (n.note ? '<p class="text-body2 text-sub">' + esc(n.note) + '</p>' : '');
    var acts = (opts.actions || n.actions || []).slice();
    return BZ.dialog({ type: n.type, title: opts.title || n.title, body: htmlBody, html: true, static: n.static, actions: acts });
  };

  /* 알림 띠(4초). BZ.toast('사진을 저장했어요', { action:'다시 시도', onAction: fn }) */
  var toastTimer = null;
  BZ.toast = function (msg, o) {
    o = o || {};
    var host = document.querySelector('app-toast');
    if (!host) { host = document.createElement('app-toast'); document.body.appendChild(host); }
    host.show(msg, o);
  };
  define('app-toast', {
    connectedCallback: function () {
      this.setAttribute('role', 'status');
      this.setAttribute('aria-live', 'polite');
      this.setAttribute('aria-atomic', 'true');
    },
    show: function (msg, o) {
      var self = this;
      o = o || {};
      clearTimeout(toastTimer);
      this.innerHTML = '<div class="toast"><span>' + esc(msg) + '</span>' + (o.action ? '<button type="button" class="btn btn--text btn--auto" data-t>' + esc(o.action) + '</button>' : '') + '</div>';
      var b = this.querySelector('[data-t]');
      if (b) { b.addEventListener('click', function () { self.innerHTML = ''; if (o.onAction) { o.onAction(); } }); }
      toastTimer = setTimeout(function () { self.innerHTML = ''; }, o.duration || 4000);
    }
  });

  /* ------------------------------------------------------------------
     7. 화면 구성 부품
     ------------------------------------------------------------------ */

  /* <app-frame kind="tenant|landlord"> : 화면 틀. 임차인은 휴대폰 틀, 임대인은 최대 폭 720.
     안쪽에 app-header, main, (bottom-bar), app-tabbar 순서로 넣는다. 시험용 이동줄은 자동으로 맨 위에 붙음(no-proto로 끔) */
  define('app-frame', {
    connectedCallback: function () {
      var kind = this.getAttribute('kind') || 'tenant';
      this.setAttribute('kind', kind);
      document.documentElement.setAttribute('data-kind', kind);
      var main = this.querySelector('main');
      if (main) {
        if (!main.id) { main.id = 'main'; }
        main.setAttribute('role', 'main');
        if (!document.querySelector('.skip-link')) {
          var a = document.createElement('a');
          a.className = 'skip-link'; a.href = '#' + main.id; a.textContent = '본문으로 건너뛰기';
          document.body.insertBefore(a, document.body.firstChild);
        }
      }
      if (!this.hasAttribute('no-proto') && !document.querySelector('proto-nav')) {
        document.body.insertBefore(document.createElement('proto-nav'), this);
      }
    }
  });

  /* <app-header title="입주 정보" back="auto|none" back-href="4" meta="사진 2/5" help banners="offline,upload" kind="tenant|landlord">
     landlord + title 없음 → "방증 [집주인용]" 머리글 띠 */
  define('app-header', {
    render: function () {
      var self = this;
      var kind = this.attr('kind', frameKind(this));
      var title = this.attr('title', '');
      var back = this.attr('back', 'auto') !== 'none';
      var meta = this.attr('meta', '');
      var help = this.hasAttribute('help');
      var brand = kind === 'landlord' && !title;
      var html = '<header class="hdr' + (kind === 'landlord' ? ' hdr--web' : '') + '">';
      if (brand) {
        html += '<span class="hdr__title">방증</span><span class="badge-landlord">집주인용</span>';
      } else {
        if (back) { html += '<button type="button" class="hdr__side" data-act="back" aria-label="뒤로 가기">' + BZ.icon('chevron-left') + '</button>'; }
        html += '<h1 class="hdr__title" style="font-size:var(--font-size-h3)">' + esc(title) + '</h1>';
        if (meta) { html += '<span class="hdr__meta">' + esc(meta) + '</span>'; }
        if (help) { html += '<button type="button" class="hdr__side" data-act="help" aria-label="도움말">' + BZ.icon('help') + '</button>'; }
      }
      html += '</header>';
      if (kind !== 'landlord' || this.hasAttribute('banners')) {
        var list = this.attr('banners', 'offline').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        if (list.length) { html += '<div class="hdr-banners">' + list.map(function (k) { return '<app-banner kind="' + esc(k) + '"></app-banner>'; }).join('') + '</div>'; }
      }
      this.innerHTML = html;
      if (!this._bound) {
        this._bound = true;
        this.addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]');
          if (!b) { return; }
          if (b.getAttribute('data-act') === 'back') {
            var bh = self.getAttribute('back-href');
            if (bh) { go(bh); } else { history.back(); }
          } else if (b.getAttribute('data-act') === 'help') {
            var ev = new CustomEvent('help', { bubbles: true, cancelable: true });
            if (self.dispatchEvent(ev)) { BZ.toast('이 화면의 도움말은 프로토타입에 담지 않았어요'); }
          }
        });
      }
    }
  }, { attrs: ['title', 'back', 'back-href', 'meta', 'help', 'banners', 'kind'], stateful: true });

  /* <app-tabbar active="record|collect|me" always> : 확정 뒤에만 보임(always로 항상 보임). 기록 4 / 모아 보기 11 / 내 정보 13 */
  define('app-tabbar', {
    render: function () {
      var st = BZ.getState();
      if (!st.confirmed && !this.hasAttribute('always')) { this.innerHTML = ''; this.hidden = true; document.documentElement.style.setProperty('--tabbar-h', '0px'); return; }
      this.hidden = false;
      var act = this.attr('active', '');
      var tabs = [{ k: 'record', t: '기록', n: 4, i: 'record' }, { k: 'collect', t: '모아 보기', n: 11, i: 'grid' }, { k: 'me', t: '내 정보', n: 13, i: 'person' }];
      this.innerHTML = '<nav class="tabbar" aria-label="아래 탭">' + tabs.map(function (t) {
        return '<a class="tabbar__item" href="' + BZ.href(t.n) + '"' + (t.k === act ? ' aria-current="page"' : '') + '>' + BZ.icon(t.i) + '<span>' + t.t + '</span></a>';
      }).join('') + '</nav>';
      /* 탭이 보이면 같은 줄의 아래 고정 버튼 줄(.bottom-bar)을 탭 높이만큼 위로 띄움(글자 확대로 탭이 커져도 따라감) */
      var nav = this.querySelector('.tabbar');
      var setH = function () { document.documentElement.style.setProperty('--tabbar-h', (nav.offsetHeight || 0) + 'px'); };
      setH();
      if (window.ResizeObserver && !this._ro) { this._ro = new ResizeObserver(function () { var n = document.querySelector('app-tabbar .tabbar'); if (n) { document.documentElement.style.setProperty('--tabbar-h', n.offsetHeight + 'px'); } }); this._ro.observe(this); }
    }
  }, { attrs: ['active', 'always'], stateful: true });

  /* <app-footer kind="landlord"> : 개인정보 처리방침 · 문의하기 */
  define('app-footer', {
    render: function () {
      var self = this;
      this.innerHTML = '<footer class="ftr"><button type="button" class="btn btn--text btn--auto" data-f="privacy">개인정보 처리방침</button>' +
        (this.attr('kind', frameKind(this)) === 'landlord' ? '<button type="button" class="btn btn--text btn--auto" data-f="ask">문의하기</button>' : '') + '</footer>';
      if (!this._bound) {
        this._bound = true;
        this.addEventListener('click', function (e) {
          var b = e.target.closest('[data-f]');
          if (!b) { return; }
          if (b.getAttribute('data-f') === 'privacy') { BZ.openNotice('D-6'); }
          else { BZ.toast('문의하기 연결은 프로토타입에 담지 않았어요'); }
        });
        void self;
      }
    }
  }, { attrs: ['kind'] });

  /* <app-icon name="lock" size="24" label="잠김"> */
  define('app-icon', {
    render: function () { this.innerHTML = BZ.icon(this.attr('name', 'info'), { size: Number(this.attr('size', 24)), label: this.getAttribute('label') }); }
  }, { attrs: ['name', 'size', 'label'] });

  /* <app-banner kind="upload|offline|warning|info|error" count="2" text="" action="">  맨 위 띠(닫기 없음, 해결되면 저절로 사라짐)
     upload: 올라가지 않은 사진이 있을 때만 보임(D-2)  offline: 시험용 끊김 상태일 때만 보임(D-8). force 속성이면 항상 보임 */
  define('app-banner', {
    render: function () {
      var kind = this.attr('kind', 'warning'), st = BZ.getState(), force = this.hasAttribute('force');
      var html = '', icon = 'warning', cls = 'banner', text = this.attr('text', ''), action = this.attr('action', '');
      if (kind === 'upload') {
        var n = this.hasAttribute('count') ? Number(this.getAttribute('count')) : BZ.pendingCount();
        if (!n && !force) { this.innerHTML = ''; return; }
        icon = 'cloud-off';
        text = BZ.notices['D-2'].text.replace('{n}', n);
        html = '<div class="' + cls + '" role="status">' + BZ.icon(icon, { size: 20 }) + '<div class="banner__body"><strong>올라가지 않은 사진 ' + n + '장</strong><br>' + esc(text) + '<br><button type="button" class="btn btn--secondary" data-b="retry">다시 올리기</button></div></div>';
      } else if (kind === 'offline') {
        if (!st.offline && !force) { this.innerHTML = ''; return; }
        html = '<div class="banner banner--info" role="status">' + BZ.icon('cloud-off', { size: 20 }) + '<div class="banner__body">' + esc(((this.closest('app-frame') || {}).getAttribute && this.closest('app-frame').getAttribute('kind') === 'landlord') ? BZ.notices['D-8'].landlordText : BZ.notices['D-8'].text) + '</div></div>';
      } else {
        html = '<div class="banner' + (kind === 'info' ? ' banner--info' : kind === 'error' ? ' banner--error' : '') + '" role="status">' + BZ.icon(kind === 'error' ? 'x-circle' : kind === 'info' ? 'info' : 'warning', { size: 20 }) +
          '<div class="banner__body">' + esc(text) + (action ? '<br><button type="button" class="btn btn--secondary" data-b="custom">' + esc(action) + '</button>' : '') + '</div></div>';
      }
      this.innerHTML = html;
      var self = this;
      Array.prototype.forEach.call(this.querySelectorAll('[data-b]'), function (b) {
        b.addEventListener('click', function () {
          if (b.getAttribute('data-b') === 'retry') { BZ.retryUploads(); }
          self.dispatchEvent(new CustomEvent('banner-action', { bubbles: true, detail: { kind: kind } }));
        });
      });
    }
  }, { attrs: ['kind', 'count', 'text', 'action', 'force'], stateful: true });

  /* <space-card space="bathroom" go="5" optional compact> : 공간 칸. 전체가 눌림(44px 이상).
     space만 주면 상태·사진 수·흠 수·올라가지 않은 수를 상태에서 읽음. 누르면 화면 5로(data { space }) 이동.
     수동: name="현관" state="filled|empty|na|pending" photos="3" flaws="1" pending="0" */
  define('space-card', {
    render: function () {
      var self = this;
      var id = this.getAttribute('space'), sp = id ? BZ.spaceById(id) : null;
      var name = this.attr('name', sp ? sp.name : '');
      var state = this.attr('state', id ? BZ.spaceState(id) : 'empty');
      var photos = this.hasAttribute('photos') ? Number(this.getAttribute('photos')) : (id ? BZ.spaceData(id).photos.length : 0);
      var flaws = this.hasAttribute('flaws') ? Number(this.getAttribute('flaws')) : (id ? BZ.spaceFlawCount(id) : 0);
      var pending = this.hasAttribute('pending') ? Number(this.getAttribute('pending')) : (id ? BZ.spacePendingCount(id) : 0);
      var marks = {
        filled: { i: 'check-circle-fill', t: '채움' },
        empty: { i: 'circle-dashed', t: '비어 있음' },
        na: { i: 'minus-circle', t: '해당 없음' },
        pending: { i: 'cloud-off', t: '올라가지 않음' }
      };
      var m = marks[state] || marks.empty;
      var meta = '';
      if (state === 'na') { meta = '<span>해당 없음</span>'; }
      else if (!photos) { meta = '<span>비어 있음</span>'; }
      else { meta = '<span>사진 ' + photos + '/' + BZ.maxPhotos + '</span>' + (flaws ? '<span>· 흠 ' + flaws + '</span>' : ''); }
      if (pending) { meta += '<span class="is-pending">· 아직 올라가지 않음 ' + pending + '장</span>'; }
      var disabled = this.hasAttribute('disabled');
      var inner = '<span class="space-card__mark" data-state="' + esc(state) + '">' + BZ.icon(m.i) + '<span>' + m.t + '</span></span>' +
        '<span class="space-card__main"><span class="space-card__name">' + esc(name) + '</span>' +
        (this.hasAttribute('optional') ? '<span class="text-caption text-sub"> (선택)</span>' : '') +
        '<span class="space-card__meta">' + meta + '</span></span>' + (disabled ? '' : '<span class="space-card__go">' + BZ.icon('chevron-right') + '</span>');
      var cls = 'space-card' + (this.hasAttribute('compact') ? ' space-card--compact' : '');
      this.innerHTML = '<button type="button" class="' + cls + '"' + (disabled ? ' aria-disabled="true"' : '') + ' aria-label="' + esc(name + ', ' + m.t + (photos ? ', 사진 ' + photos + '장' : '') + (flaws ? ', 흠 ' + flaws + '건' : '') + (pending ? ', 아직 올라가지 않음 ' + pending + '장' : '')) + '">' + inner + '</button>';
      var btn = this.querySelector('button');
      btn.addEventListener('click', function () {
        if (disabled) { return; }
        var ev = new CustomEvent('space-select', { bubbles: true, cancelable: true, detail: { space: id, name: name } });
        if (self.dispatchEvent(ev)) {
          var target = self.getAttribute('go') || '5';
          go(target, { space: id });
        }
      });
    }
  }, { attrs: ['space', 'name', 'state', 'photos', 'flaws', 'pending', 'go', 'optional', 'compact', 'disabled'], stateful: true });

  /* 사진이 없거나 못 불러올 때 회색 상자 + 글자로 대신 보이게 함 */
  function missingHtml(label) {
    return '<div class="photo-missing" role="img" aria-label="' + esc('사진을 불러오지 못했어요: ' + label) + '">' + BZ.icon('image', { size: 24 }) + '<span>' + esc(label || '사진 준비 중') + '</span></div>';
  }
  function swapMissing(img) {
    if (!img || img.__bzMissing) { return; }
    img.__bzMissing = true;
    var holder = document.createElement('div');
    holder.style.cssText = 'width:100%;height:100%';
    var label = img.getAttribute('data-label') || img.getAttribute('alt') || '사진 준비 중';
    holder.innerHTML = missingHtml('[이미지: ' + label + ']');
    if (img.parentNode) { img.parentNode.replaceChild(holder, img); }
  }
  BZ.photoFallback = swapMissing;
  /* 화면에서 직접 쓰는 <img class="photo__img"> 도 같은 처리 */
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.classList.contains('photo__img')) { swapMissing(t); }
  }, true);
  function sweepImages() {
    Array.prototype.forEach.call(document.querySelectorAll('img.photo__img'), function (img) {
      if (img.complete && img.naturalWidth === 0) { swapMissing(img); }
    });
  }

  /* <photo-tile src="images/욕실.png" label="욕실 · 가까이" alt="" status="done|uploading|pending|error|none" tag="긁힘" owner="tenant|landlord" ratio="4/3|square|tall|wide" zoomable caption="false">
     status는 모서리 표시 + 읽는 글자. 이미지가 없으면 회색 상자 + 글자 */
  define('photo-tile', {
    render: function () {
      var self = this;
      var src = this.attr('src', ''), label = this.attr('label', ''), status = this.attr('status', 'none');
      var tag = this.attr('tag', ''), owner = this.attr('owner', 'tenant');
      var ratio = this.attr('ratio', '4/3');
      var statusText = { done: '올라감', uploading: '올리는 중', pending: '아직 올라가지 않음', error: '올리지 못함' }[status] || '';
      var alt = this.attr('alt', '') || ([label, tag, statusText, owner === 'landlord' ? '집주인이 올린 사진' : ''].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(', ') || '사진');
      var cls = 'photo' + (ratio === 'square' ? ' photo--square' : ratio === 'tall' ? ' photo--tall' : ratio === 'wide' ? ' photo--wide' : '') + (owner === 'landlord' ? ' photo--landlord' : '');
      var badge = '';
      if (statusText) {
        var bi = { done: 'check', uploading: 'spinner', pending: 'cloud-off', error: 'warning' }[status];
        badge = '<span class="photo__badge" data-status="' + status + '" aria-hidden="true">' + BZ.icon(bi, { size: 16 }) + '</span>';
      }
      var onPhoto = this.attr('label-on', '') === 'photo' && label;
      var imgHtml = src ? '<img class="photo__img" src="' + encodeURI(src) + '" alt="' + esc(alt) + '" data-label="' + esc(label || '사진') + '" loading="lazy" decoding="async">' : missingHtml('[이미지: ' + (label || '사진') + ']');
      var zoom = this.hasAttribute('zoomable');
      var inner = '<span class="' + cls + '">' + imgHtml + (onPhoto ? '<span class="photo__label">' + esc(label) + '</span>' : '') + badge + '</span>';
      var html = zoom ? '<button type="button" class="photo-tile__open" aria-label="' + esc(alt + ', 크게 보기') + '">' + inner + '</button>' : inner;
      if (this.attr('caption', 'true') !== 'false' && ((label && !onPhoto) || tag || owner === 'landlord' || statusText)) {
        html += '<span class="photo-tile__caption">' + (label && !onPhoto ? '<span class="photo-tile__label">' + esc(label) + '</span>' : '') +
          (tag ? '<span class="tag-badge">' + BZ.icon('warning', { size: 14 }) + '흠 · ' + esc(tag) + '</span>' : '') +
          (owner === 'landlord' ? '<span class="tag-badge tag-badge--landlord">집주인이 올린 사진</span>' : '') +
          (statusText ? '<span class="sr-only">' + esc(statusText) + '</span>' : '') + '</span>';
      }
      this.innerHTML = html;
      var im = this.querySelector('img');
      if (im) { im.addEventListener('error', function () { swapMissing(im); }); }
      var ob = this.querySelector('.photo-tile__open');
      if (ob) {
        ob.addEventListener('click', function () {
          var ev = new CustomEvent('photo-open', { bubbles: true, cancelable: true, detail: { src: src, label: label } });
          if (self.dispatchEvent(ev)) {
            BZ.dialog({
              title: label || '사진', html: true,
              body: '<span class="photo photo--wide">' + (src ? '<img class="photo__img" src="' + encodeURI(src) + '" alt="' + esc(alt) + '">' : missingHtml('[이미지: ' + (label || '사진') + ']')) + '</span>',
              actions: [{ id: 'close', label: '닫기', kind: 'secondary' }]
            });
          }
        });
      }
    }
  }, { attrs: ['src', 'label', 'alt', 'status', 'tag', 'owner', 'ratio', 'zoomable', 'caption', 'label-on'] });


  /* <compare-pair space="room"> : 같은 공간 이름 아래 왼쪽 입주 / 오른쪽 퇴거. 같은 종류(전체/가까이)끼리 짝지음.
     한쪽이 없으면 "입주 기록 없음" 또는 "퇴거 사진 없음" 칸. 달라진 곳을 가르는 표시·문구는 없음 */
  define('compare-pair', {
    render: function () {
      var id = this.getAttribute('space'), sp = BZ.spaceById(id);
      var pairs = BZ.comparePairs(id);
      var html = '<section class="compare" aria-label="' + esc((sp ? sp.name : '') + ' 입주·퇴거 비교') + '"><h2 class="section-title">' + esc(sp ? sp.name : '') + '</h2>';
      if (!pairs.length) { html += '<p class="section-sub">비교할 사진이 없어요</p>'; }
      var lastKind = null;
      pairs.forEach(function (p) {
        function cell(ph, side) {
          if (!ph) { return '<div class="photo photo--missing-pair"><div class="photo-missing"><span>' + (side === 'before' ? '입주 기록 없음' : '퇴거 사진 없음') + '</span></div></div>'; }
          return '<photo-tile src="' + esc(ph.src) + '" label="' + esc((side === 'before' ? '입주' : '퇴거') + ' · ' + p.kind) + '" tag="' + esc(ph.tag) + '" zoomable></photo-tile>' +
            '<span class="text-caption text-sub">' + esc(BZ.fmt.date(ph.takenAt)) + (ph.note ? ' · ' + esc(ph.note) : '') + '</span>';
        }
        html += (p.kind !== lastKind ? '<div class="compare__kind">' + esc(p.kind) + ' 사진</div>' : '') + '<div class="pair"><div class="stack--s stack"><span class="pair__label">입주</span>' + cell(p.before, 'before') +
          '</div><div class="stack--s stack"><span class="pair__label">퇴거</span>' + cell(p.after, 'after') + '</div></div>';
        lastKind = p.kind;
      });
      this.innerHTML = html + '</section>';
    }
  }, { attrs: ['space'], stateful: true });

  /* <status-card level="3" compact> : 집주인 상태 카드(6단계). level 없으면 앱 상태에서 읽음.
     compact: 4·11 맨 위 요약 카드(누르면 화면 10, 상태 1이면 화면 9) / 기본: 화면 10 상세 */
  define('status-card', {
    render: function () {
      var st = BZ.getState();
      var level = this.hasAttribute('level') ? Number(this.getAttribute('level')) : st.landlordStatus;
      var def = BZ.landlordStatusByLevel(level);
      var compact = this.hasAttribute('compact');
      var L = st.landlord, S = st.sent;
      var title = def.title, lines = [];
      if (level === 2) { lines.push('보낸 수단 ' + (S.via || BZ.sample.sentVia) + ' · ' + BZ.fmt.dateTime(S.at || BZ.sample.sentAt)); }
      if (level === 3) {
        title = '열람함 · 응답 기다리는 중 (열람 ' + (L.openDay || 1) + '일째)';
        lines.push('링크를 연 카카오 계정이 열람함');
        lines.push('(실제 임대인인지는 확인하지 않음)');
        lines.push('처음 연 시각 ' + BZ.fmt.dateTime(L.firstOpenedAt || BZ.sample.landlordTimes.firstOpenedAt));
        lines.push('최근 열람 ' + BZ.fmt.dateTime(L.lastOpenedAt || BZ.sample.landlordTimes.lastOpenedAt));
      }
      if (level === 4) {
        lines.push('응답이 없어도 링크를 열어 본 기록은 남아 있어요. 필요하면 카톡으로 한 번 더 부탁해 보세요');
        lines.push('5일은 서비스 규칙이며 법으로 정한 기한이 아니에요');
      }
      if (level === 5) {
        lines.push('처음 연 시각 ' + BZ.fmt.dateTime(L.firstOpenedAt || BZ.sample.landlordTimes.firstOpenedAt));
      }
      if (level === 6) {
        var last = null;
        (L.responses || []).forEach(function (r) { if (r.type === 'objection') { last = r; } });
        if (last && last.text) { lines.push('의견: ' + last.text); }
      }
      var steps = ['안 보냄', '보냄', '열람', '응답'];
      var cur = level === 1 ? 0 : level === 2 ? 1 : level <= 4 ? 2 : 3;
      var body = '<span class="status-card__body"><span class="status-card__title">' + esc(title) + '</span>' +
        lines.map(function (l) { return '<span class="status-card__line">' + esc(l) + '</span>'; }).join('') +
        (compact ? '' : '<span class="status-steps" aria-label="진행 단계">' + steps.map(function (s, i) {
          return '<span' + (i === cur ? ' aria-current="step"' : '') + '>' + (i === cur ? BZ.icon('check', { size: 14 }) : '') + esc(s) + (i < 3 ? ' ›' : '') + '</span>';
        }).join('') + '</span>') + '</span>';
      var icon = '<span class="status-card__icon">' + BZ.icon(def.icon, { size: 28 }) + '</span>';
      if (compact) {
        var dest = level === 1 ? 9 : 10;
        this.innerHTML = '<a class="status-card" data-tone="' + def.tone + '" href="' + BZ.href(dest) + '" aria-label="집주인 상태: ' + esc(title) + '">' + icon + body +
          (level === 1 ? '<span class="pill pill--warning status-card__go">보내기</span>' : '<span class="status-card__go">' + BZ.icon('chevron-right') + '</span>') + '</a>';
      } else {
        this.innerHTML = '<section class="status-card" data-tone="' + def.tone + '" aria-label="집주인 상태">' + icon + body + '</section>';
      }
    }
  }, { attrs: ['level', 'compact'], stateful: true });

  /* <progress-board total="3" filled="2" label="필수"> : "필수 3곳 중 2곳 채움" + 막대(3칸). 속성 없으면 앱 상태에서 읽음.
     mode="exit"는 퇴거 진행("퇴거 진행: 3곳 중 1곳 채움") */
  define('progress-board', {
    render: function () {
      var exit = this.attr('mode', '') === 'exit';
      var p = exit ? BZ.exitProgress() : BZ.requiredProgress();
      var total = this.hasAttribute('total') ? Number(this.getAttribute('total')) : p.total;
      var filled = this.hasAttribute('filled') ? Number(this.getAttribute('filled')) : p.filled;
      var title = exit ? '퇴거 진행: ' + total + '곳 중 ' + filled + '곳 채움' : '필수 ' + total + '곳 중 ' + filled + '곳 채움';
      var msg = '';
      if (!exit) {
        var remain = total - filled;
        if (filled === 0) { msg = '하나씩 눌러 찍어 보세요. 찍는 대로 계정에 보관돼요'; }
        else if (remain === 0) { msg = '필수 ' + total + '곳을 모두 채웠어요'; }
        else if (remain === 1) { var miss = p.missing && p.missing[0] ? p.missing[0].name.replace(/\(.*\)/, '') : ''; msg = '거의 다 됐어요!' + (miss ? ' ' + miss + '만 남았어요' : ''); }
        else { msg = '하나씩 눌러 찍어 보세요'; }
      }
      var marks = '', segs = '';
      for (var i = 0; i < total; i++) {
        var on = i < filled;
        marks += '<span data-state="' + (on ? 'filled' : 'empty') + '">' + BZ.icon(on ? 'check-circle-fill' : 'circle-dashed') + '</span>';
        segs += '<span class="progress-bar__seg" data-on="' + on + '"></span>';
      }
      var prev = this._prev;
      this.innerHTML = '<div class="progress-board" role="group" aria-label="진행 상황"><div class="progress-board__title" aria-live="polite">' + esc(title) + '</div>' +
        '<div class="progress-board__row"><span class="progress-marks" aria-hidden="true">' + marks + '</span><span class="progress-bar' + (this.hasAttribute('active') ? ' progress-bar--active' : '') + '" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + filled + '" aria-label="' + esc(title) + '">' + segs + '</span></div>' +
        (msg ? '<div class="progress-board__msg">' + esc(msg) + '</div>' : '') + '</div>';
      if (prev != null && filled > prev) {
        var mk = this.querySelectorAll('.progress-marks > span')[filled - 1];
        if (mk) { mk.classList.add('bounce'); }
      }
      this._prev = filled;
    }
  }, { attrs: ['total', 'filled', 'mode', 'active'], stateful: true });

  /* <chip-group label="흠 이름표 (선택, 1개)" preset="tags" | options="전체,가까이" value="" required disabled-options="냄새"> : 선택 버튼 그룹. 한 그룹에서 하나만.
     같은 칩을 다시 누르면 풀림(required이면 풀리지 않음). 값이 바뀌면 change 이벤트(detail.value). el.value로 읽고 씀 */
  define('chip-group', {
    render: function () {
      var self = this;
      var opts = this.hasAttribute('options') ? this.getAttribute('options').split(',').map(function (x) { return x.trim(); }) : (this.getAttribute('preset') === 'kinds' ? BZ.photoKinds : BZ.tags);
      var dis = (this.getAttribute('disabled-options') || '').split(',').map(function (x) { return x.trim(); });
      var val = this._value != null ? this._value : this.attr('value', '');
      this._value = val;
      var label = this.attr('label', '');
      var uid = this._uid || (this._uid = 'cg' + Math.floor(Math.random() * 1e8));
      this.innerHTML = '<div class="field">' + (label ? '<span class="field__label" id="' + uid + '">' + esc(label) + '</span>' : '') +
        '<div class="chips" role="radiogroup"' + (label ? ' aria-labelledby="' + uid + '"' : '') + '>' +
        opts.map(function (o) {
          var on = o === val;
          return '<button type="button" class="chip" role="radio" aria-checked="' + on + '" data-v="' + esc(o) + '"' + (dis.indexOf(o) >= 0 ? ' disabled' : '') + '><span class="chip__check">' + BZ.icon('check', { size: 16 }) + '</span>' + esc(o) + '</button>';
        }).join('') + '</div></div>';
      Array.prototype.forEach.call(this.querySelectorAll('.chip'), function (b) {
        b.addEventListener('click', function () {
          var v = b.getAttribute('data-v');
          var next = (self._value === v && !self.hasAttribute('required')) ? '' : v;
          self.value = next;
          self.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { value: next } }));
        });
      });
    }
  }, { attrs: ['options', 'preset', 'label', 'disabled-options'] });
  Object.defineProperty(customElements.get('chip-group').prototype, 'value', {
    get: function () { return this._value != null ? this._value : this.getAttribute('value') || ''; },
    set: function (v) {
      this._value = v;
      var self = this;
      Array.prototype.forEach.call(this.querySelectorAll('.chip'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === self._value)); });
    }
  });

  /* <count-field label="짧은 글 (선택)" name="note" maxlength="100" rows="3" placeholder="예: 거실 바닥 중앙 찍힘" value="" hint="" required-mark> : 여러 줄 입력칸 + "27/100자".
     한도에 닿으면 숫자가 주의색으로 바뀌고 더 입력되지 않음. el.value로 읽고 씀 */
  define('count-field', {
    render: function () {
      if (this._built) { return; }
      this._built = true;
      var self = this;
      var max = Number(this.attr('maxlength', 100));
      var uid = 'cf' + Math.floor(Math.random() * 1e8);
      var name = this.attr('name', uid);
      var init = this._init != null ? this._init : this.attr('value', '');
      this.innerHTML = '<div class="field"><label class="field__label" for="' + uid + '">' + esc(this.attr('label', '')) + '</label>' +
        (this.hasAttribute('hint') ? '<span class="field__hint" id="' + uid + 'h">' + esc(this.getAttribute('hint')) + '</span>' : '') +
        '<textarea class="textarea" id="' + uid + '" name="' + esc(name) + '" rows="' + esc(this.attr('rows', 3)) + '" maxlength="' + max + '" placeholder="' + esc(this.attr('placeholder', '')) + '" aria-describedby="' + uid + 'c' + (this.hasAttribute('hint') ? ' ' + uid + 'h' : '') + '"></textarea>' +
        '<div class="field__error" id="' + uid + 'e" role="alert" hidden></div>' +
        '<div class="field__counter" id="' + uid + 'c"></div></div>';
      var ta = this.querySelector('textarea'), ct = this.querySelector('.field__counter');
      ta.value = init;
      function upd() {
        if (ta.value.length > max) { ta.value = ta.value.slice(0, max); }      /* 한글 조합 입력도 한도 안으로 */
        ct.textContent = ta.value.length + '/' + max + '자';
        ct.setAttribute('data-full', String(ta.value.length >= max));
        ct.setAttribute('aria-label', '글자 수 ' + ta.value.length + ' / ' + max + '자' + (ta.value.length >= max ? ', 한도에 닿았어요' : ''));
      }
      ta.addEventListener('input', upd);
      upd();
      this._ta = ta; this._upd = upd;
    }
  }, { attrs: [] });
  Object.defineProperty(customElements.get('count-field').prototype, 'value', {
    get: function () { return this._ta ? this._ta.value : (this.getAttribute('value') || ''); },
    set: function (v) { if (this._ta) { this._ta.value = v; this._upd(); } else { this._init = v; } }
  });

  /* <proto-nav> : 프로토타입 맨 위 시험용 이동줄. 서비스 화면이 아니라 시험 도구라는 표시가 항상 보임.
     화면 20장으로 바로 이동 / 상태 바꾸기 / 인터넷 끊김 보기 / 처음 상태로 되돌리기 */
  define('proto-nav', {
    render: function () {
      var cur = BZ.currentScreen();
      var self = this;
      var open = this._open === true;
      var groups = [{ t: '임차인 앱 (1 ~ 15)', w: 'tenant' }, { t: '임대인 웹 (16 ~ 20)', w: 'landlord' }];
      var html = '<div class="proto"><div class="proto__bar"><span class="proto__badge">시험용</span>' +
        '<span class="proto__cur">' + (cur ? esc(pad(cur.n) + ' ' + cur.name) : '방증 프로토타입') + '</span>' +
        '<button type="button" class="proto__btn" data-p="toggle" aria-expanded="' + open + '" aria-controls="proto-panel">' + (open ? '닫기' : '화면 이동') + '</button></div>';
      if (open) {
        var st = BZ.getState();
        html += '<div class="proto__panel" id="proto-panel"><p class="proto__note">이 줄은 시험용이며 실제 서비스 화면이 아니에요. 화면 20장으로 바로 이동하고 상태를 바꿔 볼 수 있어요.</p>' +
          groups.map(function (g) {
            return '<div><div class="proto__group-title">' + g.t + '</div><div class="proto__links">' + BZ.screens.filter(function (s) { return s.who === g.w; }).map(function (s) {
              return '<a href="' + BZ.href(s.n) + '"' + (cur && cur.n === s.n ? ' aria-current="page"' : '') + '><span class="proto__num">' + pad(s.n) + '</span><span>' + esc(s.name) + '</span></a>';
            }).join('') + '</div></div>';
          }).join('') +
          '<div class="proto__tools"><label for="proto-preset">보이는 상태</label><select class="select" id="proto-preset">' +
          '<option value="">상태 고르기</option>' + BZ.presets.map(function (p) { return '<option value="' + p.id + '">' + esc(p.label) + '</option>'; }).join('') + '</select>' +
          '<button type="button" class="btn btn--secondary" data-p="apply">적용</button>' +
          '<label class="check"><input type="checkbox" data-p="offline"' + (st.offline ? ' checked' : '') + '><span class="check__text">인터넷 끊김 띠 보기</span></label>' +
          '<button type="button" class="btn btn--secondary" data-p="reset">처음 상태로 되돌리기</button></div>' +
          '<p class="proto__note">저장 위치: 이 브라우저의 localStorage(bz.*). 화면 이동은 같은 상태를 이어 씀</p></div>';
      }
      html += '</div>';
      this.innerHTML = html;
      if (!this._bound) {
        this._bound = true;
        this.addEventListener('click', function (e) {
          var lk = e.target.closest('a[href]');
          if (lk) {
            /* 시험용 직접 이동: 18 ~ 19는 로그인한 계정만 열리므로, 이 이동줄로 들어갈 때만 로그인한 상태로 봄(실제 흐름은 16 -> 17/로그인) */
            var tgt = BZ.screens.filter(function (x) { return lk.getAttribute('href') === BZ.href(x.n); })[0];
            if (tgt && (tgt.n === 18 || tgt.n === 19)) { BZ.setState(function (s) { s.landlord.loggedIn = true; }); }
            return;
          }
          var b = e.target.closest('[data-p]');
          if (!b) { return; }
          var k = b.getAttribute('data-p');
          if (k === 'toggle') { self._open = !self._open; self.render(); }
          else if (k === 'reset') { BZ.resetState(); location.reload(); }
          else if (k === 'apply') {
            var v = self.querySelector('#proto-preset').value;
            if (v) { BZ.applyPreset(v); location.reload(); }
          }
        });
        this.addEventListener('change', function (e) {
          if (e.target.getAttribute && e.target.getAttribute('data-p') === 'offline') { BZ.setState({ offline: e.target.checked }); }
        });
      }
    }
  });

  /* ------------------------------------------------------------------
     8. 시작
     ------------------------------------------------------------------ */
  function boot() {
    sweepImages();
    window.addEventListener('load', sweepImages);
    document.documentElement.setAttribute('data-bz', 'ready');
    document.dispatchEvent(new CustomEvent('bz:ready'));
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }
})();
