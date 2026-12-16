// 8.2 這個時段最忙皇冠（冒煙測試）：皇冠在哪一站、名牌的字與人數、點名牌與點皇冠開哪張卡、換時段皇冠會移動、
// 停止營運沒有皇冠、減少動態時直接換位置不轉不浮。每一步檢查畫面上最多一張卡（3.25）。截圖到 e2e/screenshots/crown-*。
import { expect, test, type Page } from "@playwright/test";
import { deck, expectFocusOn, expectOneCard, open, shot, tabTo } from "./helpers";

// 2026-09 的站 ID（AD-2）
const TAIPEI = "s560caae9";
const TAMSUI = "se32cfbc8";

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

test("首頁：皇冠在台北車站、名牌寫進出人數；點名牌列前 3 名 → 點一列換成車站卡 → ‹ 回到前 3 名", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await expect(plate(page)).toBeVisible();
  await expect(plate(page)).toContainText("這個時段最忙");
  await expect(plate(page)).toContainText("台北車站");
  await expect(plate(page)).toContainText("進出 26,567 人");
  await expect.poll(async () => (await crownAt(page))?.id, { message: "皇冠要在台北車站" }).toBe(TAIPEI);
  // 畫面上沒有會被當成即時的字（體驗原則 3）
  expect(await page.locator("body").innerText()).not.toMatch(/此刻|現在/);
  await shot(page, "crown-01-home");

  await plate(page).click();
  const card = crownCard(page);
  await expect(card).toBeVisible();
  await expect(card.locator(".card-answer")).toHaveText("平日 8 點，進出最多的是台北車站：26,567 人");
  await expect(card.locator("li")).toHaveCount(3);
  await expect(card.locator("li").nth(0)).toContainText("台北車站");
  await expect(card.locator("li").nth(1)).toContainText("南京復興");
  await expect(card.locator("li").nth(2)).toContainText("松江南京");
  // 名牌讓路給卡片；畫面上只有一張卡
  await expect(plate(page)).toBeHidden();
  await expectOneCard(page);
  await shot(page, "crown-02-top3");

  // 點一列：同一個位置換成那站的車站卡，進出＝名單上的人數
  await card.getByRole("button", { name: /第 2 名，南京復興/ }).click();
  const station = page.locator('section.card[data-kind="station"]');
  await expect(station.locator("h2")).toHaveText("南京復興");
  await expect(station.locator(".card-stats div").nth(2).locator("b")).toHaveText("14,526");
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

test("點場景裡的皇冠開同一張卡；換時段皇冠跳到下一站（0 點台北車站 → 1 點淡水）；停止營運沒有皇冠", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=0");
  await expect.poll(async () => (await crownAt(page))?.id).toBe(TAIPEI);
  const at = (await crownAt(page))!;
  await page.touchscreen.tap(at.x, at.y);
  const card = crownCard(page);
  await expect(card).toBeVisible();
  await expect(card.locator(".card-answer")).toHaveText("平日 0 點，進出最多的是台北車站：1,237 人");
  // 點皇冠不選區、不選站（鏡頭不動）
  expect(new URL(page.url()).searchParams.get("district")).toBeNull();
  expect(new URL(page.url()).searchParams.get("station")).toBeNull();
  await expectOneCard(page);
  await shot(page, "crown-03-tap-crown");

  // 卡內時間列：晚一小時，第一名換成淡水，皇冠跟著跳過去
  await card.getByRole("button", { name: "後一小時" }).click();
  await expect(card.locator(".card-answer")).toHaveText("平日 1 點，進出最多的是淡水：64 人");
  await expect.poll(async () => (await crownAt(page))?.id, { message: "皇冠要跳到淡水" }).toBe(TAMSUI);
  await expectOneCard(page);
  await shot(page, "crown-04-next-hour");

  // 關卡回到首頁：名牌跟著寫淡水（整點的值）
  await card.getByRole("button", { name: "關閉" }).click();
  await expect(plate(page)).toContainText("淡水");
  await expect(plate(page)).toContainText("進出 64 人");
  await shot(page, "crown-05-next-hour-home");

  // 2 點停止營運：沒有皇冠、沒有名次
  await plate(page).click();
  await card.getByRole("button", { name: "後一小時" }).click();
  await expect(card.locator(".card-answer")).toHaveText("平日 2 點捷運停止營運，沒有最忙的站");
  await expect(card.locator("li")).toHaveCount(0);
  await expect.poll(() => crownAt(page)).toBeNull();
  await card.getByRole("button", { name: "關閉" }).click();
  await expect(plate(page)).toBeHidden();
});

test("鍵盤：Tab 到名牌、Enter 開前 3 名的卡、Esc 關掉後焦點回到名牌", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await tabTo(page, /^這個時段最忙：台北車站/);
  await page.keyboard.press("Enter");
  const card = crownCard(page);
  await expect(card).toBeVisible();
  await expect(card).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expectFocusOn(page, /^這個時段最忙：台北車站/);
});

test.describe("減少動態", () => {
  test.use({ reducedMotion: "reduce" });
  test("皇冠直接換位置，不轉、不浮、不跳", async ({ page }) => {
    await open(page, "/?month=2026-09&day=weekday&hour=0");
    await expect.poll(async () => (await crownAt(page))?.id).toBe(TAIPEI);
    await plate(page).click();
    const card = crownCard(page);
    await card.getByRole("button", { name: "後一小時" }).click();
    await expect.poll(async () => (await crownAt(page))?.id).toBe(TAMSUI);
    // 停在那裡不動：隔一段時間位置一樣（沒有上下浮、沒有跳到一半）
    const a = await crownAt(page);
    await page.waitForTimeout(600);
    expect(await crownAt(page)).toEqual(a);
    await expectOneCard(page);
    await shot(page, "crown-06-reduced-motion");
  });
});
