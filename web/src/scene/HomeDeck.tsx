// 首頁的三條路（3.24，Piwi 2026-11-21 選原型 C「一個底座」；DESIGN.md 版面、體驗原則 9、10）。
// 畫面下方一張玻璃底座：上半是③看城市呼吸（TimeBar：播放、時間與月份日型、平日／假日、細拖曳條），分隔線，
// 下排「找你的站（②，次）｜搭板南線（①，主，最大、置中）｜⋯更多」。按 ⋯ 底座就地翻成更多清單（不另開一層），再按翻回；
// Esc、點場景、開卡、上車也翻回。更多清單：關於（3.17，第一項）、城市徽章（8.3，收集冊）、分享這一刻、圖層（含音效開關）、播放速度、
// 靜態模式、怎麼看這張圖（文字圖例）。
// 按「關於」：清單翻回、底座收起，從下方浮起關於面板（about/About.tsx；開不開在 state/view.ts 的 about）。
// 「回到全景」是貼在底座（或小卡）右上方的膠囊，只在鏡頭被移動過（state/view.ts 的 away）或選了區、站、流向時出現。
// 搭乘結束（到終點或按下車）的分享鈕也在這裡：開 3.15 的分享面板，只有複製連結（ride＋station，打開回到那一站、暫停中）。
// 更多清單開不開是首頁的暫時 UI 狀態（ScenePage 持有，同 4.1 搜尋面板），不進網址、不保存；其餘畫面狀態都在 state/。
// 動畫只有淡入（@starting-style＋--dur-enter），減少動態時時長歸零＝直接切換，不滑不彈。
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { monthLabel } from "../card/DistrictCard";
import { whenLabel } from "../data/periods";
import type { FlowSource, StationIndex } from "../data/views";
import { PinIcon } from "../find/FindStation";
import { setStillMode } from "../state/clock";
import { FOCUS, deckPath, rememberDeckPath, rescueFocus, usingKeyboard } from "../state/focus";
import { getView, openAbout, setPlaying, setSpeed, useView } from "../state/view";
import { SharePanel, ShareIcon, type ShareTarget } from "../share/SharePanel";
import { GemIcon, useBadgeProgress } from "../card/BadgeCard";
import { FlowLegend, type LegendLink } from "./FlowLegend";
import { LayerList } from "./LayerPanel";
import { Sub, TimeBar } from "./TimeBar";
import { prefersReducedMotion } from "./webgl";

export function TrainIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.5" y="1.8" width="9" height="10" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.8 7.2h8.4M5.6 14.2l1-2.2M10.4 14.2l-1-2.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="6" cy="9.6" r=".9" fill="currentColor" />
      <circle cx="10" cy="9.6" r=".9" fill="currentColor" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="3" cy="8" r="1.4" fill="currentColor" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" />
      <circle cx="13" cy="8" r="1.4" fill="currentColor" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="8" r="1.8" fill="currentColor" />
    </svg>
  );
}

