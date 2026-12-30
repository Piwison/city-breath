// 卡片的關係（3.25，Piwi 2026-12-02：任何時刻畫面上只有一張卡；2026-12-05 選原型 C「拉一條線」）。
// 畫面狀態（state/view.ts）→ 下方該開哪一張卡：純函式，ScenePage 的 Bottom 照這個開，測試也拿這個檢查「只有一張」。
// 換面都在同一個位置：車站卡 ⇄ 瞄準列（卡片縮成一條）⇄ 其他站搜尋（同一張卡展開）→ 通勤卡（‹ 起站 回到車站卡）。
// 8.2：這個時段最忙（前 3 名）→ 點一列換成那站的車站卡（‹ 這個時段最忙 回來）。8.3 的收集冊同一種（‹ 城市徽章 回來）。
// 分享是那張卡翻到分享面（card/CardFrame.tsx），不另開一層；找你的站、通勤面板（沒有起站時）、關於是面板，不是卡。
import { commuteReady, type AimStage, type ViewState } from "./view";

export type CardOf =
  /** 沒有卡：首頁底座（搭乘行進中什麼都沒有） */
  | { kind: "none" }
  | { kind: "district"; id: string }
  | { kind: "station"; id: string }
  /** 這個時段最忙（8.2）：前 3 名，點一列換成那站的車站卡 */
  | { kind: "crown" }
  /** 城市徽章的收集冊（8.3）：點找到的那一列換成那站的車站卡 */
  | { kind: "badges" }
  /** 從車站卡拉一條通勤線，還在選迄站：bar＝瞄準列、search＝其他站搜尋 */
  | { kind: "aim"; o: string; stage: AimStage }
  | { kind: "commute"; o: string; d: string; h: number };

/**
 * 這個畫面狀態開哪一張卡（只會有一張）。順序就是誰蓋過誰的規則被拿掉之後的「誰取代誰」：
 * 起訖都選好＝通勤卡；正在拉線＝瞄準列（起站的車站卡換面）；選了站＝車站卡；搭乘行進中沒有卡；選了區＝行政區卡。
 */
export function cardOf(v: Pick<ViewState, "district" | "station" | "commute" | "ride"> & { crown?: boolean; badges?: boolean }): CardOf {
  const c = v.commute;
  if (commuteReady(c)) return { kind: "commute", o: c.o, d: c.d, h: c.h };
  if (c?.aim && c.o !== null && c.o === v.station) return { kind: "aim", o: c.o, stage: c.aim };
  if (v.station !== null) return { kind: "station", id: v.station };
  if (v.ride) return { kind: "none" };
  // 這個時段最忙（8.2）：打開時已收掉行政區（openCrown），所以不會和行政區卡同時成立
  if (v.crown) return { kind: "crown" };
  // 收集冊（8.3）：打開時已收掉行政區與皇冠（openBadges）
  if (v.badges) return { kind: "badges" };
  if (v.district !== null) return { kind: "district", id: v.district };
  return { kind: "none" };
}

/** 一張卡的鍵（換了鍵＝換面或換卡）：同一張卡裡換時段、換平日假日不算換。 */
export function cardKey(c: CardOf): string | null {
  switch (c.kind) {
    case "none":
      return null;
    case "crown":
      return "crown";
    case "badges":
      return "badges";
    case "district":
    case "station":
      return `${c.kind}:${c.id}`;
    case "aim":
      return `aim:${c.o}:${c.stage}`;
    case "commute":
      return `commute:${c.o}>${c.d}`;
  }
}

/** 這張卡的高度：瞄準列只露出一條、其他站搜尋展開到完整；其他照畫面狀態的兩段高度（3.22）。 */
export function cardDetent(c: CardOf, sheet: ViewState["sheet"]): "bar" | "peek" | "full" {
  if (c.kind === "aim") return c.stage === "bar" ? "bar" : "full";
  return sheet;
}
