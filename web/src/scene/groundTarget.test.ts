import { describe, expect, it } from "vitest";
import { groundReach, onGround } from "./groundTarget";

const polar = 0.7;
/** 從目標往後退 d、傾角 polar 的鏡頭位置 */
const eye = (t: { x: number; y: number; z: number }, d: number) => ({ x: t.x, y: t.y + d * Math.cos(polar), z: t.z + d * Math.sin(polar) });
const dist = (a: { x: number; y: number; z: number }, b: [number, number, number]) => Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2]);

describe("鏡頭看著的點留在地面", () => {
  it("已經在地面：不變", () => {
    const t = { x: 3, y: 0, z: -4 };
    expect(onGround(eye(t, 40), t)!.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, 0, -4]);
  });
  it("在空中或地下：同一條視線上、落在地面；離鏡頭的距離差 groundReach", () => {
    for (const y of [10, -10]) {
      const t = { x: 3, y, z: -4 };
      const p = eye(t, 40);
      const g = onGround(p, t)!;
      expect(g[1]).toBe(0);
      // 三點同一線
      const a = [t.x - p.x, t.y - p.y, t.z - p.z];
      const b = [g[0] - p.x, g[1] - p.y, g[2] - p.z];
      const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
      expect(cross).toBeCloseTo(0, 6);
      expect(dist(p, g)).toBeCloseTo(40 + groundReach(y, polar), 6);
    }
  });
  it("往上看、鏡頭在地面以下：沒有這一點", () => {
    expect(onGround({ x: 0, y: 1, z: 0 }, { x: 0, y: 2, z: -5 })).toBeNull();
    expect(onGround({ x: 0, y: -1, z: 0 }, { x: 0, y: -2, z: -5 })).toBeNull();
  });
});
