// 唯一跨工作階段保存的狀態（AD-22）：localStorage 的同一個鍵，只在這裡讀寫。
// 4.1 建立這個模組並放「最近用過的站」；8.3 加徽章進度（badges）；3.11（看過的提示）、3.23（我的站）之後各加自己的欄位。
// 規則：每次寫入都讀出整個物件、只改自己那一欄再寫回，不認得的欄位原樣保留；某一欄壞了只把那一欄當空的。
// 每次讀寫都包在 try/catch：localStorage 不能用、讀到壞資料（整個不是 JSON 物件）或寫入失敗時退回記憶體，
// 畫面照常運作（只是不保存），而且不覆寫儲存裡看不懂的值。
// 這裡的東西不進網址（state/url.ts）、不進分享卡、不送 track()。
import { useSyncExternalStore } from "react";

export const PROGRESS_KEY = "city-breath:progress:v1";

/** 最近用過的站最多幾個。 */
export const RECENT_MAX = 5;

/**
 * 這個瀏覽器存了什麼（3.17「關於」的「只存在這個瀏覽器」逐項列出）：已上線的欄位才列。
 * 3.23（我的站）、8.3（徽章）上線時各自在這裡加一行；3.11（看過的提示）同理。
 */
export const STORED_ITEMS: readonly { field: string; label: string; detail: string }[] = [
  { field: "recentStations", label: "最近用過的站", detail: `在車站搜尋裡選過的站（含通勤的起站、迄站），最多 ${RECENT_MAX} 站，下次搜尋時排在最上面` },
  { field: "badges", label: "城市徽章的進度", detail: "找到了哪幾個徽章（每個資料月份各記各的），收集冊的「重新收集」可以清掉重來" },
];

/** 站 ID 的格式（AD-2：s＋sha1 前 8 碼；和 state/url.ts 收的一樣寬鬆，不在這裡判定站存不存在）。 */
const STATION_ID = /^[A-Za-z0-9_-]{1,32}$/;

type Progress = Record<string, unknown>;

/** 記憶體裡的一份（儲存不能用時就只靠它）；null＝還沒讀過。 */
let memory: Progress | null = null;
/** 儲存還能不能用：讀寫丟錯或讀到壞資料後，這次造訪改用記憶體。 */
let storageOk = true;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function load(): Progress {
  if (storageOk) {
    try {
      const s = storage();
      if (!s) storageOk = false;
      else {
        const raw = s.getItem(PROGRESS_KEY);
        if (raw === null) return (memory = {});
        const v: unknown = JSON.parse(raw);
        if (v && typeof v === "object" && !Array.isArray(v)) return (memory = v as Progress);
        storageOk = false; // 整個不是物件：看不懂，不覆寫
      }
    } catch {
      storageOk = false;
    }
  }
  return (memory = memory ?? {});
}

function save(next: Progress) {
  memory = next;
  if (storageOk) {
    try {
      const s = storage();
      if (!s) storageOk = false;
      else s.setItem(PROGRESS_KEY, JSON.stringify(next));
    } catch {
      storageOk = false;
    }
  }
  cache = null;
  badgeCache.clear();
  for (const fn of listeners) fn();
}

/** 一欄的值：只留站 ID 字串、去重、最多 RECENT_MAX 個；不是陣列就當空的。 */
function cleanIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) if (typeof x === "string" && STATION_ID.test(x) && !out.includes(x)) out.push(x);
  return out.slice(0, RECENT_MAX);
}

let cache: string[] | null = null;

/** 最近用過的站（站 ID，新的在前）。還沒對照當月 stations.json；畫面用 data/stationSearch.ts 的 recentIn() 略過當月沒有的站。 */
export function recentStations(): string[] {
  return (cache ??= cleanIds(load().recentStations));
}

