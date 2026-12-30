import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import basemapJson from "../../public/data/basemap.json";
import stationsJson from "../../public/data/2026-09/stations.json";
import { outline, frameArgs, homeArgs, HOME_POLAR, lookDistance, projectSpot, type FrameWindow, type Spot } from "./framing";
import type { BasemapFile } from "../data/types";
import { plinthBox } from "./Plinth";
import { project } from "./projection";

const phone: FrameWindow = { width: 390, height: 844, top: 40, bottom: 260, side: 36 };
const FOV = 38;
/** 用 three.js 的鏡頭實際投影，確認算式和畫面一致。 */
function onScreen(args: readonly number[], [x, z, y = 0]: Spot, w: FrameWindow) {
  const c = new PerspectiveCamera(FOV, w.width / w.height, 0.5, 900);
  c.position.set(args[0], args[1], args[2]);
  c.lookAt(args[3], args[4], args[5]);
  c.updateMatrixWorld();
  const p = new Vector3(x, y, z).project(c);
  return { x: (p.x * 0.5 + 0.5) * w.width, y: (-p.y * 0.5 + 0.5) * w.height };
}

describe("frameArgs：看得見一組站", () => {
  it("算式和 three.js 的投影一致", () => {
    const args = frameArgs([[0, 0], [10, -6]], phone, FOV, 42, 200);
    const cam = { tx: args[3], tz: args[5], d: Math.hypot(args[0] - args[3], args[1], args[2] - args[5]) };
    // 地面上的點，和站在柱頂上的站珠
    for (const p of [[10, -6], [10, -6, 3.8]] as Spot[]) {
      const mine = projectSpot(p, cam, phone, FOV);
      const real = onScreen(args, p, phone);
      expect(mine.x).toBeCloseTo(real.x, 3);
      expect(mine.y).toBeCloseTo(real.y, 3);
    }
  });
  it("每一站都落在介面之間", () => {
    // 市政府出發：台北車站在西邊很遠、其他在附近；淡水那種很北的也要看得到
    for (const pts of [
      [[9, 3], [-3, 2], [2, 3], [4, 0], [6, 3], [12, 2]],
      [[-3, 2], [-20, -30], [1, 1], [-8, -12], [3, 8]],
      [[0, 0]],
    ] as [number, number][][]) {
      const args = frameArgs(pts, phone, FOV, 42, 200);
      for (const p of pts) {
        const s = onScreen(args, p, phone);
        expect(s.x).toBeGreaterThanOrEqual(phone.side - 3);
        expect(s.x).toBeLessThanOrEqual(phone.width - phone.side + 3);
        expect(s.y).toBeGreaterThanOrEqual(phone.top - 3);
        expect(s.y).toBeLessThanOrEqual(phone.height - phone.bottom + 3);
      }
    }
  });
  it("不近於 min、不遠於 max", () => {
    const d = (a: readonly number[]) => Math.hypot(a[0] - a[3], a[1], a[2] - a[5]);
    expect(d(frameArgs([[0, 0]], phone, FOV, 42, 200))).toBeCloseTo(42);
    expect(d(frameArgs([[-200, 0], [200, 0]], phone, FOV, 42, 120))).toBeCloseTo(120);
  });
});

describe("outline：只留外圍", () => {
  it("裡面的點、邊上的點拿掉，四個角留著", () => {
    const pts: [number, number][] = [[0, 0], [4, 0], [4, 3], [0, 3], [2, 1], [1, 2], [2, 0], [4, 1]];
    expect(new Set(outline(pts).map(String))).toEqual(new Set(["0,0", "4,0", "4,3", "0,3"]));
  });
  it("三個以下原樣", () => {
    expect(outline([[1, 1]])).toEqual([[1, 1]]);
    expect(outline([[1, 1], [0, 0]])).toHaveLength(2);
  });
});

