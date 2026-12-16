// 8.2 這個時段最忙：名牌與卡的字、人數與車站卡一致、點一列開車站卡、少於 10 人與停止營運。
// 測試環境沒有 DOM：用 react-dom/server 輸出 HTML 檢查內容（effect 不跑）。
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import basemapJson from "../../public/data/basemap.json";
import { crownAnswer } from "../data/answer";
import { crownRanking } from "../data/traits";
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
  it("平日 8 點：「這個時段最忙」、先嗇宮、「平常的 4.1 倍」（跟自己平常比）；畫面上沒有「此刻」", () => {
    const html = renderToStaticMarkup(<CrownPlate index={index} />);
    const [first] = crownRanking(file.stations, "weekday", 8).rows;
    expect(file.stations[first.index].display).toBe("先嗇宮");
    expect(text(html)).toContain("這個時段最忙");
    expect(text(html)).toContain("先嗇宮");
    expect(text(html)).toContain(`平常的 ${first.ratio.toFixed(1)} 倍`);
    expect(text(html)).toContain("平常的 4.1 倍");
    expect(html).not.toMatch(/此刻|現在/);
  });
  it("換時段跟著換（整點的值）：18 點南港軟體園區；23 點沒有一站比平常忙、1 點沒有一站達 1,000 人時寫清楚；停止營運時藏起來", () => {
    seek(18);
    expect(text(renderToStaticMarkup(<CrownPlate index={index} />))).toContain("南港軟體園區");
    seek(23);
    const calm = renderToStaticMarkup(<CrownPlate index={index} />);
    expect(text(calm)).toContain("沒有一站比自己平常更忙");
    expect(calm).not.toMatch(/hidden=""/);
    seek(1);
    expect(text(renderToStaticMarkup(<CrownPlate index={index} />))).toContain("沒有一站進出達 1,000 人");
    seek(3);
    expect(renderToStaticMarkup(<CrownPlate index={index} />)).toMatch(/hidden=""/);
  });
  it("開了卡就讓路", () => {
    openCrown();
    expect(renderToStaticMarkup(<CrownPlate index={index} />)).toMatch(/hidden=""/);
  });
});

describe("這個時段最忙卡", () => {
  it("一句答案＋前 3 名（站名、倍數、進出），數字與手算一致；第一名就是皇冠所在站", () => {
    openCrown();
    const html = renderToStaticMarkup(<CrownCard stations={index} source={source} />);
    const { rows } = crownRanking(file.stations, "weekday", 8);
    expect(rows.map((r) => file.stations[r.index].display)).toEqual(["先嗇宮", "西湖", "南港軟體園區"]);
    const t = text(html);
    expect(t).toContain(`平日 8 點，跟自己平常比最忙的是先嗇宮：進出 ${num(rows[0].volume.value!)} 人，是平常每小時的 4.1 倍`);
    for (const r of rows) {
      const s = file.stations[r.index];
      const want = s.weekday.entries[8]! + s.weekday.exits[8]!;
      expect(t).toContain(`${s.display} 看這站 › ${r.ratio.toFixed(1)} 倍 ・進出 ${num(want)} 人`);
    }
    expect((html.match(/<li>/g) ?? []).length).toBe(3);
    // 卡底說明：倍數怎麼算、門檻、環狀線與少於 10 人
    expect(t).toContain("倍數＝這一小時的進出 ÷ 這站平日平常每小時的進出");
    expect(t).toContain("至少 1,000 人才排名");
    expect(t).toContain("環狀線站只有進站紀錄");
    expect(t).toContain("少於 10 人的站不排名");
    expect(html).not.toMatch(/此刻|現在/);
  });
  it("點一列＝換成那站的車站卡（同一個位置，只有一張），「‹ 這個時段最忙」回來", () => {
    openCrown();
    expect(cardOf(getView())).toEqual({ kind: "crown" });
    pickCrownStation(file.stations[at("西湖")].id);
    expect(cardOf(getView())).toEqual({ kind: "station", id: file.stations[at("西湖")].id });
    selectStation(null);
    expect(cardOf(getView())).toEqual({ kind: "crown" });
  });
  it("沒有一站比平常忙（平日 23 點）：不列名次、說清楚", () => {
    openCrown();
    seek(23);
    const t = text(renderToStaticMarkup(<CrownCard stations={index} source={source} />));
    expect(t).toContain("平日 23 點，沒有一站比自己平常更忙");
    expect(t).toContain("沒有超過自己平常每小時的平均");
    expect(t).not.toContain("看這站");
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
  const base = { dayType: "weekday" as const, hour: 8, minVolume: 1000, first: null };
  it("四種狀態各一句，不寫沒有根據的數字", () => {
    expect(crownAnswer({ ...base, status: "calm" })).toBe("平日 8 點，沒有一站比自己平常更忙");
    expect(crownAnswer({ ...base, status: "few", dayType: "holiday", hour: 1 })).toBe("假日 1 點，沒有一站進出達 1,000 人，不排名");
    expect(crownAnswer({ ...base, status: "closed", hour: 3 })).toBe("平日 3 點捷運停止營運，沒有最忙的站");
    expect(crownAnswer({ ...base, status: "crown", first: { name: "A", value: 2400, ratio: 4.06 } })).toBe(
      "平日 8 點，跟自己平常比最忙的是A：進出 2,400 人，是平常每小時的 4.1 倍",
    );
  });
});
