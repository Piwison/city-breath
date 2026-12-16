// 音效（8.3，AD-24）：預設關閉；「⋯更多」的圖層打開音效時（使用者按的那一下）才建 AudioContext，WebAudio 合成，不載音檔。
// 只在使用者自己的動作之後響：打開開關時的一聲試聽、點到得主站解鎖徽章時的一串音（原型 sfx('gem')）。播放、換時段、皇冠跳站、
// 搭乘停靠這些自動發生的事都不出聲，所以減少動態時也不會有自動播放的聲音。音效開關是畫面狀態（state/view.ts 的 sound），不保存。
// 合成的頻率與長度是聲音的設計值，不是顏色或動畫時長，不走 token。

type Kind = "gem" | "toggle";

/** 每一種聲音的音符（Hz）：解鎖是往上的琶音，開關是兩個音的提示。 */
const NOTES: Record<Kind, number[]> = {
  gem: [660, 830, 990, 1320],
  toggle: [880, 1175],
};
/** 音符間隔、每個音的長度（秒）與最大音量。 */
const STEP = 0.09;
const LEN = 0.35;
const PEAK = 0.07;

let ctx: AudioContext | null = null;

type AudioCtor = typeof AudioContext;

function ctor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 打開音效（使用者按開關的那一下）：建 AudioContext 並響一聲試聽。不支援時什麼都不做。 */
export function enableSfx(): void {
  try {
    const C = ctor();
    if (!C) return;
    ctx ??= new C();
    if (ctx.state === "suspended") void ctx.resume();
    playSfx("toggle", true);
  } catch {
    ctx = null;
  }
}

/** 關掉音效：暫停 AudioContext（不再出聲；再打開時恢復）。 */
export function disableSfx(): void {
  try {
    if (ctx && ctx.state === "running") void ctx.suspend();
  } catch {
    // 忽略：關不掉也不影響畫面
  }
}

/** 響一聲。on＝音效開著（state/view.ts 的 sound）；關著、還沒建 AudioContext 時不做事。 */
export function playSfx(kind: Kind, on: boolean): void {
  if (!on || !ctx) return;
  try {
    const t = ctx.currentTime;
    NOTES[kind].forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      const t0 = t + i * STEP;
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(PEAK, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + LEN);
      o.connect(g).connect(ctx!.destination);
      o.start(t0);
      o.stop(t0 + LEN + 0.05);
    });
  } catch {
    // 忽略：聲音出不來不影響畫面
  }
}

/** 測試用：目前有沒有建過 AudioContext。 */
export function sfxReady(): boolean {
  return ctx !== null;
}