const ICONS = {
  about: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="4.9" r="0.95" fill="currentColor" />
    </svg>
  ),
  layers: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.8L14.5 5 8 8.2 1.5 5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M1.5 8L8 11.2 14.5 8M1.5 11L8 14.2 14.5 11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  ),
  speed: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 3.5v9l5-4.5zM8.5 3.5v9l5-4.5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  ),
  still: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 5h12M2 8h12M2 11h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  legend: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 4.5h5M2 8h7M2 11.5h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M10 4.5h4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  chev: (
    <svg className="chev" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

/** 「分享這一刻」的分享目標（3.15 原本上方的按鈕；3.24 收進更多）：停在這一刻再讀時刻。 */
export function momentTarget(month?: string): ShareTarget {
  setPlaying(false);
  const v = getView();
  const when = whenLabel(v.dayType, v.hour);
  return {
    kicker: "全城",
    title: month ? `台北捷運・${monthLabel(month)}` : "台北捷運",
    when,
    summary: `${when}的台北捷運：各行政區之間，每小時誰去了哪。`,
  };
}

/** 搭乘結束的分享目標（3.24）：連結由 shareLink() 依畫面狀態產生＝ride＋station（打開回到這一站、暫停中）。 */
export function rideTarget(line: string, station: string): ShareTarget {
  return {
    heading: "分享這趟搭乘",
    kicker: line,
    title: station,
    when: `打開會停在${station}、暫停中`,
    summary: `搭${line}，停在${station}。`,
  };
}

type Expand = "layers" | "legend" | null;

/** 更多清單裡的 ↑↓（6.5）：在清單的按鈕之間移動焦點（頭尾不相接）；不是 ↑↓ 或不在清單按鈕上就不處理。 */
function menuArrows(e: ReactKeyboardEvent<HTMLUListElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>(".mitem:not(:disabled)")];
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  const next = items[e.key === "ArrowDown" ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1)];
  e.preventDefault();
  next.focus();
}

/**
 * 更多清單（底座翻過來的那一面）。每一項的功能和 3.24 之前相同：分享這一刻開 3.15 的分享面板（只有複製連結）、
 * 圖層是同一份開關、播放速度 1x／2x、靜態模式（停在 8 點、光點換成光帶）、怎麼看這張圖是原本時間軸下方的文字圖例。
 */
export function MoreMenu({
  month,
  source,
  stations,
  legend,
  onShare,
  onAbout,
  onBadges,
  initial = null,
}: {
  month?: string;
  source?: FlowSource;
  stations?: StationIndex;
  legend: LegendLink;
  onShare: () => void;
  /** 按「關於」（3.17）：翻回底座並打開關於面板 */
  onAbout: () => void;
  /** 按「城市徽章」（8.3）：打開收集冊（卡片打開時清單翻回） */
  onBadges?: () => void;
  /** 一開始展開哪一項（測試用） */
  initial?: Expand;
}) {
  const speed = useView((s) => s.speed);
  const still = useView((s) => s.still);
  const [open, setOpen] = useState<Expand>(initial);
  const id = useId();
  const toggle = (k: Exclude<Expand, null>) => setOpen((o) => (o === k ? null : k));
  // 展開的內容在清單的下緣之外時（手機瀏覽器的工具列開著，清單只有約 345px 高），把那一項捲到清單最上面，不然看起來像沒反應（3.26）
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = list.current;
    const item = open && ul?.querySelector<HTMLElement>(".mbody")?.closest("li");
    if (!ul || !item || item.offsetTop + item.offsetHeight <= ul.offsetTop + ul.scrollTop + ul.clientHeight) return;
    ul.scrollTo({ top: item.offsetTop - ul.offsetTop, behavior: getView().still || prefersReducedMotion() ? "auto" : "smooth" });
  }, [open]);
  return (
    <ul ref={list} className="deck-menu" aria-label="更多" onKeyDown={menuArrows}>
      <li>
        <button type="button" className="mitem" aria-haspopup="dialog" disabled={!month} onClick={onAbout}>
          {ICONS.about}
          <span className="label">關於與資料來源</span>
        </button>
      </li>
      {stations && onBadges && <BadgesItem stations={stations} onClick={onBadges} />}
      <li>
        <button type="button" className="mitem" aria-haspopup="dialog" disabled={!month} onClick={onShare}>
          <ShareIcon />
          <span className="label">分享這一刻</span>
        </button>
      </li>
      <li>
        <button type="button" className="mitem" aria-expanded={open === "layers"} aria-controls={`${id}-layers`} onClick={() => toggle("layers")}>
          {ICONS.layers}
          <span className="label">圖層</span>
          {ICONS.chev}
        </button>
        {open === "layers" && (
          <div id={`${id}-layers`} className="mbody">
            <LayerList month={month} />
          </div>
        )}
      </li>
      <li>
        <button
          type="button"
          className="mitem"
          aria-label={`播放速度 ${speed} 倍，按一下換成 ${speed === 1 ? 2 : 1} 倍`}
          onClick={() => setSpeed(speed === 1 ? 2 : 1)}
        >
          {ICONS.speed}
          <span className="label">播放速度</span>
          <span className="val num">{speed}x</span>
        </button>
      </li>
      <li>
        <button
          type="button"
          className="mitem"
          aria-pressed={still}
          title={still ? "靜態模式開：停在 8 點、光點換成光帶" : "靜態模式關"}
          onClick={() => setStillMode(!still)}
        >
          {ICONS.still}
          <span className="label">靜態模式</span>
          <span className="val">{still ? "開" : "關"}</span>
        </button>
      </li>
      <li>
        <button type="button" className="mitem" aria-expanded={open === "legend"} aria-controls={`${id}-legend`} onClick={() => toggle("legend")}>
          {ICONS.legend}
          <span className="label">怎麼看這張圖</span>
          {ICONS.chev}
        </button>
        {open === "legend" && (
          <div id={`${id}-legend`} className="mbody">
            <p className="mnote">
              <Sub month={month} source={source} />
            </p>
            <FlowLegend source={source} stations={stations} link={legend} />
          </div>
        )}
      </li>
    </ul>
  );
}

