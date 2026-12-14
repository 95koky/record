// 방증 최종 발표 PPT 빌드 (스크립트: 최종발표스크립트.md, 가이드: references/pptx-guide.md)
// 실행: NODE_PATH={pptxgenjs가 설치된 node_modules} node docs/발표/build.js
const path = require("path");
const pptxgen = require("pptxgenjs");

const DIR = __dirname;
const IMG = (f) => path.join(DIR, "images", f);
const OUT = path.join(DIR, "방증_최종발표.pptx");

const C = {
  title: "2C2926", lead: "000000",
  navy: "1E2A5C", blue: "2E74C6", ink: "2B3242",
  slate: "4A5364", sub: "7C8598", body: "3B4557",
  tint: "EEF3FA", altRow: "F5F8FC", tableHead: "E2EEF9",
  dark: "404155", border: "D9E0EC", line: "EDF0F6",
  titleLine: "E2E8F0", footLine: "E9ECF3", pageNum: "6B6B7B",
  pillLine: "C3CEE0", white: "FFFFFF",
};
const FONT = "Pretendard";
const LAYOUT = "내용_단쪽";
const X0 = 0.557, CW = 14.9;
const MIN_FONT = 14;
const fsMin = (size) => {
  if (size < MIN_FONT) throw new Error(`fontSize ${size} < ${MIN_FONT}pt 금지! 슬라이드를 분리할 것`);
  return size;
};
const SCR = 844 / 390; // 화면 캡처 세로/가로 비율

let pptx;

function defineContentLayout(p) {
  p.defineSlideMaster({
    title: LAYOUT,
    background: { color: C.white },
    objects: [
      { line: { x: 0.556, y: 0.95, w: 14.888, h: 0, line: { color: C.titleLine, width: 1.5 } } },
      { text: { text: "무단전재 및 배포 금지",
          options: { x: 0.4875, y: 8.517, w: 1.675, h: 0.27, fontFace: FONT, fontSize: 12, color: "A6A6A6", margin: 0 } } },
      { placeholder: { options: { name: "title", type: "title", x: X0, y: 0.109, w: 15.025, h: 0.906,
          fontFace: FONT, fontSize: 32, bold: true, color: C.title, margin: 0, align: "left", valign: "middle" },
          text: "" } },
    ],
    slideNumber: { x: 11.913, y: 8.517, w: 3.6, h: 0.25, fontFace: FONT, fontSize: 16, color: C.pageNum, align: "right" },
  });
}

function pageHeader(slide, { title, lead }) {
  slide.addText(title, { placeholder: "title" });
  if (lead) {
    slide.addText(lead, { x: X0, y: 1.259, w: CW, h: 0.42, margin: 0, isTextBox: true,
      fontFace: "Pretendard SemiBold", fontSize: fsMin(18), color: C.lead });
  }
}

function sourceLine(slide, items) {
  if (!Array.isArray(items) || !items.length || items.some(([t, u]) => !t || !/^https?:\/\//.test(u || "")))
    throw new Error("출처 항목마다 http(s) 링크가 필요함: " + JSON.stringify(items));
  const plain = "출처: " + items.map(([t]) => t).join(", ");
  if (plain.length > 170) throw new Error(`출처 줄이 ${plain.length}자: ${plain}`);
  const runs = [{ text: "출처: ", options: {} }];
  items.forEach(([t, url], i) => {
    if (i) runs.push({ text: ", ", options: {} });
    runs.push({ text: t, options: { underline: { style: "sng" }, hyperlink: { url, tooltip: url } } });
  });
  slide.addShape(pptx.shapes.LINE, { x: X0, y: 8.08, w: CW, h: 0, line: { color: C.footLine, width: 1 } });
  slide.addText(runs, { x: X0, y: 8.14, w: CW, h: 0.42, margin: 0, valign: "top", isTextBox: true,
    fontFace: FONT, fontSize: plain.length > 140 ? 12 : 14, color: C.sub });
}

function headerBar(slide, { x, y, w, text, accent = false, h = 0.5 }) {
  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.06,
    fill: { color: accent ? C.blue : C.navy }, line: { type: "none" } });
  slide.addText(text, { x, y, w, h, align: "center", valign: "middle", color: C.white, bold: true,
    fontSize: fsMin(20), fontFace: FONT, margin: 0 });
}

function numBadge(slide, { x, y, n, color = C.blue, size = 0.42 }) {
  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w: size, h: size, rectRadius: 0.05,
    fill: { color }, line: { type: "none" } });
  slide.addText(String(n), { x, y, w: size, h: size, align: "center", valign: "middle", color: C.white,
    bold: true, fontSize: fsMin(18), fontFace: FONT, margin: 0 });
}

function darkBadge(slide, { x, y, w, text, h = 0.42 }) {
  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.05,
    fill: { color: C.dark }, line: { type: "none" } });
  slide.addText(text, { x, y, w, h, align: "center", valign: "middle", color: C.white, bold: true,
    fontSize: fsMin(16), fontFace: FONT, margin: 0 });
}

function box(slide, { x, y, w, h, fill = C.tint, line = C.border, radius = 0.1, dash }) {
  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: radius,
    fill: { color: fill }, line: { color: line, width: 1, dashType: dash } });
}

function pill(slide, { x, y, w, text, h = 0.38, size = 14, fill = C.tint, color = C.navy, line = C.pillLine }) {
  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: h / 2,
    fill: { color: fill }, line: { color: line, width: 1 } });
  slide.addText(text, { x, y, w, h, align: "center", valign: "middle", color, bold: true,
    fontSize: fsMin(size), fontFace: FONT, margin: 0 });
}

function text(slide, str, o) {
  slide.addText(str, { fontFace: FONT, margin: 0, valign: "top", isTextBox: true, color: C.body, ...o,
    fontSize: fsMin(o.fontSize || 16) });
}

