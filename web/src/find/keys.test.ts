// 6.5 找你的站的 ↑↓：輸入框 ↓ 到第一站，站與站之間 ↑↓（跨路線分組），第一站 ↑ 回到輸入框。
import { describe, expect, it } from "vitest";
import { arrowTarget } from "./StationSearch";

// 測試環境沒有 DOM：比對的是物件本身
const input = { id: "input" } as unknown as HTMLInputElement;
const items = [{ id: "a" }, { id: "b" }, { id: "c" }] as unknown as HTMLElement[];

describe("arrowTarget", () => {
  it("輸入框按 ↓ 到第一站，按 ↑ 不處理", () => {
    expect(arrowTarget("ArrowDown", input, input, items)).toBe(items[0]);
    expect(arrowTarget("ArrowUp", input, input, items)).toBeNull();
    expect(arrowTarget("ArrowDown", input, input, [])).toBeNull();
  });
  it("站上 ↓ 下一站、↑ 上一站；最後一站 ↓ 不動，第一站 ↑ 回輸入框", () => {
    expect(arrowTarget("ArrowDown", items[0], input, items)).toBe(items[1]);
    expect(arrowTarget("ArrowUp", items[2], input, items)).toBe(items[1]);
    expect(arrowTarget("ArrowDown", items[2], input, items)).toBeNull();
    expect(arrowTarget("ArrowUp", items[0], input, items)).toBe(input);
  });
  it("其他鍵、焦點不在清單上：不處理", () => {
    expect(arrowTarget("Enter", items[0], input, items)).toBeNull();
    expect(arrowTarget("ArrowDown", null, input, items)).toBeNull();
  });
});
