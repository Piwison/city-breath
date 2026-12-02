// 鍵盤焦點（6.5）：只用 Tab、Enter、方向鍵、Esc 也走得完首頁。不是畫面狀態（不進網址、不保存），
// 只記「上一次是用鍵盤還是指標」與一張「焦點掉了要接到哪裡」的待辦。
//
// 為什麼需要：按鈕按下後常常整塊換掉（按「搭板南線」底座收起、搜尋選站後換成車站卡、Esc 關卡回到底座），
// 原本有焦點的元素不在了，瀏覽器把焦點丟回 <body>，下一次 Tab 又從頁首開始。這裡在下一格看焦點是不是掉了：
// 掉了就交給這一格登記的最優先的元素（卡片 > 打開卡片的那顆 > 底座）。只在用鍵盤時接，點按的人焦點不跟著跳。

/** 上一次輸入是鍵盤（Tab、方向鍵、Enter、Esc、空白鍵）。 */
let keyboard = false;
let installed = false;

const KEYS = new Set(["Tab", "Enter", "Escape", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);

function install() {
  if (installed || typeof addEventListener !== "function") return;
  installed = true;
  addEventListener("keydown", (e) => {
    if (KEYS.has(e.key)) keyboard = true;
  }, true);
  addEventListener("pointerdown", () => {
    keyboard = false;
  }, true);
}

/** 上一次輸入是不是鍵盤（測試與元件用）。 */
export function usingKeyboard(): boolean {
  install();
  return keyboard;
}

/** 焦點掉了：在 <body>（或沒有）上。 */
export function focusLost(): boolean {
  if (typeof document === "undefined") return false;
  const a = document.activeElement;
  return !a || a === document.body || !a.isConnected;
}

interface Request {
  priority: number;
  el: () => HTMLElement | null | undefined;
}

let pending: Request[] = [];
let scheduled = false;

/** 優先序：數字大的先。 */
export const FOCUS = {
  /** 首頁底座（關卡、下車回到首頁） */
  deck: 0,
  /** 打開卡片的那個元素（關卡時回到它） */
  opener: 1,
  /** 剛打開的卡片、搭乘的控制 */
  panel: 2,
} as const;

/**
 * 登記「焦點掉了就接到這裡」。下一格統一判斷：用鍵盤、焦點掉了，就交給最優先、還在畫面上的元素。
 * 沒有 DOM（vitest 的 node 環境）時不做事。
 */
export function rescueFocus(priority: number, el: () => HTMLElement | null | undefined): void {
  install();
  if (typeof requestAnimationFrame !== "function") return;
  pending.push({ priority, el });
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    const list = pending.sort((a, b) => b.priority - a.priority);
    pending = [];
    if (!keyboard || !focusLost()) return;
    for (const r of list) {
      const target = r.el();
      if (target?.isConnected && !target.closest("[hidden]")) {
        target.focus({ preventScroll: true });
        return;
      }
    }
  });
}

/** 首頁底座上一次按的是哪一條路：底座換成卡片再回來（元件重掛）時，焦點回到這一顆。 */
export type DeckPath = "find" | "ride" | "more";
let lastPath: DeckPath = "ride";

export function rememberDeckPath(p: DeckPath): void {
  lastPath = p;
}

export function deckPath(): DeckPath {
  return lastPath;
}

/** 元素標了 data-hands-focus（例：行政區選單）：它打開的卡片直接接走焦點，不必等焦點掉了。 */
export function handsFocus(el: Element | null): boolean {
  return !!el && el instanceof HTMLElement && el.dataset.handsFocus !== undefined;
}