// 넘버 배지 + 제목 + 설명 한 항목
function numItem(slide, { x, y, w, n, title, body, color = C.blue, titleSize = 18, bodySize = 16, h = 0.9 }) {
  numBadge(slide, { x, y: y + 0.02, n, color });
  const runs = [{ text: title, options: { bold: true, color: C.ink, fontSize: fsMin(titleSize), breakLine: !!body } }];
  if (body) runs.push({ text: body, options: { color: C.slate, fontSize: fsMin(bodySize) } });
  slide.addText(runs, { x: x + 0.6, y, w: w - 0.6, h, fontFace: FONT, margin: 0, valign: "top",
    isTextBox: true, paraSpaceAfter: 2 });
}

// 화면 캡처 여러 장(같은 비율) + 아래 필 라벨
function screens(slide, list, { x = X0, y = 1.9, h = 5.45, gap = 0.28 } = {}) {
  const w = h / SCR;
  list.forEach(([file, label], i) => {
    const sx = x + i * (w + gap);
    slide.addShape(pptx.shapes.RECTANGLE, { x: sx - 0.02, y: y - 0.02, w: w + 0.04, h: h + 0.04,
      fill: { color: C.white }, line: { color: C.border, width: 1 } });
    slide.addImage({ path: IMG(file), x: sx, y, w, h });
    pill(slide, { x: sx, y: y + h + 0.14, w, text: label });
  });
  return x + list.length * (w + gap) - gap; // 오른쪽 끝
}

// 오른쪽 기능 카드(넘버 항목 목록)
function featureCard(slide, { x, y = 1.9, w, h = 6.05, items, note, itemH }) {
  box(slide, { x, y, w, h, fill: C.altRow });
  const n = items.length;
  const usable = h - 0.5 - (note ? 0.6 : 0);
  const step = itemH || usable / n;
  items.forEach(([title, body], i) => {
    numItem(slide, { x: x + 0.3, y: y + 0.3 + i * step, w: w - 0.55, n: i + 1, title, body, h: step - 0.05 });
  });
  if (note) pill(slide, { x: x + 0.3, y: y + h - 0.62, w: w - 0.6, text: note, fill: C.white });
}

function quote(slide, { x, y, w, h, str, who, size = 18 }) {
  slide.addShape(pptx.shapes.RECTANGLE, { x, y, w: 0.07, h, fill: { color: C.blue }, line: { type: "none" } });
  const runs = [{ text: str, options: { bold: true, italic: true, color: C.navy, fontSize: fsMin(size), breakLine: !!who } }];
  if (who) runs.push({ text: who, options: { color: C.sub, fontSize: fsMin(14) } });
  slide.addText(runs, { x: x + 0.22, y, w: w - 0.22, h, fontFace: FONT, margin: 0, valign: "middle", isTextBox: true });
}

function table(slide, rows, o) {
  const head = rows[0].map((t) => ({ text: t, options: { fill: { color: C.tableHead }, color: C.navy, bold: true } }));
  const body = rows.slice(1).map((r, i) => r.map((t) => ({ text: t,
    options: { fill: { color: i % 2 ? C.altRow : C.white }, color: C.body } })));
  slide.addTable([head, ...body], { fontFace: FONT, fontSize: fsMin(o.fontSize || 16), valign: "middle",
    border: { type: "solid", color: C.line, pt: 1 }, margin: [0.04, 0.12, 0.04, 0.12], ...o, fontSize: fsMin(o.fontSize || 16) });
}

const notes = (slide, lines) => slide.addNotes(lines.join("\n"));

// ---------------- 슬라이드 ----------------

async function createSlide01(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "방증: 임차인이 혼자 시작하는 입주 기록", lead: "입주 날 찍은 그대로, 퇴거 날 꺼내 보는 기록" });
  const lw = 7.3;
  headerBar(s, { x: X0, y: 1.95, w: lw, text: "한 문장으로" });
  box(s, { x: X0, y: 2.6, w: lw, h: 1.45 });
  text(s, "흠을 봐도 남기지 않던 입주 날, 방증은 체크리스트로 빠짐없이 찍게 돕고 집주인에게 보낸 기록까지 남겨 줍니다.",
    { x: X0 + 0.3, y: 2.6, w: lw - 0.6, h: 1.45, valign: "middle", fontSize: 19, bold: true, color: C.navy });
  const items = [
    ["빠짐없이", "필수 공간을 빈 칸 체크리스트로 채움"],
    ["잃어버리지 않고", "사진첩이 아니라 계정에 보관"],
    ["알렸다는 것까지", "집주인이 로그인해 열람하고 확인한 기록"],
  ];
  items.forEach(([t, b], i) => numItem(s, { x: X0, y: 4.3 + i * 0.85, w: lw, n: i + 1, title: t, body: b, h: 0.8 }));
  pill(s, { x: X0, y: 7.05, w: 5.2, text: "임차인은 휴대폰 앱, 임대인은 웹 링크 + 카카오 로그인" });
  pill(s, { x: X0 + 5.4, y: 7.05, w: 1.9, text: "임차인 무료" });
  const iw = 7.0, ih = iw * 941 / 1672;
  s.addImage({ path: IMG("s01-move-in-day.png"), x: 8.45, y: 1.95 + (5.5 - ih) / 2, w: iw, h: ih });
  s.addShape(p.shapes.RECTANGLE, { x: 8.45, y: 1.95 + (5.5 - ih) / 2, w: iw, h: ih, fill: { type: "none" }, line: { color: C.border, width: 1 } });
  notes(s, [
    "(50초) 안녕하세요. 임차인이 혼자 시작하는 입주 기록 서비스, 방증입니다.",
    "입주 날 벽지 얼룩이나 고장 난 블라인드를 보고도 대부분 \"나중에 말하지\" 하고 넘어갑니다. 몇 년 뒤 퇴거할 때 그 수리비가 보증금에서 빠질 수 있습니다.",
    "방증은 빠짐없이 찍게 돕고, 계정에 잃어버리지 않게 두고, 집주인에게 알렸다는 것까지 남깁니다.",
    "오늘은 왜 만들었는지 짧게 말씀드리고, 실제로 만든 기능을 화면으로 보여 드리겠습니다.",
  ]);
}

