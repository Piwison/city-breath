// 8.3 城市徽章（冒煙測試）：首頁 8 顆發光的寶石、點寶石（44px 內）解鎖並開車站卡、彩紙、收集冊（找到的開車站卡、沒找到的鏡頭飛到寶石附近）、
// 從找你的站與通勤選到得主站也解鎖、重新整理後進度還在、封鎖 localStorage 時照常解鎖、鍵盤、減少動態（沒有彩紙、寶石不動）。
// 每一步檢查畫面上最多一張卡（3.25）。截圖到 e2e/screenshots/badges-*。
import { expect, test, type Page } from "@playwright/test";
import { deck, expand, expectFocusOn, expectOneCard, open, shot, tabTo } from "./helpers";

// 2026-09 的得主站 ID（AD-2；badges.test.ts 對過 stations.json）
const HEART = "s560caae9"; // 城市心臟・台北車站
const BEDROOM = "s9c267eda"; // 臥室之王・蘆洲
const SPIKE = "s95ed0816"; // 尖峰衝刺・先嗇宮
const GEMS = [HEART, BEDROOM, "sc3e844c7", "sf1e99579", "s932492f9", "s0225d9de", SPIKE, "s611ecd8e"];

type Gem = { id: string; x: number; y: number; found: boolean };
/** 場景裡畫出來的寶石（螢幕 px、找到沒）。位置由場景每格寫在看不見的定位點上。 */
function gems(page: Page): Promise<Gem[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".gem-spot")]
      .filter((m) => !m.hidden)
      .map((m) => {
        const r = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(m.style.transform)!;
        return { id: m.dataset.station ?? "", x: Number(r[1]), y: Number(r[2]), found: m.dataset.found !== undefined };
      }),
  );
}
const gem = async (page: Page, id: string) => (await gems(page)).find((g) => g.id === id) ?? null;
const confetti = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>(".gem-spots")?.dataset.confetti !== undefined);
const stationCard = (page: Page) => page.locator('section.card[data-kind="station"]');
const book = (page: Page) => page.locator('section.card[data-kind="badges"]');

test("首頁 8 顆發光的寶石；點寶石周圍 44px 內選到那一站（不是行政區）、解鎖、噴彩紙、開車站卡", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=10");
  await expect.poll(async () => (await gems(page)).map((g) => g.id).sort(), { message: "8 顆寶石都在畫面上" }).toEqual([...GEMS].sort());
  expect((await gems(page)).every((g) => !g.found)).toBe(true);
  await shot(page, "badges-01-home-gems");

  // 手指在寶石中心下方 18px（44px 圓的邊上）：選到先嗇宮，不是後面的行政區
  const g = (await gem(page, SPIKE))!;
  await page.touchscreen.tap(g.x, g.y + 18);
  const card = stationCard(page);
  await expect(card.locator("h2")).toHaveText("先嗇宮");
  await expect(card.locator(".badge-banner")).toContainText("解鎖徽章：尖峰衝刺");
  await expect(card.locator(".badge-banner")).toContainText(/平日最忙的 \d+ 點，進出是平常每小時的 [\d.]+ 倍，全線最集中。/);
  await expect(card.locator(".badge-banner")).toContainText("找到 1／8 個・看收集冊 ›");
  expect(new URL(page.url()).searchParams.get("station")).toBe(SPIKE);
  await expect.poll(() => confetti(page), { message: "解鎖時噴彩紙" }).toBe(true);
  await expect.poll(async () => (await gem(page, SPIKE))?.found, { message: "寶石變成找到的樣子" }).toBe(true);
  await expectOneCard(page);
  await page.waitForTimeout(900);
  await shot(page, "badges-02-unlock-moment");
  // 關卡、回到全景：找到的那顆變青綠、沒有光暈，其他 7 顆照樣發光
  await card.getByRole("button", { name: "關閉" }).click();
  await expect.poll(() => confetti(page)).toBe(false);
  await page.getByRole("button", { name: "回到全景" }).click();
  await expect.poll(async () => (await gems(page)).filter((x) => x.found).map((x) => x.id)).toEqual([SPIKE]);
  await expect.poll(async () => (await gems(page)).length).toBe(8);
  await page.waitForTimeout(1200);
  await shot(page, "badges-02b-found-one");
});

