import { describe, expect, it } from "vitest";
import { badgeEligible, badgeMetrics, BADGES, badgesAt, cityBadges, gemFound, gemStations } from "./badges";
import type { Station, StationsFile } from "./types";

// 2026-09 的真實資料：得主由 stations.json 實算（下面另外手算一次對答案）
const files = import.meta.glob("../../public/data/*/stations.json", { import: "default", eager: true }) as Record<string, StationsFile>;
const real = files["../../public/data/2026-09/stations.json"].stations;

const hours = (f: (h: number) => number | null) => Array.from({ length: 24 }, (_, h) => f(h));
const closed = (h: number) => h >= 2 && h <= 4;
function station(id: string, over: Partial<Station> = {}): Station {
  return {
    id,
    name: id,
    display: id,
    lon: 121.5,
    lat: 25,
    exitsRecorded: true,
    district: "X",
    type: null,
    weekday: { entries: hours((h) => (closed(h) ? null : 100)), exits: hours((h) => (closed(h) ? null : 100)) },
    holiday: { entries: hours((h) => (closed(h) ? null : 50)), exits: hours((h) => (closed(h) ? null : 50)) },
    topDestinations: { weekday: [], holiday: [] },
    ...over,
  };
}

/** 和 badges.ts 分開寫的手算（原型 MET 的公式；尖峰用營運小時的平均）。 */
function byHand(stations: readonly Station[]) {
  const H = Array.from({ length: 24 }, (_, h) => h);
  const sum = (a: (number | null)[], hs: number[]) => hs.reduce((x, h) => x + (a[h] ?? 0), 0);
  const rows = stations.map((s, i) => {
    const wd = s.weekday;
    const enT = sum(wd.entries, H);
    const exT = sum(wd.exits, H);
    const W = enT + exT;
    const Hd = sum(s.holiday.entries, H) + sum(s.holiday.exits, H);
    const amIn = sum(wd.exits, [7, 8, 9]);
    const amOut = sum(wd.entries, [7, 8, 9]);
    const per = H.map((h) => (wd.entries[h] === null && wd.exits[h] === null ? null : (wd.entries[h] ?? 0) + (wd.exits[h] ?? 0)));
    const op = per.filter((v): v is number => v !== null);
    const usual = op.reduce((a, b) => a + b, 0) / op.length;
    return {
      i,
      ok: s.exitsRecorded && W > 0,
      W,
      bed: amOut / Math.max(1, amIn),
      office: amIn / Math.max(1, amOut),
      ratio: Hd / Math.max(1, W),
      late: (sum(wd.entries, [22, 23]) + sum(wd.exits, [22, 23])) / Math.max(1, W),
      early: sum(wd.entries, [5, 6]) / Math.max(1, enT),
      spike: Math.max(...op) / usual,
    };
  });
  const ok = rows.filter((r) => r.ok);
  const best = (k: keyof (typeof rows)[number], most = true) =>
    ok.reduce((b, r) => ((most ? (r[k] as number) > (b[k] as number) : (r[k] as number) < (b[k] as number)) ? r : b)).i;
  return [best("W"), best("bed"), best("office"), best("ratio"), best("late"), best("early"), best("spike"), best("W", false)];
}

describe("cityBadges（8 個之最）", () => {
  it("2026-09 的 8 個得主和手算一致", () => {
    const got = cityBadges(real);
    expect(got.map((w) => w.index)).toEqual(byHand(real));
    expect(got.map((w) => `${w.title}:${real[w.index].display}`)).toEqual([
      "城市心臟:台北車站",
      "臥室之王:蘆洲",
      "上班族大本營:台大醫院",
      "假日人氣王:動物園",
      "夜貓子:國父紀念館",
      "早起鳥:三重國小",
      "尖峰衝刺:先嗇宮",
      "祕境小站:萬芳社區",
    ]);
  });

  it("每個月份都和手算一致（換月份就重算，不寫死）", () => {
    for (const [path, file] of Object.entries(files)) expect(cityBadges(file.stations).map((w) => w.index), path).toEqual(byHand(file.stations));
  });

  it("一句話的數字從資料來：台北車站平日一天的人次", () => {
    const heart = cityBadges(real)[0];
    const m = badgeMetrics(real[heart.index]);
    expect(heart.fact).toBe(`平日一天約 ${Math.round(m.W).toLocaleString("zh-TW")} 人次進出，全線最多。`);
    expect(cityBadges(real)[6].fact).toMatch(/^平日最忙的 \d+ 點，進出是平常每小時的 [\d.]+ 倍，全線最集中。$/);
  });

  it("8 個得主是 8 個不同的站時有 8 顆寶石；同一站拿兩個只有一顆", () => {
    expect(gemStations(cityBadges(real))).toHaveLength(8);
    const w = cityBadges(real).map((x, k) => (k === 1 ? { ...x, station: cityBadges(real)[0].station } : x));
    expect(gemStations(w)).toHaveLength(7);
    expect(badgesAt(w, w[0].station).map((x) => x.id)).toEqual(["heart", "bedroom"]);
    expect(gemFound(w, w[0].station!, ["heart"])).toBe(false);
    expect(gemFound(w, w[0].station!, ["heart", "bedroom"])).toBe(true);
  });

  it("環狀線站（只有進站）不參加", () => {
    // 進站特別多的環狀線站：數字最大也不是城市心臟
    const ring = station("ring", { exitsRecorded: false, weekday: { entries: hours(() => 99999), exits: hours(() => null) } });
    const list = [station("a"), ring];
    expect(cityBadges(list)[0].station).toBe("a");
    expect(cityBadges(list).every((w) => w.station !== "ring")).toBe(true);
  });

  it("用到的人數少於 10 人就不參加：早上進出都只有幾個人的站不會是臥室之王", () => {
    // tiny：早上進站 9 人、出站 1 人，進出比 9 倍（比 a 的 3 倍大），但出站不到 10 人
    const tiny = station("tiny", {
      weekday: {
        entries: hours((h) => (closed(h) ? null : [7, 8, 9].includes(h) ? 3 : 100)),
        exits: hours((h) => (closed(h) ? null : h === 8 ? 1 : [7, 9].includes(h) ? 0 : 100)),
      },
    });
    const a = station("a", {
      weekday: {
        entries: hours((h) => (closed(h) ? null : [7, 8, 9].includes(h) ? 300 : 100)),
        exits: hours((h) => (closed(h) ? null : 100)),
      },
    });
    const m = badgeMetrics(tiny);
    expect(m.bed).toBeGreaterThan(badgeMetrics(a).bed);
    expect(badgeEligible(BADGES[1], m)).toBe(false);
    expect(cityBadges([tiny, a])[1].station).toBe("a");
  });

  it("清晨進站少於 10 人的站不是早起鳥；沒有任何站符合時那個徽章沒有得主", () => {
    const s = station("a", { weekday: { entries: hours((h) => (closed(h) ? null : h === 5 || h === 6 ? 2 : 100)), exits: hours((h) => (closed(h) ? null : 100)) } });
    const early = cityBadges([s])[5];
    expect(early).toMatchObject({ id: "early", index: -1, station: null, fact: null });
  });

  it("同分時 stations.json 先出現的站贏", () => {
    const list = [station("a"), station("b")];
    expect(cityBadges(list).map((w) => w.station)).toEqual(Array(8).fill("a"));
  });
});