async function createSlide02(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "문제: 흠을 보고도 남기지 않음", lead: "입주 날 본 흠도 남기지 않으면, 퇴거 날엔 내 기억뿐" });
  const rows = [
    ["고객", C.navy, "새로 입주하는 임차인", "퇴거 정산에 쓸 입주 당시 집 상태를 근거로 남겨 두려 함"],
    ["현상", C.blue, "흠을 만나도 불쾌함으로 끝남", "고객경험 인터뷰 3명 중 2명이 흠을 보고도 기록하거나 알리지 않음. 1명은 퇴거 때 몰랐던 블라인드 수리비를 냄"],
    ["원인", C.dark, "어디를 찍을지 모르고, 말 꺼내기도 부담", "무엇을 어디까지 챙길지 알려 주는 사람이 없음(검증 전 가설). 문제검증 인터뷰 1명은 \"다툼이 귀찮아 넘어간다\"고 답함"],
  ];
  const lw = 9.3, rh = 1.85;
  rows.forEach(([label, color, head, desc], i) => {
    const y = 1.95 + i * (rh + 0.15);
    s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: X0, y, w: 1.6, h: rh, rectRadius: 0.06, fill: { color }, line: { type: "none" } });
    s.addText(label, { x: X0, y, w: 1.6, h: rh, align: "center", valign: "middle", color: C.white, bold: true, fontSize: fsMin(22), fontFace: FONT, margin: 0 });
    box(s, { x: X0 + 1.75, y, w: lw - 1.75, h: rh, fill: i % 2 ? C.white : C.altRow, radius: 0.06 });
    s.addText([
      { text: head, options: { bold: true, color: C.ink, fontSize: fsMin(20), breakLine: true } },
      { text: desc, options: { color: C.slate, fontSize: fsMin(16) } },
    ], { x: X0 + 2.0, y, w: lw - 2.2, h: rh, valign: "middle", fontFace: FONT, margin: 0, paraSpaceAfter: 6, isTextBox: true });
  });
  const rx = 10.15, rw = 15.457 - rx;
  headerBar(s, { x: rx, y: 1.95, w: rw, text: "실제 인터뷰에서 들은 말", accent: true });
  quote(s, { x: rx, y: 2.75, w: rw, h: 1.9, str: "\"전혀 고장이 났다고 인식을 못하고 있었는데\"", who: "고객경험 인터뷰, 퇴거 때 블라인드 수리비를 낸 임차인" });
  quote(s, { x: rx, y: 4.9, w: rw, h: 1.9, str: "\"크게 다툼이 날 것 같으면 귀찮아서 그냥 넘어가기도 함\"", who: "문제검증 인터뷰" });
  pill(s, { x: rx, y: 7.25, w: rw, text: "실제 인터뷰 4건. 사람 수가 적어 일반화하지 않음", fill: C.white });
  notes(s, [
    "(1분 20초) 저희 고객은 새로 입주하는 임차인입니다.",
    "실제 인터뷰 세 분 중 두 분은 들어간 집에서 흠을 봤지만 기록하거나 알리지 않았습니다. 한 분은 퇴거할 때 고장 난 줄도 몰랐던 블라인드 수리비를 냈습니다.",
    "처음에는 어디를 찍어야 하는지 아무도 알려 주지 않기 때문이라고 봤습니다. 추가 인터뷰에서는 다툼이 생길 것 같아 그냥 넘긴다는 이유도 들었습니다.",
    "그래서 목표를 \"입주 날, 흠 앞에서 망설이지 않게\"로 잡았습니다.",
  ]);
}

async function createSlide03(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "솔루션: 망설이지 않게, 빠짐없이, 알린 것까지", lead: "찍을 곳을 알려 주고, 빈 칸으로 빠진 곳을 보이고, 집주인에게 보낸 기록까지 보관" });
  const lw = 8.6;
  headerBar(s, { x: X0, y: 1.95, w: lw, text: "핵심 솔루션 3가지" });
  const items = [
    ["말 나오는 곳 먼저 보기", "퇴거 때 자주 문제 되는 곳(벽지, 실리콘, 배수구 등)을 촬영 전에 보여 줌"],
    ["빈 칸 체크리스트", "필수 4곳(현관, 방, 부엌, 욕실)이 빈 칸으로 보이고, 다 채워야 확정됨"],
    ["흠 이름표 버튼", "얼룩, 긁힘, 곰팡이, 작동 안 됨, 냄새, 기타. 글을 쓰지 않아도 버튼만 누르면 됨"],
  ];
  items.forEach(([t, b], i) => numItem(s, { x: X0 + 0.1, y: 2.75 + i * 1.2, w: lw - 0.1, n: i + 1, title: t, body: b, h: 1.1, titleSize: 20 }));
  quote(s, { x: X0, y: 6.55, w: lw, h: 1.0, str: "약속은 '보낸 기록'까지. 공제를 막아 준다고 말하지 않음", size: 20 });
  const rx = 9.45, rw = 15.457 - rx;
  headerBar(s, { x: rx, y: 1.95, w: rw, text: "왜 지금인가", accent: true });
  const cards = [
    ["274건 → 618건", "주택 분쟁조정 접수 (2025년과 2026년, 각 1 ~ 4월)"],
    ["43.0% → 62.6%", "주택 월세 거래 비중 (2021년 → 2025년 1 ~ 9월)"],
  ];
  cards.forEach(([big, desc], i) => {
    const y = 2.65 + i * 2.05;
    box(s, { x: rx, y, w: rw, h: 1.85, fill: C.white });
    text(s, big, { x: rx + 0.3, y: y + 0.2, w: rw - 0.6, h: 0.8, fontSize: 36, bold: true, color: C.navy });
    text(s, desc, { x: rx + 0.3, y: y + 1.05, w: rw - 0.6, h: 0.6, fontSize: 16, color: C.slate });
  });
  text(s, "다툼은 늘고 이사는 잦아짐. 입주 날 기록이 더 중요해짐(팀 판단)", { x: rx, y: 6.85, w: rw, h: 0.7, fontSize: 16, color: C.ink, bold: true });
  sourceLine(s, [
    ["머니투데이 2026", "https://www.mt.co.kr/estate/2026/06/27/2026062414343360002"],
    ["KB주택시장리뷰", "https://kbthink.com/realestate/insights/research/251114-5.html"],
  ]);
  notes(s, [
    "(1분 10초) 방증이 하는 일은 세 가지입니다.",
    "첫째, 퇴거 때 자주 문제 되는 곳을 먼저 보여 드립니다. 둘째, 찍을 곳을 빈 칸으로 보여 드려 빠진 곳이 바로 보입니다. 셋째, 사진마다 어떤 흠인지 버튼 한 번으로 남깁니다.",
    "왜 지금일까요. 주택 분쟁조정 접수가 1년 사이 두 배 넘게 늘었고, 월세 비중도 계속 오르고 있습니다.",
    "다만 저희가 약속하는 것은 \"보낸 기록\"까지입니다. 공제를 막아 준다고 말하지 않습니다.",
  ]);
}

