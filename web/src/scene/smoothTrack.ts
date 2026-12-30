// 把軌道的折線修順（8.8）：原始資料每 100–300 公尺一個點，近看轉角很尖，還有二、三十公尺的小抖動。
// 做法：沿線每隔一小段取樣，和前後各約 200 公尺加權平均（高斯），再把幾乎在一條直線上的點拿掉。
// 每一點離原始軌道不超過 MAX_SHIFT（60 公尺）；兩端不動。純函式，全景的路線、列車與搭乘的鏡頭用同一條線。

export interface TrackPoint {
  x: number;
  z: number;
  /** 所在區的索引（TrackView.di；−1＝不在有車站的區） */
  di: number;
}

/** 取樣間距與平滑的範圍（場景單位；1 單位約 424 公尺）。 */
const STEP = 0.06;
const SIGMA = 0.24;
/** 離原始軌道最多多遠：60 公尺。 */
export const MAX_SHIFT = 60 / 424;
/** 拿掉中間點後，線最多偏這麼多（約 0.6 公尺，看不出來）。 */
const SIMPLIFY = 0.0015;

/** 拿掉重複的點（資料接縫會有兩個一樣的點）。 */
function distinct(points: readonly TrackPoint[]): TrackPoint[] {
  return points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 1e-4);
}

/** Douglas–Peucker：保留頭尾與離弦超過 eps 的點；區換了的點也留著（那裡高度可能不同）。 */
function simplify(p: TrackPoint[], eps: number): TrackPoint[] {
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const dx = p[b].x - p[a].x;
    const dz = p[b].z - p[a].z;
    const l = Math.hypot(dx, dz) || 1;
    let worst = eps;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i].x - p[a].x) * dz - (p[i].z - p[a].z) * dx) / l;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  return p.filter((q, i) => keep[i] || (i > 0 && q.di !== p[i - 1].di));
}

/** 修順一條折線；兩點以下原樣回傳。 */
export function smoothTrack(points: readonly TrackPoint[]): TrackPoint[] {
  const src = distinct(points);
  if (src.length < 3) return src;
  const cum = [0];
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i].x - src[i - 1].x, src[i].z - src[i - 1].z));
  const len = cum[cum.length - 1];
  const n = Math.max(2, Math.round(len / STEP));
  const h = len / n;
  // 等距取樣
  const raw: TrackPoint[] = [];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const s = i === n ? len : i * h;
    while (k < src.length - 2 && cum[k + 1] < s) k++;
    const f = (s - cum[k]) / (cum[k + 1] - cum[k]);
    raw.push({ x: src[k].x + (src[k + 1].x - src[k].x) * f, z: src[k].z + (src[k + 1].z - src[k].z) * f, di: f < 0.5 ? src[k].di : src[k + 1].di });
  }
  // 兩端外面用點對稱延伸（P(−s)＝2·P(0)−P(s)），平均後端點剛好不動
  const at = (i: number): [number, number] => {
    if (i < 0) {
      const m = raw[Math.min(n, -i)];
      return [2 * raw[0].x - m.x, 2 * raw[0].z - m.z];
    }
    if (i > n) {
      const m = raw[Math.max(0, 2 * n - i)];
      return [2 * raw[n].x - m.x, 2 * raw[n].z - m.z];
    }
    return [raw[i].x, raw[i].z];
  };
  const r = Math.min(n, Math.ceil((3 * SIGMA) / h));
  const w = Array.from({ length: r + 1 }, (_, j) => Math.exp(-((j * h) ** 2) / (2 * SIGMA ** 2)));
  const total = w[0] + 2 * w.slice(1).reduce((a, b) => a + b, 0);
  const smooth = raw.map((p, i): TrackPoint => {
    let x = p.x * w[0];
    let z = p.z * w[0];
    for (let j = 1; j <= r; j++) {
      const [ax, az] = at(i - j);
      const [bx, bz] = at(i + j);
      x += (ax + bx) * w[j];
      z += (az + bz) * w[j];
    }
    x = x / total - p.x;
    z = z / total - p.z;
    const d = Math.hypot(x, z);
    const c = d > MAX_SHIFT ? MAX_SHIFT / d : 1;
    return { x: p.x + x * c, z: p.z + z * c, di: p.di };
  });
  return simplify(smooth, SIMPLIFY);
}