test("收集冊：從橫幅打開；找到的列開那站的車站卡、‹ 城市徽章回來；沒找到的列鏡頭飛到寶石附近、卡留著", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=10");
  await expect.poll(async () => (await gems(page)).length).toBe(8);
  const g = (await gem(page, SPIKE))!;
  await page.touchscreen.tap(g.x, g.y);
  await stationCard(page).getByRole("button", { name: /看收集冊/ }).click();
  const b = book(page);
  await expect(b).toBeVisible();
  await expect(b.locator(".card-answer")).toHaveText("找到 1／8 個徽章，還有 7 顆寶石在地圖上發光。");
  await expect(b.locator("li")).toHaveCount(8);
  await expect(b.locator("li").nth(6)).toContainText("尖峰衝刺・先嗇宮");
  await expect(b.locator("li").nth(0)).toContainText("一天進出最多人的是哪一站？");
  // 沒找到的不洩漏站名
  await expect(b.locator("li").nth(0)).not.toContainText("台北車站");
  await expectOneCard(page);
  await shot(page, "badges-03-book");

  // 沒找到的列（臥室之王）：鏡頭飛到那顆寶石附近，寶石在卡片上方的畫面裡；收集冊留著、沒有選站
  // 收集冊展開著點，卡片縮回摘要，寶石才不會被蓋住
  await expand(b);
  await b.getByRole("button", { name: /^臥室之王，還沒找到/ }).click();
  await expect(b).toHaveAttribute("data-sheet", "peek");
  await expect(b.locator(".card-answer")).toHaveText("臥室之王的寶石就在畫面裡：找找發光的那一顆，點它。");
  await expect
    .poll(async () => {
      const p = await gem(page, BEDROOM);
      const top = await b.evaluate((el) => el.getBoundingClientRect().top);
      return !!p && top > 400 && p.x > 20 && p.x < 370 && p.y > 60 && p.y < top - 10;
    }, { message: "蘆洲的寶石要在卡片上方的畫面裡" })
    .toBe(true);
  expect(new URL(page.url()).searchParams.get("station")).toBeNull();
  await expectOneCard(page);
  await shot(page, "badges-04-peek-gem");

  // 找到的列：同一個位置換成車站卡，「‹ 城市徽章」回到收集冊
  await expand(b);
  await b.getByRole("button", { name: /^尖峰衝刺：先嗇宮/ }).click();
  await expect(stationCard(page).locator("h2")).toHaveText("先嗇宮");
  // 之前就找到的：個性下面一行小字，不是答案下面的解鎖橫幅
  await expect(stationCard(page).locator(".badge-note")).toContainText("徽章：尖峰衝刺");
  await expect(stationCard(page).locator(".badge-banner")).toHaveCount(0);
  await expectOneCard(page);
  await stationCard(page).getByRole("button", { name: "‹ 城市徽章" }).click();
  await expect(b).toBeVisible();
  await b.getByRole("button", { name: "關閉" }).click();
  await expect(page.locator("section.card")).toHaveCount(0);
});