/** 更多清單的「城市徽章 3/8」（8.3）：打開收集冊。 */
function BadgesItem({ stations, onClick }: { stations: StationIndex; onClick: () => void }) {
  const { n, total } = useBadgeProgress(stations);
  return (
    <li>
      <button type="button" className="mitem" aria-label={`城市徽章，找到 ${n}／${total} 個，打開收集冊`} onClick={onClick}>
        <GemIcon />
        <span className="label">城市徽章</span>
        <span className="val num">
          {n}/{total}
        </span>
      </button>
    </li>
  );
}

/**
 * 首頁底座（沒開卡、沒在搭乘時）。menu：底座翻成更多清單；hidden：搜尋或通勤面板蓋著時收起（元素留著，
 * 面板關掉時焦點回得到「找你的站」）。
 */
export function HomeDeck({
  month,
  source,
  stations,
  legend,
  rideReady,
  findReady,
  onRide,
  onFind,
  onBadges,
  menu,
  onMenu,
  hidden = false,
}: {
  month?: string;
  source?: FlowSource;
  stations?: StationIndex;
  legend: LegendLink;
  rideReady: boolean;
  findReady: boolean;
  onRide: () => void;
  onFind: () => void;
  /** 「⋯更多」的「城市徽章」（8.3） */
  onBadges?: () => void;
  menu: boolean;
  onMenu: (open: boolean) => void;
  hidden?: boolean;
}) {
  const [share, setShare] = useState<ShareTarget | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const find = useRef<HTMLButtonElement>(null);
  const ride = useRef<HTMLButtonElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // 鍵盤（6.5）：底座回來（關卡、回到首頁）或面板關掉時焦點掉了，就接到上一次按的那條路（state/focus.ts 記著，
  // 底座換成卡片再回來也記得），沒按過就接到「搭板南線」
  useEffect(() => {
    if (hidden) return;
    rescueFocus(FOCUS.deck, () => ({ find, ride, more })[deckPath()].current);
  }, [hidden]);
  // 用鍵盤翻開更多清單：焦點進清單的第一項（清單在按鈕前面，不然要倒退 Tab 才到得了）
  useEffect(() => {
    if (menu && usingKeyboard()) face.current?.querySelector<HTMLButtonElement>(".mitem:not(:disabled)")?.focus({ preventScroll: true });
  }, [menu]);

  // Esc 翻回（分享面板開著時 Esc 歸它），焦點回到 ⋯
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      onMenu(false);
      more.current?.focus({ preventScroll: true });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [menu, onMenu]);

  return (
    <section className="hud scene-dock home-deck" aria-label="首頁" data-menu={menu || undefined} hidden={hidden}>
      {menu ? (
        <div ref={face} id={menuId} className="deck-face">
          <MoreMenu
            month={month}
            source={source}
            stations={stations}
            legend={legend}
            onShare={() => {
              onMenu(false);
              setShare(momentTarget(month));
            }}
            onAbout={() => {
              onMenu(false);
              openAbout("top");
            }}
            onBadges={onBadges}
          />
        </div>
      ) : (
        <div className="deck-face">
          <TimeBar month={month} source={source} />
        </div>
      )}
      <div className="deck-divider" aria-hidden="true" />
      <div className="deck-paths">
        <button
          ref={find}
          type="button"
          className="deck-side deck-find"
          aria-haspopup="dialog"
          disabled={!findReady}
          onClick={() => {
            rememberDeckPath("find");
            onFind();
          }}
        >
          <PinIcon />
          找你的站
        </button>
        <button
          ref={ride}
          type="button"
          className="deck-ride"
          disabled={!rideReady}
          onClick={() => {
            rememberDeckPath("ride");
            onRide();
          }}
        >
          <TrainIcon />
          搭板南線
        </button>
        <button
          ref={more}
          type="button"
          className="deck-side deck-more"
          aria-expanded={menu}
          aria-controls={menu ? menuId : undefined}
          onClick={() => {
            rememberDeckPath("more");
            onMenu(!menu);
          }}
        >
          <MoreIcon />
          更多
        </button>
      </div>
      {share && <SharePanel open target={share} onClose={() => setShare(null)} />}
    </section>
  );
}

