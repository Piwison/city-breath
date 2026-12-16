// 8.2 這個時段最忙皇冠（冒煙測試；2026-12-16 Piwi 改成「跟自己比最忙」）：皇冠在哪一站、名牌的字與倍數、點名牌與點皇冠開哪張卡、
// 換時段皇冠會換站、沒有一站比平常忙時沒有皇冠、減少動態時直接換位置不轉不浮、鍵盤。每一步檢查畫面上最多一張卡（3.25）。
// 截圖到 e2e/screenshots/crown-*。
import { expect, test, type Page } from "@playwright/test";
import { deck, expectFocusOn, expectOneCard, open, shot, tabTo } from "./helpers";

// 2026-09 的站 ID（AD-2）
const WENDE = "s6b141ece";
const XIANSE = "s95ed0816";
const SYS_MEMORIAL = "s932492f9";
const DAAN_PARK = "s52a984e5";

/** 場景裡皇冠的中心（螢幕 px）與所在站；沒畫出來是 null。位置由場景每格寫在看不見的定位點上。 */
function crownAt(page: Page): Promise<{ id: string; x: number; y: number } | null> {
  return page.evaluate(() => {
    const m = document.querySelector<HTMLElement>(".crown-spot");
    if (!m || m.hidden) return null;
    const r = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(m.style.transform);
    return r ? { id: m.dataset.station ?? "", x: Number(r[1]), y: Number(r[2]) } : null;
  });
}

const plate = (page: Page) => page.locator("button.crown-plate");
const crownCard = (page: Page) => page.locator('section.card[data-kind="crown"]');

test("平日 8 點：皇冠在先嗇宮、名牌寫「平常的 4.1 倍」；點名牌列前 3 名 → 點一列換成車站卡 → ‹ 回到前 3 名", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await expect(plate(page)).toBeVisible();
  await expect(plate(page)).toContainText("這個時段最忙");
  await expect(plate(page)).toContainText("先嗇宮");
  await expect(plate(page)).toContainText("平常的 4.1 倍");
  await expect.poll(async () => (await crownAt(page))?.id, { message: "皇冠要在先嗇宮" }).toBe(XIANSE);
  // 畫面上沒有會被當成即時的字（體驗原則 3）
  expect(await page.locator("body").innerText()).not.toMatch(/此刻|現在/);
  await shot(page, "crown-01-weekday-8");

  await plate(page).click();
  const card = crownCard(page);
  await expect(card).toBeVisible();
  await expect(card.locator(".card-answer")).toHaveText("平日 8 點，跟自己平常比最忙的是先嗇宮：進出 2,400 人，是平常每小時的 4.1 倍");
  await expect(card.locator("li")).toHaveCount(3);
  await expect(card.locator("li").nth(0)).toContainText(/先嗇宮[\s\S]*4\.1 倍・進出 2,400 人/);
  await expect(card.locator("li").nth(1)).toContainText(/西湖[\s\S]*倍・進出 5,910 人/);
  await expect(card.locator("li").nth(2)).toContainText(/南港軟體園區[\s\S]*倍・進出 2,944 人/);
  await expect(card).toContainText("至少 1,000 人才排名");
  // 名牌讓路給卡片；畫面上只有一張卡
  await expect(plate(page)).toBeHidden();
  await expectOneCard(page);
  await shot(page, "crown-02-top3");

  // 點一列：同一個位置換成那站的車站卡，進出＝名單上的人數
  await card.getByRole("button", { name: /第 2 名，西湖/ }).click();
  const station = page.locator('section.card[data-kind="station"]');
  await expect(station.locator("h2")).toHaveText("西湖");
  await expect(station.locator(".card-stats div").nth(2).locator("b")).toHaveText("5,910");
  await expectOneCard(page);
  await station.getByRole("button", { name: "‹ 這個時段最忙" }).click();
  await expect(card).toBeVisible();
  await expectOneCard(page);

  // × 整張關：回到首頁，名牌回來
  await card.getByRole("button", { name: "關閉" }).click();
  await expect(page.locator("section.card")).toHaveCount(0);
  await expect(deck(page).getByRole("button", { name: "搭板南線" })).toBeVisible();
  await expect(plate(page)).toBeVisible();
});

