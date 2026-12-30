import { describe, expect, it } from "vitest";
import { lightingAt } from "./daylight";
import { cssTokenReader } from "../styles/tokens";
import tokensCss from "../styles/tokens.css?raw";
import {
  CITY_HALF,
  markShadow,
  RIDE_HALF,
  SHADOW_FAR,
  SHADOW_HZ,
  SHADOW_NEAR,
  shadowBias,
  shadowRadius,
  snapCenter,
  takeShadow,
  texelOf,
  type V3,
} from "./shadow";

const world = (bias: number) => -bias * (SHADOW_FAR - SHADOW_NEAR);
const len = (v: V3) => Math.hypot(...v);

describe("shadowBias", () => {
  it("光越低讓得越多；太低時有上限，影子不會離物體太遠", () => {
    const at = (sin: number) => world(shadowBias(CITY_HALF, 1024, sin));
    expect(at(0.4)).toBeGreaterThan(at(0.8));
    expect(at(0.01)).toBe(at(0.12));
    expect(at(0.01)).toBeLessThan(1.3);
  });
  it("一天裡每個時刻：平地相鄰一格的深度差都被讓掉，不會自己擋到自己", () => {
    const read = cssTokenReader(tokensCss, "day");
    for (let h = 0; h < 24; h += 0.25) {
      const dir = lightingAt(h, read).key.position;
      const sin = dir[1] / len(dir);
      if (sin < 0.12) continue; // 日出日落那幾分鐘光很弱，夾在上限
      const slope = (texelOf(CITY_HALF, 1024) * Math.sqrt(1 - sin * sin)) / sin;
      expect(world(shadowBias(CITY_HALF, 1024, sin)), `${h} 時`).toBeGreaterThanOrEqual(slope - 1e-9);
    }
  });
  it("搭乘的範圍小，格子細五倍，讓得也少", () => {
    expect(texelOf(CITY_HALF, 1024) / texelOf(RIDE_HALF, 1024)).toBeCloseTo(CITY_HALF / RIDE_HALF);
    expect(world(shadowBias(RIDE_HALF, 1024, 0.6))).toBeLessThan(0.08);
  });
  it("取樣圈不超過 2 格（原本 5 格，平地出現雜紋）", () => {
    expect(shadowRadius(1024)).toBeLessThanOrEqual(2);
    expect(shadowRadius(2048)).toBeLessThanOrEqual(2);
  });
});

describe("snapCenter", () => {
  const dir: V3 = [80, 100, 60];
  const texel = 0.03;
  it("中心移動不到一格時不變；移動後最多差半格的對角線", () => {
    const a = snapCenter([3, 0, 5], dir, texel);
    expect(len([a[0] - 3, a[1], a[2] - 5])).toBeLessThanOrEqual(texel * Math.SQRT1_2 + 1e-9);
    // 兩個中心的差，在光的座標裡是整數格
    const b = snapCenter([3.7, 0, 5.2], dir, texel);
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const z = dir.map((v) => v / len(dir)) as V3;
    const xl = Math.hypot(z[2], z[0]);
    const x: V3 = [z[2] / xl, 0, -z[0] / xl];
    const steps = (d[0] * x[0] + d[1] * x[1] + d[2] * x[2]) / texel;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
  });
  it("光在正上方也算得出來", () => {
    for (const v of snapCenter([1, 0, 2], [0, 1, 0], texel)) expect(Number.isFinite(v)).toBe(true);
  });
});

describe("takeShadow", () => {
  it("有變化才畫；播放中一秒最多 SHADOW_HZ 次，暫停時馬上畫", () => {
    markShadow();
    expect(takeShadow(1e6, true)).toBe(true);
    expect(takeShadow(1e6 + 1000, true)).toBe(false); // 沒有變化
    let n = 0;
    for (let k = 1; k <= 60; k++) {
      markShadow();
      if (takeShadow(1e6 + 1000 + (k * 1000) / 60, true)) n++;
    }
    expect(n).toBeGreaterThanOrEqual(SHADOW_HZ - 1);
    expect(n).toBeLessThanOrEqual(SHADOW_HZ + 1);
    // 播放停下時，最後一次變化一定畫得到
    markShadow();
    expect(takeShadow(1e6 + 2001, false)).toBe(true);
  });
});