async function createSlide04(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "시장, 경쟁, 수익", lead: "해마다 약 210만 가구가 새 집에 들어가고, 임차인은 무료로 씀" });
  const cards = [
    ["839만 가구", "임차가구 전체 [추정]"],
    ["209만 ~ 244만 가구", "해마다 새로 입주하는 가구 (서비스 가능 시장) [추정]"],
    ["연 33억 ~ 39억 원", "1가구당 업체 수수료 1,600원 기준 [추정, 가정]"],
  ];
  const cw = (CW - 0.5) / 3;
  cards.forEach(([big, desc], i) => {
    const x = X0 + i * (cw + 0.25);
    box(s, { x, y: 1.9, w: cw, h: 1.6, fill: i === 1 ? C.tint : C.white });
    text(s, big, { x: x + 0.25, y: 2.0, w: cw - 0.5, h: 0.7, fontSize: 30, bold: true, color: C.navy });
    text(s, desc, { x: x + 0.25, y: 2.75, w: cw - 0.5, h: 0.6, fontSize: 16, color: C.slate });
  });
  // 경쟁 위치도
  const lw = 7.7, gy = 3.75;
  darkBadge(s, { x: X0, y: gy, w: lw, text: "경쟁: 누가 시작하고, 상대 확인이 남나" });
  const gx = X0 + 1.25, gw = lw - 1.25, cellW = gw / 2, cellH = 1.45, top = gy + 0.55;
  const cells = [
    [0, 0, "RentCheck(미국)", false], [1, 0, "방증", true],
    [0, 1, "체킹, 렌트플로우", false], [1, 1, "갤러리 + 카톡, 체크하우스", false],
  ];
  cells.forEach(([cx, cy, t, me]) => {
    const x = gx + cx * cellW, y = top + cy * cellH;
    s.addShape(p.shapes.RECTANGLE, { x, y, w: cellW, h: cellH, fill: { color: me ? C.blue : (cy ? C.white : C.altRow) }, line: { color: C.border, width: 1 } });
    s.addText(t, { x, y, w: cellW, h: cellH, align: "center", valign: "middle", fontFace: FONT, margin: 0.1,
      fontSize: fsMin(me ? 22 : 16), bold: true, color: me ? C.white : C.ink });
  });
  text(s, "확인 있음", { x: X0, y: top, w: 1.15, h: cellH, valign: "middle", fontSize: 14, bold: true, color: C.slate, align: "center" });
  text(s, "확인 없음", { x: X0, y: top + cellH, w: 1.15, h: cellH, valign: "middle", fontSize: 14, bold: true, color: C.slate, align: "center" });
  text(s, "임대인, 업체가 시작", { x: gx, y: top + 2 * cellH + 0.05, w: cellW, h: 0.35, fontSize: 14, bold: true, color: C.slate, align: "center" });
  text(s, "임차인이 시작", { x: gx + cellW, y: top + 2 * cellH + 0.05, w: cellW, h: 0.35, fontSize: 14, bold: true, color: C.slate, align: "center" });
  text(s, "조사 범위 안, 앱 소개 페이지 기준", { x: gx, y: top + 2 * cellH + 0.4, w: gw, h: 0.3, fontSize: 14, color: C.sub, align: "center" });
  // 수익
  const rx = 8.55, rw = 15.457 - rx;
  darkBadge(s, { x: rx, y: gy, w: rw, text: "수익: 임차인은 무료" });
  box(s, { x: rx, y: gy + 0.55, w: rw, h: 3.45 });
  const rev = [
    ["입주 서비스 연결", "이사, 청소, 인터넷 업체 수수료"],
    ["제휴와 광고", "가구와 가전 제휴, 화면 광고(기록 화면과 떨어뜨림)"],
    ["임차인 편 원칙", "돈 내는 업체는 기록을 보거나 고칠 수 없음"],
  ];
  rev.forEach(([t, b], i) => numItem(s, { x: rx + 0.25, y: gy + 0.75 + i * 0.95, w: rw - 0.45, n: i + 1, title: t, body: b, h: 0.9, color: C.navy }));
  text(s, "이번 MVP에서는 수익 기능을 만들지 않고 기록 한 바퀴에 집중", { x: rx + 0.25, y: gy + 3.6, w: rw - 0.4, h: 0.35, fontSize: 14, color: C.sub });
  sourceLine(s, [
    ["헤럴드경제 인구주택총조사", "https://www.heraldk.com/article/2026072722090410402"],
    ["뉴스서울 주거실태조사", "https://newsseoul.co.kr/news/view/1065611418825672"],
    ["RentCheck", "https://apps.apple.com/us/app/rentcheck/id1134017691"],
    ["체크하우스", "https://apps.apple.com/kr/app/id6746972974"],
  ]);
  notes(s, [
    "(1분 30초) 임차가구는 약 839만이고, 평균 3.7년에 한 번 이사한다고 보면 해마다 약 210만 가구가 새 집에 들어갑니다.",
    "지금 가장 큰 경쟁자는 앱이 아니라 \"갤러리로 찍어 카톡으로 보내기\"입니다. 해외 RentCheck는 임대 운영사가 시작하고, 국내 체크하우스는 집주인 확인 기록이 없습니다. 임차인이 시작하고 집주인 열람 기록까지 남는 자리는 조사 범위 안에서 비어 있었습니다.",
    "임차인은 무료입니다. 수익은 이사, 청소, 인터넷 같은 입주 서비스를 연결하는 업체 수수료로 계획합니다. 이번 MVP에서는 수익 기능을 만들지 않고 기록 한 바퀴에 집중했습니다.",
  ]);
}

