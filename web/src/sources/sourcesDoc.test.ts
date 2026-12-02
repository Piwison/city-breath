// 6.5 來源清單：repo 根目錄的 SOURCES.md 與「關於與資料來源」同一個來源（meta.json、basemap.json 的 sources），
// 用測試比對、不手寫兩份。資料或套件換了，在 web/ 跑 `npm run sources` 重新產生 SOURCES.md。
import { describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import monthsJson from "../../public/data/months.json";
import fontLicense from "../../public/fonts/OFL.txt?raw";
import lockJson from "../../package-lock.json";
import docsSources from "../../../docs/sources.md?raw";
import licenseText from "../../../LICENSE?raw";
import readme from "../../../README.md?raw";
import { aboutSources } from "../data/about";
import type { BasemapFile, MetaFile, MonthsFile } from "../data/types";
import { FONTS, monthRanges, runtimePackages, sourcesDoc, type LockFile } from "./sourcesDoc";

const basemap = basemapJson as unknown as BasemapFile;
const months = (monthsJson as unknown as MonthsFile).months;
const lock = lockJson as unknown as LockFile;
const metaFiles = import.meta.glob<MetaFile>("../../public/data/*/meta.json", { import: "default", eager: true });
const metas = Object.fromEntries(Object.values(metaFiles).map((m) => [m.month, m]));
const doc = sourcesDoc({ months, metas, basemap, lock });

describe("SOURCES.md", () => {
  it("和產生的內容逐字相同（不同就在 web/ 跑 npm run sources）", async () => {
    await expect(doc).toMatchFileSnapshot("../../../SOURCES.md");
  });

  it("每個月份的關於頁列出的每一個來源（名稱、連結、機關、授權）都在清單裡", () => {
    for (const m of months) {
      const s = aboutSources(metas[m], basemap);
      for (const r of [...s.month, ...s.basemap]) {
        expect(doc, `${m}：${r.name}`).toContain(`[${r.name.replace(/\|/g, "／")}](${r.href})`);
        expect(doc).toContain(r.publisher);
        expect(doc).toContain(r.license.replace(/\|/g, "／"));
      }
    }
  });

  it("網站用到的套件都查得到授權", () => {
    const pkgs = runtimePackages(lock);
    expect(pkgs.length).toBeGreaterThan(10);
    expect(pkgs.filter((p) => !p.license).map((p) => p.name)).toEqual([]);
    // 直接相依的套件一定在
    for (const name of ["react", "react-dom", "three", "@react-three/fiber", "@react-three/drei"])
      expect(pkgs.some((p) => p.name === name)).toBe(true);
    // 開發用的不列
    for (const name of ["vite", "vitest", "typescript", "@playwright/test"]) expect(pkgs.some((p) => p.name === name)).toBe(false);
  });

  it("字型的授權和 docs/sources.md、授權全文一致", () => {
    for (const f of FONTS) expect(docsSources).toContain(f.license);
    expect(fontLicense).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("LICENSE 是 Apache License 2.0 全文，README 提到程式碼與資料的授權", () => {
    expect(licenseText).toContain("Apache License\n                           Version 2.0, January 2004");
    expect(licenseText).toContain("END OF TERMS AND CONDITIONS");
    expect(licenseText).toContain("Copyright 2026 Piwi");
    expect(readme).toContain("Apache License 2.0");
    expect(readme).toContain("SOURCES.md");
  });
});

describe("monthRanges", () => {
  const all = ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02"];
  it("連續的月份寫成區段，不連續的分開", () => {
    expect(monthRanges(all, all)).toBe("2025-10～2026-02");
    expect(monthRanges(["2025-10", "2025-11", "2026-01"], all)).toBe("2025-10～2025-11、2026-01");
    expect(monthRanges(["2025-12"], all)).toBe("2025-12");
    expect(monthRanges([], all)).toBe("");
  });
});
