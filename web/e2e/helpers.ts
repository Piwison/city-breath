// 冒煙測試共用（6.5）：開首頁、統一截圖、只用 Tab 走到某顆按鈕、檢查焦點看得見。
// 等待一律看畫面狀態（品牌載入畫面收起、底座的按鈕可以按），不用固定秒數：CI 沒有 GPU，場景是軟體渲染、很慢。
/// <reference types="node" />
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page } from "@playwright/test";

/** 截圖統一放這裡；CI 把整個資料夾存成產物「e2e-screenshots」。 */
export const SHOTS = join(dirname(fileURLToPath(import.meta.url)), "screenshots");

/** 截一張整個視窗（390×844、DPR 2）。名字照「流程-序號-畫面」。截圖要等場景畫完一格，大的畫面在 CI 上可能要幾十秒，不照點按的 30 秒算。 */
export async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`), timeout: 120_000 });
}

/**
 * 桌機的瀏覽器：滑鼠、一般螢幕的 1 倍解析度。CI 沒有顯示卡，1440×900 用 2 倍畫，截一張圖要 30 秒以上。
 * 用法：test.describe 裡 test.use({ ...DESKTOP, viewport: {…} })。
 */
export const DESKTOP = { deviceScaleFactor: 1, isMobile: false, hasTouch: false };

/** 首頁底座（沒開卡時）。 */
export const deck = (page: Page) => page.locator("section.home-deck");

/**
 * 3.25（Piwi 2026-12-02）：畫面上同時最多一張卡。分享是同一張卡的分享面、不是另一張；卡上也不會再蓋面板。
 * 每一步都檢查：卡（section.card）最多一個，而且有卡時沒有分享面板（dialog）或通勤面板蓋在上面
 * （「關於」是從卡底連結打開、蓋過小卡的說明面板，3.17，不算卡）。
 */
export async function expectOneCard(page: Page): Promise<void> {
  const { cards, dialogs } = await page.evaluate(() => ({
    cards: document.querySelectorAll("section.card").length,
    dialogs: document.querySelectorAll('dialog[open], section.find-sheet[aria-label="每天有多少人跟你同路？"]').length,
  }));
  expect(cards, "畫面上最多一張卡").toBeLessThanOrEqual(1);
  if (cards === 1) expect(dialogs, "卡上不再蓋面板").toBe(0);
}

/** 網址晚一點才寫（state/url.ts 的 URL_WRITE_MS），所以等它變成那個值，不能只看一次：機器慢時卡片先出來、網址還沒寫。 */
export async function expectParam(page: Page, key: string, value: string): Promise<void> {
  await expect.poll(() => new URL(page.url()).searchParams.get(key), { message: `網址的 ${key}` }).toBe(value);
}

/**
 * 按手機的返回鍵。layer＝這時應該疊了幾層：每一層的瀏覽紀錄（state/back.ts）是畫面變了之後才加的，
 * 機器慢時測試會搶在前面按、直接離開網站（真人看到畫面才按，紀錄早就加好了）。
 */
export async function pressBack(page: Page, layer: number): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => (history.state as { cityBreathLayer?: number } | null)?.cityBreathLayer ?? 0), { message: "瀏覽紀錄疊了幾層" })
    .toBe(layer);
  await page.goBack();
}

/**
 * 摘要高度時卡片有一半在畫面外，手指點不到：和使用者一樣先按把手展開。
 * （畫面本身不會捲，3.26；之前測試是靠瀏覽器偷偷把整個畫面往上捲才點得到的。）
 */
export async function expand(card: Locator): Promise<void> {
  if ((await card.getAttribute("data-sheet")) !== "full") await card.getByRole("button", { name: /^展開卡片/ }).click();
  await expect(card).toHaveAttribute("data-sheet", "full");
}

/**
 * 打開首頁（或帶查詢字串的分享連結）並等到可以操作：品牌載入畫面收起、場景畫出第一格。
 * home＝也等首頁底座的三條路都能按（打開的是卡片連結時不等底座）。
 */
export async function open(page: Page, path = "/", { home = true } = {}): Promise<void> {
  await page.goto(path);
  await expect(page.locator("#boot")).toHaveCount(0, { timeout: 90_000 });
  if (home) {
    await expect(deck(page).getByRole("button", { name: "搭板南線" })).toBeEnabled();
    await expect(deck(page).getByRole("button", { name: "找你的站" })).toBeEnabled();
  }
}

/** 目前焦點元素的名字：aria-label，沒有就是看得到的字。 */
export function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body) return "";
    return (a.getAttribute("aria-label") ?? a.textContent ?? "").replace(/\s+/g, " ").trim();
  });
}

/** 等焦點落到名字符合的元素上（焦點常在資料載好、元件掛上後才移過去，不能只看一次）。 */
export async function expectFocusOn(page: Page, name: string | RegExp): Promise<void> {
  const poll = expect.poll(() => focusedName(page), { message: `焦點要在「${name}」` });
  await (typeof name === "string" ? poll.toBe(name) : poll.toMatch(name));
}

/** 只按 Tab，直到焦點落在名字符合的元素上（最多 max 次）。 */
export async function tabTo(page: Page, name: RegExp, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    if (name.test(await focusedName(page))) return;
  }
  throw new Error(`按了 ${max} 次 Tab 還是到不了 ${name}（停在「${await focusedName(page)}」）`);
}

/** 焦點看得見：焦點元素（或包著它的輸入框外框）是 :focus-visible，而且畫得出框。 */
export async function expectFocusRing(page: Page): Promise<void> {
  const ring = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body) return { focused: false, visible: false, drawn: false };
    const box = a.closest<HTMLElement>(".find-input, .commute-hour") ?? a;
    const cs = getComputedStyle(box);
    return {
      focused: true,
      visible: a.matches(":focus-visible"),
      drawn: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
    };
  });
  expect(ring, "焦點要看得見").toEqual({ focused: true, visible: true, drawn: true });
}

/** 3.25 拉一條通勤線：場景裡某一站的目標環中心（螢幕 px；環沒畫出來是 null）。環在畫布上方的 SVG，位置由場景每格寫。 */
export function ringAt(page: Page, id: string): Promise<[number, number] | null> {
  return page.evaluate((id) => {
    const g = document.querySelector(`g[data-ring="${id}"]:not([data-off]) .c-ring-at`);
    if (!g || g.getAttribute("visibility") === "hidden") return null;
    const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute("transform") ?? "");
    return m ? [Number(m[1]), Number(m[2])] : null;
  }, id);
}

/** 3.25 弧頂標籤（「頂溪 → 台北車站 296 人」）看得到的字；沒出現是 null。 */
export function commuteLabel(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const l = document.querySelector<HTMLElement>(".clabel");
    return l && !l.hidden ? l.innerText.replace(/\s+/g, " ").trim() : null;
  });
}
