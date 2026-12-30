import { describe, expect, it } from "vitest";
import html from "../../index.html?raw";
import { pageTitle, SITE_TITLE } from "./pageTitle";

const s = (id: string) => ({ a: "市政府", b: "台北車站" })[id] ?? "";
const d = () => "大安區";

describe("分頁標題", () => {
  it("首頁和 index.html 的 <title> 一樣", () => {
    expect(html).toContain(`<title>${SITE_TITLE}</title>`);
    expect(pageTitle({ kind: "none" }, s, d, null)).toBe(SITE_TITLE);
  });
  it("開著卡時寫那張卡；搭乘行進中寫路線", () => {
    expect(pageTitle({ kind: "station", id: "a" }, s, d, null)).toBe("市政府｜城市呼吸");
    expect(pageTitle({ kind: "district", id: "x" }, s, d, null)).toBe("大安區｜城市呼吸");
    expect(pageTitle({ kind: "commute", o: "a", d: "b", h: 8 }, s, d, null)).toBe("市政府 → 台北車站｜城市呼吸");
    expect(pageTitle({ kind: "aim", o: "a", stage: "bar" }, s, d, null)).toBe("從市政府拉一條通勤線｜城市呼吸");
    expect(pageTitle({ kind: "crown" }, s, d, null)).toBe("這個時段最忙｜城市呼吸");
    expect(pageTitle({ kind: "badges" }, s, d, null)).toBe("城市徽章｜城市呼吸");
    expect(pageTitle({ kind: "none" }, s, d, "板南線")).toBe("搭板南線｜城市呼吸");
    expect(pageTitle({ kind: "station", id: "a" }, s, d, "板南線")).toBe("市政府｜城市呼吸");
  });
});
