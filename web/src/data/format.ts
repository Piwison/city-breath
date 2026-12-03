// 顯示人數的唯一出處（3.22）：任何給使用者看的人數（畫面文字、aria-label、title）都經過這裡。
// CLAUDE.md「少於 10 人不顯示數字」：小於 10 一律寫「少於 10 人」，不寫 0–9；null 依情境是「少於 10 人」（起訖格，AD-3）、
// 「不公開」（為了防反推而一併隱藏的起訖格，本身不一定少於 10 人，1.17）或「停止營運」（站的整小時，AD-5），由呼叫端給字。
// 只改顯示，不改資料、不反推被隱藏的格。

/** 少於這個人數不顯示數字（AD-3） */
export const SUPPRESS_BELOW = 10;

/** 「少於 10 人」 */
export const UNDER = `少於 ${SUPPRESS_BELOW} 人`;

/** 「不公開」：管線為了避免用公開的總數推算出少於 10 人的格而一併隱藏的格（契約 v5 的 withheld） */
export const WITHHELD = "不公開";

/** 一格起訖人數是 null 時的字樣：在 withheld 裡寫「不公開」，否則「少於 10 人」。 */
export const hiddenText = (withheld: boolean): string => (withheld ? WITHHELD : UNDER);

/** 數字本身（千分位、四捨五入到整數）；小於 10 寫「少於 10」；null 寫 nullText（不公開的格傳 WITHHELD）。給「數字＋另外寫單位」的欄位。 */
export function formatNumber(n: number | null, nullText = `少於 ${SUPPRESS_BELOW}`): string {
  if (n === null || !Number.isFinite(n)) return nullText;
  if (n < SUPPRESS_BELOW) return `少於 ${SUPPRESS_BELOW}`;
  return Math.round(n).toLocaleString("zh-TW");
}

/** 「1,234 人」；小於 10 寫「少於 10 人」；null 寫 nullText（預設「少於 10 人」；不公開的格傳 hiddenText(true)，站的停止營運傳「停止營運」）。 */
export function formatCount(n: number | null, nullText = UNDER): string {
  if (n === null || !Number.isFinite(n)) return nullText;
  if (n < SUPPRESS_BELOW) return UNDER;
  return `${Math.round(n).toLocaleString("zh-TW")} 人`;
}
