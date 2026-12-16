// 拉一條通勤線（3.25，原型 C）的純函式：光點數、弧線粗細、目標環挪開、弧頂標籤的位置、數字一位一位翻。
// 場景（Commute.tsx）、點擊判斷（Selection.tsx）與卡片（AimCard、Odometer）共用，數字只由資料算（AD-3、AD-19）。
import { SUPPRESS_BELOW } from "../data/format";
import { dotScale, RIBBON_MAX_PX, W_MAX } from "../data/views";
import type { SafeArea } from "./labelPlace";

/**
 * 弧上的光點數：和場景圖例同一個公式（views.ts dotScale：一顆＝50 人、每條至少 1 顆、總數超過上限才加倍）。
 * 少於 10 人（或 null：少於 10 人、停止營運）沒有光點（AD-3、AD-19）。
 */
export function commuteDots(companions: number | null): number {
  if (companions === null || !Number.isFinite(companions) || companions < SUPPRESS_BELOW) return 0;
  return dotScale([{ value: companions }]).counts[0];
}

/** 弧線在畫面上的粗細（px，放大到緞帶上限時）：原型 C 的 3–10px；少於 10 人是 2.5px 的細虛線。白底襯線多 4px。 */
export const ARC_MIN_PX = 3;
export const ARC_MAX_PX = 10;
export const ARC_THIN_PX = 2.5;
export const ARC_HALO_PX = 4;

/** 畫面 px（在緞帶上限 RIBBON_MAX_PX 那個縮放下）→ 場景單位：和緞帶同一個 k 縮放，拉遠時一起變細。 */
export const arcUnits = (px: number): number => (W_MAX * px) / RIBBON_MAX_PX;

/**
 * 弧線的寬（場景單位）：人數 ÷ 這一小時起站最常去那一站的人數（同選站時站對站緞帶的比例，決定 7；README 決定 8），
 * 粗細範圍照原型 C（3–10px，比緞帶細，光點看得到）。迄站比最常去的那站還多（不會發生，但不假設）時夾在最粗。
 * 少於 10 人：最細、虛線（thin）。
 */
export function commuteArcWidth(companions: number | null, top: number | null): { w: number; thin: boolean } {
  if (companions === null || !Number.isFinite(companions) || companions < SUPPRESS_BELOW) return { w: arcUnits(ARC_THIN_PX), thin: true };
  const r = Math.min(1, companions / Math.max(companions, top ?? 0));
  return { w: arcUnits(ARC_MIN_PX + (ARC_MAX_PX - ARC_MIN_PX) * r), thin: false };
}

/** 目標環的直徑（px）與相鄰兩環的最小距離：環 26px＋一點空隙。點擊半徑另外是 22px（--tap 的一半）。 */
export const RING_GAP = 29;

/** 環疊到別的環時往哪裡挪（px，依序試）：上、右上、左上、右下、左下、再上去一格……（原型 NUDGE）。 */
export const RING_NUDGES: readonly (readonly [number, number])[] = [
  [0, -30],
  [28, -20],
  [-28, -20],
  [30, 10],
  [-30, 10],
  [0, -58],
  [32, -44],
  [-32, -44],
];

export interface RingSpot {
  id: string;
  /** 環的中心（螢幕 px；挪開了就不在站珠上） */
  x: number;
  y: number;
  /** 站珠的位置（細線拉回這裡） */
  bx: number;
  by: number;
  /** 挪開了：畫一條細線回站珠 */
  moved: boolean;
}

/**
 * 目標環的位置（依名次放，先放的不動）：和已放的環距離小於 gap 就照 nudges 依序挪，挪到不疊為止；
 * 全部試過還是疊就停在最後一格（不藏起來：它還是那一站，列上也點得到）。點中挪開的環＝點那一站。
 */
export function placeRings(
  points: readonly { id: string; x: number; y: number }[],
  gap: number = RING_GAP,
  nudges: readonly (readonly [number, number])[] = RING_NUDGES,
): RingSpot[] {
  const out: RingSpot[] = [];
  const clash = (x: number, y: number) => out.some((r) => Math.hypot(r.x - x, r.y - y) < gap);
  for (const p of points) {
    let [x, y] = [p.x, p.y];
    for (let i = 0; i < nudges.length && clash(x, y); i++) [x, y] = [p.x + nudges[i][0], p.y + nudges[i][1]];
    out.push({ id: p.id, x, y, bx: p.x, by: p.y, moved: x !== p.x || y !== p.y });
  }
  return out;
}

