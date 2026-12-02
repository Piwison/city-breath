// 6.5 鍵盤選行政區（deferred-work「行政區只能用指標選取」）：方向鍵換區、頭尾相接，Home／End；按鈕的名字說怎麼用。
// Tab 到才看得到、Enter 開卡、Esc 關卡回到這裡，由瀏覽器冒煙測試（web/e2e/keyboard.spec.ts）驗。
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import type { BasemapFile, DistrictsFile } from "../data/types";
import { baseView } from "../data/views";
import { DistrictKeys, districtKeysLabel, stepDistrict } from "./DistrictKeys";

const basemap = basemapJson as unknown as BasemapFile;
const districtsFile = Object.values(
  import.meta.glob<DistrictsFile>("../../public/data/*/districts.json", { import: "default", eager: true }),
).find((d) => d.month === basemap.stationsMonth)!;
const view = baseView(basemap, districtsFile);

describe("stepDistrict", () => {
  it("→／↓ 下一區、←／↑ 上一區，頭尾相接", () => {
    expect(stepDistrict("ArrowRight", 0, 3)).toBe(1);
    expect(stepDistrict("ArrowDown", 2, 3)).toBe(0);
    expect(stepDistrict("ArrowLeft", 0, 3)).toBe(2);
    expect(stepDistrict("ArrowUp", 1, 3)).toBe(0);
  });
  it("Home、End 到第一區、最後一區；其他鍵不處理", () => {
    expect(stepDistrict("Home", 2, 3)).toBe(0);
    expect(stepDistrict("End", 0, 3)).toBe(2);
    expect(stepDistrict("Enter", 0, 3)).toBeNull();
    expect(stepDistrict("a", 0, 3)).toBeNull();
    expect(stepDistrict("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("DistrictKeys", () => {
  it("一顆按鈕，名字說是哪一區與怎麼用；交出焦點給打開的卡片（data-hands-focus）", () => {
    const html = renderToStaticMarkup(<DistrictKeys districts={view.districts} />);
    const first = `${view.districts[0].label}區`;
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain(`aria-label="${districtKeysLabel(first)}"`);
    expect(html).toContain("data-hands-focus");
    expect(districtKeysLabel("大安區")).toBe("選行政區：大安區。左右方向鍵換區，Enter 打開這區的卡");
  });
  it("區照 basemap.json 的順序，每一區都在（21 區）", () => {
    expect(view.districts.length).toBe(basemap.districts.length);
    expect(view.districts.map((d) => d.id)).toEqual(basemap.districts.map((d) => d.id));
  });
});
