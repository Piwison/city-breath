// 畫質跟著裝置走（AD-6：DPR ≤ 2、中階手機 30 fps 以上）。6.8 起是五階，從最清楚的開始，實測太慢才一階一階往下：
//   full 2 → full 1.5 → lite 1.5 → lite 1.25 → lite 1
// full：圓角積木（每棟 108 個三角形）、樹冠＋樹幹；lite：方塊（12 個三角形）、只有樹冠、樹少四成。數字是解析度上限（DPR）。
// 先降解析度再換造型：降解析度看不太出來，換造型看得出來。
//
// 一開始猜一次（deviceTier）：只有瀏覽器也回報記憶體時才看核心數。Safari 沒有 deviceMemory，而且為了防指紋，
// 少於 8 核一律回報 4（WebKit NavigatorBase.cpp），所有 iPhone 都是 4；6.8 之前它們因此都被當成低階手機、只畫 1.5 倍。
// 之後一段一段量（QualityGovernor，一段 90 格或 4 秒）：
// - 夠順（GOOD_FPS 以上）就停在這一階。
// - 降了解析度卻沒有變順，表示慢的不是解析度（例如低耗電模式把網頁鎖在 30 fps）：還過得去就退回上一階，真的慢才換低階造型。
// - 停下來之後還是一直看著：連續兩次低於 MIN_FPS（手機變熱、畫面變重）就再往下一階。不會自己升回去，免得來回跳。
import { useFrame } from "@react-three/fiber";
import { useRef, useSyncExternalStore } from "react";

export type Tier = "full" | "lite";

export interface Level {
  tier: Tier;
  /** 解析度上限（DPR） */
  dpr: number;
}

export const LEVELS: readonly Level[] = [
  { tier: "full", dpr: 2 },
  { tier: "full", dpr: 1.5 },
  { tier: "lite", dpr: 1.5 },
  { tier: "lite", dpr: 1.25 },
  { tier: "lite", dpr: 1 },
];
const FIRST_LITE = LEVELS.findIndex((l) => l.tier === "lite");

export interface DeviceInfo {
  /** navigator.hardwareConcurrency */
  cores?: number;
  /** navigator.deviceMemory（GB，Chrome 才有；Safari、Firefox 沒有） */
  memory?: number;
}

/** 依裝置規格猜造型：記憶體 4 GB 以下，或（知道記憶體時）4 核以下＝lite。不知道記憶體就當 full，靠實測降。 */
export function deviceTier({ cores, memory }: DeviceInfo): Tier {
  if (!memory) return "full";
  if (memory <= 4) return "lite";
  return cores !== undefined && cores > 0 && cores <= 4 ? "lite" : "full";
}

/** 到這個 fps 就不再往下降。 */
export const GOOD_FPS = 45;
/** 低於這個才算真的慢（目標 30 fps，留一點餘裕）。 */
export const MIN_FPS = 26;
/** 降一階解析度至少要快這麼多（倍），不然就是慢在別的地方。 */
export const MIN_GAIN = 1.08;

/** 這一階在這支手機上實際的解析度。 */
const dprAt = (level: number, deviceDpr: number) => Math.min(LEVELS[level].dpr, deviceDpr);

/** 往下一個真的有差別的階；已經是最低就是 null。 */
export function lowerLevel(level: number, deviceDpr: number): number | null {
  for (let i = level + 1; i < LEVELS.length; i++)
    if (LEVELS[i].tier !== LEVELS[level].tier || dprAt(i, deviceDpr) < dprAt(level, deviceDpr)) return i;
  return null;
}

/** 量完一段的結果：接下來用哪一階、還要不要繼續調。prev＝上一階量到的（剛開始是 null）。 */
export function decide(
  level: number,
  fps: number,
  prev: { level: number; fps: number } | null,
  deviceDpr: number,
): { level: number; done: boolean } {
  if (fps >= GOOD_FPS) return { level, done: true };
  if (prev && LEVELS[prev.level].tier === LEVELS[level].tier && fps < prev.fps * MIN_GAIN) {
    if (fps >= MIN_FPS || level >= FIRST_LITE) return { level: prev.level, done: true };
    return { level: FIRST_LITE, done: false };
  }
  const next = lowerLevel(level, deviceDpr);
  return next === null ? { level, done: true } : { level: next, done: false };
}

/** 一段時間的每格秒數 → 平均 fps。最長的 5%（至少一格）不算：切換分頁、一次性的卡頓不代表這支手機慢；每格都長才是。 */
export function averageFps(frameSeconds: readonly number[]): number | null {
  const s = frameSeconds.filter((v) => v > 0).sort((a, b) => a - b);
  const ok = s.slice(0, s.length - Math.ceil(s.length * 0.05));
  return ok.length ? ok.length / ok.reduce((a, b) => a + b, 0) : null;
}

function initialLevel(): number {
  if (typeof navigator === "undefined") return 0;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return deviceTier({ cores: nav.hardwareConcurrency, memory: nav.deviceMemory }) === "lite" ? FIRST_LITE : 0;
}

// 等級是畫面效能設定，不是畫面狀態（不進網址、不保存）；模組層一份，Canvas 內外都讀得到
let level = initialLevel();
const listeners = new Set<() => void>();
function setLevel(next: number) {
  if (next === level) return;
  level = next;
  for (const fn of listeners) fn();
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** 目前的造型等級。 */
export function useTier(): Tier {
  const read = () => LEVELS[level].tier;
  return useSyncExternalStore(subscribe, read, read);
}

/** 目前的解析度上限（SceneCanvas 用）。 */
export function useMaxDpr(): number {
  const read = () => LEVELS[level].dpr;
  return useSyncExternalStore(subscribe, read, read);
}

/** 一段量 90 格；很慢的手機不等那麼久，滿 4 秒就算。換階之後先略過 30 格或 2 秒（著色器編譯、重建造型）。 */
const WARMUP = { frames: 30, seconds: 2 };
const SAMPLE = { frames: 90, seconds: 4 };
const full = (n: number, seconds: number, of: { frames: number; seconds: number }) => n >= of.frames || seconds >= of.seconds;

/**
 * 掛在畫布裡：量每一段的平均 fps，照 decide() 換階。
 * 自動化瀏覽器（navigator.webdriver，例如截圖與冒煙測試的軟體繪圖約 1–5 fps）不量，免得截圖都變低階。
 */
export function QualityGovernor() {
  const m = useRef({ warm: false, frames: [] as number[], seconds: 0, prev: null as { level: number; fps: number } | null, done: false, slow: 0 });
  const off = typeof navigator !== "undefined" && navigator.webdriver;
  useFrame((_, dt) => {
    if (off || document.visibilityState !== "visible") return;
    const s = m.current;
    s.frames.push(dt);
    s.seconds += dt;
    if (!full(s.frames.length, s.seconds, s.warm ? SAMPLE : WARMUP)) return;
    const fps = s.warm ? averageFps(s.frames) : null;
    s.warm = true;
    s.frames = [];
    s.seconds = 0;
    if (fps === null) return;
    if (s.done) {
      // 已經停在這一階：連續兩段都太慢才再往下
      s.slow = fps < MIN_FPS ? s.slow + 1 : 0;
      if (s.slow < 2) return;
      s.done = false;
      s.prev = null;
      s.slow = 0;
    }
    const from = level;
    const next = decide(from, fps, s.prev, window.devicePixelRatio || 1);
    s.prev = { level: from, fps };
    s.done = next.done;
    if (next.level !== from) {
      s.warm = false;
      setLevel(next.level);
    }
  });
  return null;
}
