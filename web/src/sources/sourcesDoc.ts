// repo 根目錄的來源清單 SOURCES.md（6.5）：資料、底圖、字型、套件的出處與授權。
// 資料與底圖兩節和網站「關於與資料來源」（3.17）用同一個函式（data/about.ts 的 aboutSources）、同一份資料
// （各月份 meta.json 與 basemap.json 的 sources），不手寫第二份；套件一節從 web/package-lock.json 讀。
// 這個模組只給 sourcesDoc.test.ts 用（不進網站分包）：測試把產生的文字和 SOURCES.md 逐字比對，
// 資料或套件換了就要在 web/ 跑 `npm run sources` 重新產生。
import { aboutSources, type SourceRow } from "../data/about";
import type { BasemapFile, MetaFile } from "../data/types";

/** package-lock.json 裡用得到的部分。 */
export interface LockFile {
  packages: Record<string, { version?: string; license?: string; dev?: boolean; devOptional?: boolean }>;
}

/** 字型（docs/sources.md「字型」；授權全文 web/public/fonts/OFL.txt）。 */
export const FONTS = [
  {
    name: "Manrope（400、700）基本拉丁與數字子集",
    use: "分享圖與連結預覽圖的數字與英文（--font-num）",
    files: "web/public/fonts/manrope-num-400.woff2、manrope-num-700.woff2；授權全文 web/public/fonts/OFL.txt",
    origin: "The Manrope Project Authors（https://github.com/sharanda/manrope），經 npm 套件 @fontsource/manrope",
    license: "SIL Open Font License 1.1",
  },
] as const;

/**
 * package-lock 沒寫授權的套件：照套件自己的 LICENSE 檔補（有人核對過才加進來）。
 * 測試會擋「網站用到、卻查不到授權」的套件。
 */
export const LICENSE_OVERRIDES: Record<string, string> = {
  // node_modules/webgl-constants/LICENSE：MIT License, Copyright (c) 2019 Tim van Scherpenzeel
  "webgl-constants": "MIT（package.json 沒寫，照套件的 LICENSE 檔）",
};

export interface PackageRow {
  name: string;
  version: string;
  license: string;
}