describe("homeArgs：開場看得見每一站與海平線", () => {
  const stations = (stationsJson as unknown as { stations: { name: string; lon: number; lat: number }[] }).stations;
  const points = stations.map((s) => project(s.lon, s.lat));
  const basemap = basemapJson as unknown as BasemapFile;
  const box = plinthBox(basemap.bbox);
  const horizon = box.cz - box.d / 2;
  it.each([
    ["手機", 390, 844, 64, 650],
    ["小手機", 360, 640, 64, 446],
    ["很窄的手機", 320, 568, 64, 374],
    ["平板直式", 820, 1180, 64, 986],
    ["筆電", 1440, 900, 64, 706],
    ["手機橫放", 844, 390, 12, 290],
  ])("%s %i×%i：每一站都在名牌與底座之間", (_, width, height, top, bottom) => {
    const args = homeArgs(points, horizon, { width, height }, FOV);
    const w = { width, height, top, bottom: height - bottom, side: 0 };
    for (let i = 0; i < points.length; i++) {
      const s = onScreen(args, points[i], w);
      expect(s.x, stations[i].name).toBeGreaterThan(20);
      expect(s.x, stations[i].name).toBeLessThan(width - 20);
      expect(s.y, stations[i].name).toBeGreaterThan(top);
      expect(s.y, stations[i].name).toBeLessThan(bottom);
    }
    // 海平線在名牌之下：看得到一段天空
    expect(onScreen(args, [args[3], horizon], w).y).toBeGreaterThan(top + 20);
  });
  it("手機開場比改之前（離目標 198）近兩成左右", () => {
    const d = lookDistance(homeArgs(points, horizon, { width: 390, height: 844 }, FOV));
    expect(d).toBeLessThan(180);
    expect(d).toBeGreaterThan(140);
  });
  // 有捷運的範圍（每一站的外框）占畫面多大；改之前是固定的距離與角度
  const share = (args: readonly number[], size: { width: number; height: number }) => {
    const q = points.map((p) => onScreen(args, p, { ...size, top: 0, bottom: 0, side: 0 }));
    const span = (v: number[]) => Math.max(...v) - Math.min(...v);
    return (span(q.map((p) => p.x)) * span(q.map((p) => p.y))) / (size.width * size.height);
  };
  const before = ({ width, height }: { width: number; height: number }) => {
    const narrow = width / height < 0.8;
    const d = narrow ? 208 : 140;
    return [0, d * 0.64, d * 0.76, 0, 0, narrow ? 12 : 6];
  };
  it.each([
    ["手機（瀏覽器工具列開著）", 390, 664, 1.8],
    ["手機（全螢幕）", 390, 844, 1.7],
    ["小手機", 360, 640, 1.8],
    ["平板直式", 820, 1180, 3],
    ["筆電", 1440, 900, 1.4],
  ])("%s %i×%i：城市比改之前大 %f 倍以上", (_, width, height, times) => {
    const size = { width, height };
    expect(share(homeArgs(points, horizon, size, FOV), size) / share(before(size), size)).toBeGreaterThan(times);
  });
  it("俯角：很高的手機俯一點，其他維持天光定案的角度", () => {
    const polar = (width: number, height: number) => {
      const a = homeArgs(points, horizon, { width, height }, FOV);
      return Math.atan2(a[2] - a[5], a[1]);
    };
    expect(polar(390, 844)).toBeLessThan((33 * Math.PI) / 180);
    expect(polar(390, 844)).toBeGreaterThan((27 * Math.PI) / 180);
    for (const [w, h] of [[390, 664], [360, 640], [820, 1180], [1440, 900], [844, 390]]) expect(polar(w, h)).toBeCloseTo(HOME_POLAR);
  });
  it("右邊被佔掉時，留在左邊剩下的範圍", () => {
    const w: FrameWindow = { width: 1440, height: 900, top: 80, bottom: 90, side: 60, right: 432 };
    const pts: [number, number][] = [[9, 3], [-3, 2], [2, 3], [4, 0], [12, 2]];
    const args = frameArgs(pts, w, FOV, 42, 200);
    for (const p of pts) {
      const s = onScreen(args, p, w);
      expect(s.x).toBeGreaterThan(57);
      expect(s.x).toBeLessThan(1440 - 432 - 57);
    }
  });
});
