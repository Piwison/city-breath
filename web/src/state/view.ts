// 畫面狀態的唯一一份（AD-16）。時刻、播放、速度、靜態模式、日型、圖層開關（2.3、3.5、3.3）；
// 選中的行政區、站、卡片範圍與聚焦的流向（3.6）；通勤的起站、迄站與時段（3.12 車站卡帶入起站，4.1 的通勤面板）。
// month、hour、dayType、district、station 與起訖都選好的 commute 由 state/url.ts 的 syncUrl() 寫回網址（3.3、3.15、4.2），之後再加 date。
// 播放用的連續時間 t 是非 React 欄位（time.t），由 clock.ts 推進；場景在 useFrame 讀它，React 只訂閱整數 hour。
// 搭乘模式（8.6，AD-16 的 ride{line, station}）：搭哪條線、停在或剛離開哪一站、停靠中與否、暫停與否；
// 兩站之間的連續位置是非 React 欄位（rideMotion），由 state/ride.ts 的 advanceRide() 推進，場景（RideCamera）每格讀。
import { useSyncExternalStore } from "react";
import type { DayType, LineId } from "../data/types";
import type { DistrictRange } from "../data/views";
import { track } from "../track";

export type Speed = 1 | 2;

export type LayerKey = "flow" | "water" | "green" | "rail" | "station" | "building" | "train" | "cloud" | "label";

export interface ViewState {
  /** 正在看的資料月份（YYYY-MM，資料載入後寫；這一版不做月份切換，決定 28）；null＝還沒載入 */
  month: string | null;
  /** 進站時段 0–23（AD-15），由 t 取整 */
  hour: number;
  playing: boolean;
  /** 播放速度：1x＝一天 48 秒，2x＝24 秒 */
  speed: Speed;
  /** 靜態模式：不播放、光點換成光帶、鏡頭不飛（減少動態時開場就開；不保存，AD-22） */
  still: boolean;
  /** 平日／假日（AD-4） */
  dayType: DayType;
  /** 圖層開關；不保存（AD-16、AD-22） */
  layers: Record<LayerKey, boolean>;
  /** 選中的行政區（8 碼代碼，AD-9）；null＝全城（3.6）。3.15 起寫進網址 */
  district: string | null;
  /** 選中的站（站 ID，AD-2：不用跨月份不通用的索引）；null＝沒有選站 */
  station: string | null;
  /** 行政區卡的範圍：這一小時／整天 */
  range: DistrictRange;
  /** 聚焦的流向（views.ts flowKey「起區>迄區」，選站時是「起站 ID>迄站 ID」）：這條照常、其他變淡；null＝不聚焦 */
  focus: string | null;
  /**
   * 通勤（AD-16 的 commute）：起站 o、迄站 d（站 ID，AD-2；還沒選是 null）與出發時段 h（進站時段，AD-15）。
   * 非 null＝通勤面板開著（4.1）；車站卡「從這站找通勤」（3.12）帶入起站。起訖都選好且不同站（commuteReady）＝通勤卡（4.2），
   * 起訖與時段寫進網址。時段只有一份：通勤開著時 h 跟著 hour（writeTime），卡內時間列與「早晚一小時」都經 clock 換時段。
   */
  commute: Commute | null;
  /**
   * 小卡的高度（3.22，決定 10）：peek＝摘要（約三分之一），full＝完整（約七成）。不進網址、不保存；
   * 開卡從摘要開始，行政區卡與車站卡之間切換時維持，關卡回到摘要。
   */
  sheet: SheetDetent;
  /**
   * 搭乘模式（8.6，AD-16）：null＝沒在搭。搭乘中鏡頭沿軌道走、首頁其他控制收起，只剩暫停、下一站、下車；
   * 停靠時 station 也寫成這一站（開現有的車站卡），行進中 station 是 null（不出卡片）。網址由 url.ts 在暫停或到站時寫。
   */
  ride: Ride | null;
  /**
   * 鏡頭離開了開場構圖（3.24）：使用者拖動、捏合、滾輪（CameraRig），或選取時鏡頭飛走（Selection）；
   * 「回到全景」後、直式／橫式切換回開場鏡頭時是 false。首頁的「回到全景」只在這個是 true 或選了東西時出現。不進網址。
   */
  away: boolean;
  /**
   * 「關於與資料來源」面板（3.17）：null＝關著；top＝從「⋯更多」打開、停在頂端；sources＝從卡片或圖層底部的
   * 「資料：…・來源 ›」打開、捲到來源清單。蓋在底座或小卡上面，關掉回到原本的畫面。不進網址、不保存。
   */
  about: AboutSection | null;
  /**
   * 首頁「找你的站」的搜尋面板開著（4.1；6.5 起從 ScenePage 搬進來，審查「場景點選」L6）。不進網址、不保存。
   * 面板沒有遮罩：開著時點場景只收面板、不選東西（Selection.tsx）。
   */
  searching: boolean;
  /** 首頁底座翻成「⋯更多」清單（3.24；6.5 起搬進來）。開卡、上車、碰到場景就翻回。不進網址、不保存。 */
  menu: boolean;
  /**
   * 「這個時段最忙」卡（8.2）開著：點上方名牌或場景裡的皇冠打開，列這個時段進出前 3 名。點一列換成那站的車站卡時仍是 true
   * （車站卡的「‹ 這個時段最忙」回來）；在地圖上選區、選別站、關卡、上車、打開連結就收。不進網址、不保存。
   */
  crown: boolean;
  /**
   * 城市徽章的收集冊（8.3）開著：「⋯更多」的「城市徽章」或車站卡徽章橫幅的「看收集冊 ›」打開。點找到的那一列換成那站的車站卡時仍是 true
   * （車站卡的「‹ 城市徽章」回來）；在地圖上選區、選別站、關卡、上車、打開皇冠卡就收。不進網址、不保存（進度在 state/progress.ts）。
   */
  badges: boolean;
  /**
   * 收集冊點了還沒找到的那一列（8.3）：鏡頭飛到那顆寶石附近（不選站、不直接給答案）。n 每次加一，同一列再點一次也再飛。
   * 只是給鏡頭的請求（Selection.tsx 的 SelectionCamera），選區、選站、關卡就清掉。不進網址、不保存。
   */
  gemPeek: { station: string; n: number } | null;
  /**
   * 音效（8.3，AD-24）：「⋯更多」的圖層裡的開關，預設關、不保存（每次打開網站都是關的）。打開後才建 AudioContext（scene/sfx.ts）。
   */
  sound: boolean;
}

