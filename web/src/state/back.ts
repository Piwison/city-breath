// 手機的返回鍵與返回手勢（3.26）：畫面上開著東西時退一層，和 Esc、卡片上的「‹」走同一組函式；全部關掉後再按才離開網站。
// 這裡只加、減瀏覽紀錄，不改網址（網址只由 url.ts 寫，AD-16）。
//
// 做法：畫面疊了幾層（depthOf）就有幾筆瀏覽紀錄。
// - 開了一層就加一筆（一定跟在使用者的點按後面；Chrome 會跳過沒有點按就加的紀錄）。
// - 按返回＝瀏覽器退一筆，這裡跟著退一層（backOne）。
// - 用 ×、Esc、點空白處關掉的，把多出來的紀錄退掉，首頁上按一次返回就離開。
// 從分享連結打開的那張卡不加紀錄：按返回照常回到傳連結的地方。
import { useEffect, useRef } from "react";
import { cardOf } from "./cards";
import {
  cancelAim,
  clearCommute,
  closeAbout,
  closeCard,
  commuteBack,
  commutePanel,
  getView,
  selectStation,
  setAimStage,
  setMenu,
  setSearching,
  subscribeView,
  type ViewState,
} from "./view";

/** 元件自己的暫時一層（卡片的分享面、分享面板），不在畫面狀態裡：開著時登記怎麼關，後開的先關。 */
const extra: (() => void)[] = [];
const listeners = new Set<() => void>();

/** 元件開著一層暫時的東西時呼叫；close 是關掉它的函式（和 Esc 同一個）。 */
export function useExtraLayer(open: boolean, close: () => void): void {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => (open ? addExtraLayer(() => ref.current()) : undefined), [open]);
}

export function addExtraLayer(close: () => void): () => void {
  extra.push(close);
  for (const fn of listeners) fn();
  return () => {
    extra.splice(extra.indexOf(close), 1);
    for (const fn of listeners) fn();
  };
}

/** 要按幾次返回才回到首頁。搭乘是一層，停靠時自動開的車站卡不另外算。 */
export function depthOf(v: ViewState = getView(), extras: number = extra.length): number {
  let n = extras;
  if (v.about !== null) n++;
  if (v.searching) n++;
  if (commutePanel(v.commute)) n++;
  if (v.menu) n++;
  const card = cardOf(v);
  if (card.kind === "aim") n += card.stage === "search" ? 2 : 1;
  if (card.kind === "commute") n++;
  if (v.ride) return n + 1;
  const list = v.district !== null || v.crown || v.badges;
  // 通勤卡底下是起站的車站卡（從連結打開、還沒有車站卡時也一樣，commuteBack 會補上）
  if (v.station !== null || card.kind === "commute") n++;
  return list ? n + 1 : n;
}

/** 退一層。leaveRide：離開搭乘、鏡頭回到全景（鏡頭在畫布裡，由 ScenePage 給）。沒有東西可退回傳 false。 */
export function backOne(leaveRide: () => void): boolean {
  if (extra.length) {
    extra[extra.length - 1]();
    return true;
  }
  const v = getView();
  if (v.about !== null) closeAbout();
  else if (v.searching) setSearching(false);
  else if (commutePanel(v.commute)) clearCommute();
  else if (v.menu) setMenu(false);
  else {
    const card = cardOf(v);
    if (card.kind === "aim") card.stage === "search" ? setAimStage("bar") : cancelAim();
    else if (card.kind === "commute") commuteBack();
    else if (v.ride) leaveRide();
    // 從行政區卡、這個時段最忙、收集冊點進來的車站卡，先回那一張
    else if (card.kind === "station" && (v.district !== null || v.crown || v.badges)) selectStation(null);
    else if (card.kind !== "none") closeCard();
    else return false;
  }
  return true;
}

/** 瀏覽紀錄的 state 裡放「這一筆是第幾層」的鍵。 */
const KEY = "cityBreathLayer";

/** 用到的瀏覽器介面（測試給假的）。 */
export interface BackHost {
  history: Pick<History, "state" | "pushState" | "go">;
  onPop: (fn: (state: unknown) => void) => () => void;
  /** 等這一輪的畫面狀態都改完再對（關一張開一張不算變動） */
  later: (fn: () => void) => void;
}

const browser: BackHost = {
  get history() {
    return window.history;
  },
  onPop: (fn) => {
    const on = (e: PopStateEvent) => fn(e.state);
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  },
  later: (fn) => void setTimeout(fn, 0),
};

const layerAt = (state: unknown): number => {
  const n = (state as Record<string, unknown> | null)?.[KEY];
  return typeof n === "number" ? n : 0;
};

/** 讓返回鍵退一層。連結還原完之後才開始；回傳停止的函式。 */
export function watchBack(leaveRide: () => void, host: BackHost = browser): () => void {
  /** 目前這筆紀錄是第幾層 */
  let at = layerAt(host.history.state);
  /** 打開網站時就在的幾層（分享連結、重新整理）：沒有對應的紀錄 */
  let floor = Math.max(0, depthOf() - at);
  /** 自己退掉紀錄（go）還沒回報的次數：那個 popstate 不是使用者按返回 */
  let own = 0;
  let queued = false;

  const match = () => {
    queued = false;
    if (own) return;
    const depth = depthOf();
    floor = Math.min(floor, depth);
    const want = depth - floor;
    if (want < at) {
      own++;
      host.history.go(want - at);
    }
    while (at < want) host.history.pushState({ ...(host.history.state as object | null), [KEY]: ++at }, "");
  };
  const later = () => {
    if (queued) return;
    queued = true;
    host.later(match);
  };
  const stop = [
    host.onPop((state) => {
      const to = layerAt(state);
      if (own) own--;
      else for (let i = to; i < at; i++) if (!backOne(leaveRide)) break;
      at = to;
      later();
    }),
    subscribeView(later),
  ];
  listeners.add(later);
  later();
  return () => {
    for (const fn of stop) fn();
    listeners.delete(later);
  };
}