test("點場景裡的皇冠開同一張卡；換時段皇冠跳到下一站（平日 7 點文德 → 8 點先嗇宮）", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=7");
  await expect.poll(async () => (await crownAt(page))?.id).toBe(WENDE);
  const at = (await crownAt(page))!;
  await page.touchscreen.tap(at.x, at.y);
  const card = crownCard(page);
  await expect(card).toBeVisible();
  await expect(card.locator(".card-answer")).toHaveText(/^平日 7 點，跟自己平常比最忙的是文德：進出 1,760 人，是平常每小時的 \d\.\d 倍$/);
  // 點皇冠不選區、不選站（鏡頭不動）
  expect(new URL(page.url()).searchParams.get("district")).toBeNull();
  expect(new URL(page.url()).searchParams.get("station")).toBeNull();
  await expectOneCard(page);
  await shot(page, "crown-03-tap-crown");

  // 卡內時間列：晚一小時，第一名換成先嗇宮，皇冠跟著跳過去
  await card.getByRole("button", { name: "後一小時" }).click();
  await expect(card.locator(".card-answer")).toContainText("跟自己平常比最忙的是先嗇宮");
  await expect.poll(async () => (await crownAt(page))?.id, { message: "皇冠要跳到先嗇宮" }).toBe(XIANSE);
  await expectOneCard(page);
  await shot(page, "crown-04-next-hour");
});

test("沒有一站比自己平常忙（平日 22 點國父紀念館 → 23 點）：皇冠消失，名牌與卡都說清楚", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=22");
  await expect.poll(async () => (await crownAt(page))?.id).toBe(SYS_MEMORIAL);
  await plate(page).click();
  const card = crownCard(page);
  await card.getByRole("button", { name: "後一小時" }).click();
  await expect(card.locator(".card-answer")).toHaveText("平日 23 點，沒有一站比自己平常更忙");
  await expect(card.locator("li")).toHaveCount(0);
  await expect.poll(() => crownAt(page)).toBeNull();
  await card.getByRole("button", { name: "關閉" }).click();
  await expect(plate(page)).toBeVisible();
  await expect(plate(page)).toContainText("沒有一站比自己平常更忙");
  await shot(page, "crown-05-no-crown");
});

test("假日下午 2 點：皇冠在大安森林公園", async ({ page }) => {
  await open(page, "/?month=2026-09&day=holiday&hour=14");
  await expect(plate(page)).toContainText("大安森林公園");
  await expect(plate(page)).toContainText(/平常的 \d\.\d 倍/);
  await expect.poll(async () => (await crownAt(page))?.id).toBe(DAAN_PARK);
  await shot(page, "crown-06-holiday-14");
});

test("鍵盤：Tab 到名牌、Enter 開前 3 名的卡、Esc 關掉後焦點回到名牌", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await tabTo(page, /^這個時段最忙：先嗇宮/);
  await page.keyboard.press("Enter");
  const card = crownCard(page);
  await expect(card).toBeVisible();
  await expect(card).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expectFocusOn(page, /^這個時段最忙：先嗇宮/);
});

test.describe("減少動態", () => {
  test.use({ reducedMotion: "reduce" });
  test("皇冠直接換位置，不轉、不浮、不跳", async ({ page }) => {
    await open(page, "/?month=2026-09&day=weekday&hour=7");
    await expect.poll(async () => (await crownAt(page))?.id).toBe(WENDE);
    await plate(page).click();
    const card = crownCard(page);
    await card.getByRole("button", { name: "後一小時" }).click();
    await expect.poll(async () => (await crownAt(page))?.id).toBe(XIANSE);
    // 停在那裡不動：隔一段時間位置一樣（沒有上下浮、沒有跳到一半）
    const a = await crownAt(page);
    await page.waitForTimeout(600);
    expect(await crownAt(page)).toEqual(a);
    await expectOneCard(page);
    await shot(page, "crown-07-reduced-motion");
  });
});
