// 寬的畫面小卡靠右（3.27）：TS 與 CSS 是同一組條件與尺寸；選到的站落在左邊看得見的範圍正中間。
import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import cardCss from "../card/card.css?raw";
import { DOCK_LANDSCAPE, DOCK_WIDE, dockWidth } from "./dock";
import deckCss from "./css/deck.css?raw";
import hintsCss from "./css/hints.css?raw";
import pageCss from "./css/page.css?raw";
import rideCss from "./css/ride.css?raw";
import { lookAtArgs, sideShift } from "./Selection";

const WIDE = `(min-width: ${DOCK_WIDE.minWidth}px) and (min-height: ${DOCK_WIDE.minHeight}px)`;
const LOW = `(orientation: landscape) and (max-height: ${DOCK_LANDSCAPE.maxHeight}px) and (min-width: ${DOCK_LANDSCAPE.minWidth}px)`;

describe("寬的畫面小卡靠右", () => {
  it("直拿的手機與平板在下方；桌機、橫放的平板與手機靠右", () => {
    expect(dockWidth({ width: 390, height: 844 })).toBe(0);
    expect(dockWidth({ width: 820, height: 1180 })).toBe(0);
    expect(dockWidth({ width: 1180, height: 820 })).toBe(432);
    expect(dockWidth({ width: 1440, height: 900 })).toBe(432);
    expect(dockWidth({ width: 844, height: 340 })).toBe(336);
    expect(dockWidth({ width: 667, height: 331 })).toBe(336);
    // 很窄的橫放：左邊會剩不到一半，維持在下方
    expect(dockWidth({ width: 568, height: 320 })).toBe(0);
  });
  it("card.css 與場景的 CSS 用同一組條件與尺寸", () => {
    const rule = (media: string, d: { card: number; gap: number }) => `@media ${media} {\n  :root { --dock-card: ${d.card}px; --dock-gap: ${d.gap}px; }\n}`;
    expect(cardCss).toContain(rule(WIDE, DOCK_WIDE));
    expect(cardCss).toContain(rule(LOW, DOCK_LANDSCAPE));
    for (const css of [cardCss, deckCss, rideCss, hintsCss, pageCss]) expect(css).toContain(`@media ${WIDE}, ${LOW} {`);
  });
  it("選到的站在左邊剩下範圍的正中間；手機照舊（在畫面正中間、小卡之上）", () => {
    const at = (size: { width: number; height: number }) => {
      const narrow = size.width / size.height < 0.8;
      const args = lookAtArgs(5, -3, 42, narrow, sideShift(size, 38));
      const c = new PerspectiveCamera(38, size.width / size.height, 0.5, 900);
      c.position.set(args[0], args[1], args[2]);
      c.lookAt(args[3], args[4], args[5]);
      c.updateMatrixWorld();
      const p = new Vector3(5, 0, -3).project(c);
      return [(p.x * 0.5 + 0.5) * size.width, (-p.y * 0.5 + 0.5) * size.height];
    };
    const [dx, dy] = at({ width: 1440, height: 900 });
    expect(Math.abs(dx - (1440 - 432) / 2)).toBeLessThan(2);
    expect(Math.abs(dy - 450)).toBeLessThan(2);
    const [px, py] = at({ width: 390, height: 844 });
    expect(Math.abs(px - 195)).toBeLessThan(2);
    expect(py).toBeLessThan(844 * 0.4);
  });
});
