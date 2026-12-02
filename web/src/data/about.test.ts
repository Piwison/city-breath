// 3.17 關於與資料來源的純函式：來源清單只由 meta.json 與 basemap.json 的 sources 產生、程式裡沒有手寫的來源名稱、
// 和直覺不同的站（決定 15）、說明裡的區數與時段（決定 26）都由資料算。
import { describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import {
  aboutSources,
  boundaryNotes,
  branchLines,
  districtCoverage,
  primarySource,
  sourceHref,
  sourceLine,
  trainlessHours,
  unrecordedExits,
} from "./about";
import type { BasemapFile, DataSource, DistrictsFile, MetaFile, StationsFile } from "./types";

const basemap = basemapJson as unknown as BasemapFile;
const month = basemap.stationsMonth;
const glob = <T,>(files: Record<string, unknown>, name: string) => files[`../../public/data/${month}/${name}`] as T;
const meta = glob<MetaFile>(import.meta.glob("../../public/data/*/meta.json", { import: "default", eager: true }), "meta.json");
const districts = glob<DistrictsFile>(import.meta.glob("../../public/data/*/districts.json", { import: "default", eager: true }), "districts.json");
const stationsFile = glob<StationsFile>(import.meta.glob("../../public/data/*/stations.json", { import: "default", eager: true }), "stations.json");

const key = (s: Pick<DataSource, "name" | "url">) => `${s.name}|${s.url}`;

describe("來源清單（3.17）：只由 meta.json 與 basemap.json 的 sources 產生", () => {
  const list = aboutSources(meta, basemap);
  const rows = [...list.month, ...list.basemap];

  it("兩個檔的每一筆來源都列出、只列一次；這個月的資料照 meta.json 的順序", () => {
    const expected = [...new Set([...meta.sources, ...basemap.sources].map(key))];
    expect(rows.map((r) => r.key).sort()).toEqual([...expected].sort());
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    expect(list.month.map((r) => r.key)).toEqual(meta.sources.map(key));
    // meta 與 basemap 都有的（出入口座標、行政區界）只在「這個月的資料」列一次
    const both = basemap.sources.filter((s) => meta.sources.some((m) => key(m) === key(s)));
    expect(both.length).toBeGreaterThan(0);
    for (const s of both) expect(list.basemap.map((r) => r.key)).not.toContain(key(s));
  });

  it("名稱、機關、授權、取得日期都照資料檔原字", () => {
    for (const s of [...meta.sources, ...basemap.sources]) {
      const r = rows.find((x) => x.key === key(s))!;
      expect(r).toMatchObject({ name: s.name, publisher: s.publisher, license: s.license, retrieved: s.retrieved });
    }
  });

  it("連結挑資料集頁，不挑下載網址（meta 與 basemap 的 url／dataset 誰是頁面不一樣）", () => {
    for (const r of rows) {
      const s = [...meta.sources, ...basemap.sources].find((x) => key(x) === r.key)!;
      expect([s.url, s.dataset]).toContain(r.href);
      if (s.dataset && /\/download\b/.test(s.url)) expect(r.href).toBe(s.dataset);
      if (s.dataset && /\/download\b/.test(s.dataset)) expect(r.href).toBe(s.url);
    }
    expect(sourceHref({ url: "https://example.org/a.tif", dataset: "https://example.org/readme.html" })).toBe("https://example.org/readme.html");
    expect(sourceHref({ url: "https://example.org/api/x/download" })).toBe("https://example.org/api/x/download");
  });

  it("選用來源缺檔：照列並註明這一版沒有用到", () => {
    const missing = { name: "N", publisher: "P", url: "https://example.org/n", license: "L", retrieved: "", sha256: "", missing: true, note: "連不到" };
    const r = aboutSources({ sources: [] }, { sources: [missing] });
    expect(r.month).toEqual([]);
    expect(r.basemap[0]).toMatchObject({ name: "N", missing: true, note: "連不到", retrieved: "" });
  });

  it("主要資料是 meta.json 的 source 那一筆（每日分時 OD）", () => {
    expect(primarySource(meta)?.url).toBe(meta.source.url);
    expect(primarySource({ source: { ...meta.source, url: "https://nowhere" }, sources: meta.sources })).toBe(meta.sources[0]);
  });

  it("卡底一行：資料：YYYY 年 M 月・來源", () => {
    expect(sourceLine("2026-09")).toBe("資料：2026 年 9 月・來源");
  });
});

describe("程式裡沒有手寫的來源名稱（3.17 verify）", () => {
  // 會進建置的原始碼（不含測試）；註解拿掉再比（註解寫明出處是給維護的人看的）
  const sources = import.meta.glob(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true }) as Record<
    string,
    string
  >;
  const strip = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
  // 每筆來源的名稱與機關，以及名稱去掉括號、冒號後的主幹（例：「Copernicus DEM GLO-30」「臺北市水綠地圖集」）
  const core = (s: string) => s.split(/[（(：:]/)[0].trim();
  const needles = [
    ...new Set(
      [...meta.sources, ...basemap.sources].flatMap((s) => [s.name, core(s.name), s.publisher, core(s.publisher)]).filter((s) => s.length >= 4),
    ),
  ];

  it("web/src 的程式碼（不含註解與測試）找不到任何來源名稱或機關名", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    expect(needles).toContain("Copernicus DEM GLO-30");
    for (const [file, text] of Object.entries(sources)) {
      const code = strip(text);
      expect(
        needles.filter((n) => code.includes(n)),
        file,
      ).toEqual([]);
    }
  });

  it("擋得下：舊的圖層說明那種寫法會被抓到", () => {
    const code = strip('const s = "地形：Copernicus DEM GLO-30（ESA）"; // 臺北市河流');
    expect(needles.some((n) => code.includes(n))).toBe(true);
    expect(strip("// 臺北市河流").includes("臺北市河流")).toBe(false);
  });
});

