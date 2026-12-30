import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { baseView } from "../data/views";
import { drape, type MultiPolygon } from "./geometry";
import { inside, prepare } from "./polygon";
import { elevation, project, unproject } from "./projection";

/** 場景座標的矩形 → 經緯度多邊形。 */
const rect = (x0: number, z0: number, x1: number, z1: number): MultiPolygon => [
  [[unproject(x0, z0), unproject(x1, z0), unproject(x1, z1), unproject(x0, z1), unproject(x0, z0)]],
];

/** 每個三角形的 [中心 x, 中心 z, 三個頂點的高度]。 */
function triangles(g: NonNullable<ReturnType<typeof drape>>) {
  const p = g.getAttribute("position").array;
  const ix = g.index!.array;
  return Array.from({ length: ix.length / 3 }, (_, t) => {
    const v = [0, 1, 2].map((i) => ix[t * 3 + i] * 3);
    return { x: (p[v[0]] + p[v[1]] + p[v[2]]) / 3, z: (p[v[0] + 2] + p[v[1] + 2] + p[v[2] + 2]) / 3, ys: v.map((i) => p[i + 1]) };
  });
}

describe("drape（河川貼著台地）", () => {
  it("沒有台地：整片平的，頂點不變多", () => {
    const g = drape(rect(0, 0, 10, 1), 1, [[], []], [0.2, 0.5])!;
    expect(g.getAttribute("position").count).toBe(4);
    for (const t of triangles(g)) for (const y of t.ys) expect(y).toBeCloseTo(1);
  });
  it("在台地上的三角形抬到那層頂面，每個三角形都是水平的；法線都朝上", () => {
    const river: MultiPolygon = [...rect(0, 0, 4, 1), ...rect(4, 0, 8, 1), ...rect(8, 0, 12, 1)];
    const g = drape(river, 1, [rect(4, -5, 20, 5), rect(8, -5, 20, 5)], [0.2, 0.5])!;
    const ts = triangles(g);
    expect(ts).toHaveLength(6);
    for (const t of ts) for (const y of t.ys) expect(y, `x=${t.x}`).toBeCloseTo(t.x < 4 ? 1 : t.x < 8 ? 1.2 : 1.5);
    const n = g.getAttribute("normal");
    expect(n.count).toBe(g.getAttribute("position").count);
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeCloseTo(1);
  });
  it("正式的底圖：每一區的河都在它經過的台地上面，不會埋在底下", () => {
    const read = (f: string) => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), "utf8"));
    const months = read("months.json") as { latest: string };
    const view = baseView(read("basemap.json"), read(`${months.latest}/districts.json`));
    const heights = view.levels.map(elevation);
    let raised = 0;
    for (const d of view.districts) {
      const g = drape(d.water, 0, d.terrain, heights);
      if (!g) continue;
      const lands = d.terrain.map((l) => prepare(l as [number, number][][][]));
      for (const t of triangles(g)) {
        let k = lands.length - 1;
        while (k >= 0 && !inside(t.x, t.z, lands[k])) k--;
        const top = k < 0 ? 0 : heights[k];
        if (k >= 0) raised++;
        for (const y of t.ys) expect(y).toBeCloseTo(top);
      }
    }
    expect(raised).toBeGreaterThan(50); // 新店溪上游
  });
});

it("project／unproject 互為反函式（這份測試用它造多邊形）", () => {
  const [lon, lat] = unproject(3, -4);
  const [x, z] = project(lon, lat);
  expect(x).toBeCloseTo(3);
  expect(z).toBeCloseTo(-4);
});
