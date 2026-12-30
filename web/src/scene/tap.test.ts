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
import { crownWins, gemAt, inRects, isPrimaryPress, tapResult, TAP_SLOP, type TapInput } from "./tap";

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

describe("皇冠的點選（8.2）", () => {
  it("點皇冠＝打開「這個時段最忙」；比站、區優先，但在流向標籤、面板、拖曳、搭乘之後", () => {
    expect(tap({ crown: true, station: "s1", districtAt: () => "D1" })).toEqual({ kind: "crown" });
    expect(tap({ crown: true, onLabel: true })).toEqual({ kind: "none" });
    expect(tap({ crown: true, panelOpen: true })).toEqual({ kind: "dismiss" });
    expect(tap({ crown: true, maxMove: TAP_SLOP + 1 })).toEqual({ kind: "none" });
    expect(tap({ crown: true, riding: true })).toEqual({ kind: "none" });
    expect(tap({ crown: true, primary: false })).toEqual({ kind: "none" });
  });

  it("不和 3.25 搶：瞄準時點到環或站照樣發射、其他地方是不找了；通勤卡開著時皇冠不算", () => {
    expect(tap({ crown: true, aim: { o: "sa" }, ring: "sb" })).toEqual({ kind: "launch", id: "sb" });
    expect(tap({ crown: true, aim: { o: "sa" } })).toEqual({ kind: "cancelAim" });
    expect(tap({ crown: true, route: { o: "sa", d: "sb" }, station: "sc" })).toEqual({ kind: "launch", id: "sc" });
    expect(tap({ crown: true, route: { o: "sa", d: "sb" } })).toEqual({ kind: "none" });
  });

  it("crownWins：皇冠 22px 內（直徑 44px＝--tap）；同時在站珠半徑裡時看哪個近", () => {
    const crown = { x: 100, y: 70 };
    const bead = [{ id: "s1", x: 100, y: 100 }];
    expect(crownWins(crown, [], 100, 70)).toBe(true);
    expect(crownWins(crown, [], 100 + 22, 70)).toBe(true);
    expect(crownWins(crown, [], 100 + 23, 70)).toBe(false);
    expect(crownWins(null, [], 100, 70)).toBe(false);
    // 皇冠與站珠中間偏皇冠：皇冠；偏站珠或點在站珠上：站
    expect(crownWins(crown, bead, 100, 80)).toBe(true);
    expect(crownWins(crown, bead, 100, 90)).toBe(false);
    expect(crownWins(crown, bead, 100, 100)).toBe(false);
    // 站珠不在半徑裡就不算競爭
    expect(crownWins(crown, [{ id: "far", x: 100, y: 75 + 40 }], 100, 75)).toBe(true);
  });
});

describe("寶石（8.3）：和皇冠同一層，點了選那一站", () => {
  it("點寶石＝選那一站，優先於後面的行政區；流向標籤、面板、拖曳照舊", () => {
    expect(tap({ gem: "sg", districtAt: () => "D1" })).toEqual({ kind: "station", id: "sg" });
    expect(tap({ gem: "sg", station: "s1" })).toEqual({ kind: "station", id: "sg" });
    expect(tap({ gem: "sg", onLabel: true })).toEqual({ kind: "none" });
    expect(tap({ gem: "sg", panelOpen: true })).toEqual({ kind: "dismiss" });
    expect(tap({ gem: "sg", maxMove: TAP_SLOP + 1 })).toEqual({ kind: "none" });
    expect(tap({ gem: "sg", riding: true })).toEqual({ kind: "none" });
  });

  it("選了區之後點到別區的寶石：行政區跟著換（M4）；同區不帶", () => {
    expect(tap({ gem: "sg", gemDistrict: "D2", current: { district: "D1", station: null, commute: false } })).toEqual({ kind: "station", id: "sg", district: "D2" });
    expect(tap({ gem: "sg", gemDistrict: "D1", current: { district: "D1", station: null, commute: false } })).toEqual({ kind: "station", id: "sg" });
  });

  it("不和 3.25 搶：瞄準、通勤卡開著時寶石不算", () => {
    expect(tap({ gem: "sg", aim: { o: "sa" } })).toEqual({ kind: "cancelAim" });
    expect(tap({ gem: "sg", route: { o: "sa", d: "sb" } })).toEqual({ kind: "none" });
  });

  it("gemAt：22px 內最近的寶石；比皇冠、別站的站珠近才算；同一站的站珠不搶", () => {
    const gems = [{ id: "g1", x: 100, y: 60 }, { id: "g2", x: 160, y: 60 }];
    expect(gemAt(gems, null, [], 100, 60)).toBe("g1");
    expect(gemAt(gems, null, [], 100 + 22, 60)).toBe("g1");
    expect(gemAt(gems, null, [], 130, 60 + 30)).toBeNull();
    // 手指 22px 圓（直徑 44px＝--tap）的邊上：還是寶石
    expect(gemAt(gems, null, [], 100, 60 + 22)).toBe("g1");
    // 皇冠更近：不是寶石（交給 crownWins）
    expect(gemAt(gems, { x: 100, y: 50 }, [], 100, 52)).toBeNull();
    expect(gemAt(gems, { x: 100, y: 40 }, [], 100, 58)).toBe("g1");
    // 別站的站珠更近：不是寶石；同一站的站珠更近：照樣是寶石
    expect(gemAt(gems, null, [{ id: "s9", x: 100, y: 75 }], 100, 72)).toBeNull();
    expect(gemAt(gems, null, [{ id: "g1", x: 100, y: 75 }], 100, 72)).toBe("g1");
  });
});
