// 6.5 獨立審查「場景點選」：H1（流向標籤底下的站）、M1（面板開著）、M2（只有主按鍵）、M3（拖曳後拉回）、
// M4（選了區之後點別區的站）與原本的規則（站 > 區 > 空白、同區再點回行政區卡、搭乘中不選）。
// 狀態那一半（selectStation 帶區、收面板）在 state/view.ts，下面也一起測。
import { afterEach, describe, expect, it } from "vitest";
import {
  closeAbout,
  closeCard,
  dismissPanels,
  getView,
  openAbout,
  openCommute,
  panelOpen,
  selectDistrict,
  selectStation,
  setCommute,
  setSearching,
} from "../state/view";
import { inRects, isPrimaryPress, tapResult, TAP_SLOP, type TapInput } from "./tap";

const base: TapInput = {
  riding: false,
  primary: true,
  maxMove: 0,
  onCanvas: true,
  panelOpen: false,
  onLabel: false,
  station: null,
  stationDistrict: null,
  districtAt: () => null,
  current: { district: null, station: null, commute: false },
};
const tap = (patch: Partial<TapInput>) => tapResult({ ...base, ...patch });

describe("tapResult", () => {
  it("站優先於區；點區開行政區卡；空白處只關卡", () => {
    expect(tap({ station: "s1", districtAt: () => "D1" })).toEqual({ kind: "station", id: "s1" });
    expect(tap({ districtAt: () => "D1" })).toEqual({ kind: "district", id: "D1" });
    expect(tap({ current: { district: "D1", station: null, commute: false } })).toEqual({ kind: "close" });
    expect(tap({})).toEqual({ kind: "none" });
  });

  it("同一區再點：車站卡回到行政區卡；只有行政區卡時不做事", () => {
    expect(tap({ districtAt: () => "D1", current: { district: "D1", station: "s1", commute: false } })).toEqual({ kind: "back" });
    expect(tap({ districtAt: () => "D1", current: { district: "D1", station: null, commute: false } })).toEqual({ kind: "none" });
  });

  it("H1：點在流向標籤上不選站也不選區（標籤底下的站看不到）", () => {
    let asked = false;
    const r = tap({
      onLabel: true,
      station: "s-hidden",
      districtAt: () => {
        asked = true;
        return "D1";
      },
    });
    expect(r).toEqual({ kind: "none" });
    expect(asked).toBe(false);
  });

  it("M1：找你的站、通勤面板或關於開著時，點場景只收面板", () => {
    expect(tap({ panelOpen: true, station: "s1", districtAt: () => "D1" })).toEqual({ kind: "dismiss" });
    expect(tap({ panelOpen: true, current: { district: "D1", station: null, commute: false } })).toEqual({ kind: "dismiss" });
  });

  it("M2：不是主按鍵（右鍵、中鍵、Ctrl／⌘＋點、第二根手指）不算點", () => {
    expect(tap({ primary: false, districtAt: () => "D1" })).toEqual({ kind: "none" });
    const ev = (p: Partial<PointerEvent>) =>
      isPrimaryPress({ pointerType: "mouse", button: 0, ctrlKey: false, metaKey: false, isPrimary: true, ...p });
    expect(ev({})).toBe(true);
    expect(ev({ button: 2 })).toBe(false);
    expect(ev({ button: 1 })).toBe(false);
    expect(ev({ ctrlKey: true })).toBe(false);
    expect(ev({ metaKey: true })).toBe(false);
    expect(ev({ pointerType: "touch" })).toBe(true);
    expect(ev({ pointerType: "touch", isPrimary: false })).toBe(false);
  });

  it("M3：按住期間移動過門檻（即使拖回原處放開）不算點", () => {
    expect(tap({ maxMove: TAP_SLOP, districtAt: () => "D1" })).toEqual({ kind: "district", id: "D1" });
    expect(tap({ maxMove: TAP_SLOP + 0.1, districtAt: () => "D1" })).toEqual({ kind: "none" });
    expect(tap({ maxMove: 80, districtAt: () => "D1" })).toEqual({ kind: "none" });
  });

  it("M4：選了區之後點別區的站，行政區跟著換；同區的站、沒選區時不帶區", () => {
    const inD1 = { district: "D1", station: null, commute: false };
    expect(tap({ station: "s2", stationDistrict: "D2", current: inD1 })).toEqual({ kind: "station", id: "s2", district: "D2" });
    expect(tap({ station: "s1", stationDistrict: "D1", current: inD1 })).toEqual({ kind: "station", id: "s1" });
    expect(tap({ station: "s2", stationDistrict: "D2" })).toEqual({ kind: "station", id: "s2" });
  });

  it("搭乘中、不是在畫布上放開：不選", () => {
    expect(tap({ riding: true, districtAt: () => "D1" })).toEqual({ kind: "none" });
    expect(tap({ onCanvas: false, districtAt: () => "D1" })).toEqual({ kind: "none" });
  });
});