async function createSlide05(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "무엇을 만들었나: 입주부터 퇴거까지 한 바퀴", lead: "8회차 마감선이던 \"입주 촬영부터 퇴거 비교까지 한 바퀴\"를 배포 주소와 실제 휴대폰에서 돌림" });
  const steps = [
    ["입주 정보", "주소, 입주일, 퇴거 예정일"],
    ["촬영과 흠 기록", "필수 4곳 빈 칸 채우기"],
    ["확정", "잠금, 7일 안 덧붙이기만"],
    ["집주인에게 보내기", "링크, 열람과 응답"],
    ["퇴거 비교", "입주와 퇴거 나란히"],
  ];
  const sw = 2.6, gap = (CW - 5 * sw) / 4;
  steps.forEach(([t, b], i) => {
    const x = X0 + i * (sw + gap);
    box(s, { x, y: 1.95, w: sw, h: 1.95, fill: i === 4 ? C.tint : C.white });
    numBadge(s, { x: x + (sw - 0.5) / 2, y: 2.1, n: i + 1, size: 0.5, color: i === 4 ? C.navy : C.blue });
    text(s, t, { x: x + 0.1, y: 2.72, w: sw - 0.2, h: 0.45, fontSize: 19, bold: true, color: C.ink, align: "center" });
    text(s, b, { x: x + 0.1, y: 3.2, w: sw - 0.2, h: 0.6, fontSize: 15, color: C.slate, align: "center" });
    if (i < 4) text(s, "→", { x: x + sw, y: 2.6, w: gap, h: 0.6, fontSize: 24, bold: true, color: C.blue, align: "center" });
  });
  const parts = [
    ["임차인 앱", ["안드로이드 앱(설치 파일 직접 전달)", "앱 안 카메라로만 촬영", "입주, 보관, 퇴거 비교 화면 20여 개"], false],
    ["임대인 웹", ["링크로 열고 카카오 로그인", "앱 설치 없이 열람", "공간마다 확인 또는 다른 의견"], true],
    ["서버와 운영", ["기록 서비스 + 전달확인 서비스", "배포 주소 https 1곳", "코드를 올리면 자동 시험과 배포"], false],
  ];
  const pw = (CW - 0.5) / 3;
  parts.forEach(([h, lines, acc], i) => {
    const x = X0 + i * (pw + 0.25);
    headerBar(s, { x, y: 4.2, w: pw, text: h, accent: acc });
    box(s, { x, y: 4.8, w: pw, h: 2.2, fill: C.altRow });
    s.addText(lines.map((l, k) => ({ text: l, options: { bullet: { indent: 18 }, breakLine: k < lines.length - 1 } })),
      { x: x + 0.2, y: 4.9, w: pw - 0.4, h: 2.0, fontFace: FONT, fontSize: fsMin(17), color: C.body, valign: "middle", paraSpaceAfter: 8, margin: 0 });
  });
  pill(s, { x: X0, y: 7.3, w: CW, text: "2026-12-14 배포 주소에서 한 바퀴 성공 (팀 실기기 시험: 안드로이드 앱 임차인 + 아이폰 사파리 임대인, 사용자 보고)" });
  notes(s, [
    "(1분) 이제 실제로 만든 것을 보여 드리겠습니다.",
    "입주 정보, 촬영과 흠 기록, 확정, 집주인에게 보내기, 퇴거 비교까지 다섯 단계를 모두 만들었습니다.",
    "임차인은 안드로이드 앱, 임대인은 앱 설치 없이 링크와 카카오 로그인으로 씁니다.",
    "12월 14일에 실제 배포 주소에서 팀원 안드로이드 폰과 아이폰으로 이 한 바퀴를 끝까지 돌렸습니다.",
  ]);
}

function featureSlide(p, { title, lead, shots, items, note, notesLines, cardItemH }) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title, lead });
  const right = screens(s, shots);
  const cx = right + 0.4;
  featureCard(s, { x: cx, w: 15.457 - cx, items, note, itemH: cardItemH });
  notes(s, notesLines);
  return s;
}

