// 3.17 關於與資料來源：頁面含網站說明、五項資料說明、底圖來源與示意說明、決定 26 的六項、決定 15 的行政區註、
// 只存在這個瀏覽器的東西；來源清單與 meta.json、basemap.json 的 sources 一致；中山站所在的行政區卡看得到官方界線的註；
// 卡片底部只剩一行來源連結。測試環境沒有 DOM：用 react-dom/server 輸出 HTML 檢查（點擊與截圖在 design/reviews/3.17-about/）。
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import { CommuteCardView } from "../card/CommuteCard";
import { DistrictCard } from "../card/DistrictCard";
import { StationCardView } from "../card/StationCard";
import { aboutSources } from "../data/about";
import type { BasemapFile, DistrictFlowsFile, DistrictsFile, MetaFile, OdShard, StationsFile } from "../data/types";
import { flowSource, stationIndex } from "../data/views";
import { seek } from "../state/clock";
import { STORED_ITEMS } from "../state/progress";
import { closeAbout, closeCard, getView, openAbout, restoreCommute, selectDistrict, setDayType, setPlaying } from "../state/view";
import { AboutView, SITE_NAME, TAGLINE } from "./About";

const basemap = basemapJson as unknown as BasemapFile;
const month = basemap.stationsMonth;
const glob = <T,>(files: Record<string, unknown>, name: string) => files[`../../public/data/${month}/${name}`] as T;
const meta = glob<MetaFile>(import.meta.glob("../../public/data/*/meta.json", { import: "default", eager: true }), "meta.json");
const districts = glob<DistrictsFile>(import.meta.glob("../../public/data/*/districts.json", { import: "default", eager: true }), "districts.json");
const stationsFile = glob<StationsFile>(import.meta.glob("../../public/data/*/stations.json", { import: "default", eager: true }), "stations.json");
const flows = glob<DistrictFlowsFile>(import.meta.glob("../../public/data/*/district-flows.json", { import: "default", eager: true }), "district-flows.json");
const odFiles = import.meta.glob("../../public/data/*/od/*.json", { import: "default" }) as Record<string, () => Promise<OdShard>>;
const index = stationIndex(stationsFile, basemap.stationLines);
const source = flowSource(flows);
const legend = { bars: [], px: 6, k: 1 };
const monthText = `${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月`;
/** 畫面上讀得到的字（標籤拿掉，實體還原） */
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");

const page = (status: "ok" | "loading" = "ok") =>
  renderToStaticMarkup(
    <AboutView
      month={month}
      basemap={basemap}
      stations={stationsFile.stations}
      districts={districts.districts}
      meta={status === "ok" ? { status: "ok", meta } : { status: "loading" }}
    />,
  );

