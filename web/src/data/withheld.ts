// 「不公開」的格（契約 v5，1.17；AD-3 次要隱藏）：管線為了防反推而一併隱藏的格，值照樣是 null，
// 另外把索引路徑列在各檔的 withheld。這裡只查表：在表裡寫「不公開」，不在表裡的 null 寫「少於 10 人」。
// 不從 null 的位置或總量推算任何東西（AD-3）。
import type { Withheld } from "./types";

const sets = new WeakMap<Withheld, Set<string>>();

/** 這個索引路徑（例：od 分片的 [hour, destIndex]）在不在 withheld 裡。表不存在（舊資料、測試資料）當成空的。 */
export function isWithheld(list: Withheld | undefined, ...path: number[]): boolean {
  if (!list || list.length === 0) return false;
  let set = sets.get(list);
  if (!set) {
    set = new Set(list.map((p) => p.join(",")));
    sets.set(list, set);
  }
  return set.has(path.join(","));
}
