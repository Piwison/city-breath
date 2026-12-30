// 鏡頭怎麼擺才看得見一組站（3.27）：固定朝北、固定俯角，找最近、又能讓每個點都落在畫面可用範圍裡的鏡頭。純函式。
// 開場與「回到全景」用它框住全部的站（homeArgs），拉一條通勤線時框住起站與五個目標環（Selection.tsx）。

export interface FrameWindow {
  width: number;
  height: number;
  /** 上、下、左右各被介面佔掉多少 px */
  top: number;
  bottom: number;
  side: number;
  /** 右邊另外被佔掉多少 px（寬螢幕靠右的小卡，dock.ts） */
  right?: number;
}

/** 場景裡的一點：x、z，和離底面多高（不寫＝0；站珠在柱頂上，比腳下那一點在畫面上高 20–30px）。 */
export type Spot = readonly [x: number, z: number, y?: number];

/** 俯角：0＝正上方往下看。和選站時的鏡頭相同（Selection.tsx lookAtArgs 的 0.72、0.70）。 */
export const FRAME_POLAR = Math.atan2(0.7, 0.72);

/** 場景裡的點投影到畫面（px，左上角是原點）；鏡頭離目標 (tx, tz) 為 d。 */
export function projectSpot([x, z, y = 0]: Spot, cam: { tx: number; tz: number; d: number }, w: { width: number; height: number }, fovDeg: number, polar: number = FRAME_POLAR) {
  const F = w.height / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const dz = z - cam.tz;
  const depth = cam.d - dz * Math.sin(polar) - y * Math.cos(polar);
  return { x: w.width / 2 + ((x - cam.tx) * F) / depth, y: w.height / 2 + ((dz * Math.cos(polar) - y * Math.sin(polar)) * F) / depth };
}

