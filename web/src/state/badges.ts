// 城市徽章的解鎖（8.3）：看畫面狀態裡選到的站——車站卡的站（從地圖、寶石、找你的站、皇冠清單、收集冊、分享連結選到都一樣）、
// 通勤卡的起站與迄站——只要是得主站就解鎖（票面「解鎖看畫面狀態裡選到的站」；地標 8.1 做的時候走同一條：它也是選站）。
// 搭乘中自動停靠開的車站卡不算（不是使用者選的，同 station_opened 不計，AD-20）。
// 進度寫進 state/progress.ts（AD-22，只存在這個瀏覽器）；這裡另外留一個「剛剛解鎖」的事件給畫面：車站卡的橫幅寫「解鎖徽章」、
// 場景噴彩紙、寶石彈一下、音效開著時響一聲。事件不保存、不進網址。
import { useSyncExternalStore } from "react";
import { badgesAt, type BadgeId, type BadgeWinner } from "../data/badges";
import { addBadges } from "./progress";
import { commuteReady, type ViewState } from "./view";

/** 剛剛解鎖：哪一站、這次新找到哪幾個徽章；n 每次加一（場景看 n 換了才噴彩紙）。 */
export interface Unlock {
  station: string;
  ids: BadgeId[];
  n: number;
}

let unlock: Unlock | null = null;
let count = 0;
const listeners = new Set<() => void>();

function emit(next: Unlock | null) {
  if (next === unlock) return;
  unlock = next;
  for (const fn of listeners) fn();
}

/** 畫面狀態裡「選到的站」：車站卡（含瞄準列的起站）的站、通勤卡的起站與迄站。搭乘中沒有。 */
export function pickedStations(v: Pick<ViewState, "station" | "commute" | "ride">): string[] {
  if (v.ride) return [];
  const out: string[] = [];
  if (v.station) out.push(v.station);
  if (commuteReady(v.commute)) for (const id of [v.commute.o, v.commute.d]) if (!out.includes(id)) out.push(id);
  return out;
}

/**
 * 畫面狀態換了（選站、換通勤起訖、上下車）時呼叫：選到的得主站有還沒找到的徽章就寫進進度、發出解鎖事件並回傳它；
 * 沒有新解鎖回傳 null。原本那個解鎖的站已經不在畫面上時，事件清掉（再回到那站是「徽章：…」，不再寫「解鎖」）。
 */
export function noteSelection(month: string | null, winners: readonly BadgeWinner[], v: Pick<ViewState, "station" | "commute" | "ride">): Unlock | null {
  const picked = pickedStations(v);
  if (unlock && !picked.includes(unlock.station)) emit(null);
  if (!month) return null;
  for (const station of picked) {
    const fresh = addBadges(
      month,
      badgesAt(winners, station).map((w) => w.id),
    ) as BadgeId[];
    if (fresh.length) {
      const u = { station, ids: fresh, n: ++count };
      emit(u);
      return u;
    }
  }
  return null;
}

/** 目前的解鎖事件（沒有是 null）。 */
export function currentUnlock(): Unlock | null {
  return unlock;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** React：剛剛解鎖的事件。 */
export function useUnlock(): Unlock | null {
  return useSyncExternalStore(subscribe, currentUnlock, currentUnlock);
}

/** 測試用：清掉事件。 */
export function resetUnlockForTest() {
  unlock = null;
}
