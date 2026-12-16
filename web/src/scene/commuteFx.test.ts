// 拉一條通勤線（3.25，原型 C）的純函式：光點數（和場景圖例同一個公式）、弧線粗細、目標環挪開與點擊判斷、
// 弧頂標籤不蓋住起訖、數字一位一位翻只在真實的值之間換。
import { describe, expect, it } from "vitest";
import { dotScale, PEOPLE_PER_DOT, RIBBON_MAX_PX, W_MAX } from "../data/views";
import {
  ARC_MAX_PX,
  ARC_MIN_PX,
  ARC_THIN_PX,
  arcUnits,
  commuteArcWidth,
  commuteDots,
  hourDir,
  odometerCells,
  placeCommuteLabel,
  placeRings,
  RING_GAP,
  ringVisible,
  splitCount,
} from "./commuteFx";
import { nearestSpot, STATION_HIT_PX, tapResult, type TapInput } from "./tap";

describe("光點數（一顆＝50 人，同場景圖例 dotScale）", () => {
  it("頂溪 → 台北車站平日 8 點 296 人：6 顆", () => {
    expect(commuteDots(296)).toBe(6);
    expect(commuteDots(296)).toBe(dotScale([{ value: 296 }]).counts[0]);
    expect(PEOPLE_PER_DOT).toBe(50);
  });
  it("四捨五入、有人數就至少 1 顆；和圖例逐一相同", () => {
    for (const v of [10, 24, 25, 74, 75, 194, 260, 826, 5000]) expect(commuteDots(v)).toBe(dotScale([{ value: v }]).counts[0]);
    expect(commuteDots(10)).toBe(1);
    expect(commuteDots(74)).toBe(1);
    expect(commuteDots(75)).toBe(2);
  });
  it("少於 10 人、null（少於 10 人或停止營運）沒有光點", () => {
    expect(commuteDots(9)).toBe(0);
    expect(commuteDots(0)).toBe(0);
    expect(commuteDots(null)).toBe(0);
    expect(commuteDots(Number.NaN)).toBe(0);
  });
});

describe("弧線粗細（人數 ÷ 起站最常去那站的人數，原型 C 的 3–10px）", () => {
  it("最常去的那一站最粗，其他照比例", () => {
    expect(commuteArcWidth(436, 436)).toEqual({ w: arcUnits(ARC_MAX_PX), thin: false });
    const w = commuteArcWidth(296, 436).w;
    expect(w).toBeCloseTo(arcUnits(ARC_MIN_PX + (ARC_MAX_PX - ARC_MIN_PX) * (296 / 436)));
    expect(commuteArcWidth(194, 436).w).toBeLessThan(w);
  });
  it("迄站比最常去的還多（不假設不會發生）：夾在最粗；沒有名次第一的人數也一樣", () => {
    expect(commuteArcWidth(500, 436).w).toBe(arcUnits(ARC_MAX_PX));
    expect(commuteArcWidth(120, null).w).toBe(arcUnits(ARC_MAX_PX));
  });
  it("少於 10 人：最細的虛線", () => {
    expect(commuteArcWidth(null, 436)).toEqual({ w: arcUnits(ARC_THIN_PX), thin: true });
    expect(commuteArcWidth(9, 436).thin).toBe(true);
  });
  it("場景單位和緞帶同一個比例：放大到緞帶上限時，最粗的弧線是 10px", () => {
    expect((arcUnits(ARC_MAX_PX) / W_MAX) * RIBBON_MAX_PX).toBeCloseTo(ARC_MAX_PX);
  });
});

describe("目標環：相鄰的挪開、拉細線回站珠", () => {
  it("不疊的環留在站珠上", () => {
    const r = placeRings([
      { id: "a", x: 100, y: 100 },
      { id: "b", x: 200, y: 100 },
    ]);
    expect(r.map((x) => x.moved)).toEqual([false, false]);
    expect(r[1]).toMatchObject({ x: 200, y: 100, bx: 200, by: 100 });
  });
  it("兩站螢幕距離 < 29px：後面（名次較後）的環往上挪 30px，站珠位置留著拉細線", () => {
    const r = placeRings([
      { id: "松江南京", x: 266, y: 118 },
      { id: "行天宮", x: 266, y: 105 },
    ]);
    expect(r[0]).toMatchObject({ x: 266, y: 118, moved: false });
    expect(r[1]).toMatchObject({ id: "行天宮", x: 266, y: 75, bx: 266, by: 105, moved: true });
    expect(Math.hypot(r[1].x - r[0].x, r[1].y - r[0].y)).toBeGreaterThanOrEqual(RING_GAP);
  });
  it("往上也疊：照順序試右上、左上……", () => {
    const r = placeRings([
      { id: "a", x: 100, y: 100 },
      { id: "b", x: 100, y: 70 },
      { id: "c", x: 100, y: 100 },
    ]);
    // c 的「上 30」會撞到 b，改試右上 [28, -20]
    expect(r[2]).toMatchObject({ x: 128, y: 80, moved: true });
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) expect(Math.hypot(r[i].x - r[j].x, r[i].y - r[j].y)).toBeGreaterThanOrEqual(RING_GAP);
  });
  it("全部試過還是疊：停在最後一格，不藏起來", () => {
    const pts = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, x: 100, y: 100 }));
    expect(placeRings(pts)).toHaveLength(12);
  });
  it("在卡片下、上方 HUD 之上或畫面外的環不畫、不可點", () => {
    const area = { width: 390, height: 844, top: 40, bottom: 668 };
    expect(ringVisible(200, 300, area)).toBe(true);
    expect(ringVisible(200, 700, area)).toBe(false);
    expect(ringVisible(200, 45, area)).toBe(false);
    expect(ringVisible(-4, 300, area)).toBe(false);
    expect(ringVisible(400, 300, area)).toBe(false);
  });
});

