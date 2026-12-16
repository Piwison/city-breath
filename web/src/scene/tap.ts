// 點場景的判斷（3.6、3.1；6.5 獨立審查「場景點選」H1、M1–M4 後抽成純函式）：Selection.tsx 只收集輸入、照結果做事。
// 優先序：搭乘中不選 → 不是主按鍵、拖曳過、不是在畫布上放開都不算點 → 面板開著只收面板 → 點在流向標籤上不選 →
// 站（22px 內）→ 區 → 空白處關卡。
// 3.25（原型 C「拉一條線」）：瞄準時目標環（挪開的也算那一站）最優先、再來是站：點到就發射（環狀線站不發射、說明原因），
// 其他地方（地塊、標籤、天空、起站本身）＝不找了、回到車站卡（不選區）。通勤卡開著時點別站＝直接改射那一站。
// 8.2：場景裡的皇冠（22px 內）在流向標籤之後、站之前：打開「這個時段最忙」卡。皇冠浮在第一名的站珠上方，
// 手指同時在皇冠與站珠的半徑裡時看哪個比較近（crownWins）。瞄準、通勤卡、搭乘中不畫皇冠，也點不到。
// 8.3：城市徽章的寶石（22px 內）和皇冠同一層：寶石、皇冠、站珠誰離手指近就是誰（gemAt）。點寶石＝選那一站（解鎖看選到的站），
// 所以寶石優先於後面的行政區；流向標籤避開寶石（LabelBoard.gemRects）。瞄準、通勤卡、搭乘中不畫寶石，也點不到。

/** 移動超過幾像素就不算點（整段按住期間的最大位移，不只比按下與放開兩點）。 */
export const TAP_SLOP = 6;

/** 站珠與目標環的命中半徑（螢幕像素）：直徑 44px＝--tap。 */
export const STATION_HIT_PX = 22;

/** 離點擊位置最近、在半徑內的站（或目標環：挪開的環用環的位置，id 仍是那一站）；沒有回傳 null。 */
export function nearestSpot(spots: readonly { id: string; x: number; y: number }[], x: number, y: number, r: number = STATION_HIT_PX): string | null {
  let best: string | null = null;
  let bd = r;
  for (const s of spots) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= bd) {
      bd = d;
      best = s.id;
    }
  }
  return best;
}

/**
 * 這一下點的是皇冠（8.2）：皇冠中心在 22px 內，而且比最近的可點站珠還近（沒有站在半徑內就是皇冠）。
 * 皇冠浮在站珠上方約 20px 以上，所以點站珠本身照樣是選站，點皇冠是開「這個時段最忙」。
 */
export function crownWins(
  crown: { x: number; y: number } | null,
  spots: readonly { id: string; x: number; y: number }[],
  x: number,
  y: number,
  r: number = STATION_HIT_PX,
): boolean {
  if (!crown) return false;
  const dc = Math.hypot(crown.x - x, crown.y - y);
  if (dc > r) return false;
  return spots.every((s) => Math.hypot(s.x - x, s.y - y) > dc || Math.hypot(s.x - x, s.y - y) > r);
}

/**
 * 這一下點的是哪一顆寶石（8.3）：22px 內最近的寶石，而且比皇冠（在半徑內時）與最近的可點站珠都近；站珠就是同一站時寶石照樣贏
 * （結果一樣是選那一站）。沒有回傳 null。
 */
export function gemAt(
  gems: readonly { id: string; x: number; y: number }[],
  crown: { x: number; y: number } | null,
  spots: readonly { id: string; x: number; y: number }[],
  x: number,
  y: number,
  r: number = STATION_HIT_PX,
): string | null {
  let best: string | null = null;
  let bd = r;
  for (const g of gems) {
    const d = Math.hypot(g.x - x, g.y - y);
    if (d <= bd) {
      bd = d;
      best = g.id;
    }
  }
  if (!best) return null;
  if (crown && Math.hypot(crown.x - x, crown.y - y) < bd) return null;
  for (const s of spots) if (s.id !== best && Math.hypot(s.x - x, s.y - y) < bd) return null;
  return best;
}

/** 這一下是不是主按鍵：滑鼠左鍵（不按 Ctrl／⌘，那是旋轉）、觸控或觸控筆的第一根手指。 */
export function isPrimaryPress(e: Pick<PointerEvent, "pointerType" | "button" | "ctrlKey" | "metaKey" | "isPrimary">): boolean {
  if (!e.isPrimary) return false;
  if (e.pointerType === "mouse") return e.button === 0 && !e.ctrlKey && !e.metaKey;
  return e.button === 0 || e.button === -1;
}

/** 點擊位置落在哪個矩形裡（矩形是 [中心 x, 中心 y, 寬, 高]，螢幕像素、相對畫布）。 */
export function inRects(rects: readonly (readonly [number, number, number, number])[], x: number, y: number): boolean {
  return rects.some(([cx, cy, w, h]) => Math.abs(x - cx) <= w / 2 && Math.abs(y - cy) <= h / 2);
}

