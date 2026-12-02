// 「關於與資料來源」（3.17）的純函式：來源清單、行政區界線的註、說明裡要用到的數字。畫面在 web/src/about/About.tsx。
// 來源清單只由 meta.json 與 basemap.json 的 sources 產生（AD-1、產品計畫 v2）；程式裡不寫來源名稱或機關名
// （about.test.ts 掃 web/src 擋下）。說明裡的區數、站數、時段都由資料算，不寫死。
import { monthLabel } from "../share/card";
import type { BasemapFile, BasemapSource, DataSource, District, HeadwayHours, LineId, MetaFile, Station } from "./types";

export interface SourceRow {
  /** 去重用：名稱＋網址 */
  key: string;
  name: string;
  publisher: string;
  license: string;
  /** 取得日期 YYYY-MM-DD；選用來源缺檔時是空字串 */
  retrieved: string;
  /** 給人看的連結：資料集頁優先，沒有才用下載網址 */
  href: string;
  /** 選用來源缺檔，這一版沒有用到（basemap.json） */
  missing: boolean;
  note?: string;
}

/** 看起來是下載或 API 的網址（不是給人看的資料集頁）。 */
const DOWNLOAD = /\/download\b|\/api\/|[?&]REQUEST=|\.(tif|zip|osm|csv|json|shp)$/i;

/**
 * 連結挑資料集頁：契約裡 url／dataset 哪個是頁面、哪個是下載，在 meta.json 與 basemap.json 不一樣
 * （例：場館快照的 dataset 是下載網址，底圖的 dataset 是資料集頁），所以兩個都看，挑不像下載的那個。
 */
export function sourceHref(s: Pick<DataSource, "url" | "dataset">): string {
  const pick = [s.url, s.dataset].find((u): u is string => !!u && !DOWNLOAD.test(u));
  return pick ?? s.url;
}

const rowKey = (s: Pick<DataSource, "name" | "url">) => `${s.name}|${s.url}`;

function row(s: DataSource | BasemapSource): SourceRow {
  const b = s as BasemapSource;
  return {
    key: rowKey(s),
    name: s.name,
    publisher: s.publisher,
    license: s.license,
    retrieved: s.retrieved,
    href: sourceHref(s),
    missing: b.missing === true,
    ...(b.note ? { note: b.note } : {}),
  };
}

/**
 * 關於頁的來源清單：這個月的資料（meta.json 的 sources，照原順序）與底圖（basemap.json 的 sources，
 * 已經在這個月的資料裡出現過的不重列）。
 */
export function aboutSources(
  meta: Pick<MetaFile, "sources">,
  basemap: Pick<BasemapFile, "sources">,
): { month: SourceRow[]; basemap: SourceRow[] } {
  const seen = new Set<string>();
  const month: SourceRow[] = [];
  for (const s of meta.sources) {
    if (seen.has(rowKey(s))) continue;
    seen.add(rowKey(s));
    month.push(row(s));
  }
  const base: SourceRow[] = [];
  for (const s of basemap.sources) {
    if (seen.has(rowKey(s))) continue;
    seen.add(rowKey(s));
    base.push(row(s));
  }
  return { month, basemap: base };
}

/** 主要資料（每日分時各站 OD）：meta.json 的 source（舊骨架留下的那一筆）對到 sources 裡的同一筆；對不到就用第一筆。 */
export function primarySource(meta: Pick<MetaFile, "source" | "sources">): DataSource | undefined {
  return meta.sources.find((s) => s.url === meta.source.url) ?? meta.sources[0];
}

/** 卡片底部與圖層底部的一行來源：「資料：2026 年 9 月・來源」（後面的 › 由畫面加）。 */
export const sourceLine = (month: string) => `資料：${monthLabel(month)}・來源`;

export interface BoundaryNote {
  station: string;
  /** 站名（顯示名） */
  display: string;
  /** 這站依官方界線所在的區 */
  district: string;
  districtId: string;
}

/**
 * 和直覺不同的站（決定 15）：站名開頭是另一區的名字（去掉「區」），但官方界線判定在別區，例：中山站在大同區、
 * 信義安和站在大安區。站屬於哪一區只讀管線的 stations[].district（AD-9），這裡只比對名字，不推算位置。
 */
export function boundaryNotes(
  stations: readonly Pick<Station, "id" | "display" | "district">[],
  districts: readonly Pick<District, "id" | "name">[],
): BoundaryNote[] {
  const names = new Map(districts.map((d) => [d.id, d.name]));
  const stems = districts
    .filter((d) => d.name.endsWith("區") && d.name.length >= 3)
    .map((d) => ({ id: d.id, stem: d.name.slice(0, -1) }));
  const out: BoundaryNote[] = [];
  for (const s of stations) {
    const own = names.get(s.district);
    if (!own) continue;
    const other = stems.find((d) => d.id !== s.district && s.display.startsWith(d.stem) && !own.startsWith(d.stem));
    if (other) out.push({ station: s.id, display: s.display, district: own, districtId: s.district });
  }
  return out;
}

/** 行政區數：底座上全部的區、有捷運站的區、沒有車站的區（districts.json）。 */
export function districtCoverage(districts: readonly Pick<District, "stations">[]): { total: number; withStations: number; without: number } {
  const withStations = districts.filter((d) => d.stations.length > 0).length;
  return { total: districts.length, withStations, without: districts.length - withStations };
}

/** 出站未入檔的站（環狀線）數。 */
export const unrecordedExits = (stations: readonly Pick<Station, "exitsRecorded">[]) => stations.filter((s) => !s.exitsRecorded).length;

/**
 * 有人進出站、但沒有任何一條線公告班距的小時（決定 26「0 點的列車」）：資料裡營運中（meta.json 的 serviceHours），
 * 列車卻畫不出來（data/trains.ts 只照班距畫）。平日、假日都沒有才算。
 */
export function trainlessHours(serviceHours: readonly number[], headway: Partial<Record<LineId, Record<"weekday" | "holiday", HeadwayHours>>>): number[] {
  const lines = Object.values(headway).filter((x): x is Record<"weekday" | "holiday", HeadwayHours> => !!x);
  return serviceHours.filter((h) => lines.every((l) => !l.weekday[h] && !l.holiday[h]));
}

/** 有自己班距的支線（路線 ID 帶「-」，例：R-3、G-3）的名稱，依 basemap.json 的 lines 順序。 */
export function branchLines(basemap: Pick<BasemapFile, "lines" | "headway">): string[] {
  return basemap.lines.filter((l) => l.id.includes("-") && basemap.headway[l.id]).map((l) => l.name);
}