export type AboutSection = "top" | "sources";

export type SheetDetent = "peek" | "full";

export interface Ride {
  line: LineId;
  /** 停在、或剛離開的那一站（站 ID，AD-2） */
  station: string;
  /** true＝停靠中（到站）；false＝兩站之間行進中 */
  docked: boolean;
  /** 搭乘在前進（停靠時會自動再出發）；false＝暫停 */
  playing: boolean;
  /** 按了下車（3.24）：搭乘停住、控制換成「在 X 下車」小卡（分享＋回到首頁）；ride 留著，分享連結才回得到這一站 */
  left?: boolean;
}

/**
 * 搭乘中的連續位置與時鐘（非 React 欄位，AD-16）：只由 state/ride.ts 改寫，RideCamera 每格讀。
 * s＝沿路徑的距離（場景單位）；i＝停在或剛離開的停靠站索引；dir＝前進方向（+1 往路徑終點、−1 往起點）；
 * from／to、s0、L、t＝這一段的起訖站、起點位置、長度與已走秒數；dwell＝停靠還剩幾秒；hold＝鏡頭接回軌道的等待秒數；
 * step＝暫停中按「下一站」：走完這一段、到站後維持暫停；rejoin＝鏡頭要接回軌道（1 平滑飛回、2 直接切換），RideCamera 處理後歸零。
 */
export const rideMotion = { s: 0, i: 0, dir: 1 as 1 | -1, from: 0, to: 0, s0: 0, L: 0, t: 0, dwell: 0, hold: 0, step: false, rejoin: 0 as 0 | 1 | 2 };

