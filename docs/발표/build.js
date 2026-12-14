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

// ---------------- 슬라이드 (4장: 발표 약 4분 + 시연 7분, 아티팩트 "방증 최종 발표"와 같은 구성) ----------------

// 휴대폰 틀 + 화면 캡처
function phone(slide, { file, x, y, h }) {
  const w = h / SCR, b = 0.07;
  slide.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: x - b, y: y - b * 2, w: w + b * 2, h: h + b * 3.4,
    rectRadius: 0.22, fill: { color: "1B1F2A" }, line: { color: "4A5060", width: 1 } });
  slide.addImage({ path: IMG(file), x, y, w, h });
  return w;
}

async function createSlide01(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "방증: 임차인이 혼자 시작하는 입주 기록", lead: "입주 날 찍은 그대로, 퇴거 날 꺼내 보는 기록" });
  const items = [
    ["빠짐없이", "체크리스트로 찍을 곳을 알려 줌"],
    ["잃어버리지 않고", "사진첩이 아니라 계정에 보관"],
    ["알렸다는 것까지", "집주인 열람과 확인이 기록으로 남음"],
  ];
  items.forEach(([t, b], i) => numItem(s, { x: X0, y: 2.6 + i * 1.35, w: 7.3, n: i + 1, title: t, body: b, h: 1.2, titleSize: 26, bodySize: 20, color: C.navy }));
  const h = 5.3, w = h / SCR, gap = 0.7, x1 = 9.0;
  [["app-progress.png", "임차인 앱"], ["ll-respond.png", "임대인 웹"]].forEach(([f, label], i) => {
    const x = x1 + i * (w + gap);
    phone(s, { file: f, x, y: 1.95, h });
    text(s, label, { x: x - 0.2, y: 7.55, w: w + 0.4, h: 0.45, fontSize: 20, bold: true, color: C.ink, align: "center" });
  });
  notes(s, [
    "[1분] 안녕하세요, 방증입니다.",
    "입주 날 집 상태를 빠짐없이 찍어 두고, 집주인에게 알린 기록까지 남기는 서비스입니다.",
    "왼쪽이 임차인이 쓰는 앱, 오른쪽이 집주인이 링크로 여는 웹 화면입니다. 임차인은 무료로 씁니다.",
  ]);
}

async function createSlide02(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "왜 이렇게 만들었나", lead: "방향성: 입주 날 본 흠 앞에서 망설이지 않게" });
  const cw = (CW - 0.6) / 2;
  const cols = [
    ["문제 : 인터뷰에서 들은 것", false, C.navy, [
      ["빠뜨린 곳이 있을까 걱정", "기획 전 인터뷰 2명 모두"],
      ["다툼 날까 귀찮아 그냥 넘어감", "문제검증 인터뷰"],
      ["확정 뒤 못 고치는 것에 믿음이 감", "기획 전 인터뷰 2명 모두"],
    ]],
    ["해결 : 그래서 만든 것", true, C.blue, [
      ["필수 4곳 빈 칸 체크리스트", "꼭 찍을 곳을 먼저 보여 줌"],
      ["링크로 보내고 열람 기록 남김", "직접 말하지 않아도 알린 기록이 남음"],
      ["앱 카메라로만 찍고 확정하면 잠금", "확정한 기록은 바뀌지 않음"],
    ]],
  ];
  cols.forEach(([head, acc, color, items], c) => {
    const x = X0 + c * (cw + 0.6);
    headerBar(s, { x, y: 1.95, w: cw, text: head, accent: acc, h: 0.6 });
    items.forEach(([t, b], i) => numItem(s, { x: x + 0.1, y: 2.95 + i * 1.3, w: cw - 0.1, n: i + 1, title: t, body: b, h: 1.15, titleSize: 22, bodySize: 17, color }));
  });
  box(s, { x: X0, y: 6.95, w: CW, h: 0.95, fill: C.altRow, line: C.altRow });
  s.addText([
    { text: "고려한 점   ", options: { bold: true, color: C.blue } },
    { text: "집주인은 고객이 아니라 상대방이라 앱 설치 없이 링크로 열게 함", options: { color: C.ink } },
  ], { x: X0 + 0.35, y: 6.95, w: CW - 0.7, h: 0.95, fontFace: FONT, fontSize: fsMin(22), margin: 0, valign: "middle", isTextBox: true });
  notes(s, [
    "[1분 30초] 저희가 잡은 방향은 \"입주 날 흠 앞에서 망설이지 않게\"였습니다.",
    "기획 전 인터뷰에서 두 분 모두 빠뜨린 곳이 있을까 걱정했고, 그래서 꼭 찍을 4곳을 빈 칸으로 보여 줍니다.",
    "다툼이 날까 그냥 넘어간다는 말에는, 직접 말하지 않아도 링크로 보내고 열어 본 기록이 남게 했습니다.",
    "두 분 모두 확정 뒤 못 고치는 것에 믿음이 간다고 해서, 앱 안 카메라로만 찍고 확정하면 잠그게 했습니다.",
    "집주인은 저희 고객이 아니라 상대방이라, 앱을 깔지 않고 링크로 열게 했습니다.",
  ]);
}

