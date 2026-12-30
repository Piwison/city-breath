// 搭乘路徑（8.6）：以已提交的 basemap.json 與最新月份的 stations.json 驗證——路徑每一點都在板南線的真實軌道上（經 project()），
// 不走 approx 直線補段；頂埔段已由管線補上 OpenStreetMap 的真實軌道，所以頂埔是起點站（票面二選一的「補了真實軌跡」）。
import { describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import months from "../../public/data/months.json";
import type { BasemapFile, StationsFile } from "../data/types";
import type { TrackView } from "../data/views";
import { project } from "./projection";
import { buildRidePath, pathAt, sceneTracks, SNAP, STOP_NEAR, type RidePath } from "./ridePath";
import { MAX_SHIFT } from "./smoothTrack";

const basemap = basemapJson as unknown as BasemapFile;
const stationFiles = import.meta.glob("../../public/data/*/stations.json", { import: "default", eager: true }) as Record<string, StationsFile>;
const stations = stationFiles[`../../public/data/${months.latest}/stations.json`].stations;
const tracks: TrackView[] = basemap.tracks.map((t) => ({ line: t.line, token: "--line-x", coords: t.coords, di: t.di, approx: t.approx }));
const bl = stations.filter((s) => basemap.stationLines[s.id]?.includes("BL"));
const nameOf = (id: string) => stations.find((s) => s.id === id)!.name;

/** 點到一組線段的最短距離（場景單位）。 */
function distTo(segs: [number, number, number, number][], x: number, z: number): number {
  let best = Infinity;
  for (const [ax, az, bx, bz] of segs) {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

function segmentsOf(approx: boolean): [number, number, number, number][] {
  return basemap.tracks
    .filter((t) => t.line === "BL" && t.approx === approx)
    .flatMap((t) =>
      t.coords.slice(1).map((c, k): [number, number, number, number] => {
        const [ax, az] = project(t.coords[k][0], t.coords[k][1]);
        const [bx, bz] = project(c[0], c[1]);
        return [ax, az, bx, bz];
      }),
    );
}

describe("板南線搭乘路徑", () => {
  const path = buildRidePath(tracks, "BL", bl) as RidePath;
  /** 修順之前的折線（8.8）：和真實軌道的頂點一模一樣 */
  const raw = buildRidePath(tracks, "BL", bl, false) as RidePath;

  it("建得出來，西端在前", () => {
    expect(path).not.toBeNull();
    expect(path.x[0]).toBeLessThan(path.x[path.x.length - 1]);
    expect(path.len).toBeGreaterThan(50);
  });

  it("修順之前：每個頂點都是板南線真實軌道（非 approx）的頂點，相鄰兩點是同一段的相鄰頂點或很短的接縫", () => {
    const real = basemap.tracks.filter((t) => t.line === "BL" && !t.approx).map((t) => t.coords.map(([lon, lat]) => project(lon, lat)));
    const key = (x: number, z: number) => `${x.toFixed(9)},${z.toFixed(9)}`;
    const vertices = new Set(real.flat().map(([x, z]) => key(x, z)));
    const edges = new Set(real.flatMap((pts) => pts.slice(1).flatMap((p, k) => [key(...pts[k]) + ">" + key(...p), key(...p) + ">" + key(...pts[k])])));
    for (let k = 0; k < raw.x.length; k++) expect(vertices.has(key(raw.x[k], raw.z[k]))).toBe(true);
    for (let k = 1; k < raw.x.length; k++) {
      const e = key(raw.x[k - 1], raw.z[k - 1]) + ">" + key(raw.x[k], raw.z[k]);
      if (!edges.has(e)) expect(raw.cum[k] - raw.cum[k - 1]).toBeLessThanOrEqual(SNAP);
    }
  });

  it("修順（8.8）：沿路每 0.05 單位取樣，離真實軌道不超過 60 公尺；全長差不到 2%", () => {
    const real = segmentsOf(false);
    let worst = 0;
    for (let s = 0; s <= path.len; s += 0.05) {
      const p = pathAt(path, s);
      worst = Math.max(worst, distTo(real, p.x, p.z));
    }
    expect(worst).toBeLessThanOrEqual(MAX_SHIFT + 1e-6);
    expect(Math.abs(path.len / raw.len - 1)).toBeLessThan(0.02);
  });

  it("修順（8.8）：沒有尖角——任兩段的轉折不超過 12 度（之前最尖 39 度）", () => {
    const bend = (p: RidePath) => {
      let worst = 0;
      for (let k = 1; k < p.x.length - 1; k++) {
        const a = Math.atan2(p.z[k] - p.z[k - 1], p.x[k] - p.x[k - 1]);
        const b = Math.atan2(p.z[k + 1] - p.z[k], p.x[k + 1] - p.x[k]);
        // 接縫的重複點長度是 0，角度沒有意義
        if (p.cum[k] - p.cum[k - 1] < 1e-3 || p.cum[k + 1] - p.cum[k] < 1e-3) continue;
        const d = Math.abs(b - a);
        worst = Math.max(worst, d > Math.PI ? 2 * Math.PI - d : d);
      }
      return (worst * 180) / Math.PI;
    };
    expect(bend(raw)).toBeGreaterThan(30);
    expect(bend(path)).toBeLessThan(12);
  });

  it("修順（8.8）：停靠站的順序與數量不變，站間距離差不到 60 公尺", () => {
    expect(path.stops.map((s) => s.id)).toEqual(raw.stops.map((s) => s.id));
    for (let k = 1; k < path.stops.length; k++) {
      const now = path.stops[k].s - path.stops[k - 1].s;
      const was = raw.stops[k].s - raw.stops[k - 1].s;
      expect(Math.abs(now - was)).toBeLessThan(MAX_SHIFT);
    }
  });

  it("場景畫的板南線就是鏡頭走的那一條；其他線每一點離原始軌道不超過 60 公尺，頭尾不動", () => {
    const drawn = sceneTracks(tracks, path);
    const mine = drawn.filter((t) => t.line === "BL" && !t.approx);
    expect(mine).toHaveLength(1);
    expect(mine[0].coords).toHaveLength(path.x.length);
    mine[0].coords.forEach(([lon, lat], k) => {
      const [x, z] = project(lon, lat);
      expect(Math.hypot(x - path.x[k], z - path.z[k])).toBeLessThan(1e-6);
    });
    const others = tracks.filter((t) => t.line !== "BL");
    const smooth = drawn.filter((t) => t.line !== "BL");
    expect(smooth).toHaveLength(others.length);
    others.forEach((t, i) => {
      const pts = t.coords.map(([lon, lat]) => project(lon, lat));
      const segs = pts.slice(1).map((p, k): [number, number, number, number] => [...pts[k], ...p]);
      const out = smooth[i].coords.map(([lon, lat]) => project(lon, lat));
      for (const [x, z] of out) expect(distTo(segs, x, z)).toBeLessThanOrEqual(MAX_SHIFT + 1e-6);
      expect(Math.hypot(out[0][0] - pts[0][0], out[0][1] - pts[0][1])).toBeLessThan(1e-6);
      expect(Math.hypot(out.at(-1)![0] - pts.at(-1)![0], out.at(-1)![1] - pts.at(-1)![1])).toBeLessThan(1e-6);
      expect(smooth[i].di).toHaveLength(smooth[i].coords.length);
    });
  });

  it("停靠站：頂埔到南港展覽館依序，頂埔段是真實軌道；只連在 approx 直線上的站不停", () => {
    const names = path.stops.map((s) => nameOf(s.id));
    expect(names[0]).toBe("頂埔");
    expect(names.slice(0, 4)).toEqual(["頂埔", "永寧", "土城", "海山"]);
    expect(names.at(-1)).toBe("南港展覽館");
    expect(names).toContain("台北車站");
    expect(names).toHaveLength(23);
    for (let k = 1; k < path.stops.length; k++) expect(path.stops[k].s).toBeGreaterThan(path.stops[k - 1].s);
    // 頂埔站離真實軌道在 STOP_NEAR 內（不是靠 approx 直線接上的）
    const dingpu = stations.find((s) => s.name === "頂埔")!;
    expect(distTo(segmentsOf(false), ...project(dingpu.lon, dingpu.lat))).toBeLessThanOrEqual(STOP_NEAR);
    // 只靠 approx 補段接上的站不在路線上（1.16 起板南線已沒有 approx 段：廣慈/奉天宮改歸信義線，不在 bl 裡）
    expect(bl.some((s) => s.name === "廣慈/奉天宮")).toBe(false);
    const approxEnds = basemap.tracks.filter((t) => t.line === "BL" && t.approx).map((t) => t.coords.at(-1)!);
    for (const [lon, lat] of approxEnds) {
      const st = bl.find((s) => Math.abs(s.lon - lon) < 1e-4 && Math.abs(s.lat - lat) < 1e-4);
      if (st) expect(path.stops.some((s) => s.id === st.id)).toBe(false);
    }
  });

  it("pathAt 在兩端外沿端點那段直線延伸（往前看的點）", () => {
    const a = pathAt(path, -1);
    const b = pathAt(path, 0);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1);
    const c = pathAt(path, path.len + 2);
    expect(Math.hypot(c.x - path.x.at(-1)!, c.z - path.z.at(-1)!)).toBeCloseTo(2);
  });

  it("沒有真實軌道或站不到兩個 → null", () => {
    expect(buildRidePath(tracks.filter((t) => t.approx), "BL", bl)).toBeNull();
    expect(buildRidePath(tracks, "BL", bl.slice(0, 1))).toBeNull();
  });
});