async function createSlide06(p) {
  featureSlide(p, {
    title: "기능 1. 빠짐없이 찍기", lead: "어디를 볼지 먼저 알려 주고, 남은 곳은 빈 칸으로 보여 줌",
    shots: [["app-guide.png", "먼저 볼 곳 안내"], ["app-progress.png", "진행판(필수 4곳)"], ["app-camera.png", "앱 안 카메라"]],
    items: [
      ["먼저 볼 곳 6가지", "벽지, 실리콘, 배수구처럼 퇴거 때 말 나오는 곳을 촬영 전에 보여 줌"],
      ["필수 4곳 빈 칸", "현관, 방, 부엌, 욕실. 다 채워야 확정 버튼이 열림(부엌은 \"없음\" 선택 가능)"],
      ["앱 안 카메라", "사진첩에서 고를 수 없음. 공간마다 전체와 가까이, 최대 5장"],
      ["선택 공간", "창문, 다른 방, 발코니, 옷장, 가전은 찍지 않아도 되고 최종 확인에서 체크로 남김"],
    ],
    note: "내 컴퓨터에서 돌린 개발 화면. 방 사진은 예시 이미지",
    notesLines: [
      "(1분 15초) 앱을 열면 먼저 퇴거 때 자주 문제 되는 곳 여섯 가지를 보여 드립니다.",
      "진행판에는 필수 네 곳이 빈 칸으로 보이고, 찍을수록 칸이 채워집니다. 네 곳을 다 채워야 확정할 수 있습니다.",
      "촬영은 앱 안 카메라로만 합니다. 사진첩에서 고를 수 없어 입주 날 찍은 사진만 남습니다. 처음에는 휴대폰 기본 카메라를 썼는데, 실기기 시험에서 앱 밖으로 나가는 문제가 있어 앱 안 카메라로 바꿨습니다.",
    ],
  });
}

async function createSlide07(p) {
  featureSlide(p, {
    title: "기능 2. 흠을 남기고 확정하기", lead: "버튼 한 번으로 흠을 남기고, 확정하면 기록이 잠김",
    shots: [["app-detail.png", "흠 이름표"], ["app-review.png", "최종 확인"], ["app-archive.png", "확정과 덧붙이기"]],
    items: [
      ["흠 이름표 6개", "얼룩, 긁힘, 곰팡이, 작동 안 됨, 냄새, 기타. 글은 100자까지 더 적을 수 있음"],
      ["최종 확인", "채운 곳, 빠진 곳, 찍지 않은 선택 공간을 한 번 더 보여 줌"],
      ["확정하면 잠김", "사진과 글을 고치거나 지울 수 없음"],
      ["7일 안 덧붙이기", "입주 당일을 1일째로 7일 안에, 처음에 못 본 흠만 추가 기록으로 붙임(\"입주 n일째\" 표시)"],
    ],
    notesLines: [
      "(1분 10초) 흠이 있으면 사진마다 이름표 버튼을 누릅니다. 글을 길게 쓰지 않아도 됩니다.",
      "확정 전에 최종 확인 화면에서 빠진 곳을 한 번 더 봅니다.",
      "확정하면 기록이 잠겨 고치거나 지울 수 없습니다. 입주 당일부터 7일 안에는 처음에 못 본 흠만 덧붙일 수 있고, 덧붙인 기록은 따로 표시됩니다.",
    ],
  });
}

async function createSlide08(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "기능 3. 집주인에게 보내고 상태 보기", lead: "링크를 보내면, 집주인이 봤는지 앱에서 바로 확인" });
  const right = screens(s, [["app-share.png", "메시지와 링크"], ["app-status.png", "집주인 상태"]]);
  const rx = right + 0.4, rw = 15.457 - rx;
  darkBadge(s, { x: rx, y: 1.9, w: rw, text: "집주인 상태 6단계 (앱에 보이는 문구)" });
  table(s, [
    ["단계", "앱에 보이는 상태"],
    ["1", "아직 안 보냄"],
    ["2", "보냄, 아직 열람 안 함"],
    ["3", "열람함, 응답 기다리는 중 (열람 n일째)"],
    ["4", "열람함, 응답 없음"],
    ["5", "링크를 연 계정이 받아 보았어요"],
    ["6", "다른 의견이 있어요"],
  ], { x: rx, y: 2.45, w: rw, colW: [1.1, rw - 1.1], rowH: 0.56, fontSize: 17 });
  box(s, { x: rx, y: 6.6, w: rw, h: 1.15 });
  text(s, "새 링크 만들기, 열람 계정 풀기도 앱에서 함. 링크는 처음 연 카카오 계정 하나에 묶여 다른 사람이 대신 응답하지 못함",
    { x: rx + 0.25, y: 6.6, w: rw - 0.5, h: 1.15, valign: "middle", fontSize: 16, color: C.ink });
  notes(s, [
    "(1분) 확정하면 흠 목록이 담긴 메시지 초안과 링크가 만들어지고, 카카오톡 같은 메신저로 보냅니다.",
    "그 뒤 앱의 집주인 상태 카드에서 보냈는지, 열어 봤는지, 응답했는지를 6단계로 봅니다.",
    "링크는 처음 연 카카오 계정 하나에 묶여, 다른 사람이 대신 응답하지 못합니다.",
  ]);
}

async function createSlide09(p) {
  featureSlide(p, {
    title: "기능 4. 임대인 웹: 로그인해야 열람과 응답", lead: "앱 설치 없이 링크로 열고, 카카오 로그인 뒤 공간마다 응답",
    shots: [["ll-link.png", "링크 첫 화면"], ["ll-view.png", "기록 열람"], ["ll-respond.png", "확인 남기기"]],
    items: [
      ["로그인 전", "누가, 어떤 집, 왜 로그인하는지만 보여 줌. 사진은 로그인 뒤에만 보임"],
      ["열람", "공간별 사진과 흠. 덧붙인 기록은 따로 표시"],
      ["응답", "\"받아 보았어요(내용 동의 아님)\" 또는 \"다른 의견\"(300자, 사진 3장). 지우기는 안 됨"],
    ],
    note: "로그인 없이 연 것은 열람으로 세지 않음", cardItemH: 1.5,
    notesLines: [
      "(1분 10초) 집주인은 앱을 깔지 않고 링크로 엽니다. 로그인 전에는 누가 어떤 집 기록을 보냈는지만 보입니다.",
      "카카오 로그인을 하면 공간별 사진과 흠을 보고, 공간마다 \"받아 보았어요\" 또는 \"다른 의견\"을 남깁니다.",
      "\"받아 보았어요\"는 받았다는 뜻이지 내용에 동의한다는 뜻이 아니라고 화면에 적어 부담을 줄였습니다.",
    ],
  });
}

