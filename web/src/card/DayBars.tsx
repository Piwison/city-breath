// 整天 24 格的長條（車站卡，3.12）：選一個小時看。3.26 起是一根滑桿，不是 24 顆按鈕——
// 鍵盤只占一個 Tab 停點、←→ 換小時（Home／End 到頭尾）；手指或滑鼠點一下、或在上面左右滑都能換。
// 上下滑留給卡片捲動（touch-action: pan-y），所以一碰到不馬上換，點完或確定是左右滑才換。
import { useRef, type KeyboardEvent, type PointerEvent } from "react";

/** 左右移動超過這麼多 px 才當成滑動換小時（不是點、也不是要捲卡片）。 */
const SLOP = 6;

/** 長條的高度比例：當天最大值為 1；有人但很少時留一點看得到的高度；停止營運為 null。 */
export function barRatios(series: readonly (number | null)[]): (number | null)[] {
  const max = Math.max(1, ...series.map((v) => v ?? 0));
  return series.map((v) => (v === null ? null : Math.max(0.04, v / max)));
}

/** 橫向位置（0–1）落在第幾個小時。 */
export const hourAt = (ratio: number): number => Math.min(23, Math.max(0, Math.floor(ratio * 24)));

/** 方向鍵 → 新的小時；不是這裡管的鍵回傳 null。頭尾不相接。 */
export function hourKey(key: string, hour: number): number | null {
  if (key === "ArrowRight" || key === "ArrowUp") return Math.min(23, hour + 1);
  if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(0, hour - 1);
  if (key === "Home") return 0;
  if (key === "End") return 23;
  return null;
}

export interface DayBarsProps {
  /** 24 格；null＝停止營運 */
  series: readonly (number | null)[];
  hour: number;
  /** 這張圖是什麼（螢幕閱讀器） */
  label: string;
  /** 那一格念什麼，例如「8 點 3,082 人」 */
  valueText: (hour: number) => string;
  onPick: (hour: number) => void;
}

export function DayBars({ series, hour, label, valueText, onPick }: DayBarsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; active: boolean } | null>(null);
  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const h = hourAt((clientX - r.left) / r.width);
    if (h !== hour) onPick(h);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.active) {
      if (Math.abs(e.clientX - d.x) < SLOP) return;
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    pick(e.clientX);
  };
  const end = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const key = (e: KeyboardEvent) => {
    const h = hourKey(e.key, hour);
    if (h === null) return;
    e.preventDefault();
    if (h !== hour) onPick(h);
  };
  return (
    <div
      ref={ref}
      className="card-spark"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={23}
      aria-valuenow={hour}
      aria-valuetext={valueText(hour)}
      onClick={(e) => pick(e.clientX)}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, active: false };
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={key}
    >
      {barRatios(series).map((r, h) => (
        <span key={h} data-on={h === hour ? "" : undefined} data-off={r === null ? "" : undefined}>
          <i style={{ transform: `scaleY(${r ?? 0})` }} />
        </span>
      ))}
    </div>
  );
}