describe("和直覺不同的站（決定 15）", () => {
  const notes = boundaryNotes(stationsFile.stations, districts.districts);
  const name = (id: string) => districts.districts.find((d) => d.id === id)!.name;

  it("中山站在大同區、信義安和站在大安區（站的區只讀 stations.json，AD-9）", () => {
    expect(notes).toEqual(expect.arrayContaining([expect.objectContaining({ display: "中山", district: "大同區" })]));
    expect(notes).toEqual(expect.arrayContaining([expect.objectContaining({ display: "信義安和", district: "大安區" })]));
    for (const n of notes) {
      const s = stationsFile.stations.find((x) => x.id === n.station)!;
      expect(name(s.district)).toBe(n.district);
    }
  });

  it("站名開頭和自己的區一樣的不算（中山國小在中山區），名字中間碰巧有區名的不算（大坪林、紅樹林）", () => {
    const shown = notes.map((n) => n.display);
    for (const s of ["中山國小", "大坪林", "紅樹林"]) expect(shown).not.toContain(s);
    expect(boundaryNotes([{ id: "a", display: "甲乙", district: "2" }], [{ id: "1", name: "甲乙區" }, { id: "2", name: "丙丁區" }])).toEqual([
      { station: "a", display: "甲乙", district: "丙丁區", districtId: "2" },
    ]);
  });
});

describe("說明裡的數字由資料算（決定 26）", () => {
  it("沒有車站的區：全部的區、有站的區（＝底圖切的區數）", () => {
    const c = districtCoverage(districts.districts);
    expect(c.total).toBe(districts.districts.length);
    expect(c.withStations).toBe(basemap.districts.length);
    expect(c.without).toBe(c.total - c.withStations);
    expect(c.without).toBeGreaterThan(0);
  });

  it("環狀線站數＝出站未入檔的站", () => {
    expect(unrecordedExits(stationsFile.stations)).toBe(stationsFile.stations.filter((s) => !s.exitsRecorded).length);
    expect(unrecordedExits(stationsFile.stations)).toBeGreaterThan(0);
  });

  it("0 點的列車：有人進出站、但沒有任何一條線公告班距的小時（含 0 點）", () => {
    const hours = trainlessHours(meta.serviceHours, basemap.headway);
    expect(hours).toContain(0);
    for (const h of hours) {
      expect(meta.serviceHours).toContain(h);
      for (const l of Object.values(basemap.headway)) expect([l!.weekday[h], l!.holiday[h]]).toEqual([null, null]);
    }
    expect(trainlessHours([0, 6], { BL: { weekday: Array(24).fill(null).map((_, h) => (h === 6 ? [4, 6] : null)), holiday: Array(24).fill(null) } })).toEqual([0]);
  });

  it("支線班距：有自己班距的支線名稱來自 basemap.json 的 lines", () => {
    const names = branchLines(basemap);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) {
      const line = basemap.lines.find((l) => l.name === n)!;
      expect(line.id).toContain("-");
      expect(basemap.headway[line.id]).toBeTruthy();
    }
  });

  it("淡水地標放在淡水老街（說明寫的位置與 basemap.json 的地標一致）", () => {
    expect(basemap.landmarks.some((l) => l.name === "淡水老街")).toBe(true);
  });
});
