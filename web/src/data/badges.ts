// 城市徽章（8.3，原 3.9；原型 2.1 的 BADGES 移植）：8 個「之最」，得主只從當月 stations.json 算（AD-26），不寫死站名或數字。
// 指標共用 traits.ts（stationMetrics：全日進出、假日倍數、早上進出比、晚上與清晨占比；stationUsual：每個營運小時的平均），
// 這裡只多算「尖峰衝刺」（平日最忙那一小時是平常每小時的幾倍）與每個徽章用到的人數（資格）。
//
// 誰能得獎：
// - 參加全線排名的站（traits.ts 的 ranked：出站有紀錄、平日有進出）；環狀線站只有進站，不和其他站比；
// - 這個徽章用到的人數（分子與分母）都至少 10 人（少於 10 人不寫數字，format.ts SUPPRESS_BELOW）：例如早上進站不到 10 人的站，
//   進出比再大也不算臥室之王。站的進出是站層級總量，沒有「不公開」的起訖格。
// 同分照 stations.json 的順序（先出現的站贏）。沒有任何站符合的徽章：index = -1（沒有寶石，收集冊寫明）。
// 同一站拿到幾個徽章就是幾個，場景裡那站只有一顆寶石，選到那站一次解鎖全部。
import { SUPPRESS_BELOW } from "./format";
import { percent, stationMetrics, stationUsual, stationVolume, times, traitBoard, type StationMetrics } from "./traits";
import type { Station } from "./types";

export type BadgeId = "heart" | "bedroom" | "office" | "weekend" | "owl" | "early" | "spike" | "hidden";

/** 一站算徽章用的數字：traits.ts 的指標＋尖峰與每個徽章用到的人數。 */
export interface BadgeMetrics extends StationMetrics {
  /** 平日最忙那一小時的進出 ÷ 平日每個營運小時的平均（stationUsual） */
  spike: number;
  /** 平日最忙的那一小時（0–23）；沒有營運是 -1 */
  peakH: number;
  /** 平日最忙那一小時的進出 */
  peak: number;
  /** 平日早上 7–10 點（7、8、9 點）出站、進站 */
  amIn: number;
  amOut: number;
  /** 平日晚上 10 點以後（22、23 點）進出 */
  lateN: number;
  /** 平日清晨 5、6 點進站 */
  earlyN: number;
}

const add = (arr: (number | null)[], hours: readonly number[]) => hours.reduce((a, h) => a + (arr[h] ?? 0), 0);
const fmtInt = (n: number) => Math.round(n).toLocaleString("zh-TW");

/** 一站算徽章用的數字（traits.ts 的 stationMetrics 加上尖峰與人數）。 */
export function badgeMetrics(s: Station): BadgeMetrics {
  const m = stationMetrics(s);
  const wd = s.weekday;
  let peak = 0;
  let peakH = -1;
  for (let h = 0; h < 24; h++) {
    const v = stationVolume(s, "weekday", h).value;
    if (v !== null && v > peak) {
      peak = v;
      peakH = h;
    }
  }
  const usual = stationUsual(s, "weekday");
  return {
    ...m,
    spike: usual ? peak / usual : 0,
    peakH,
    peak,
    amIn: add(wd.exits, [7, 8, 9]),
    amOut: add(wd.entries, [7, 8, 9]),
    lateN: add(wd.entries, [22, 23]) + add(wd.exits, [22, 23]),
    earlyN: add(wd.entries, [5, 6]),
  };
}

export interface BadgeDef {
  id: BadgeId;
  /** 徽章名稱 */
  title: string;
  /** 收集冊的提示（容易的謎題，不說站名，Piwi 決定） */
  hint: string;
  /** 排名用的值 */
  value: (m: BadgeMetrics) => number;
  /** true＝最大的贏；false＝最小的贏（祕境小站） */
  most: boolean;
  /** 這個徽章用到的人數（分子、分母）；每一個都要至少 10 人才參加 */
  counts: (m: BadgeMetrics) => number[];
  /** 得主的一句話（數字從資料帶入；avg＝排名池的平均） */
  fact: (m: BadgeMetrics, avg: number) => string;
}

