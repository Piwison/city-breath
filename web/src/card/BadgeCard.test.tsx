// 8.3 城市徽章：收集冊與車站卡橫幅的字、找到的列開哪張卡、沒找到的列不洩漏站名、解鎖時的橫幅。
// 測試環境沒有 DOM：用 react-dom/server 輸出 HTML 檢查內容（effect 不跑）。
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import { cityBadges } from "../data/badges";
import type { BasemapFile, StationsFile } from "../data/types";
import { stationIndex } from "../data/views";
import { noteSelection, resetUnlockForTest } from "../state/badges";
import { cardOf } from "../state/cards";
import { addBadges, resetProgressForTest } from "../state/progress";
import { closeCard, getView, openBadges, peekGem, pickBadgeStation, selectStation, setSheet, setStill } from "../state/view";
import { BadgeBanner, BadgeCard } from "./BadgeCard";

const basemap = basemapJson as unknown as BasemapFile;
const month = basemap.stationsMonth;
const file = (
  import.meta.glob("../../public/data/*/stations.json", { import: "default", eager: true }) as Record<string, StationsFile>
)[`../../public/data/${month}/stations.json`];
const index = stationIndex(file, basemap.stationLines);
const winners = cityBadges(file.stations);
const idOf = (display: string) => file.stations.find((s) => s.display === display)!.id;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  resetProgressForTest();
  resetUnlockForTest();
  closeCard();
});
afterEach(() => {
  closeCard();
  setStill(false);
  vi.unstubAllGlobals();
  resetProgressForTest();
});

describe("收集冊（8.3）", () => {
  it("還沒找到：一句答案寫有幾顆寶石；8 列都是提示，畫面上沒有任何得主站名", () => {
    const html = renderToStaticMarkup(<BadgeCard stations={index} />);
    const t = text(html);
    expect(t).toContain("還沒找到徽章。地圖上有 8 顆發光的寶石，點寶石或選到那一站就會解鎖。");
    for (const w of winners) {
      expect(t).toContain(w.title);
      expect(t).toContain(w.hint);
      expect(t).not.toContain(file.stations[w.index].display);
    }
    expect((html.match(/寶石在哪 ›/g) ?? []).length).toBe(8);
    expect(t).not.toContain("重新收集");
    expect(t).not.toMatch(/此刻|現在/);
  });

  it("找到 2 個：找到的列寫徽章名・站名與一句話（數字從資料來）、可以看那站；沒找到的照舊是提示", () => {
    addBadges(month, ["heart", "owl"]);
    const t = text(renderToStaticMarkup(<BadgeCard stations={index} />));
    expect(t).toContain("找到 2／8 個徽章，還有 6 顆寶石在地圖上發光。");
    expect(t).toContain(`城市心臟・台北車站`);
    expect(t).toContain(winners[0].fact!);
    expect(t).toContain(`夜貓子・國父紀念館`);
    expect(t).not.toContain("蘆洲");
    expect(t).toContain("重新收集");
  });

  it("8 個都找到", () => {
    addBadges(month, winners.map((w) => w.id));
    expect(text(renderToStaticMarkup(<BadgeCard stations={index} />))).toContain("8 個徽章都找到了！");
  });

  it("點沒找到的列：收集冊縮回摘要（不蓋住寶石）、答案說那顆寶石就在畫面裡；找到之後答案換回數量", () => {
    openBadges();
    setSheet("full");
    peekGem(winners[1].station!);
    expect(getView().sheet).toBe("peek");
    const t = text(renderToStaticMarkup(<BadgeCard stations={index} />));
    expect(t).toContain(`${winners[1].title}的寶石就在畫面裡：找找發光的那一顆，點它。`);
    expect(t).not.toContain("還沒找到徽章。地圖上有");
    expect(cardOf(getView())).toEqual({ kind: "badges" });
    addBadges(month, [winners[1].id]);
    expect(text(renderToStaticMarkup(<BadgeCard stations={index} />))).toContain("找到 1／8 個徽章");
  });

  it("點找到的列：同一個位置換成那站的車站卡", () => {
    addBadges(month, ["heart"]);
    openBadges();
    pickBadgeStation(winners[0].station!);
    expect(cardOf(getView())).toEqual({ kind: "station", id: idOf("台北車站") });
  });
});

describe("車站卡的徽章橫幅（8.3）", () => {
  it("剛剛在這站解鎖：寫「解鎖徽章」、一句話、找到幾個、看收集冊；data-new 才會彈一下", () => {
    selectStation(idOf("先嗇宮"));
    noteSelection(month, winners, getView());
    const html = renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="fresh" />);
    expect(text(html)).toContain("解鎖徽章：尖峰衝刺");
    expect(text(html)).toContain(winners[6].fact!);
    expect(text(html)).toContain("找到 1／8 個・看收集冊 ›");
    expect(html).toContain("data-new");
    expect(html).not.toContain("data-calm");
  });

  it("靜態模式：只淡入（data-calm），不彈", () => {
    setStill(true);
    selectStation(idOf("先嗇宮"));
    noteSelection(month, winners, getView());
    expect(renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="fresh" />)).toContain("data-calm");
  });

  it("之前就找到的：一行小字「徽章：…」（個性下面、不彈）；答案下面的解鎖橫幅不出", () => {
    addBadges(month, ["spike"]);
    const html = renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="found" />);
    expect(text(html)).toContain("徽章：尖峰衝刺");
    expect(html).toContain("badge-note");
    expect(html).not.toContain("data-new");
    expect(renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="fresh" />)).toBe("");
  });

  it("剛剛解鎖時，個性下面那一行不出（不重複）", () => {
    selectStation(idOf("先嗇宮"));
    noteSelection(month, winners, getView());
    expect(renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="found" />)).toBe("");
  });

  it("還沒找到的得主站（例如搭乘停靠）、不是得主的站：沒有橫幅（不洩漏答案）", () => {
    expect(renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="fresh" />)).toBe("");
    expect(renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("先嗇宮")} show="found" />)).toBe("");
    expect(renderToStaticMarkup(<BadgeBanner stations={index} station={idOf("西湖")} show="found" />)).toBe("");
  });
});