/**
 * 「回到全景」該不該出現（3.24）：沒在搭乘，且鏡頭離開了開場構圖（away）。使用者動了鏡頭（CameraRig），
 * 或選了區、站、流向時鏡頭飛走（Selection）都會設 away；按了回到全景就清掉，所以卡片還開著也收起（票面「按了…收起」）。
 */
export const showRecenter = (s: { ride: unknown; away: boolean }) => s.ride === null && s.away;

/** 「回到全景」膠囊：貼在底座（或小卡）右上方；按了飛回開場構圖（CameraRig 清掉 away）後收起。 */
export function RecenterButton({ onHome, hidden = false }: { onHome: () => void; hidden?: boolean }) {
  const show = useView(showRecenter);
  if (!show || hidden) return null;
  return (
    <button type="button" className="hud home-recenter" onClick={onHome}>
      <HomeIcon />
      回到全景
    </button>
  );
}

/** 搭乘結束的分享鈕（到終點的控制列、下車小卡共用）：開分享面板，只有複製連結。 */
export function RideShare({ line, station, className }: { line: string; station: string; className: string }) {
  const [target, setTarget] = useState<ShareTarget | null>(null);
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setTarget(rideTarget(line, station))}>
        <ShareIcon />
        分享
      </button>
      {target && <SharePanel open target={target} onClose={() => setTarget(null)} />}
    </>
  );
}

/** 下車後的小卡（3.24）：在哪一站下車、分享（只有複製連結）、回到首頁。 */
export function RideEnd({ line, station, docked, onHome }: { line: string; station: string; docked: boolean; onHome: () => void }) {
  const ref = useRef<HTMLElement>(null);
  // 鍵盤（6.5）：按「下車」後控制列換成這張小卡，焦點接到第一顆（分享）
  useEffect(() => rescueFocus(FOCUS.panel, () => ref.current?.querySelector("button")), []);
  return (
    <section ref={ref} className="hud ride-end" aria-label="搭乘結束">
      <h2>{docked ? `在${station}下車` : `在${station}附近下車`}</h2>
      <p>把這一站傳給朋友：連結打開會停在{station}、暫停中。</p>
      <div className="ride-end-btns">
        <RideShare line={line} station={station} className="ride-end-share" />
        <button type="button" className="ride-end-home" onClick={onHome}>
          回到首頁
        </button>
      </div>
    </section>
  );
}
