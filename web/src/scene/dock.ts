// 寬的畫面小卡靠右（3.27）：桌機、橫放的平板，還有橫放的手機。卡片讓出整個下方，選到的站和它的流向留在左邊看得到。
// 這裡的條件與尺寸和 card.css、css/*.css 的 @media 是同一組（dock.test.ts 比對）。

interface Dock {
  /** 小卡多寬、離畫面邊緣多遠（px） */
  card: number;
  gap: number;
}

/** 桌機與橫放的平板：寬 1000、高 560 以上。 */
export const DOCK_WIDE = { minWidth: 1000, minHeight: 560, card: 400, gap: 16 } as const;
/** 橫放的手機：高 480 以下、寬 640 以上（底座排成一列的那個條件，再加寬度）。 */
export const DOCK_LANDSCAPE = { minWidth: 640, maxHeight: 480, card: 320, gap: 8 } as const;

/** 這個大小的畫面小卡怎麼靠右；null＝小卡在下方。 */
export function dockOf({ width, height }: { width: number; height: number }): Dock | null {
  if (width >= DOCK_WIDE.minWidth && height >= DOCK_WIDE.minHeight) return DOCK_WIDE;
  if (width > height && width >= DOCK_LANDSCAPE.minWidth && height <= DOCK_LANDSCAPE.maxHeight) return DOCK_LANDSCAPE;
  return null;
}

/** 小卡靠右時，畫面右邊被它佔走多少 px；小卡在下方時是 0。 */
export function dockWidth(size: { width: number; height: number }): number {
  const d = dockOf(size);
  return d ? d.card + 2 * d.gap : 0;
}

/** 這個視窗的小卡是不是靠右（卡片沒有兩段高度、不能拖）。 */
export const docked = () => typeof innerWidth === "number" && dockOf({ width: innerWidth, height: innerHeight }) !== null;
