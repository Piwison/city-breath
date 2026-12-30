// 8.2 這個時段最忙皇冠：畫不畫、名牌出不出、畫面上多大、跳過去的弧、幾何是一個 draw call。
import { describe, expect, it } from "vitest";
import { crownHeight, crownInScene, CROWN_MIN, CROWN_PX, hopArc, plateShown } from "./crown";
import { crownGeometry } from "./Crown";
import { getView, type ViewState } from "../state/view";

const home: ViewState = { ...getView(), district: null, station: null, commute: null, ride: null, crown: false, searching: false, about: null };

describe("皇冠畫不畫（點不點得到）", () => {
  it("首頁、行政區卡、車站卡、皇冠卡都畫；搭乘、拉通勤線、通勤卡、車站圖層關著不畫（不和 3.25 搶）", () => {
    expect(crownInScene(home)).toBe(true);
    expect(crownInScene({ ...home, station: "s1" } as ViewState)).toBe(true);
    expect(crownInScene({ ...home, ride: { line: "BL", station: "s1", docked: false, playing: true } })).toBe(false);
    expect(crownInScene({ ...home, commute: { o: "s1", d: null, h: 8, aim: "bar" } })).toBe(false);
    expect(crownInScene({ ...home, commute: { o: "s1", d: "s2", h: 8 } })).toBe(false);
    expect(crownInScene({ ...home, layers: { ...home.layers, station: false } })).toBe(false);
  });
});

describe("名牌出不出（上方第二排）", () => {
  it("只在首頁、而且這個時段有第一名", () => {
    expect(plateShown(home, true)).toBe(true);
    expect(plateShown(home, false)).toBe(false);
  });
  it("開了任何卡（行政區、車站、皇冠、收集冊、通勤）、搭乘、搜尋、關於時讓路", () => {
    expect(plateShown({ ...home, district: "D" }, true)).toBe(false);
    expect(plateShown({ ...home, badges: true }, true)).toBe(false);
    expect(plateShown({ ...home, station: "s1" }, true)).toBe(false);
    expect(plateShown({ ...home, crown: true }, true)).toBe(false);
    expect(plateShown({ ...home, commute: { o: null, d: null, h: 8 } }, true)).toBe(false);
    expect(plateShown({ ...home, ride: { line: "BL", station: "s1", docked: false, playing: true } }, true)).toBe(false);
    expect(plateShown({ ...home, searching: true }, true)).toBe(false);
    expect(plateShown({ ...home, about: "top" }, true)).toBe(false);
  });
});

describe("皇冠的大小與跳躍", () => {
  it("畫面上約 30px 高：世界高度＝px × 每像素的世界長度；放大時不小於下限", () => {
    const perPx = (2 * 150 * Math.tan((38 * Math.PI) / 360)) / 844;
    expect(crownHeight(150, 38, 844)).toBeCloseTo(CROWN_PX * perPx, 6);
    expect(crownHeight(5, 38, 844)).toBe(CROWN_MIN);
  });
  it("弧：兩端 0、中間最高 1，超出範圍夾住", () => {
    expect(hopArc(0)).toBe(0);
    expect(hopArc(1)).toBe(0);
    expect(hopArc(0.5)).toBe(1);
    expect(hopArc(-1)).toBe(0);
    expect(hopArc(2)).toBe(0);
  });
  it("幾何是一個合併的 BufferGeometry（一個 draw call），高 1、底部在 0", () => {
    const g = crownGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 5);
    expect(g.boundingBox!.max.y).toBeCloseTo(1, 5);
    expect(g.groups.length).toBe(0);
    expect(g.index).not.toBeNull();
    g.dispose();
  });
});