/** 網站執行時用得到的套件（package-lock 裡不是開發用的），依名稱排序；巢狀的同名套件各列一次。 */
export function runtimePackages(lock: LockFile): PackageRow[] {
  const rows: PackageRow[] = [];
  for (const [path, p] of Object.entries(lock.packages)) {
    if (!path || p.dev || p.devOptional) continue;
    const name = path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
    rows.push({ name, version: p.version ?? "", license: p.license ?? LICENSE_OVERRIDES[name] ?? "" });
  }
  const seen = new Set<string>();
  return rows
    .sort((a, b) => (a.name === b.name ? a.version.localeCompare(b.version) : a.name < b.name ? -1 : 1))
    .filter((r) => {
      const k = `${r.name}@${r.version}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/** 一串月份（YYYY-MM，已排序）寫成連續的區段：「2025-10～2025-12、2026-02」。 */
export function monthRanges(months: readonly string[], all: readonly string[]): string {
  const idx = months.map((m) => all.indexOf(m)).filter((i) => i >= 0).sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < idx.length; i++) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    parts.push(i === j ? all[idx[i]] : `${all[idx[i]]}～${all[idx[j]]}`);
    i = j;
  }
  return parts.join("、");
}

/** 表格裡的字：| 與換行不能出現。 */
const cell = (s: string) => s.replace(/\|/g, "／").replace(/\s*\n\s*/g, " ");
const link = (r: SourceRow) => `[${cell(r.name)}](${r.href})`;

export interface SourcesInput {
  /** months.json 的月份（照順序） */
  months: readonly string[];
  /** 每個月份的 meta.json（鍵是月份） */
  metas: Record<string, Pick<MetaFile, "sources">>;
  basemap: Pick<BasemapFile, "sources" | "notes">;
  lock: LockFile;
}

/** 產生 SOURCES.md 全文。 */
export function sourcesDoc({ months, metas, basemap, lock }: SourcesInput): string {
  // 每個月份各跑一次關於頁的同一個函式，再依「名稱＋網址」合併，記下用到的月份
  const month = new Map<string, { row: SourceRow; months: string[] }>();
  const base = new Map<string, SourceRow>();
  for (const m of months) {
    const meta = metas[m];
    if (!meta) throw new Error(`沒有 ${m} 的 meta.json`);
    const s = aboutSources(meta, basemap);
    for (const r of s.month) {
      const e = month.get(r.key);
      if (e) e.months.push(m);
      else month.set(r.key, { row: r, months: [m] });
    }
    for (const r of s.basemap) if (!base.has(r.key) && !month.has(r.key)) base.set(r.key, r);
  }
  // 底圖裡也在某個月份資料出現過的來源，只列在資料那一節（和關於頁一樣，兩邊都有的只列一次）
  for (const k of month.keys()) base.delete(k);

  const out: string[] = [];
  out.push("# 來源清單");
  out.push("");
  out.push(
    "<!-- 這份檔案由 web/src/sources/sourcesDoc.ts 產生，不要手改：在 web/ 跑 `npm run sources` 重新產生（`npm test` 會逐字比對）。 -->",
  );
  out.push("");
  out.push(
    "城市呼吸用到的資料、底圖、字型與套件，以及它們的出處與授權。本專案的程式碼以 Apache License 2.0 授權（見 [LICENSE](LICENSE)）；下面列的資料、字型與套件各自照它們原本的授權，不因此改變。",
  );
  out.push("");
  out.push(
    "資料與底圖兩節和網站「關於與資料來源」的來源清單出自同一份資料：`web/public/data/{月份}/meta.json` 與 `web/public/data/basemap.json` 的 `sources`（AD-1）。取得日期與檔案的 sha256 記在那兩個檔裡。",
  );
  out.push("");
  out.push(`## 資料（每月，${monthRanges(months, months)}）`);
  out.push("");
  out.push("| 資料集 | 提供機關 | 授權 | 用到的月份 |");
  out.push("| --- | --- | --- | --- |");
  for (const { row, months: ms } of month.values())
    out.push(`| ${link(row)} | ${cell(row.publisher)} | ${cell(row.license)} | ${monthRanges(ms, months)} |`);
  out.push("");
  out.push("## 底圖（不分月份）");
  out.push("");
  out.push("| 資料集 | 提供機關 | 授權 | 備註 |");
  out.push("| --- | --- | --- | --- |");
  for (const r of base.values())
    out.push(`| ${link(r)} | ${cell(r.publisher)} | ${cell(r.license)} | ${r.missing ? cell(`這一版沒有用到${r.note ? `：${r.note}` : ""}`) : ""} |`);
  if (basemap.notes.length) {
    out.push("");
    out.push("底圖的附註（`basemap.json` 的 `notes`）：");
    out.push("");
    for (const n of basemap.notes) out.push(`- ${n}`);
  }
  out.push("");
  out.push("## 字型");
  out.push("");
  out.push("| 字型 | 用在哪裡 | 檔案 | 來源 | 授權 |");
  out.push("| --- | --- | --- | --- | --- |");
  for (const f of FONTS) out.push(`| ${f.name} | ${f.use} | ${f.files} | ${f.origin} | ${f.license} |`);
  out.push("");
  out.push(
    "中文用使用者裝置的系統字型，不隨網站發布。網站圖示與連結預覽圖是本專案自己畫的（細節與重新產生的方法見 [docs/sources.md](docs/sources.md)）。",
  );
  out.push("");
  const pkgs = runtimePackages(lock);
  out.push(`## 套件（網站用到的 npm 套件，${pkgs.length} 個）`);
  out.push("");
  out.push(
    "從 `web/package-lock.json` 讀出（不含只在開發、測試與建置時用的套件）；授權是各套件 `package.json` 自己寫的。彙總管線（`pipeline/`，Python）的套件只在產生資料時用，不隨網站發布，不列在這裡。",
  );
  out.push("");
  out.push("| 套件 | 版本 | 授權 |");
  out.push("| --- | --- | --- |");
  for (const p of pkgs) out.push(`| ${cell(p.name)} | ${p.version} | ${cell(p.license)} |`);
  out.push("");
  return out.join("\n");
}