export interface Commute {
  o: string | null;
  d: string | null;
  h: number;
  /**
   * 3.25（原型 C「拉一條線」）：從車站卡拉一條通勤線時還在選迄站——bar＝卡片縮成瞄準列（場景裡有目標環），
   * search＝瞄準列的「其他站」搜尋（同一張卡展開）。這兩種都在卡裡，不是面板；沒有 aim 而起訖還沒選齊才是通勤面板（4.1）。
   */
  aim?: AimStage;
  /** 瞄準時點到不能當迄站的站（環狀線沒有出站紀錄）：瞄準列抖一下＋說明；n 每次加一，連點同一站也再抖 */
  refused?: { id: string; n: number };
}

export type AimStage = "bar" | "search";

/** 連續時間（0–24 時）：非 React 欄位，每格由 clock 改寫。 */
export const time = { t: 8 };

let state: ViewState = {
  month: null,
  hour: 8,
  playing: false,
  speed: 1,
  still: false,
  dayType: "weekday",
  layers: { flow: true, water: true, green: true, rail: true, station: true, building: true, train: true, cloud: true, label: true },
  district: null,
  station: null,
  range: "hour",
  focus: null,
  commute: null,
  sheet: "peek",
  ride: null,
  away: false,
  about: null,
  searching: false,
  menu: false,
  crown: false,
  badges: false,
  gemPeek: null,
  sound: false,
};
const listeners = new Set<() => void>();
/** 已送過 commute_result_shown 的起訖組（「起站>迄站」）；換起訖、收起通勤時重設。 */
let shownCommute: string | null = null;

export function getView(): ViewState {
  return state;
}

