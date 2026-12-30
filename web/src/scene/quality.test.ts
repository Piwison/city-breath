import { describe, expect, it } from "vitest";
import { averageFps, decide, deviceTier, GOOD_FPS, LEVELS, lowerLevel, MIN_FPS } from "./quality";

describe("deviceTier", () => {
  it("iPhone（Safari 一律回報 4 核、沒有記憶體資訊）是 full，不會被當成低階手機", () => {
    expect(deviceTier({ cores: 4 })).toBe("full");
    expect(deviceTier({ cores: 4, memory: undefined })).toBe("full");
  });
  it("知道記憶體時：4 GB 以下或 4 核以下是 lite", () => {
    expect(deviceTier({ cores: 8, memory: 4 })).toBe("lite");
    expect(deviceTier({ cores: 4, memory: 8 })).toBe("lite");
    expect(deviceTier({ cores: 8, memory: 8 })).toBe("full");
  });
  it("什麼都不知道就當 full，靠實測降", () => {
    expect(deviceTier({})).toBe("full");
    expect(deviceTier({ cores: 0, memory: 0 })).toBe("full");
  });
});

describe("lowerLevel", () => {
  it("一階一階往下，先降解析度再換造型，到最低是 null", () => {
    expect(LEVELS.map((_, i) => lowerLevel(i, 3))).toEqual([1, 2, 3, 4, null]);
  });
  it("裝置的解析度本來就低時，跳過沒有差別的階", () => {
    expect(lowerLevel(0, 1)).toBe(2);
    expect(lowerLevel(2, 1)).toBeNull();
    expect(lowerLevel(0, 1.5)).toBe(2);
  });
});

describe("decide", () => {
  /** 從某一階開始，用「這一階畫得多快」的函式跑到停下來，回傳走過的階。 */
  const run = (start: number, fpsAt: (level: number) => number, deviceDpr = 3) => {
    const path = [start];
    let prev: { level: number; fps: number } | null = null;
    for (let i = 0; i < 20; i++) {
      const level = path[path.length - 1];
      const fps = fpsAt(level);
      const next = decide(level, fps, prev, deviceDpr);
      if (next.level !== level) path.push(next.level);
      if (next.done) return path;
      prev = { level, fps };
    }
    throw new Error("沒有停下來");
  };

  it("夠順就停在最清楚的那一階", () => {
    expect(run(0, () => 60)).toEqual([0]);
    expect(run(0, () => GOOD_FPS)).toEqual([0]);
  });
  it("慢在解析度：降到夠順為止", () => {
    expect(run(0, (l) => [32, 50, 0, 0, 0][l])).toEqual([0, 1]);
    expect(run(0, (l) => [18, 26, 34, 46, 60][l])).toEqual([0, 1, 2, 3]);
  });
  it("低耗電模式鎖在 30 fps：降了沒有變快，退回最清楚的那一階", () => {
    expect(run(0, () => 30)).toEqual([0, 1, 0]);
  });
  it("真的慢、降解析度又沒用：直接換低階造型", () => {
    expect(run(0, (l) => [18, 18, 50, 50, 50][l])).toEqual([0, 1, 2]);
  });
  it("最低一階還是慢：停在最低，不會一直試", () => {
    expect(run(2, (l) => [0, 0, 12, 16, 20][l])).toEqual([2, 3, 4]);
    expect(run(4, () => MIN_FPS - 10)).toEqual([4]);
  });
});

describe("averageFps", () => {
  it("平均每秒幾格；切換分頁那種一次性的空白不算", () => {
    expect(averageFps(Array(90).fill(1 / 60))).toBeCloseTo(60);
    expect(averageFps([...Array(89).fill(1 / 60), 5])).toBeCloseTo(60);
    expect(averageFps([])).toBeNull();
  });
  it("每格都很長就是真的慢，要量得出來才降得下去", () => {
    expect(averageFps(Array(10).fill(0.4))).toBeCloseTo(2.5);
  });
});