/** 只留最外圍的點（凸包，不看高度）：外圍都看得見，裡面的一定看得見；站有一百多個，這樣只要算十幾個。 */
export function outline(points: readonly Spot[]): Spot[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 4) return p;
  const half = (list: typeof p) => {
    const h: typeof p = [];
    for (const q of list) {
      while (h.length >= 2) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

/** setLookAt 的六個數：鏡頭位置、看著的點。 */
export type LookAt = [number, number, number, number, number, number];

interface Cam {
  tx: number;
  tz: number;
  d: number;
}

/** 這一點不能高過畫面的 y（開場的海平線）。 */
interface Keep {
  x: number;
  z: number;
  y: number;
}

interface Framed {
  cam: Cam;
  /** 全部放得下 */
  fits: boolean;
  /** 這組點在畫面上占多大（外框，px²） */
  area: number;
}

/** 離目標固定 d 時，把 points 移到可用範圍的正中間。 */
function centred(points: readonly Spot[], w: FrameWindow, fovDeg: number, d: number, polar: number, keep?: Keep): Framed {
  const mean = (k: 0 | 1) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2;
  const cam: Cam = { tx: mean(0), tz: mean(1), d };
  const right = w.width - (w.right ?? 0);
  const F = w.height / 2 / Math.tan((fovDeg * Math.PI) / 360);
  for (let i = 0; i < 40; i++) {
    // 有一點快到鏡頭後面了：這個距離一定放不下
    if (points.some(([, z, y = 0]) => d - (z - cam.tz) * Math.sin(polar) - y * Math.cos(polar) < d * 0.25)) return { cam, fits: false, area: 0 };
    const s = points.map((p) => projectSpot(p, cam, w, fovDeg, polar));
    const x0 = Math.min(...s.map((p) => p.x));
    const x1 = Math.max(...s.map((p) => p.x));
    const y0 = Math.min(...s.map((p) => p.y));
    const y1 = Math.max(...s.map((p) => p.y));
    const dx = (x0 + x1) / 2 - right / 2;
    let dy = (y0 + y1) / 2 - (w.top + w.height - w.bottom) / 2;
    if (keep) dy = Math.min(dy, projectSpot([keep.x, keep.z], cam, w, fovDeg, polar).y - keep.y);
    if (Math.abs(dx) + Math.abs(dy) < 0.5)
      return {
        cam,
        fits: x0 >= w.side - 1 && x1 <= right - w.side + 1 && y0 >= w.top - 1 && y1 <= w.height - w.bottom + 1,
        area: (x1 - x0) * (y1 - y0),
      };
    cam.tx += (dx * d) / F;
    cam.tz += (dy * d) / F / Math.cos(polar);
  }
  return { cam, fits: false, area: 0 };
}

/** 看得見 points 每一點、又最近的鏡頭：離目標不近於 min、不遠於 max（到 max 還放不下就用 max）。 */
function frame(points: readonly Spot[], w: FrameWindow, fovDeg: number, min: number, max: number, polar: number, keep?: Keep): Framed {
  let best = centred(points, w, fovDeg, min, polar, keep);
  if (!best.fits) {
    let lo = min;
    let hi = max;
    best = centred(points, w, fovDeg, max, polar, keep);
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      const r = centred(points, w, fovDeg, mid, polar, keep);
      if (r.fits) {
        hi = mid;
        best = r;
      } else lo = mid;
    }
  }
  return best;
}

const lookAt = ({ tx, tz, d }: Cam, polar: number): LookAt => [tx, d * Math.cos(polar), tz + d * Math.sin(polar), tx, 0, tz];

/** 看得見 all 裡每一點、又最近的鏡頭：回傳 setLookAt 的六個數。all 至少一個。 */
export function frameArgs(
  all: readonly Spot[],
  w: FrameWindow,
  fovDeg: number,
  min: number,
  max: number,
  polar: number = FRAME_POLAR,
): LookAt {
  return lookAt(frame(all, w, fovDeg, min, max, polar).cam, polar);
}

/** 開場的俯角（天光定案時的角度，2026-11-10）：看得到海平線與天色，也看得出建築的高。 */
export const HOME_POLAR = (40.1 * Math.PI) / 180;
/** 很高的手機俯一點（最多到 28°）：盆地是直的（淡水在北、新店在南），俯一點才填得滿上下。 */
const HOME_POLARS = [HOME_POLAR, ...[36, 32, 28].map((deg) => (deg * Math.PI) / 180)];
/**
 * 開場時留給介面的 px：上面「這個時段最忙」名牌、下面首頁底座；兩側留給最邊邊那站的皇冠（寬約 40px）。
 * sky：海平線至少在畫面上緣往下這麼多，看得到一段天空、太陽與月亮，才知道是一天裡的什麼時候。
 */
const HOME_WINDOW = { top: 68, bottom: 200, side: 24, sky: 108 };
/** 手機橫放（scene.css 同一個條件）：底座一列、名牌在左上角。 */
const HOME_WINDOW_LANDSCAPE = { top: 20, bottom: 108, side: 24, sky: 40 };

/**
 * 開場鏡頭（回到全景也是）：剛好看得見每一站與海平線、落在上下介面之間；螢幕多寬多高都一樣算。
 * 俯角挑城市在畫面上最大的那個，差不多大（3% 以內）就用天光定案的角度。horizon：底座北緣的 z（海平線）。
 */
export function homeArgs(points: readonly Spot[], horizon: number, size: { width: number; height: number }, fovDeg: number): LookAt {
  const low = size.width > size.height && size.height <= 480;
  const { sky, ...room } = low ? HOME_WINDOW_LANDSCAPE : HOME_WINDOW;
  const rim = outline(points);
  let best: { cam: Cam; polar: number; area: number } | null = null;
  for (const polar of HOME_POLARS) {
    const f = frame(rim, { width: size.width, height: size.height, ...room }, fovDeg, 60, 240, polar, { x: 0, z: horizon, y: sky });
    if (!best || f.area > best.area * 1.03) best = { cam: f.cam, polar, area: f.area };
  }
  return lookAt(best!.cam, best!.polar);
}

/** 鏡頭離目標多遠。 */
export const lookDistance = ([x, y, z, tx, ty, tz]: LookAt): number => Math.hypot(x - tx, y - ty, z - tz);