/** 8 個徽章，順序就是收集冊的順序。 */
export const BADGES: readonly BadgeDef[] = [
  {
    id: "heart",
    title: "城市心臟",
    hint: "一天進出最多人的是哪一站？",
    value: (m) => m.W,
    most: true,
    counts: (m) => [m.W],
    fact: (m) => `平日一天約 ${fmtInt(m.W)} 人次進出，全線最多。`,
  },
  {
    id: "bedroom",
    title: "臥室之王",
    hint: "早上大家從哪一站出門，卻很少人在那裡下車？",
    value: (m) => m.bed,
    most: true,
    counts: (m) => [m.amOut, m.amIn],
    fact: (m) => `平日早上 7–10 點，進站是出站的 ${times(m.bed)} 倍，全線最高：一早大家從這裡出門。`,
  },
  {
    id: "office",
    title: "上班族大本營",
    hint: "早上 7–10 點，哪一站下車的人遠比上車多？",
    value: (m) => m.office,
    most: true,
    counts: (m) => [m.amIn, m.amOut],
    fact: (m) => `平日早上 7–10 點，出站是進站的 ${times(m.office)} 倍，全線最高：大家一早在這裡下車上班上學。`,
  },
  {
    id: "weekend",
    title: "假日人氣王",
    hint: "哪一站假日比平日還熱鬧？",
    value: (m) => m.ratio,
    most: true,
    counts: (m) => [m.H, m.W],
    fact: (m) => `假日一天的人次是平日的 ${times(m.ratio)} 倍，全線最高。`,
  },
  {
    id: "owl",
    title: "夜貓子",
    hint: "晚上 10 點以後，哪一站最熱鬧？",
    value: (m) => m.late,
    most: true,
    counts: (m) => [m.lateN, m.W],
    fact: (m, avg) => `平日晚上 10 點以後的進出占全天 ${percent(m.late)}，全線最高（平均 ${percent(avg)}）。`,
  },
  {
    id: "early",
    title: "早起鳥",
    hint: "第一班車前後，哪一站最多人已經出門？",
    value: (m) => m.early,
    most: true,
    counts: (m) => [m.earlyN],
    fact: (m, avg) => `平日清晨 5、6 點進站的人占全天進站 ${percent(m.early)}，全線最高（平均 ${percent(avg)}）。`,
  },
  {
    id: "spike",
    title: "尖峰衝刺",
    hint: "哪一站的人潮最擠在同一個小時？",
    value: (m) => m.spike,
    most: true,
    counts: (m) => [m.peak],
    fact: (m) => `平日最忙的 ${m.peakH} 點，進出是平常每小時的 ${times(m.spike)} 倍，全線最集中。`,
  },
  {
    id: "hidden",
    title: "祕境小站",
    hint: "全線最安靜的一站在哪？",
    value: (m) => m.W,
    most: false,
    counts: (m) => [m.W],
    fact: (m) => `平日一天約 ${fmtInt(m.W)} 人次進出，全線最少。`,
  },
];

export const BADGE_IDS: readonly BadgeId[] = BADGES.map((b) => b.id);

/** 一個徽章的得主。 */
export interface BadgeWinner {
  id: BadgeId;
  title: string;
  hint: string;
  /** 得主在 stations.json 的索引；沒有任何站符合是 -1 */
  index: number;
  /** 得主的站 ID（AD-2）；沒有是 null */
  station: string | null;
  /** 得主的一句話；沒有是 null */
  fact: string | null;
}

/** 這一站參不參加這個徽章：參加全線排名、用到的人數都至少 10 人、值是有限數字。 */
export function badgeEligible(b: BadgeDef, m: BadgeMetrics): boolean {
  return m.ranked && b.counts(m).every((n) => n >= SUPPRESS_BELOW) && Number.isFinite(b.value(m));
}

const cache = new WeakMap<readonly Station[], BadgeWinner[]>();

/** 這個月份的 8 個徽章得主（同一份 stations 陣列只算一次）。 */
export function cityBadges(stations: readonly Station[]): BadgeWinner[] {
  const hit = cache.get(stations);
  if (hit) return hit;
  const ms = stations.map(badgeMetrics);
  const board = traitBoard(stations);
  const out = BADGES.map((b): BadgeWinner => {
    let best = -1;
    let sum = 0;
    let n = 0;
    ms.forEach((m, i) => {
      if (!badgeEligible(b, m)) return;
      sum += b.value(m);
      n++;
      if (best < 0) best = i;
      else {
        const v = b.value(m);
        const w = b.value(ms[best]);
        if (b.most ? v > w : v < w) best = i;
      }
    });
    // 占比類的「平均」用全線排名池（同車站卡個性的平均，traits.ts avg）；其他徽章的 fact 不用平均
    const avg = b.id === "owl" ? board.avg("late") : b.id === "early" ? board.avg("early") : n ? sum / n : 0;
    return {
      id: b.id,
      title: b.title,
      hint: b.hint,
      index: best,
      station: best >= 0 ? stations[best].id : null,
      fact: best >= 0 ? b.fact(ms[best], avg) : null,
    };
  });
  cache.set(stations, out);
  return out;
}

/** 有寶石的站（得主站，去重、照收集冊順序第一次出現的順序）。 */
export function gemStations(winners: readonly BadgeWinner[]): string[] {
  const out: string[] = [];
  for (const w of winners) if (w.station && !out.includes(w.station)) out.push(w.station);
  return out;
}

/** 這一站拿到哪些徽章（照收集冊順序）。 */
export function badgesAt(winners: readonly BadgeWinner[], station: string | null): BadgeWinner[] {
  return station ? winners.filter((w) => w.station === station) : [];
}

/** 一站的寶石找到了沒：那站的徽章都找到了（同一站的徽章總是一起解鎖）。 */
export function gemFound(winners: readonly BadgeWinner[], station: string, found: readonly string[]): boolean {
  const here = badgesAt(winners, station);
  return here.length > 0 && here.every((w) => found.includes(w.id));
}