export interface TapInput {
  /** 搭乘中（點畫面只暫停搭乘，由 ScenePage 處理） */
  riding: boolean;
  /** 主按鍵（isPrimaryPress） */
  primary: boolean;
  /** 按住期間離按下點最遠的距離（像素） */
  maxMove: number;
  /** 在畫布上放開 */
  onCanvas: boolean;
  /** 「找你的站」、通勤面板或「關於」開著（沒有遮罩，面板外露出的場景點得到） */
  panelOpen: boolean;
  /** 點在流向標籤上（標籤不接手指、點擊會穿過去） */
  onLabel: boolean;
  /** 22px 內最近的可點站（nearestSpot） */
  station: string | null;
  /** 這一站所在的區（stations.json 的 district，AD-9） */
  stationDistrict: string | null;
  /** 點到的區（raycast；只在需要時才算） */
  districtAt: () => string | null;
  /** 目前的選取 */
  current: { district: string | null; station: string | null; commute: boolean };
  /** 瞄準列（或其他站搜尋）開著：起站 o（3.25） */
  aim?: { o: string } | null;
  /** 通勤卡開著：起訖（3.25） */
  route?: { o: string; d: string } | null;
  /** 點在目標環上（螢幕距離 22px 內；挪開的環算那一站） */
  ring?: string | null;
  /** 這一站能不能當迄站（環狀線沒有出站紀錄，不能） */
  canBeDest?: (id: string) => boolean;
  /** 點在場景裡的皇冠上（crownWins；8.2） */
  crown?: boolean;
  /** 點在城市徽章的寶石上（gemAt；8.3）：那一站的 ID */
  gem?: string | null;
  /** 寶石那一站所在的區（M4：選了區之後點到別區的寶石，行政區跟著換） */
  gemDistrict?: string | null;
}

export type TapResult =
  | { kind: "none" }
  /** 只收起面板：不選東西、鏡頭不動 */
  | { kind: "dismiss" }
  /** 選站；district 不是 undefined 時行政區一起換成這站的區（選了區之後點別區的站，M4） */
  | { kind: "station"; id: string; district?: string }
  | { kind: "district"; id: string }
  /** 同一區再點一次：從車站卡回到行政區卡 */
  | { kind: "back" }
  /** 點空白處：只關卡片，鏡頭留在原地（決定 6） */
  | { kind: "close" }
  /** 發射（3.25）：瞄準時點到一站、或通勤卡開著時點別站 */
  | { kind: "launch"; id: string }
  /** 瞄準時點到不能當迄站的站（環狀線）：不發射、說明 */
  | { kind: "refuse"; id: string }
  /** 瞄準時點了站以外的地方：不找了 */
  | { kind: "cancelAim" }
  /** 點了場景裡的皇冠（8.2）：打開「這個時段最忙」卡 */
  | { kind: "crown" };

/** 選站；選了區之後點到別區的站，行政區跟著換成那站的區（M4）。 */
function pickStation(id: string, stationDistrict: string | null, district: string | null): TapResult {
  const move = district !== null && stationDistrict !== null && stationDistrict !== district;
  return move ? { kind: "station", id, district: stationDistrict! } : { kind: "station", id };
}

export function tapResult(t: TapInput): TapResult {
  if (t.riding || !t.primary || !t.onCanvas || t.maxMove > TAP_SLOP) return { kind: "none" };
  if (t.panelOpen) return { kind: "dismiss" };
  const canBeDest = t.canBeDest ?? (() => true);
  // 瞄準：目標環比流向標籤、行政區都優先（6.5 的寶石規則同一種），再來是站；其他地方都是「不找了」
  if (t.aim) {
    const id = t.ring ?? t.station;
    if (!id || id === t.aim.o) return { kind: "cancelAim" };
    return canBeDest(id) ? { kind: "launch", id } : { kind: "refuse", id };
  }
  // 流向標籤是不透明的膠囊，看不到底下的站：點在上面不選站也不選區（之後的「點緞帶聚焦」接在這裡）
  if (t.onLabel) return { kind: "none" };
  // 皇冠（8.2）：瞄準、通勤卡時不畫（呼叫端不會給 true），這裡再擋一次，不和 3.25 的發射搶
  if (t.crown && !t.route) return { kind: "crown" };
  // 通勤卡開著：點起訖以外的站＝直接改射那一站（環狀線站不能當迄站：不做事）
  // 寶石（8.3）：選那一站（和點站珠一樣，解鎖看選到的站）；瞄準、通勤卡時不畫（呼叫端不會給），這裡再擋一次
  if (t.gem && !t.route) return pickStation(t.gem, t.gemDistrict ?? null, t.current.district);
  if (t.route && t.station) {
    if (t.station === t.route.o || t.station === t.route.d) return { kind: "none" };
    return canBeDest(t.station) ? { kind: "launch", id: t.station } : { kind: "none" };
  }
  if (t.station) return pickStation(t.station, t.stationDistrict, t.current.district);
  const id = t.districtAt();
  if (id) {
    if (id !== t.current.district) return { kind: "district", id };
    return t.current.station ? { kind: "back" } : { kind: "none" };
  }
  const { district, station, commute } = t.current;
  return district || station || commute ? { kind: "close" } : { kind: "none" };
}
