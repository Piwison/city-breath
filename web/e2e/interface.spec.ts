// 3.26 介面修正（冒煙測試）：手機的返回鍵一層一層退、很窄與橫放的手機、整天長條用鍵盤與滑動換小時、分頁標題、
// 最大的流向一定有標籤、地圖拖曳後鏡頭還貼著地面（看得到的結果：回到全景才收起膠囊）。截圖到 e2e/screenshots/ui-*。
import { expect, test, type Page } from "@playwright/test";
import { deck, expectOneCard, open, shot, tabTo } from "./helpers";

const station = (page: Page) => page.locator('section.card[data-kind="station"]');
/** 底座裡超出玻璃邊緣的元素。 */
const outside = (page: Page) =>
  deck(page).evaluate((d) => {
    const r = d.getBoundingClientRect();
    return [...d.querySelectorAll("*")]
      .filter((e) => {
        const q = e.getBoundingClientRect();
        return q.width > 0 && (q.right > r.right + 0.5 || q.left < r.left - 0.5);
      })
      .map((e) => e.className || e.tagName);
  });

test("手機的返回鍵：通勤卡 → 車站卡 → 首頁，一次退一層；首頁再按才離開網站", async ({ page }) => {
  await page.goto("about:blank");
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  const title = await page.title();
  await deck(page).getByRole("button", { name: "找你的站" }).click();
  const search = page.getByRole("dialog", { name: "找你的站" });
  await search.getByRole("searchbox", { name: "找車站" }).fill("頂溪");
  await search.getByRole("button", { name: "頂溪" }).click();
  await expect(station(page).locator("h2")).toHaveText("頂溪");
  await expect(page).toHaveTitle("頂溪｜城市呼吸");
  await station(page).getByRole("button", { name: /^台北車站 .*拉一條通勤線過去$/ }).click();
  const commute = page.locator('section.card[data-kind="commute"]');
  await expect(commute).toBeVisible();
  await expect(page).toHaveTitle("頂溪 → 台北車站｜城市呼吸");
  await expect.poll(() => new URL(page.url()).searchParams.get("to")).not.toBeNull();

  // 分享面也算一層
  await commute.getByRole("button", { name: "分享" }).click();
  await expect(commute).toHaveAttribute("data-face", "share");
  await page.goBack();
  await expect(commute).toBeVisible();
  await expect(commute).not.toHaveAttribute("data-face", "share");

  await page.goBack();
  await expect(station(page).locator("h2")).toHaveText("頂溪");
  await expect(commute).toHaveCount(0);
  await expectOneCard(page);
  // 網址跟著畫面，不是停在開卡之前的那一筆
  await expect.poll(() => new URL(page.url()).searchParams.get("station")).toBe("sd3f4ec1f");
  await expect.poll(() => new URL(page.url()).searchParams.get("to")).toBeNull();

  await page.goBack();
  await expect(deck(page)).toBeVisible();
  await expect(page.locator("section.card")).toHaveCount(0);
  await expect(page).toHaveTitle(title);
  await expect.poll(() => new URL(page.url()).searchParams.get("station")).toBeNull();

  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("用 × 關掉之後，返回直接離開（不會按了沒反應）；搭乘中按返回回到首頁", async ({ page }) => {
  await page.goto("about:blank");
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await deck(page).getByRole("button", { name: "更多" }).click();
  await expect(deck(page)).toHaveAttribute("data-menu", "true");
  await page.goBack();
  await expect(deck(page)).not.toHaveAttribute("data-menu", "true");

  await deck(page).getByRole("button", { name: "搭板南線" }).click();
  await expect(page.getByRole("group", { name: "搭乘板南線" })).toBeVisible();
  await expect(page).toHaveTitle(/城市呼吸/);
  await page.goBack();
  await expect(page.getByRole("group", { name: "搭乘板南線" })).toHaveCount(0);
  await expect(deck(page)).toBeVisible();

  await deck(page).getByRole("button", { name: "找你的站" }).click();
  await page.getByRole("dialog", { name: "找你的站" }).getByRole("button", { name: "關閉找你的站" }).click();
  await expect(deck(page)).toBeVisible();
  // 多出來的那筆紀錄退掉之後才按
  await expect.poll(() => page.evaluate(() => (history.state as { cityBreathLayer?: number } | null)?.cityBreathLayer ?? 0)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("320×568：底座的內容都在玻璃裡", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  expect(await outside(page)).toEqual([]);
  // 內容離右緣和左緣一樣遠
  const gap = await deck(page).evaluate((d) => {
    const r = d.getBoundingClientRect();
    const right = Math.max(...[...d.querySelectorAll("button, .scrub")].map((e) => e.getBoundingClientRect().right));
    const left = Math.min(...[...d.querySelectorAll("button, .scrub")].map((e) => e.getBoundingClientRect().left));
    return { left: left - r.left, right: r.right - right };
  });
  expect(Math.abs(gap.left - gap.right)).toBeLessThanOrEqual(1);
  await shot(page, "ui-01-320");
});

test("手機橫放：底座一列、名牌靠左上角，合計不超過畫面高度的 35%", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  expect(await outside(page)).toEqual([]);
  const { hud, plateLeft } = await page.evaluate(() => {
    const d = document.querySelector(".home-deck")!.getBoundingClientRect();
    const p = document.querySelector(".crown-plate")!.getBoundingClientRect();
    return { hud: (d.height + p.height) / innerHeight, plateLeft: p.left };
  });
  expect(hud).toBeLessThanOrEqual(0.35);
  expect(plateLeft).toBeLessThan(40);
  await shot(page, "ui-02-landscape");
});

test("整天長條：一個 Tab 停點，方向鍵換小時；左右滑也換，卡片不動", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8&station=s560caae9", { home: false });
  const card = station(page);
  await expect(card.locator("h2")).toHaveText("台北車站");
  await card.getByRole("button", { name: /展開/ }).click();
  await expect(card).toHaveAttribute("data-sheet", "full");
  const bars = card.getByRole("slider");
  await tabTo(page, /選一個時段/);
  await expect(bars).toBeFocused();
  await expect(bars).toHaveAttribute("aria-valuetext", /^8 點 [\d,]+ 人$/);
  await page.keyboard.press("ArrowRight");
  await expect(bars).toHaveAttribute("aria-valuenow", "9");
  await expect(card.locator(".card-hm")).toHaveText("09:00");
  await page.keyboard.press("Tab");
  await expect(bars).not.toBeFocused();
  // 在長條上從左滑到右：停在 18 點附近
  const box = (await bars.boundingBox())!;
  const at = (h: number) => box.x + ((h + 0.5) / 24) * box.width;
  await page.mouse.move(at(9), box.y + 20);
  await page.mouse.down();
  for (const h of [11, 14, 18]) await page.mouse.move(at(h), box.y + 22);
  await page.mouse.up();
  await expect(bars).toHaveAttribute("aria-valuenow", "18");
  await expect(card).toHaveAttribute("data-sheet", "full");
  await shot(page, "ui-03-day-bars");
});

test("全景：每個有流向的整點，最大的那條都有標籤", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=17");
  const missing: number[] = [];
  const slider = page.getByRole("slider", { name: "時間" });
  for (let h = 6; h <= 23; h++) {
    await slider.fill(String(h));
    await expect(page.locator(".home-deck .clock")).toContainText(`${String(h).padStart(2, "0")}:00`);
    // 第一個標籤就是最大的流向；給場景兩格重擺
    const shown = await expect
      .poll(() => page.evaluate(() => !document.querySelector<HTMLElement>(".flabel")!.hidden), { timeout: 8_000 })
      .toBe(true)
      .then(() => true, () => false);
    if (!shown) missing.push(h);
  }
  expect(missing).toEqual([]);
});

test("卡片在摘要高度時，念到畫面外的內容（螢幕閱讀器會要求捲過去），整個畫面不會被推上去", async ({ page }) => {
  await open(page, "/?month=2026-09&day=weekday&hour=8&station=s560caae9", { home: false });
  const card = station(page);
  await expect(card).toHaveAttribute("data-sheet", "peek");
  const top = async () => Math.round((await card.boundingBox())!.y);
  await expect.poll(top).toBeGreaterThan(500);
  const before = await top();
  await card.locator(".source-line").evaluate((el) => el.scrollIntoView({ block: "center" }));
  expect(await page.locator(".scene-page").evaluate((el) => el.scrollTop)).toBe(0);
  expect(await top()).toBe(before);
});

test("手機瀏覽器的工具列開著（390×664）：更多清單裡展開的說明捲到看得見的地方", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, "/?month=2026-09&day=weekday&hour=8");
  await deck(page).getByRole("button", { name: "更多" }).click();
  const list = deck(page).getByRole("list", { name: "更多" });
  for (const name of ["怎麼看這張圖", "圖層"]) {
    await list.getByRole("button", { name }).click();
    // 展開的內容至少露出 100px（改之前只露出不到 20px，看起來像沒反應）
    await expect
      .poll(() =>
        list.evaluate((ul) => {
          const box = ul.getBoundingClientRect();
          const body = ul.querySelector(".mbody")?.getBoundingClientRect();
          return body ? Math.min(body.bottom, box.bottom) - Math.max(body.top, box.top) : 0;
        }),
      )
      .toBeGreaterThan(100);
  }
  await shot(page, "ui-04-menu-expanded");
});