describe("關於頁（3.17）", () => {
  const html = page();
  const t = text(html);

  it("網站名、一句話、資料月份與天數", () => {
    expect(t).toContain(SITE_NAME);
    expect(t).toContain(TAGLINE);
    expect(t).toContain(`資料：${monthText}・平日 ${meta.dayCounts.weekday} 天、假日 ${meta.dayCounts.holiday} 天的平均`);
  });

  it("五項資料說明：出處、授權、起訖是什麼、少於 10 人或不公開・環狀線、活動日", () => {
    const dts = [...html.matchAll(/<dt>([^<]*)<\/dt>/g)].map((m) => m[1]);
    expect(dts).toEqual(["出處", "授權", "起訖是什麼", "少於 10 人或不公開、環狀線", "活動日"]);
    expect(t).toContain(`${meta.source.publisher}〈${meta.source.name}〉`);
    expect(t).toContain(meta.source.license);
    expect(t).toContain("不是實際走的路線");
    // 一律一句「少於 10 人或不公開」（Piwi 2026-12-05），並說明是兩種情況之一、都不顯示也不排名、畫面不分
    expect(t).toContain("「少於 10 人或不公開」");
    expect(t).toContain("這個月平均少於 10 人");
    expect(t).toMatch(/推算出別的小數字/);
    expect(t).toMatch(/不一定少於\s*10/);
    expect(t).toContain("兩種都不顯示數字、不排名");
    expect(t).not.toContain("「少於 10 人」");
    expect(t).not.toContain("「不公開」");
    expect(t).toContain(`環狀線的 ${stationsFile.stations.filter((s) => !s.exitsRecorded).length} 個站`);
    expect(t).toContain("原因未查證");
  });

  it("來源清單和 meta.json、basemap.json 的 sources 一致：每一筆的名稱、機關、授權與連結都在，沒有別的", () => {
    const list = aboutSources(meta, basemap);
    const names = [...html.matchAll(/<ul class="about-sources">([\s\S]*?)<\/ul>/g)].flatMap((m) =>
      [...m[1].matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((a) => ({ href: a[1].replace(/&amp;/g, "&"), name: a[2] })),
    );
    expect(names).toEqual([...list.month, ...list.basemap].map((r) => ({ href: r.href, name: text(r.name) })));
    for (const s of [...meta.sources, ...basemap.sources]) {
      expect(t).toContain(s.name);
      expect(t).toContain(s.publisher);
      expect(t).toContain(s.license);
    }
    // 底圖附註也來自 basemap.json
    for (const n of basemap.notes) expect(t).toContain(n);
  });

  it("示意說明：街廓與樹、列車、地標、雲", () => {
    for (const s of ["街廓與樹", "列車", "地標", "雲"]) expect(t).toContain(`${s}：`);
    expect(t).toContain("位置是示意");
    expect(t).toContain("造型是示意");
  });

  it("決定 26 的六項說明，數字由資料算", () => {
    const titles = ["人數怎麼進位", "沒有車站的區", "支線班距", "0 點的列車", "淡水地標的位置", "市界外的綠地"];
    for (const s of titles) expect(t).toContain(`${s}：`);
    const withStations = districts.districts.filter((d) => d.stations.length > 0).length;
    expect(t).toContain(`共 ${districts.districts.length} 區，其中 ${withStations} 區有捷運站`);
    expect(t).toContain("0 點");
    expect(t).toContain("四捨五入");
  });

  it("決定 15：行政區照官方界線，例子是中山站在大同區", () => {
    expect(t).toContain("行政區照官方界線");
    expect(t).toContain("中山站在大同區");
  });

  it("只存在這個瀏覽器：列出目前會存的東西（最近用過的站、城市徽章的進度）", () => {
    expect(t).toContain("只存在這個瀏覽器");
    for (const s of STORED_ITEMS) expect(t).toContain(s.label);
    expect(STORED_ITEMS.map((s) => s.field)).toEqual(["recentStations", "badges"]);
  });

  it("meta.json 還沒到：網站說明照出，來源清單寫載入中", () => {
    const t2 = text(page("loading"));
    expect(t2).toContain(SITE_NAME);
    expect(t2).toContain(TAGLINE);
    expect(t2).toContain("載入來源清單中");
    // 底圖的附註與示意不等 meta
    expect(t2).toContain(basemap.notes[0]);
  });

  it("開不開、捲到哪一段只在 state/view.ts（不進網址）", () => {
    openAbout("sources");
    expect(getView().about).toBe("sources");
    openAbout("top");
    expect(getView().about).toBe("top");
    closeAbout();
    expect(getView().about).toBeNull();
  });
});

describe("卡片底部只剩一行來源連結（3.17）", () => {
  beforeEach(() => {
    closeCard();
    setDayType("weekday");
    setPlaying(false);
    seek(8);
  });
  const foot = (html: string) => /<footer class="card-foot">([\s\S]*)<\/footer>/.exec(html)?.[1] ?? "";
  const check = (html: string) => {
    const f = foot(html);
    expect(f.match(/class="source-line"/g)?.length).toBe(1);
    expect(text(f)).toContain(`資料：${monthText}・來源 ›`);
    // 卡上沒有來源名稱（都在關於頁）
    for (const s of meta.sources) expect(text(html)).not.toContain(s.name);
  };

  it("行政區卡", () => {
    const id = districts.districts.find((d) => d.name === "大安區")!.id;
    selectDistrict(id);
    check(renderToStaticMarkup(<DistrictCard id={id} flows={flows} districts={districts} source={source} stations={index} legend={legend} />));
  });

  it("車站卡", async () => {
    const s = stationsFile.stations.find((x) => x.display === "台北車站")!;
    const shard = await odFiles[`../../public/data/${month}/od/${s.id}.json`]();
    const html = renderToStaticMarkup(
      <StationCardView
        id={s.id}
        stations={index}
        source={source}
        lineNames={new Map(basemap.lines.map((l) => [l.id, l.name]))}
        districtNames={new Map(districts.districts.map((d) => [d.id, d.name]))}
        legend={legend}
        od={{ status: "ok", id: s.id, shard }}
      />,
    );
    check(html);
  });

  it("通勤卡", async () => {
    const all = stationsFile.stations;
    const o = all.findIndex((s) => s.display === "頂溪");
    const d = all.findIndex((s) => s.display === "台北車站");
    const shard = await odFiles[`../../public/data/${month}/od/${all[o].id}.json`]();
    restoreCommute({ o: all[o].id, d: all[d].id, h: 8 });
    const html = renderToStaticMarkup(
      <CommuteCardView
        commute={{ o: all[o].id, d: all[d].id, h: 8 }}
        month={month}
        stations={all}
        byId={new Map(all.map((s, i) => [s.id, i]))}
        meta={meta}
        od={{ status: "ok", id: all[o].id, shard }}
      />,
    );
    check(html);
  });
});

describe("中山站所在的行政區卡：官方界線的註（決定 15）", () => {
  beforeEach(() => {
    closeCard();
    setDayType("weekday");
    seek(8);
  });
  const card = (name: string) => {
    const id = districts.districts.find((d) => d.name === name)!.id;
    selectDistrict(id);
    return text(renderToStaticMarkup(<DistrictCard id={id} flows={flows} districts={districts} source={source} stations={index} legend={legend} />));
  };

  it("中山站在哪一區由 stations.json 決定；那一區的卡有註", () => {
    const zs = stationsFile.stations.find((s) => s.display === "中山")!;
    const name = districts.districts.find((d) => d.id === zs.district)!.name;
    expect(name).toBe("大同區");
    expect(card(name)).toContain("車站屬於哪一區照官方界線判定：中山站在大同區");
  });

  it("沒有這種站的區不加註", () => {
    expect(card("中正區")).not.toContain("官方界線判定");
  });
});