async function createSlide10(p) {
  featureSlide(p, {
    title: "기능 5. 보관하고 퇴거 때 나란히 비교", lead: "계정에 잃어버리지 않게 두고, 퇴거 날 같은 공간끼리 나란히 봄",
    shots: [["app-moveout.png", "퇴거 촬영"], ["app-compare.png", "입주와 퇴거 비교"]],
    items: [
      ["계정에 보관", "확정한 기록과 사진을 계정에 둠. 휴대폰을 바꿔도 카카오 로그인으로 다시 봄"],
      ["퇴거 촬영", "입주 때 흠을 남긴 곳부터, 같은 공간 순서로 찍고 확정"],
      ["나란히 비교", "공간마다 입주 사진과 퇴거 사진, 입주 때 메모와 집주인 응답을 함께 보여 줌"],
    ],
    note: "보관 기간: 퇴거 예정일부터 2년 (안내 문구 반영, 자동 삭제는 아직 없음)", cardItemH: 1.5,
    notesLines: [
      "(1분) 기록은 휴대폰 사진첩이 아니라 계정에 남아, 휴대폰을 바꿔도 다시 볼 수 있습니다.",
      "퇴거 날에는 같은 공간을 다시 찍고, 입주 사진과 나란히 놓고 봅니다. 입주 때 집주인이 \"받아 보았어요\"를 눌렀는지도 같이 보입니다.",
      "이 화면이 저희가 말하는 \"퇴거 정산 때 꺼내 보는 기록\"입니다.",
    ],
  });
}

async function createSlide11(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "기록을 믿게 하는 장치와 서비스 구조", lead: "핵심은 체크리스트와 알린 기록. 촬영 시각과 지문값은 보조 장치" });
  const lw = 7.6;
  headerBar(s, { x: X0, y: 1.95, w: lw, text: "믿게 하는 장치" });
  const items = [
    ["앱 안 카메라로만 촬영", "사진첩에서 올리기를 막음"],
    ["촬영 시각과 지문값", "사진 파일로 계산한 고유 번호를 휴대폰과 서버에서 따로 계산해 맞춰 봄"],
    ["확정 잠금", "확정한 사진의 지문값 목록을 같이 저장. 이후 고치기, 지우기 불가"],
    ["로그인한 집주인 열람만 셈", "열람 시각과 응답 시각이 남음"],
    ["사진 주소는 잠깐만 열림", "10분이 지나면 다시 받아야 함"],
  ];
  items.forEach(([t, b], i) => numItem(s, { x: X0 + 0.1, y: 2.65 + i * 1.03, w: lw - 0.1, n: i + 1, title: t, body: b, h: 1.0 }));
  const rx = 8.55, rw = 15.457 - rx;
  headerBar(s, { x: rx, y: 1.95, w: rw, text: "서비스 구조", accent: true });
  const half = (rw - 0.3) / 2;
  const node = (x, y, w, h, t, sub, fill = C.white) => {
    box(s, { x, y, w, h, fill });
    s.addText([{ text: t, options: { bold: true, color: C.ink, fontSize: fsMin(17), breakLine: !!sub } },
      ...(sub ? [{ text: sub, options: { color: C.slate, fontSize: fsMin(14) } }] : [])],
      { x, y, w, h, align: "center", valign: "middle", fontFace: FONT, margin: 0.05, isTextBox: true });
  };
  node(rx, 2.65, half, 0.95, "임차인 앱", "안드로이드");
  node(rx + half + 0.3, 2.65, half, 0.95, "임대인 웹", "브라우저");
  text(s, "↓", { x: rx, y: 3.62, w: rw, h: 0.4, fontSize: 22, bold: true, color: C.blue, align: "center" });
  node(rx, 4.05, rw, 1.0, "서버", "기록 서비스 + 전달확인 서비스", C.tint);
  text(s, "↓", { x: rx, y: 5.07, w: rw, h: 0.4, fontSize: 22, bold: true, color: C.blue, align: "center" });
  const third = (rw - 0.4) / 3;
  node(rx, 5.5, third, 0.85, "데이터베이스", "");
  node(rx + third + 0.2, 5.5, third, 0.85, "사진 저장소", "");
  node(rx + 2 * (third + 0.2), 5.5, third, 0.85, "카카오 로그인", "");
  box(s, { x: rx, y: 6.6, w: rw, h: 1.2, fill: C.altRow });
  text(s, "클라우드 서버 1대, https 주소 1곳. 코드를 올리면 시험 → 배포 → 상태 점검까지 자동(약 2분)",
    { x: rx + 0.25, y: 6.6, w: rw - 0.5, h: 1.2, valign: "middle", fontSize: 16, color: C.ink, bold: true });
  notes(s, [
    "(1분 10초) 방증의 핵심은 빠짐없이 찍는 체크리스트와 알린 기록이고, 기록을 믿게 하는 장치는 보조입니다.",
    "사진은 앱 안 카메라로만 찍고, 사진마다 지문값을 휴대폰과 서버에서 따로 계산해 맞춰 봅니다. 지문값은 사진 파일로 계산한 고유 번호로, 사진이 조금이라도 바뀌면 값이 달라집니다. 확정하면 그 목록이 함께 잠깁니다. 그래도 법적 증거력을 보장한다고 말하지 않습니다.",
    "구조는 단순합니다. 앱과 웹이 서버 하나를 쓰고, 서버 안에 기록과 전달확인 두 서비스가 있습니다. 코드를 올리면 자동으로 시험하고 배포해 약 2분 만에 반영됩니다.",
  ]);
}

