// 只用鍵盤（6.5）：Tab、Enter、方向鍵、Esc。開得到也關得掉行政區卡、車站卡、通勤卡；按得到「搭板南線」「找你的站」
// 「⋯更多」與搭乘的暫停／下一站／下車；每一步焦點都看得見。網頁載入後不用滑鼠、不打字。
import { expect, test } from "@playwright/test";
import { deck, expectFocusOn, expectFocusRing, expectOneCard, focusedName, open, shot, tabTo } from "./helpers";

test("行政區卡：Tab 到行政區選單、方向鍵換區、Enter 打開、Esc 關掉", async ({ page }) => {
  await open(page);
  await tabTo(page, /^選行政區：/);
  await expectFocusRing(page);
  const picker = page.locator(".district-keys-btn");
  await expect(picker).toBeVisible();
  const first = (await picker.locator(".district-keys-name").textContent())?.trim();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const name = (await picker.locator(".district-keys-name").textContent())?.trim() ?? "";
  expect(name).not.toBe(first);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await expect(picker.locator(".district-keys-name")).toHaveText(name);
  await shot(page, "keys-01-district-picker");

  await page.keyboard.press("Enter");
  const card = page.locator('section.card[data-kind="district"]');
  await expect(card).toBeVisible();
  await expect(card.locator("h2")).toHaveText(name);
  // 焦點進了卡片
  await expect(card).toBeFocused();
  await expectFocusRing(page);
  await shot(page, "keys-02-district-card");

  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  // 關卡後焦點回到行政區選單
  await expect(picker).toBeFocused();
  await expectFocusRing(page);
});

test("找你的站 → 車站卡 → 拉一條通勤線 → 其他站 → 通勤卡，Esc 一層一層關回首頁", async ({ page }) => {
  await open(page);
  await tabTo(page, /^找你的站$/);
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  const search = page.getByRole("dialog", { name: "找你的站" });
  await expect(search).toBeVisible();
  await expect(search.getByRole("searchbox", { name: "找車站" })).toBeFocused();
  // ↓ 到清單第一站，再 ↓ 下一站、↑ 回來
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  const origin = await focusedName(page);
  expect(origin).not.toBe("");
  await expectFocusRing(page);
  await shot(page, "keys-03-search-arrows");
  await page.keyboard.press("Enter");

  const station = page.locator('section.card[data-kind="station"]');
  await expect(station).toBeVisible();
  await expect(station.locator("h2")).toHaveText(origin);
  await expect(station).toBeFocused();
  await expectFocusRing(page);
  await shot(page, "keys-04-station-card");

  // 3.25 拉一條通勤線：同一張卡縮成瞄準列，焦點接到卡片
  await tabTo(page, /拉一條通勤線/);
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  const aim = page.locator('section.card[data-kind="aim"]');
  await expect(aim).toBeVisible();
  await expect(station).toHaveCount(0);
  await expect(aim).toBeFocused();
  await expectOneCard(page);
  // Esc：瞄準列 → 車站卡
  await page.keyboard.press("Escape");
  await expect(station).toBeVisible();
  await expect(station).toBeFocused();
  await expectOneCard(page);
  await tabTo(page, /拉一條通勤線/);
  await page.keyboard.press("Enter");
  await expect(aim).toBeFocused();
  // 其他站：同一張卡展開成搜尋，焦點在輸入框
  await tabTo(page, /^其他站$/);
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  await expect(aim.getByRole("searchbox", { name: "選迄站" })).toBeFocused();
  await expectOneCard(page);
  // 清單：最近用過（起站）→ 第一條線的第一站 → 第二站；起站之外挑一站
  let dest = "";
  for (let i = 0; i < 6 && (dest === "" || dest === origin); i++) {
    await page.keyboard.press("ArrowDown");
    dest = await focusedName(page);
  }
  expect(dest).not.toBe(origin);
  await page.keyboard.press("Enter");

  const commute = page.locator('section.card[data-kind="commute"]');
  await expect(commute).toBeVisible();
  // 標題「起站 → 迄站」（箭頭之後有一個只給螢幕報讀的「到」）
  await expect(commute.locator("h2")).toHaveText(`${origin} → 到${dest}`);
  await expect(commute).toBeFocused();
  await expectFocusRing(page);
  await expectOneCard(page);
  await shot(page, "keys-05-commute-card");

  // 分享面：Enter 翻過去、Esc 先回到通勤卡那一面（焦點回到分享鈕）
  await tabTo(page, /^分享$/);
  await page.keyboard.press("Enter");
  await expect(commute).toHaveAttribute("data-face", "share");
  await expectOneCard(page);
  await page.keyboard.press("Escape");
  await expect(commute).not.toHaveAttribute("data-face", "share");
  await expectFocusOn(page, "分享");

  // Esc 一層一層退：通勤卡 → 起站的車站卡 → 首頁
  await page.keyboard.press("Escape");
  await expect(commute).toHaveCount(0);
  await expect(station).toBeVisible();
  await expect(station).toBeFocused();
  await expectOneCard(page);
  await page.keyboard.press("Escape");
  await expect(station).toHaveCount(0);
  await expect(deck(page)).toBeVisible();
  await expectFocusOn(page, "找你的站");
  await expectFocusRing(page);
});