test("從找你的站、通勤選到得主站也解鎖；重新整理後進度還在（「⋯更多」寫 2/8）", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await deck(page).getByRole("button", { name: "找你的站" }).click();
  const search = page.getByRole("dialog", { name: "找你的站" });
  await search.getByRole("searchbox", { name: "找車站" }).fill("蘆洲");
  await search.getByRole("button", { name: "蘆洲" }).click();
  await expect(stationCard(page).locator(".badge-banner")).toContainText("解鎖徽章：臥室之王");

  // 通勤：從頂溪拉一條線到台北車站（迄站是城市心臟的得主）
  await stationCard(page).getByRole("button", { name: "關閉" }).click();
  await deck(page).getByRole("button", { name: "找你的站" }).click();
  await search.getByRole("searchbox", { name: "找車站" }).fill("頂溪");
  await search.getByRole("button", { name: "頂溪" }).click();
  await stationCard(page).getByRole("button", { name: /拉一條通勤線/ }).first().click();
  await page.locator('section.card[data-kind="aim"]').getByRole("button", { name: /台北車站/ }).click();
  const commute = page.locator('section.card[data-kind="commute"]');
  await expect(commute.locator(".badge-banner")).toContainText("解鎖徽章：城市心臟");
  await expectOneCard(page);
  await shot(page, "badges-05-commute-unlock");

  // 重新整理：進度還在（存在這個瀏覽器）
  await page.goto("/?month=2026-09&day=weekday&hour=10");
  await open(page, "/?month=2026-09&day=weekday&hour=10");
  await expect.poll(async () => (await gems(page)).filter((g) => g.found).map((g) => g.id).sort()).toEqual([HEART, BEDROOM].sort());
  await deck(page).getByRole("button", { name: "更多" }).click();
  await expect(deck(page).getByRole("button", { name: /^城市徽章，找到 2／8 個/ })).toBeVisible();
  await deck(page).getByRole("button", { name: /^城市徽章/ }).click();
  await expect(book(page).locator(".card-answer")).toContainText("找到 2／8 個徽章");
  // 進度不進網址
  expect(page.url()).not.toMatch(/badge|heart|bedroom/);
  await shot(page, "badges-06-book-after-reload");
  // 重新收集：回到 0
  await expand(book(page));
  await book(page).getByRole("button", { name: "重新收集" }).click();
  await expect(book(page).locator(".card-answer")).toContainText("還沒找到徽章");
});

test("封鎖 localStorage（存取丟錯）時照常解鎖，只是不保存", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("SecurityError");
      },
    });
  });
  await open(page, "/?month=2026-09&day=weekday&hour=10");
  await expect.poll(async () => (await gems(page)).length).toBe(8);
  const g = (await gem(page, SPIKE))!;
  await page.touchscreen.tap(g.x, g.y);
  await expect(stationCard(page).locator(".badge-banner")).toContainText("解鎖徽章：尖峰衝刺");
  await stationCard(page).getByRole("button", { name: /看收集冊/ }).click();
  await expect(book(page).locator(".card-answer")).toContainText("找到 1／8 個徽章");
});

test("鍵盤：「⋯更多」→ 城市徽章 → 收集冊，Tab 到沒找到的列、Enter 飛到寶石附近，Esc 關掉回到「更多」", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=10");
  await tabTo(page, /^更多$/);
  await page.keyboard.press("Enter");
  await expectFocusOn(page, "關於與資料來源");
  await page.keyboard.press("ArrowDown");
  await expectFocusOn(page, /^城市徽章，找到 0／8 個/);
  await page.keyboard.press("Enter");
  const b = book(page);
  await expect(b).toBeVisible();
  await expect(b).toBeFocused();
  await tabTo(page, /^臥室之王，還沒找到/, 20);
  await page.keyboard.press("Enter");
  await expect(b.locator(".card-answer")).toHaveText("臥室之王的寶石就在畫面裡：找找發光的那一顆，點它。");
  await expect(b).toHaveAttribute("data-sheet", "peek");
  await expect(b).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(b).toHaveCount(0);
  await expectFocusOn(page, "更多");
});

test.describe("減少動態", () => {
  test.use({ reducedMotion: "reduce" });
  test("解鎖時沒有彩紙、橫幅不彈；寶石不轉不浮（隔一段時間位置一樣）", async ({ page }) => {
    await open(page, "/?month=2026-09&day=weekday&hour=10");
    await expect.poll(async () => (await gems(page)).length).toBe(8);
    const a = await gems(page);
    await page.waitForTimeout(600);
    expect(await gems(page)).toEqual(a);
    const g = a.find((x) => x.id === SPIKE)!;
    await page.touchscreen.tap(g.x, g.y);
    const banner = stationCard(page).locator(".badge-banner");
    await expect(banner).toContainText("解鎖徽章：尖峰衝刺");
    expect(await banner.evaluate((el) => getComputedStyle(el).animationName)).toBe("badge-fade");
    await expect.poll(async () => (await gem(page, SPIKE))?.found).toBe(true);
    // 等一下：一直沒有彩紙
    for (let k = 0; k < 4; k++) {
      expect(await confetti(page)).toBe(false);
      await page.waitForTimeout(250);
    }
    await expectOneCard(page);
    await shot(page, "badges-07-reduced-motion");
  });
});