/** 在「找你的站」的搜尋選到一站（只看這站、通勤起站或迄站）：移到最前、去重、最多 5 個。 */
export function rememberStation(id: string) {
  if (!STATION_ID.test(id)) return;
  const all = load();
  const prev = cleanIds(all.recentStations);
  const next = [id, ...prev.filter((x) => x !== id)].slice(0, RECENT_MAX);
  if (next.length === prev.length && next.every((x, k) => x === prev[k]) && Array.isArray(all.recentStations)) return;
  save({ ...all, recentStations: next });
}

// ── 城市徽章的進度（8.3）：{ "2026-09": ["heart", "owl"], … }，每個資料月份各記各的（得主每月重算） ──

/** 月份（YYYY-MM）與徽章 ID 的格式；看不懂的鍵與值略過（不覆寫別的月份）。 */
const MONTH = /^\d{4}-\d{2}$/;
const BADGE_ID = /^[a-z][a-z-]{0,23}$/;
/** 一個月份最多記幾個徽章、最多留幾個月份（新的月份寫入時，最舊的月份先丟）。 */
export const BADGES_PER_MONTH = 16;
export const BADGE_MONTHS = 24;

function cleanBadgeMap(v: unknown): Record<string, string[]> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string[]> = {};
  for (const [m, ids] of Object.entries(v as Record<string, unknown>)) {
    if (!MONTH.test(m) || !Array.isArray(ids)) continue;
    const list: string[] = [];
    for (const x of ids) if (typeof x === "string" && BADGE_ID.test(x) && !list.includes(x)) list.push(x);
    out[m] = list.slice(0, BADGES_PER_MONTH);
  }
  return out;
}

const badgeCache = new Map<string, string[]>();
const NONE: string[] = [];

/** 這個月份找到的徽章（ID，找到的先後順序）。 */
export function foundBadges(month: string | null | undefined): string[] {
  if (!month) return NONE;
  let v = badgeCache.get(month);
  if (!v) badgeCache.set(month, (v = cleanBadgeMap(load().badges)[month] ?? NONE));
  return v;
}

/** 找到徽章：加進這個月份（已經有的不重複）。回傳這次新找到的（沒有就是空陣列，不寫入）。 */
export function addBadges(month: string, ids: readonly string[]): string[] {
  if (!MONTH.test(month)) return [];
  const all = load();
  const map = cleanBadgeMap(all.badges);
  const prev = map[month] ?? [];
  const fresh = ids.filter((x, k) => BADGE_ID.test(x) && !prev.includes(x) && ids.indexOf(x) === k);
  if (!fresh.length) return [];
  const next: Record<string, string[]> = { ...map, [month]: [...prev, ...fresh].slice(0, BADGES_PER_MONTH) };
  // 最多留 BADGE_MONTHS 個月份：丟掉最舊的（月份字串照時間排序）
  const months = Object.keys(next).sort();
  for (const m of months.slice(0, Math.max(0, months.length - BADGE_MONTHS))) delete next[m];
  save({ ...all, badges: next });
  return fresh;
}

/** 收集冊的「重新收集」：清掉這個月份的進度（別的月份與其他欄位不動）。 */
export function resetBadges(month: string) {
  const all = load();
  const map = cleanBadgeMap(all.badges);
  if (!map[month]?.length) return;
  const next = { ...map };
  delete next[month];
  save({ ...all, badges: next });
}

/** React：這個月份找到的徽章，找到新的或重新收集就重繪。 */
export function useFoundBadges(month: string | null | undefined): string[] {
  const get = () => foundBadges(month);
  return useSyncExternalStore(subscribe, get, get);
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** React：最近用過的站，選了新的一站就重繪。 */
export function useRecentStations(): string[] {
  return useSyncExternalStore(subscribe, recentStations, recentStations);
}

/** 測試用：清掉記憶體與「儲存不能用」的旗標（不動儲存本身）。 */
export function resetProgressForTest() {
  memory = null;
  storageOk = true;
  cache = null;
  badgeCache.clear();
}