describe("inRects", () => {
  it("矩形是中心與寬高，邊上也算", () => {
    const rects: [number, number, number, number][] = [[100, 50, 80, 20]];
    expect(inRects(rects, 100, 50)).toBe(true);
    expect(inRects(rects, 140, 60)).toBe(true);
    expect(inRects(rects, 141, 50)).toBe(false);
    expect(inRects([], 0, 0)).toBe(false);
  });
});

describe("state/view.ts：M4 與 M1 的狀態", () => {
  afterEach(() => {
    closeCard();
    dismissPanels();
  });

  it("selectStation 帶區：選了區時換成那站的區；沒選區時維持全城", () => {
    selectDistrict("D1");
    selectStation("s2", "D2");
    expect(getView()).toMatchObject({ district: "D2", station: "s2" });
    closeCard();
    selectStation("s3", "D3");
    expect(getView()).toMatchObject({ district: null, station: "s3" });
  });

  it("panelOpen／dismissPanels：搜尋、關於、還在選起訖的通勤面板；通勤卡不算面板", () => {
    expect(panelOpen()).toBe(false);
    setSearching(true);
    expect(panelOpen()).toBe(true);
    dismissPanels();
    expect(getView().searching).toBe(false);
    openAbout("top");
    expect(panelOpen()).toBe(true);
    dismissPanels();
    expect(getView().about).toBeNull();
    openCommute("s1");
    expect(panelOpen()).toBe(true);
    setCommute({ d: "s2" });
    expect(panelOpen()).toBe(false);
    dismissPanels();
    expect(getView().commute).not.toBeNull();
    closeAbout();
  });
});

// ── 3.25 拉一條通勤線（原型 C）：目標環優先於流向標籤與行政區；瞄準時點站＝發射、別處＝不找了；通勤卡開著時點別站＝改射 ──
describe("tapResult：拉一條通勤線（3.25）", () => {
  const aim = { o: "s0" };
  const loop = (id: string) => id !== "sloop";

  it("瞄準：點到目標環（挪開的也算那一站）＝發射，比流向標籤、站、行政區都優先", () => {
    expect(tap({ aim, ring: "s3", onLabel: true, station: "s9", districtAt: () => "D1", canBeDest: loop })).toEqual({ kind: "launch", id: "s3" });
  });

  it("瞄準：點到其他站＝發射；環狀線站不發射（說明）；點起站本身、地塊、天空＝不找了（不選區）", () => {
    expect(tap({ aim, station: "s5", canBeDest: loop })).toEqual({ kind: "launch", id: "s5" });
    expect(tap({ aim, station: "sloop", canBeDest: loop })).toEqual({ kind: "refuse", id: "sloop" });
    expect(tap({ aim, station: "s0" })).toEqual({ kind: "cancelAim" });
    expect(tap({ aim, districtAt: () => "D1" })).toEqual({ kind: "cancelAim" });
    expect(tap({ aim, onLabel: true })).toEqual({ kind: "cancelAim" });
    expect(tap({ aim })).toEqual({ kind: "cancelAim" });
  });

  it("瞄準時照樣：拖曳、非主按鍵、搭乘中不算點；面板開著只收面板", () => {
    expect(tap({ aim, ring: "s3", maxMove: TAP_SLOP + 1 })).toEqual({ kind: "none" });
    expect(tap({ aim, ring: "s3", primary: false })).toEqual({ kind: "none" });
    expect(tap({ aim, ring: "s3", riding: true })).toEqual({ kind: "none" });
    expect(tap({ aim, ring: "s3", panelOpen: true })).toEqual({ kind: "dismiss" });
  });

  it("通勤卡開著：點別站＝直接改射；點起站、迄站不做事；環狀線站不改射；點區照舊開行政區卡、空白處關卡", () => {
    const route = { o: "s0", d: "s1" };
    const current = { district: null, station: "s0", commute: true };
    expect(tap({ route, current, station: "s7", canBeDest: loop })).toEqual({ kind: "launch", id: "s7" });
    expect(tap({ route, current, station: "s0" })).toEqual({ kind: "none" });
    expect(tap({ route, current, station: "s1" })).toEqual({ kind: "none" });
    expect(tap({ route, current, station: "sloop", canBeDest: loop })).toEqual({ kind: "none" });
    expect(tap({ route, current, districtAt: () => "D2" })).toEqual({ kind: "district", id: "D2" });
    expect(tap({ route, current })).toEqual({ kind: "close" });
    // 流向標籤照舊不選（通勤時緞帶讓路，平常不會有標籤）
    expect(tap({ route, current, station: "s7", onLabel: true })).toEqual({ kind: "none" });
  });
});
