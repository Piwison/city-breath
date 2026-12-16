// 8.2 這個時段最忙：名牌與卡的字、人數與車站卡一致、點一列開車站卡、少於 10 人與停止營運。
// 測試環境沒有 DOM：用 react-dom/server 輸出 HTML 檢查內容（effect 不跑）。
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import { crownAnswer } from "../data/answer";
import { crownRanking, stationVolume } from "../data/traits";
import type { BasemapFile, DistrictFlowsFile, StationsFile } from "../data/types";
import { flowSource, stationIndex } from "../data/views";
import { seek } from "../state/clock";
import { cardOf } from "../state/cards";
import { closeCard, getView, openCrown, pickCrownStation, selectStation, setDayType, setPlaying } from "../state/view";
import { CrownPlate } from "../scene/Crown";
import { CrownCard } from "./CrownCard";

const basemap = basemapJson as unknown as BasemapFile;
const month = basemap.stationsMonth;
const file = (
  import.meta.glob("../../public/data/*/stations.json", { import: "default", eager: true }) as Record<string, StationsFile>
)[`../../public/data/${month}/stations.json`];
const flows = (
  import.meta.glob("../../public/data/*/district-flows.json", { import: "default", eager: true }) as Record<string, DistrictFlowsFile>
)[`../../public/data/${month}/district-flows.json`];
const index = stationIndex(file, basemap.stationLines);
const source = flowSource(flows);
const at = (display: string) => file.stations.findIndex((s) => s.display === display);
const num = (n: number) => Math.round(n).toLocaleString("zh-TW");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(() => {
  closeCard();
  setDayType("weekday");
  setPlaying(false);
  seek(8);
});
afterEach(() => closeCard());

describe("名牌（上方第二排）", () => {
  it("寫「這個時段最忙」、站名與「進出 N 人」＝車站卡同一小時的進＋出；畫面上沒有「此刻」", () => {
    const html = renderToStaticMarkup(<CrownPlate index={index} />);
    const v = stationVolume(file.stations[at("台北車站")], "weekday", 8).value!;
    expect(text(html)).toContain("這個時段最忙");
    expect(text(html)).toContain("台北車站");
    expect(text(html)).toContain(`進出 ${num(v)} 人`);
    expect(html).not.toMatch(/此刻|現在/);
  });
  it("換時段跟著換（整點的值）：1 點是淡水；停止營運的小時沒有名牌", () => {
    seek(1);
    expect(text(renderToStaticMarkup(<CrownPlate index={index} />))).toContain("淡水");
    seek(3);
    expect(renderToStaticMarkup(<CrownPlate index={index} />)).toMatch(/^<button[^>]*hidden=""[^>]*><\/button>$/);
  });
  it("開了卡就讓路", () => {
    openCrown();
    expect(renderToStaticMarkup(<CrownPlate index={index} />)).toMatch(/hidden=""/);
  });
});

describe("這個時段最忙卡", () => {
  it("一句答案＋前 3 名，人數＝手算的進＋出；第一名就是皇冠所在站", () => {
    openCrown();
    const html = renderToStaticMarkup(<CrownCard stations={index} source={source} />);
    const top = crownRanking(file.stations, "weekday", 8);
    expect(top.map((r) => file.stations[r.index].display)).toEqual(["台北車站", "南京復興", "松江南京"]);
    const t = text(html);
    expect(t).toContain(`平日 8 點，進出最多的是台北車站：${num(top[0].volume.value!)} 人`);
    for (const r of top) {
      const s = file.stations[r.index];
      const want = s.weekday.entries[8]! + s.weekday.exits[8]!;
      expect(t).toContain(`${s.display} 看這站 › 進出 ${num(want)} 人`);
    }
    expect((html.match(/<li>/g) ?? []).length).toBe(3);
    expect(html).not.toMatch(/此刻|現在/);
  });
  it("點一列＝換成那站的車站卡（同一個位置，只有一張），「‹ 這個時段最忙」回來", () => {
    openCrown();
    expect(cardOf(getView())).toEqual({ kind: "crown" });
    pickCrownStation(file.stations[at("南京復興")].id);
    expect(cardOf(getView())).toEqual({ kind: "station", id: file.stations[at("南京復興")].id });
    selectStation(null);
    expect(cardOf(getView())).toEqual({ kind: "crown" });
  });
  it("停止營運：沒有名次、寫停止營運", () => {
    openCrown();
    seek(3);
    const html = renderToStaticMarkup(<CrownCard stations={index} source={source} />);
    expect(text(html)).toContain("平日 3 點捷運停止營運，沒有最忙的站");
    expect(html).not.toContain("<li>");
  });
});

describe("crownAnswer", () => {
  it("每一站都少於 10 人時不排名、不寫數字", () => {
    expect(crownAnswer({ dayType: "holiday", hour: 1, operating: true, first: null })).toBe("假日 1 點，每一站的進出都少於 10 人，不排名");
    expect(crownAnswer({ dayType: "weekday", hour: 8, operating: true, first: { name: "A", value: 9 } })).not.toMatch(/\d人|9/);
  });
});
