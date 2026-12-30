// 影子（6.8）：陰影圖蓋多大、取樣圈多大、偏移多少、多久重畫一次，都只在這裡；Daylight.tsx 套用。純函式，有測試。
//
// 平地出現點狀雜紋的原因：陰影圖一格對到地面 0.15 單位（1024 格蓋住整個底座），原本取樣圈半徑 5 格＝0.76 單位，
// 太陽斜照時，平地上的一點會取到比自己更靠近光的地面，被當成在影子裡；three.js 又用雜訊轉動取樣圈，於是整片地都是點。
// 取樣圈縮到 1.5 格、偏移照陰影圖的格子大小與光的仰角算，平地就乾淨了，早晚的長影子也看得見。

/** 涵蓋整個底座（約 81 × 116 單位）要的一半寬度。 */
export const CITY_HALF = 78;
/** 搭乘時只蓋鏡頭前這一段：同一張陰影圖細五倍，兩旁樓房的影子是清楚的。 */
export const RIDE_HALF = 16;
/** 搭乘時陰影範圍的中心在鏡頭前方多遠。 */
export const RIDE_AHEAD = 9;
/** 中心離上次重畫的位置超過這麼多才重畫（搭乘約 2 秒一次）。 */
export const RIDE_STEP = 2.5;
/** 鏡頭低於這個高度才換成搭乘的範圍（上車、下車飛行途中用全城的）。 */
export const RIDE_BELOW = 6;

/** 光離中心多遠是 daylight.ts 的 orbit（160）；近遠平面要涵蓋整個底座。 */
export const SHADOW_NEAR = 1;
export const SHADOW_FAR = 420;

/** 播放中（光每格在動）陰影圖一秒最多重畫幾次；暫停時的變化馬上畫。 */
export const SHADOW_HZ = 20;

/** 取樣圈半徑（格）：陰影圖大一倍時多半格，影子邊緣一樣軟。 */
export const shadowRadius = (mapSize: number) => (mapSize >= 2048 ? 2 : 1.5);

/** 陰影圖一格是地面上的幾個場景單位。 */
export const texelOf = (half: number, mapSize: number) => (2 * half) / mapSize;

/**
 * 深度偏移（three.js 的 shadow.bias，負值）：一格的大小 × cot(光的仰角)。光越低，相鄰兩格的地面深度差越多，要讓越多。
 * sin＝光的方向的 y 分量；太低時（日出日落）夾在 0.12，免得影子離開物體太遠。
 */
export function shadowBias(half: number, mapSize: number, sin: number): number {
  const s = Math.min(1, Math.max(0.12, sin));
  const cot = Math.sqrt(1 - s * s) / s;
  return -(texelOf(half, mapSize) * Math.max(0.35, cot)) / (SHADOW_FAR - SHADOW_NEAR);
}

export type V3 = [number, number, number];

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * 把陰影範圍的中心對齊到陰影圖的格子（在光的座標裡）：範圍跟著鏡頭移動時，同一棟樓永遠落在同樣的格子邊界上，影子邊緣不閃。
 * dir＝從中心指向光的方向。
 */
export function snapCenter(center: V3, dir: V3, texel: number): V3 {
  const z = unit(dir);
  // 陰影相機的朝上是 +y（three.js lookAt）；光幾乎正上方時改用 z 軸，和 lookAt 的處理一樣
  const x = unit(Math.abs(z[1]) > 0.999 ? [1, 0, 0] : cross([0, 1, 0], z));
  const y = cross(z, x);
  const a = Math.round(dot(center, x) / texel) * texel;
  const b = Math.round(dot(center, y) / texel) * texel;
  const c = dot(center, z);
  return [0, 1, 2].map((i) => x[i] * a + y[i] * b + z[i] * c) as V3;
}

// ── 重畫的時機 ─────────────────────────────────────────────
// 陰影圖不會每格自動重畫。樓房的呼吸、站柱、抬起的區、雲、圖層開關等會改變影子的地方呼叫 markShadow()，
// 由畫布裡最後一個 useFrame（Daylight.tsx 的 ShadowGate）決定這一格要不要重畫。

let dirty = true;
let last = -Infinity;

/** 影子需要重畫。 */
export function markShadow(): void {
  dirty = true;
}

/** 這一格要不要重畫：有變化，而且（沒在播放，或離上次夠久）。要重畫就記下時間。now 是毫秒。 */
export function takeShadow(now: number, playing: boolean): boolean {
  if (!dirty) return false;
  // 減 1 毫秒：60 fps 的三格是 49.99 毫秒，不要因為小數差一點變成四格
  if (playing && now - last < 1000 / SHADOW_HZ - 1) return false;
  dirty = false;
  last = now;
  return true;
}
