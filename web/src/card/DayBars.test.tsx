import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { barRatios, DayBars, hourAt, hourKey } from "./DayBars";

describe("整天長條", () => {
  it("高度：當天最大為 1；有人但很少時留一點；停止營運是 null（和 0 分得出來）", () => {
    expect(barRatios([null, 0, 50, 200])).toEqual([null, 0.04, 0.25, 1]);
  });
  it("位置 → 小時：左緣 0 點、右緣 23 點，滑出去停在頭尾", () => {
    expect([-0.2, 0, 0.041, 0.042, 0.5, 0.999, 1, 1.4].map(hourAt)).toEqual([0, 0, 0, 1, 12, 23, 23, 23]);
  });
  it("鍵盤：方向鍵一次一小時、Home／End 到頭尾、頭尾不相接；其他鍵不管", () => {
    expect(hourKey("ArrowRight", 8)).toBe(9);
    expect(hourKey("ArrowLeft", 8)).toBe(7);
    expect(hourKey("ArrowLeft", 0)).toBe(0);
    expect(hourKey("ArrowRight", 23)).toBe(23);
    expect(hourKey("Home", 8)).toBe(0);
    expect(hourKey("End", 8)).toBe(23);
    expect(hourKey("Tab", 8)).toBeNull();
    expect(hourKey("Enter", 8)).toBeNull();
  });
  it("只有一個停點：一根滑桿，念得到是幾點、幾人；裡面沒有按鈕", () => {
    const html = renderToStaticMarkup(
      <DayBars series={Array.from({ length: 24 }, (_, h) => (h < 6 ? null : h * 10))} hour={8} label="平日整天每小時進出人數" valueText={(h) => `${h} 點 80 人`} onPick={() => {}} />,
    );
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuenow="8"');
    expect(html).toContain('aria-valuetext="8 點 80 人"');
    expect(html).not.toContain("<button");
    expect(html.match(/<span/g)).toHaveLength(24);
    expect(html.match(/data-off/g)).toHaveLength(6);
  });
});