/** 環或站珠有沒有在看得到、點得到的地方：上方安全區之下、卡片（瞄準列）之上、離左右邊緣 pad 以上。 */
export function ringVisible(x: number, y: number, area: SafeArea, pad = 12): boolean {
  return x >= pad && x <= area.width - pad && y >= area.top + pad && y <= area.bottom - pad;
}

/**
 * 弧頂標籤（「頂溪 → 台北車站 296 人」）的位置：回傳標籤底邊中點（translate -50% -100%）。
 * 先試弧頂正上方；起訖在畫面上幾乎上下對齊時弧頂就在迄站旁邊，改放弧線右邊、左邊（原型 placeSceneLabel）；
 * 都不行就用第一個。都夾在安全區裡（左右留 10px、上方 HUD 之下、卡片之上），不蓋住起訖兩站（落點漣漪要看得到）。
 */
export function placeCommuteLabel(
  apex: readonly [number, number],
  ends: readonly (readonly [number, number])[],
  w: number,
  h: number,
  area: SafeArea,
): { x: number; y: number } {
  const fit = ([cx, cy]: [number, number]): [number, number] => [
    Math.min(area.width - w / 2 - 10, Math.max(w / 2 + 10, cx)),
    Math.min(area.bottom - 10, Math.max(area.top + h + 10, cy)),
  ];
  const covers = ([x, y]: [number, number]) =>
    ends.some(([ex, ey]) => ex > x - w / 2 - 14 && ex < x + w / 2 + 14 && ey > y - h - 14 && ey < y + 14);
  const tries = (
    [
      [apex[0], apex[1] - 8],
      [apex[0] + w / 2 + 18, apex[1] + h / 2],
      [apex[0] - w / 2 - 18, apex[1] + h / 2],
    ] as [number, number][]
  ).map(fit);
  const [x, y] = tries.find((t) => !covers(t)) ?? tries[0];
  return { x, y };
}

/** 換時段的方向：往後（含繞過午夜，23 → 0）＝1，數字從下面進來；往前＝−1。 */
export function hourDir(from: number, to: number): 1 | -1 {
  const d = (((to - from) % 24) + 24) % 24;
  return d === 0 || d <= 12 ? 1 : -1;
}

/**
 * 答案句裡的人數那一段（給 Odometer 包起來）：句子照 data/answer.ts 原樣，只把第一個「人數」拆出來；
 * 找不到（少於 10 人、停止營運）回傳 null，整句照原樣顯示。
 */
export function splitCount(answer: string, num: string | null): [string, string, string] | null {
  if (!num) return null;
  const i = answer.indexOf(` ${num} 人`);
  if (i < 0) return null;
  return [answer.slice(0, i + 1), num, answer.slice(i + 1 + num.length)];
}

/** 數字一位一位翻的一格：ch＝新的那一位（空白＝這一位沒有字）；old＝要滑出去的舊字（null＝這一位沒變，不動）。 */
export interface OdoCell {
  ch: string;
  old: string | null;
}

/**
 * 兩個寫好的數字（「296」→「1,234」）對齊到右邊，逐位比較。from 是 null＝第一次出現（每一位都從空白滑進來）。
 * 只在真實的值之間換、不從 0 數上來（README「數字跳動」），所以畫面上不會出現資料裡沒有的數字。
 */
export function odometerCells(from: string | null, to: string): OdoCell[] {
  const n = Math.max(to.length, from?.length ?? 0);
  const a = (from ?? "").padStart(n, " ");
  const b = to.padStart(n, " ");
  const cells: OdoCell[] = [];
  for (let i = 0; i < n; i++) {
    // 新的數字比較短：前面多出來的舊位數不留格子（React 照新的字畫），只算新的那幾位
    if (i < n - to.length) continue;
    const ch = b[i];
    cells.push({ ch, old: a[i] === ch ? null : a[i] });
  }
  return cells;
}

/**
 * Canvas 內外共用（不經 React，同 StationLink）：瞄準時目標環的螢幕位置（Selection 的點擊判斷讀）、
 * 場景上方的 SVG（環、發射台、端點、漣漪）與弧頂標籤的 DOM（Commute.tsx 每格只在鏡頭或內容變了才寫位置）。
 */
export interface CommuteLink {
  rings: { id: string; x: number; y: number }[];
  svg: SVGSVGElement | null;
  label: HTMLDivElement | null;
  /** 弧線畫完、落地的那一刻（標籤的數字從這時候跳出來）；CommuteLayer 掛上 */
  onLand?: () => void;
}