describe("點目標環（tap.ts 的規則）", () => {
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
    current: { district: null, station: "o", commute: true },
    aim: { o: "o" },
  };
  const rings = placeRings([
    { id: "松江南京", x: 266, y: 118 },
    { id: "行天宮", x: 266, y: 105 },
  ]);
  it("點中挪開的環＝點那一站（環的位置，不是站珠）", () => {
    const hit = nearestSpot(rings, 266, 72);
    expect(hit).toBe("行天宮");
    expect(tapResult({ ...base, ring: hit })).toEqual({ kind: "launch", id: "行天宮" });
  });
  it("點擊半徑 22px（直徑 44px＝--tap）：邊緣算、外面不算", () => {
    expect(STATION_HIT_PX * 2).toBe(44);
    expect(nearestSpot(rings, 266 + 21, 118)).toBe("松江南京");
    expect(nearestSpot(rings, 266 + 60, 118)).toBeNull();
  });
  it("環優先於底下的流向標籤、行政區與別的站", () => {
    expect(tapResult({ ...base, ring: "松江南京", onLabel: true, station: "別站", districtAt: () => "D" })).toEqual({ kind: "launch", id: "松江南京" });
  });
});

describe("弧頂標籤：不蓋住起訖、不超出安全區", () => {
  const area = { width: 390, height: 844, top: 40, bottom: 560 };
  it("先放弧頂正上方", () => {
    expect(placeCommuteLabel([200, 200], [[100, 400], [300, 400]], 140, 44, area)).toEqual({ x: 200, y: 192 });
  });
  it("起訖在畫面上幾乎上下對齊（迄站就在弧頂旁）：改放弧線旁邊，落點看得到", () => {
    const at = placeCommuteLabel([195, 170], [[190, 500], [195, 175]], 140, 44, area);
    expect(at.x).not.toBe(195);
    const [ex, ey] = [195, 175];
    const covers = ex > at.x - 70 - 14 && ex < at.x + 70 + 14 && ey > at.y - 44 - 14 && ey < at.y + 14;
    expect(covers).toBe(false);
  });
  it("夾在畫面裡：左右留 10px、上方 HUD 之下、卡片之上", () => {
    const at = placeCommuteLabel([5, 10], [], 140, 44, area);
    expect(at.x).toBe(80);
    expect(at.y).toBe(40 + 44 + 10);
    expect(placeCommuteLabel([380, 900], [], 140, 44, area)).toEqual({ x: 390 - 80, y: 550 });
  });
});

describe("數字一位一位翻", () => {
  it("往後一小時（含繞過午夜）從下面進來，往前從上面", () => {
    expect(hourDir(8, 9)).toBe(1);
    expect(hourDir(23, 0)).toBe(1);
    expect(hourDir(9, 8)).toBe(-1);
    expect(hourDir(0, 23)).toBe(-1);
  });
  it("只在真實的值之間換：296 → 194 每位都換，260 → 296 只換後兩位", () => {
    expect(odometerCells("296", "194")).toEqual([
      { ch: "1", old: "2" },
      { ch: "9", old: null },
      { ch: "4", old: "6" },
    ]);
    expect(odometerCells("260", "296").map((c) => c.old)).toEqual([null, "6", "0"]);
  });
  it("第一次出現每一位都從空白滑進來；位數變多變少都對齊右邊", () => {
    expect(odometerCells(null, "296").map((c) => c.old)).toEqual([" ", " ", " "]);
    expect(odometerCells("826", "1,234").map((c) => c.ch).join("")).toBe("1,234");
    expect(odometerCells("1,234", "826").map((c) => c.ch).join("")).toBe("826");
  });
  it("答案句只拆出人數那一段；少於 10 人（沒有數字）整句照原樣", () => {
    expect(splitCount("平日 8 點，約 296 人和你一樣從頂溪到台北車站", "296")).toEqual(["平日 8 點，約 ", "296", " 人和你一樣從頂溪到台北車站"]);
    expect(splitCount("平日 8 點，和你一樣從頂溪到動物園的人少於 10 人", null)).toBeNull();
    expect(splitCount("平日 8 點，約 8 點", "296")).toBeNull();
  });
});