async function createSlide12(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "검증 결과: 무엇을 확인했고 무엇이 남았나", lead: "자동 시험은 모두 통과, 실기기 한 바퀴 성공. 알림과 공유는 아직 확인 못 함" });
  const lw = 9.4;
  darkBadge(s, { x: X0, y: 1.9, w: lw, text: "확인한 것 (모두 2026-12-14 기준)" });
  table(s, [
    ["항목", "결과"],
    ["서버 자동 시험", "217건 통과 (기록 96, 전달확인 83, 서버 38)"],
    ["화면 자동 시험", "186건 통과"],
    ["서버 창구 재시험", "345건 통과, 실패 0 (미검증 14건)"],
    ["사진 한 바퀴 (내 컴퓨터)", "올리기 → 확정 → 열람 → 퇴거 비교, 27건 통과"],
    ["배포 주소 실기기 한 바퀴", "카카오 로그인부터 퇴거 비교까지 성공 (사용자 보고)"],
    ["자동 배포", "2번째 실행 성공, 약 2분"],
  ], { x: X0, y: 2.45, w: lw, colW: [3.3, lw - 3.3], rowH: 0.74, fontSize: 17 });
  const rx = 10.25, rw = 15.457 - rx;
  const cardList = (y, h, head, lines, acc) => {
    headerBar(s, { x: rx, y, w: rw, text: head, accent: acc });
    box(s, { x: rx, y: y + 0.55, w: rw, h: h - 0.55, fill: C.altRow });
    s.addText(lines.map((l, k) => ({ text: l, options: { bullet: { indent: 18 }, breakLine: k < lines.length - 1 } })),
      { x: rx + 0.2, y: y + 0.6, w: rw - 0.4, h: h - 0.65, fontFace: FONT, fontSize: fsMin(17), color: C.body, valign: "middle", paraSpaceAfter: 6, margin: 0 });
  };
  cardList(1.9, 2.85, "아직 확인 못 한 것", ["퇴거 알림 날짜", "휴대폰 공유 버튼", "팀 메신저 실패 알림", "동시에 올리기 경쟁 시험"], true);
  cardList(4.95, 2.85, "이번에 만들지 않은 것", ["겹쳐 보며 찍기", "PDF 내보내기", "탈퇴 자동 삭제", "요청 수 제한"], false);
  notes(s, [
    "(1분 20초) 서버 자동 시험 217건과 화면 자동 시험 186건이 모두 통과했고, 서버 창구 재시험도 실패 0건입니다.",
    "12월 14일 배포 주소에서 실제 휴대폰으로 카카오 로그인부터 퇴거 비교까지 한 바퀴를 돌렸습니다. 이 결과는 팀원 보고이고, 화면 캡처는 따로 남기지 않았습니다.",
    "아직 퇴거 알림 날짜, 휴대폰 공유 버튼, 팀 메신저 알림은 실기기로 확인하지 못했습니다.",
    "겹쳐 보며 찍기, PDF 내보내기, 탈퇴 자동 삭제는 범위를 줄이며 이번에 만들지 않았습니다.",
  ]);
}

async function createSlide13(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "다음 단계", lead: "이제 \"임차인이 입주 날 실제로 찍고 확정하는가\"를 잼" });
  const lw = 8.6;
  headerBar(s, { x: X0, y: 1.95, w: lw, text: "재는 숫자" });
  table(s, [
    ["지표", "정의", "지금"],
    ["핵심 지표", "필수 공간(현관, 방, 부엌, 욕실)을 모두 채우고 확정한 입주 기록 수", "[팀 확인 필요]"],
    ["단계별 지표", "로그인한 임대인이 열람한 입주 기록 수", "[팀 확인 필요]"],
    ["시험 참가", "새로 입주한 임차인 5명, 집주인 1명 이상", "[팀 확인 필요]"],
  ], { x: X0, y: 2.6, w: lw, colW: [1.9, 4.6, 2.1], rowH: [0.55, 1.05, 0.9, 0.9], fontSize: 16 });
  text(s, "팀원과 지인이 맡은 집주인 역할은 실제 집주인과 나눠 셈", { x: X0, y: 6.15, w: lw, h: 0.4, fontSize: 15, color: C.sub });
  const rx = 9.45, rw = 15.457 - rx;
  headerBar(s, { x: rx, y: 1.95, w: rw, text: "다음에 할 일", accent: true });
  const items = [
    ["실사용 시험", "실제 입주 임차인에게 설치 파일을 보내 기록 완료율과 촬영 시간을 잼"],
    ["남은 확인", "알림, 공유 실기기 확인과 동시 올리기 시험"],
    ["운영 준비", "문의 창구, 탈퇴 처리 절차, 시험 데이터 정리"],
  ];
  items.forEach(([t, b], i) => numItem(s, { x: rx + 0.1, y: 2.7 + i * 1.15, w: rw - 0.1, n: i + 1, title: t, body: b, h: 1.1 }));
  quote(s, { x: X0, y: 6.75, w: CW, h: 0.95, str: "입주 날 찍은 그대로, 퇴거 날 꺼내 보세요", size: 24 });
  notes(s, [
    "(45초) 다음은 실제로 입주하는 임차인이 끝까지 찍고 확정하는지를 재는 일입니다.",
    "핵심 지표는 필수 공간을 모두 채우고 확정한 입주 기록 수, 단계별 지표는 로그인한 집주인이 열람한 기록 수입니다.",
    "[팀 확인 필요: 8회차 시험 결과가 있으면 여기서 숫자로 말함]",
    "입주 날 찍은 그대로, 퇴거 날 꺼내 보세요. 방증이었습니다. 감사합니다.",
  ]);
}

async function main() {
  pptx = new pptxgen();
  pptx.defineLayout({ name: "CUSTOM", width: 16, height: 9 });
  pptx.layout = "CUSTOM";
  pptx.title = "방증 최종 발표";
  defineContentLayout(pptx);
  for (const fn of [createSlide01, createSlide02, createSlide03, createSlide04, createSlide05, createSlide06,
    createSlide07, createSlide08, createSlide09, createSlide10, createSlide11, createSlide12, createSlide13]) {
    await fn(pptx);
  }
  await pptx.writeFile({ fileName: OUT });
  console.log("✅ PPT 생성 완료:", OUT);
}

main().catch((e) => { console.error("❌ PPT 생성 실패:", e); process.exit(1); });
