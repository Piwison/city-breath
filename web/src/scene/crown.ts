// 這個時段最忙皇冠（8.2）的純函式：什麼時候畫、名牌什麼時候出、皇冠在畫面上多大、跳過去的弧。
// 排名只在 data/traits.ts（crownRanking，AD-26）；這裡只管畫面規則，Crown.tsx 照這些畫。
import type { ViewState } from "../state/view";

/** 皇冠在畫面上大約多高（px）：全景看得到、不搶站珠；放大時改用 CROWN_MIN（世界單位）當下限。 */
export const CROWN_PX = 30;
/** 皇冠最小的世界高度（場景單位）：放大到站附近時不會小得比站珠還不起眼（站珠直徑 0.54）。 */
export const CROWN_MIN = 0.55;
/** 皇冠底部離站珠頂多高（乘皇冠高）：點站珠本身時不會先點到皇冠（tap.ts crownWins 看誰近）。 */
export const CROWN_GAP = 0.3;
/** 跳到下一站時弧頂比兩端高多少：固定 1.5 再加兩站距離的 0.25 倍（場景單位）。 */
export const HOP_LIFT = 1.5;
export const HOP_LIFT_K = 0.25;

/** 皇冠的世界高度：讓畫面上約 px 高（透視鏡頭，距離 dist、垂直視角 fovDeg、畫面高 viewH），不小於 CROWN_MIN。 */
export function crownHeight(dist: number, fovDeg: number, viewH: number, px: number = CROWN_PX, min: number = CROWN_MIN): number {
  const perPx = (2 * dist * Math.tan((fovDeg * Math.PI) / 360)) / Math.max(1, viewH);
  return Math.max(min, px * perPx);
}

/** 跳過去的弧：p＝0–1 的進度，回傳 0–1 的高度比例（兩端 0、中間 1）。 */
export function hopArc(p: number): number {
  const q = Math.min(1, Math.max(0, p));
  return 4 * q * (1 - q);
}

/**
 * 場景裡畫不畫皇冠（也就是點不點得到）：車站圖層開著、沒在搭乘、沒在拉通勤線或看通勤卡（3.25 的目標環、弧線不被搶）。
 * 有沒有第一名（停止營運、沒有一站夠多人、沒有一站比自己平常忙時沒有）由呼叫端看 crownRanking。
 */
export function crownInScene(s: Pick<ViewState, "layers" | "ride" | "commute">): boolean {
  return s.layers.station && s.ride === null && s.commute === null;
}

/**
 * 上方第二排的名牌出不出：只在首頁（沒有卡、沒在搭乘、搜尋與關於沒開、沒有通勤面板）而且這個時段有營運。
 * 有營運但沒有皇冠（沒有一站比自己平常忙、沒有一站夠多人）時名牌照樣出，寫清楚為什麼沒有皇冠（2026-12-16）；
 * 停止營運時不出（停駛提示在下方）。卡片打開時名牌讓路（體驗原則 5：場景讓出位置），卡上就有答案。
 */
export function plateShown(
  s: Pick<ViewState, "ride" | "searching" | "about" | "commute" | "district" | "station" | "crown"> & { badges?: boolean },
  operating: boolean,
): boolean {
  if (!operating || s.ride !== null || s.searching || s.about !== null) return false;
  // 8.3 的收集冊也是一張卡：開著時名牌讓路
  return s.commute === null && s.district === null && s.station === null && !s.crown && !s.badges;
}