test("「⋯更多」：Enter 翻開、方向鍵在清單裡移動、Enter 開關於、Esc 關掉", async ({ page }) => {
  await open(page);
  await tabTo(page, /^更多$/);
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  const menu = deck(page).getByRole("list", { name: "更多" });
  await expect(menu).toBeVisible();
  // 焦點進清單第一項
  await expectFocusOn(page, "關於與資料來源");
  await page.keyboard.press("ArrowDown");
  // 8.3 起第二項是城市徽章（收集冊）
  await expectFocusOn(page, /^城市徽章，找到 0／8 個/);
  await page.keyboard.press("ArrowDown");
  await expectFocusOn(page, "分享這一刻");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expectFocusOn(page, "關於與資料來源");
  await expectFocusRing(page);
  await shot(page, "keys-06-more-menu");

  await page.keyboard.press("Enter");
  const about = page.getByRole("dialog", { name: "關於" });
  await expect(about).toBeVisible();
  await expect(about).toBeFocused();
  await shot(page, "keys-07-about");
  await page.keyboard.press("Escape");
  await expect(about).toHaveCount(0);
  await expectFocusOn(page, "更多");
  await expectFocusRing(page);

  // 再翻開一次，Esc 翻回、焦點回到 ⋯
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expectFocusOn(page, "更多");
});

test("搭板南線：Enter 上車，Tab 到暫停、下一站、下車", async ({ page }) => {
  await open(page);
  await tabTo(page, /^搭板南線$/);
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  const controls = page.getByRole("group", { name: "搭乘板南線" });
  await expect(controls).toBeVisible();
  // 上車後焦點接到「暫停」
  await expect(controls.getByRole("button", { name: "暫停" })).toBeFocused();
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  await expect(controls.getByRole("button", { name: "繼續" })).toBeFocused();

  await page.keyboard.press("Tab");
  await expectFocusOn(page, "下一站");
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  const card = page.locator('section.card[data-kind="station"]');
  await expect(card).toBeVisible();
  // 停靠開卡時焦點留在控制上（卡片不搶焦點）
  await expectFocusOn(page, "下一站");
  await shot(page, "keys-08-ride-docked");

  await page.keyboard.press("Tab");
  await expectFocusOn(page, "下車");
  await expectFocusRing(page);
  await page.keyboard.press("Enter");
  const end = page.getByRole("region", { name: "搭乘結束" });
  await expect(end).toBeVisible();
  await expectFocusOn(page, "分享");
  await expectFocusRing(page);
  await shot(page, "keys-09-ride-left");

  await tabTo(page, /^回到首頁$/, 3);
  await page.keyboard.press("Enter");
  await expect(deck(page)).toBeVisible();
  await expectFocusOn(page, "搭板南線");
  await expectFocusRing(page);
});
