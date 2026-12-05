// 顯示人數的唯一出處（3.22）：任何給使用者看的人數（畫面文字、aria-label、title）都經過這裡。
// CLAUDE.md「少於 10 人不顯示數字」：小於 10 的數字一律寫「少於 10 人」，不寫 0–9。
// 起訖格的 null 一律寫「少於 10 人或不公開」（Piwi 2026-12-05）：可能是人數少於 10，也可能是公開了就能用其他數字
// 推算出別的小數字而一併不公開（AD-3 次要隱藏）；資料不分是哪一種，畫面也不分，分開標會縮小少於 10 人那格的範圍。
// 站的整小時 null 是「停止營運」（AD-5），由呼叫端給字。只改顯示，不改資料、不反推被隱藏的格。

/** 少於這個人數不顯示數字（AD-3） */
export const SUPPRESS_BELOW = 10;

/** 「少於 10 人」：真的小於 10 的數字（站層級總量凌晨會有個位數） */
export const UNDER = `少於 ${SUPPRESS_BELOW} 人`;

/** 「少於 10 人或不公開」：起訖格沒有數字（null）時的唯一說法 */
export const HIDDEN = `${UNDER}或不公開`;

/** 數字本身（千分位、四捨五入到整數）；小於 10 寫「少於 10」；null 寫 nullText（預設「少於 10 人或不公開」）。給「數字＋另外寫單位」的欄位。 */
export function formatNumber(n: number | null, nullText = HIDDEN): string {
  if (n === null || !Number.isFinite(n)) return nullText;
  if (n < SUPPRESS_BELOW) return `少於 ${SUPPRESS_BELOW}`;
  return Math.round(n).toLocaleString("zh-TW");
}

/** 「1,234 人」；小於 10 寫「少於 10 人」；null 寫 nullText（預設「少於 10 人或不公開」，站的停止營運傳「停止營運」）。 */
export function formatCount(n: number | null, nullText = HIDDEN): string {
  if (n === null || !Number.isFinite(n)) return nullText;
  if (n < SUPPRESS_BELOW) return UNDER;
  return `${Math.round(n).toLocaleString("zh-TW")} 人`;
}
