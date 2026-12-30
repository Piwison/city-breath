// 點在多邊形內的測試（場景座標）：建築佈局（blockLayout.ts）與河川貼合台地（geometry.ts 的 drape）共用。純函式。
import type { MultiPolygonCoords } from "../data/types";
import { project } from "./projection";

/** 預先投影的多邊形（含洞）與外框，給點在多邊形內的測試用。 */
export interface Prepared {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** 第一個是外框，其餘是洞；每個環 [x0, z0, x1, z1, …] */
  rings: Float64Array[];
}

/** 經緯度多邊形 → 場景座標；shrink＝往 (cx, cz) 縮放 k 倍（行政區薄片之間的細縫）。 */
export function prepare(mp: MultiPolygonCoords, shrink?: { cx: number; cz: number; k: number }): Prepared[] {
  return mp
    .filter((poly) => poly.length && poly[0].length >= 4)
    .map((poly) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      const rings = poly.map((ring) => {
        const out = new Float64Array(ring.length * 2);
        ring.forEach(([lon, lat], i) => {
          let [x, z] = project(lon, lat);
          if (shrink) {
            x = shrink.cx + (x - shrink.cx) * shrink.k;
            z = shrink.cz + (z - shrink.cz) * shrink.k;
          }
          out[i * 2] = x;
          out[i * 2 + 1] = z;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        });
        return out;
      });
      return { minX, maxX, minZ, maxZ, rings };
    });
}

function inRing(x: number, z: number, r: Float64Array): boolean {
  let c = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2];
    const zi = r[i * 2 + 1];
    const xj = r[j * 2];
    const zj = r[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** (x, z) 在不在這些多邊形裡（洞不算）。 */
export function inside(x: number, z: number, polys: Prepared[]): boolean {
  for (const p of polys) {
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    if (!inRing(x, z, p.rings[0])) continue;
    let hole = false;
    for (let k = 1; k < p.rings.length && !hole; k++) hole = inRing(x, z, p.rings[k]);
    if (!hole) return true;
  }
  return false;
}