async function createSlide03(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "만들면서 놓친 것과 바꾼 것", lead: "실제로 써 보며 발견한 네 가지" });
  const nw = 0.5, aw = 0.6, gap = 0.2;
  const colw = (CW - nw - aw - gap * 3) / 2;
  const xa = X0 + nw + gap, xr = xa + colw + gap, xb = xr + aw + gap;
  headerBar(s, { x: xa, y: 1.95, w: colw, text: "놓친 것", h: 0.6 });
  headerBar(s, { x: xb, y: 1.95, w: colw, text: "이렇게 바꿨다", accent: true, h: 0.6 });
  const rows = [
    ["주방이 없는 집도 있었음", "사진 찍을 때 '주방 없음' 버튼을 추가함"],
    ["기본 카메라, 전면으로 열림", "앱 안의 후면 카메라로 변경"],
    ["설정 글자 하나 틀려 서버 연결 안 됨", "중요한 설정은 한 곳에 모아 함께 확인"],
    ["데이터를 지웠더니 앱에서 오류", "지운 뒤엔 다시 로그인해서 확인"],
  ];
  rows.forEach(([a, b], i) => {
    const y = 2.85 + i * 1.25, h = 0.95;
    numBadge(s, { x: X0, y: y + (h - 0.46) / 2, n: i + 1, color: C.navy, size: 0.46 });
    box(s, { x: xa, y, w: colw, h, fill: C.white });
    text(s, a, { x: xa + 0.3, y, w: colw - 0.6, h, fontSize: 21, bold: true, color: C.ink, valign: "middle" });
    text(s, "→", { x: xr, y, w: aw, h, fontSize: 26, bold: true, color: C.blue, align: "center", valign: "middle" });
    box(s, { x: xb, y, w: colw, h, fill: C.tint, line: C.tint });
    text(s, b, { x: xb + 0.3, y, w: colw - 0.6, h, fontSize: 21, bold: true, color: C.navy, valign: "middle" });
  });
  notes(s, [
    "[1분] 만들면서 놓친 것도 있었습니다.",
    "주방이 없는 집도 있다는 걸 놓쳐서, 사진 찍을 때 '주방 없음' 버튼을 추가했습니다.",
    "기본 카메라가 전면으로 열려서 앱 안의 후면 카메라로 바꿨습니다.",
    "설정 글자 하나가 틀려 서버 연결이 안 된 뒤로는 중요한 설정을 한 곳에 모아 함께 확인했고,",
    "데이터를 지웠더니 앱에서 오류가 나서 지운 뒤에는 다시 로그인해서 확인했습니다. 이제 실제로 보여 드리겠습니다.",
  ]);
}

async function createSlide04(p) {
  const s = p.addSlide({ masterName: LAYOUT });
  pageHeader(s, { title: "만든 것과 시연: 입주부터 퇴거까지 한 바퀴", lead: "임차인이 찍고 보내면 → 집주인이 확인하고 → 퇴거 날 꺼내 봄. 이 순서대로 시연" });
  const steps = [
    ["app-progress.png", "임차인 앱", "❶ 빈 칸 채우기", "앱 안 카메라로만 촬영"],
    ["app-detail.png", "임차인 앱", "❷ 흠 이름표", "버튼만 누르면 됨"],
    ["app-status.png", "임차인 앱", "❸ 확정하고 보내기", "확정하면 잠김"],
    ["ll-respond.png", "집주인 웹", "❹ 집주인 응답", "카카오 로그인 후 확인"],
    ["app-compare.png", "임차인 앱", "❺ 퇴거 비교", "입주와 퇴거 나란히"],
  ];
  const h = 4.2, w = h / SCR, slot = 2.6, aw = (CW - 5 * slot) / 4;
  steps.forEach(([f, who, lab, desc], i) => {
    const sx = X0 + i * (slot + aw), cx = sx + (slot - w) / 2;
    const ll = who === "집주인 웹";
    pill(s, { x: sx + (slot - 1.6) / 2, y: 1.9, w: 1.6, h: 0.42, text: who, size: 15,
      fill: ll ? C.blue : C.tint, color: ll ? C.white : C.navy, line: ll ? C.blue : C.tint });
    phone(s, { file: f, x: cx, y: 2.6, h });
    text(s, lab, { x: sx - 0.1, y: 7.05, w: slot + 0.2, h: 0.5, fontSize: 20, bold: true, color: C.ink, align: "center" });
    text(s, desc, { x: sx - 0.1, y: 7.55, w: slot + 0.2, h: 0.4, fontSize: 15, color: C.sub, align: "center" });
    if (i < 4) text(s, "→", { x: sx + slot, y: 4.4, w: aw, h: 0.6, fontSize: 26, bold: true, color: C.blue, align: "center", valign: "middle" });
  });
  notes(s, [
    "[소개 30초 + 시연 7분] 이렇게 다섯 단계를 만들었고, 이 순서대로 직접 보여 드리겠습니다.",
    "1) 진행판에서 한 곳을 앱 안 카메라로 찍기 (1분 30초)",
    "2) 흠 이름표 누르기 (1분)",
    "3) 확정하고 링크 보내기 (1분 30초)",
    "4) 집주인 웹에서 카카오 로그인 후 받아 보았어요 누르기, 앱에서 상태 바뀐 것 보기 (1분 30초)",
    "5) 퇴거 비교 보기 (1분 30초)",
    "막히면 이 화면으로 설명. 화면 속 방 사진은 예시 이미지.",
    "마무리: 입주 날 찍은 그대로, 퇴거 날 꺼내 보세요. 감사합니다.",
  ]);
}

async function main() {
  pptx = new pptxgen();
  pptx.defineLayout({ name: "CUSTOM", width: 16, height: 9 });
  pptx.layout = "CUSTOM";
  pptx.title = "방증 최종 발표";
  defineContentLayout(pptx);
  for (const fn of [createSlide01, createSlide02, createSlide03, createSlide04]) {
    await fn(pptx);
  }
  await pptx.writeFile({ fileName: OUT });
  console.log("✅ PPT 생성 완료:", OUT);
}

main().catch((e) => { console.error("❌ PPT 생성 실패:", e); process.exit(1); });