export function subscribeView(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function set(patch: Partial<ViewState>) {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

/** 訂閱畫面狀態的一部分；選出的值不變時不重繪。 */
export function useView<T>(select: (s: ViewState) => T): T {
  return useSyncExternalStore(subscribeView, () => select(state), () => select(state));
}

/** 寫入連續時間；整數 hour 變了才通知 React。只由 clock.ts 呼叫。 */
export function writeTime(t: number) {
  time.t = t;
  const hour = Math.floor(t) % 24;
  if (hour === state.hour) return;
  // 通勤的時段跟著畫面的時刻（4.2）：卡內時間列、早晚一小時、網址的 hour 與 at 一致
  const c = state.commute;
  set(c && c.h !== hour ? { hour, commute: { ...c, h: hour } } : { hour });
}

export function setMonth(month: string | null) {
  if (month !== state.month) set({ month });
}

export function setPlaying(playing: boolean) {
  if (playing !== state.playing) set({ playing });
}

export function setSpeed(speed: Speed) {
  if (speed !== state.speed) set({ speed });
}

/** 只改旗標；「停止播放、跳到 8 點」由 clock.ts 的 setStillMode() 負責。 */
export function setStill(still: boolean) {
  if (still !== state.still) set({ still });
}

export function setDayType(dayType: DayType) {
  if (dayType !== state.dayType) set({ dayType });
}

export function setLayer(key: LayerKey, on: boolean) {
  if (state.layers[key] !== on) set({ layers: { ...state.layers, [key]: on } });
}

/** 打開「關於」（3.17）：top＝頂端，sources＝來源清單。開著時換段落，面板捲到那一段。 */
export function openAbout(section: AboutSection = "top") {
  if (state.about !== section) set({ about: section });
}

/** 關掉「關於」。 */
export function closeAbout() {
  if (state.about !== null) set({ about: null });
}

/** 打開／收起「找你的站」的搜尋面板。 */
export function setSearching(searching: boolean) {
  if (searching !== state.searching) set({ searching });
}

/** 底座翻成／翻回「⋯更多」清單。 */
export function setMenu(menu: boolean) {
  if (menu !== state.menu) set({ menu });
}

/** 通勤面板（4.1，起訖還沒選齊、不是從車站卡拉線）開著。瞄準列與其他站搜尋在卡裡（3.25），不算。 */
export function commutePanel(c: Commute | null): boolean {
  return c !== null && !commuteReady(c) && !c.aim;
}

/** 首頁的下方面板（找你的站、通勤面板還在選起訖、關於）有沒有開著：開著時點場景只收面板（6.5）。 */
export function panelOpen(s: ViewState = state): boolean {
  return s.searching || s.about !== null || commutePanel(s.commute);
}

/** 收起下方的面板（點了面板外的場景）：搜尋、關於、還在選起訖的通勤面板。不選東西、鏡頭不動。 */
export function dismissPanels() {
  const patch: Partial<ViewState> = {};
  if (state.searching) patch.searching = false;
  if (state.about !== null) patch.about = null;
  if (commutePanel(state.commute)) Object.assign(patch, noCommute());
  if (Object.keys(patch).length) set(patch);
}

/** 鏡頭離開／回到開場構圖（3.24 的「回到全景」）。 */
export function setAway(away: boolean) {
  if (away !== state.away) set({ away });
}

// ── 選取（3.6）：行政區、站、聚焦的流向。小卡由選取決定開哪一張；暫停交給共用卡框（cardOpened）。 ──

/** 選一區（null＝回到全城）：換區時清掉選站與聚焦；整天／這一小時的選擇保留。 */
export function selectDistrict(district: string | null) {
  if (district === state.district && state.station === null && state.focus === null) return;
  const opened = district !== null && district !== state.district;
  // 在地圖上點了別的區：通勤卡（蓋在最上面）收起，露出那張行政區卡；「這個時段最忙」卡也收（8.2）
  const shortcuts = { crown: false, badges: false, gemPeek: null };
  set(opened ? { district, station: null, focus: null, ...shortcuts, ...noCommute() } : { district, station: null, focus: null, ...shortcuts });
  // 計數（AD-20）：打開一張行政區卡；不帶是哪一區
  if (opened) track("district_opened");
}

/**
 * 選一站（站 ID）；行政區維持，回到行政區卡＝selectStation(null)。
 * district：選了區之後點到別區的站（6.5 審查「場景點選」M4，Piwi 2026-12-02）：行政區跟著換成那站的區，
 * 返回鈕、抬起的區、網址都一致；沒選區時不帶（維持全城）。
 */
export function selectStation(station: string | null, district?: string) {
  const move = district !== undefined && state.district !== null && district !== state.district;
  if (station === state.station && state.focus === null && !move) return;
  const opened = station !== null && station !== state.station;
  const where = move ? { district } : {};
  // 在地圖或搜尋選了一站＝不是從「這個時段最忙」或收集冊點的：收起那張卡（8.2、8.3）；返回（null）時留著，回到清單
  const crown: Partial<ViewState> = station === null ? {} : { crown: false, badges: false, gemPeek: null };
  set(opened ? { station, focus: null, ...where, ...crown, ...noCommute() } : { station, focus: null, ...where, ...crown });
  // 計數（AD-20）：打開一張車站卡；不帶是哪一站
  if (opened) track("station_opened");
}

/** 打開分享連結時還原選取（3.15）：行政區與站一起寫（從行政區卡進的車站卡，回上一層到那一區）。 */
export function restoreSelection(district: string | null, station: string | null) {
  set({ district, station, focus: null, crown: false, badges: false, gemPeek: null });
  // 從分享連結打開的卡也算打開（AD-20）：連結還原出車站卡就是車站卡，否則有區就是行政區卡
  if (station !== null) track("station_opened");
  else if (district !== null) track("district_opened");
}

export function setRange(range: DistrictRange) {
  if (range !== state.range) set({ range });
}

/** 聚焦一條流向（再點同一條或 null 取消）。 */
export function setFocus(focus: string | null) {
  if (focus !== state.focus) set({ focus });
}

/** 關掉小卡：回到全城、不選站不聚焦、收起通勤；播放維持暫停（走查 F1）。 */
export function closeCard() {
  if (state.district !== null || state.station !== null || state.focus !== null || state.sheet !== "peek" || state.commute !== null || state.crown || state.badges)
    set({ district: null, station: null, focus: null, sheet: "peek", crown: false, badges: false, gemPeek: null, ...noCommute() });
}

// ── 這個時段最忙（8.2）：上方名牌或場景裡的皇冠 → 前 3 名的卡 → 點一列換成那站的車站卡（同一個位置，3.25 一張卡） ──

/** 打開「這個時段最忙」卡：取代開著的卡（行政區、車站、通勤都收），摘要高度；打開就暫停（共用卡框）。 */
export function openCrown() {
  if (state.crown && state.station === null && state.district === null && state.commute === null) return;
  set({ crown: true, badges: false, gemPeek: null, district: null, station: null, focus: null, sheet: "peek", ...noCommute() });
}

/** 在「這個時段最忙」卡點一列：換成那站的車站卡，卡上「‹ 這個時段最忙」回到清單（selectStation(null)）。 */
export function pickCrownStation(id: string) {
  if (!state.crown || state.station === id) return;
  set({ station: id, focus: null, ...noCommute() });
  // 使用者點了一站（AD-20），同在地圖上選站
  track("station_opened");
}

// ── 城市徽章（8.3）：收集冊 → 找到的列換成那站的車站卡（‹ 城市徽章 回來）；沒找到的列讓鏡頭飛到寶石附近 ──

/** 打開收集冊：取代開著的卡（行政區、車站、通勤、皇冠都收），摘要高度；打開就暫停（共用卡框）。 */
export function openBadges() {
  if (state.badges && state.station === null && state.district === null && state.commute === null && !state.crown) return;
  set({ badges: true, crown: false, gemPeek: null, district: null, station: null, focus: null, sheet: "peek", ...noCommute() });
}

/** 在收集冊點找到的那一列：換成那站的車站卡，卡上「‹ 城市徽章」回到收集冊（selectStation(null)）。 */
export function pickBadgeStation(id: string) {
  if (!state.badges || state.station === id) return;
  set({ station: id, focus: null, gemPeek: null, ...noCommute() });
  // 使用者點了一站（AD-20），同在地圖上選站
  track("station_opened");
}

let peeks = 0;
/** 在收集冊點還沒找到的那一列：鏡頭飛到那顆寶石附近（不選站），收集冊縮回摘要，寶石才不會被展開的卡片蓋住。 */
export function peekGem(station: string) {
  if (!state.badges) return;
  set({ gemPeek: { station, n: ++peeks }, sheet: "peek" });
}

/** 音效開關（「⋯更多」的圖層）。 */
export function setSound(sound: boolean) {
  if (sound !== state.sound) set({ sound });
}

/** 小卡切到摘要或完整（把手、上下滑、鍵盤；3.22）。 */
export function setSheet(sheet: SheetDetent) {
  if (sheet !== state.sheet) set({ sheet });
}

/**
 * 打開通勤面板（4.1）：起訖預設留空，已選了一站就帶入當起站（不放無關的預設站）；時段先用畫面上的整點。
 * 每次都是新物件，讓面板再打開一次。打開就暫停（和開卡一樣，4.2）：通勤的時段跟著時刻，不能跟著播放跑。
 */
export function openCommute(o: string | null = state.station) {
  shownCommute = null;
  set({ commute: { o, d: null, h: state.hour }, playing: false });
}

/** 打開分享連結時還原通勤卡（4.2）：起訖與時段一起寫；時刻由呼叫端 seek 到 h（url.ts planLink 已檢查站）。 */
export function restoreCommute(c: { o: string; d: string; h: number }) {
  shownCommute = null;
  set({ commute: { ...c }, playing: false });
}

/** 起訖都選好、不同站＝通勤卡（4.2）；否則是通勤面板（還在選）或沒開。 */
export function commuteReady(c: Commute | null): c is { o: string; d: string; h: number } {
  return c !== null && c.o !== null && c.d !== null && c.o !== c.d;
}

/** 從某站找通勤（3.12 車站卡）：起站＝這站，打開通勤面板。3.25 起首頁的車站卡改用 openAim（拉一條通勤線）。 */
export function startCommute(o: string) {
  openCommute(o);
}

// ── 拉一條通勤線（3.25，原型 C）：車站卡 → 瞄準列 → 發射 → 通勤卡，同一個位置換面，畫面上只有一張卡 ──

/** 車站卡「拉一條通勤線 ›」：卡片縮成瞄準列，起站＝這站、時段＝卡上的時段；打開就暫停（同通勤面板）。 */
export function openAim(o: string) {
  shownCommute = null;
  set({ commute: { o, d: null, h: state.hour, aim: "bar" }, playing: false, focus: null });
}

/** 瞄準列的「其他站」：同一張卡展開成搜尋（search）；或從搜尋退回瞄準列（bar）。不在瞄準時不做事。 */
export function setAimStage(aim: AimStage) {
  const c = state.commute;
  if (!c?.aim || c.aim === aim) return;
  set({ commute: { o: c.o, d: c.d, h: c.h, aim } });
}

let refusals = 0;
/** 瞄準時點到環狀線的站：不發射，瞄準列抖一下並說明（3.25）。 */
export function refuseAim(id: string) {
  const c = state.commute;
  if (!c?.aim) return;
  set({ commute: { ...c, refused: { id, n: ++refusals } } });
}

/** 不找了：瞄準列收回車站卡（Esc、‹ 起站、點空白處）。 */
export function cancelAim() {
  if (state.commute?.aim && !commuteReady(state.commute)) set({ ...noCommute(), sheet: "peek" });
}

/**
 * 發射：迄站定了，換成通勤卡（摘要高度）。瞄準中、或通勤卡開著時改射別站（3.25）都走這裡；
 * 起站沒有、迄站等於起站時不做事（呼叫端已擋掉環狀線站，url.ts 的 canBeDest）。
 */
export function launchCommute(d: string) {
  const c = state.commute;
  if (!c?.o || d === c.o || d === c.d) return;
  shownCommute = null;
  set({ commute: { o: c.o, d, h: c.h }, sheet: "peek", focus: null, playing: false });
}

/** 車站卡的前 5 目的地：點一列＝從這站拉一條線到那一站（README 決定 2），直接發射。 */
export function commuteTo(o: string, d: string) {
  if (o === d) return;
  shownCommute = null;
  set({ commute: { o, d, h: state.hour }, sheet: "peek", focus: null, playing: false });
}

/**
 * 通勤卡的「‹ 起站」：回到起站的車站卡（同一個位置換面）。從分享連結或通勤面板打開、底下沒有車站卡時，
 * 換成起站的車站卡（不送 station_opened：是返回，不是使用者新開一站）。
 */
export function commuteBack() {
  const c = state.commute;
  if (!commuteReady(c)) return;
  const back: Partial<ViewState> = { ...noCommute(), sheet: "peek", focus: null };
  if (state.station !== c.o) back.station = c.o;
  set(back);
}

/** 改通勤的起站、迄站或時段（面板沒開時不做事）。 */
export function setCommute(patch: Partial<Commute>) {
  const c = state.commute;
  if (!c) return;
  const next = { ...c, ...patch };
  if (next.o === c.o && next.d === c.d && next.h === c.h) return;
  // 換了起訖：下一次看到結果再算一次
  if (next.o !== c.o || next.d !== c.d) shownCommute = null;
  set({ commute: next });
}

/** 收起通勤（面板或通勤卡關掉時）。 */
export function clearCommute() {
  if (state.commute !== null) set(noCommute());
}

/** 收起通勤的 patch（並重設「看過結果」）。 */
function noCommute(): Pick<ViewState, "commute"> {
  shownCommute = null;
  return { commute: null };
}

/**
 * 通勤卡上出現結果（od 分片載好）時呼叫（AD-20）：同一組起訖只送一次 commute_result_shown，
 * 換時段、換平日假日不重送；換了起訖或收起後再開再送。不帶 props（不送站名）。
 */
export function commuteResultShown(o: string, d: string) {
  const key = `${o}>${d}`;
  if (key === shownCommute) return;
  shownCommute = key;
  track("commute_result_shown");
}

/**
 * 搭乘模式寫畫面狀態（只給 state/ride.ts 用）：搭乘、停靠時的站、收起其他選取與卡片、播放。
 * 停靠開的車站卡不經 selectStation()：不是使用者點的，不送 station_opened（AD-20，避免灌水「每位訪客開幾站」）。
 */
export function writeRide(patch: Partial<Pick<ViewState, "ride" | "station" | "district" | "focus" | "commute" | "sheet" | "playing">>) {
  if (patch.commute === null) shownCommute = null;
  // 上車（或還原搭乘的連結）：「這個時段最忙」卡與收集冊收起（8.2、8.3；搭乘中不畫皇冠與寶石）
  set(patch.ride ? { ...patch, crown: false, badges: false, gemPeek: null } : patch);
}

/** 任何小卡打開就暫停播放（共用卡框掛上時呼叫；走查 2026-11-11 F1）。關卡不恢復播放。 */
export function cardOpened() {
  setPlaying(false);
}
