// 首頁的三條路（6.5 冒煙測試；3.24、產品計畫 v2 2026-11-20）：用指標（點按）走一遍。
// 1 載入首頁、2 搭板南線一趟（停靠開車站卡、下車）、3 找你的站 → 車站卡 → 拉一條通勤線（瞄準列）→ 通勤卡 → 分享面複製連結 →
// 用那個連結重開、4 場景裡拉一條通勤線（目標環、發射、換時段、不找了）、5「⋯更多」→ 關於、6 點地圖開行政區卡。
// 每一步截圖到 e2e/screenshots/。
// 3.25（Piwi 2026-12-02，原型 C）：每一步都檢查畫面上最多一張卡（expectOneCard）。
import { expect, test } from "@playwright/test";
import { commuteLabel, deck, DESKTOP, expectOneCard, expectParam, open, ringAt, shot } from "./helpers";

// 頂溪、台北車站（2026-09 的站 ID，AD-2）
const DINGXI = "sd3f4ec1f";
const TAIPEI = "s560caae9";

test("首頁：載入後看得到三條路", async ({ page }) => {
  // 6.7：安全標頭（vite preview 用 vercel.json 同一組）沒有擋到自己的東西；預先抓的檔和程式要的是同一個網址，不會抓兩次
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  const asked = new Map<string, number>();
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (/^\/(data|assets)\//.test(path)) asked.set(path, (asked.get(path) ?? 0) + 1);
  });
  await open(page);
  expect(errors, "主控台沒有錯誤").toEqual([]);
  expect([...asked].filter(([, n]) => n > 1), "每個檔只抓一次").toEqual([]);
  expect([...asked.keys()].filter((p) => p.startsWith("/data/"))).toHaveLength(5);
  const d = deck(page);
  await expect(d.getByRole("button", { name: "搭板南線" })).toBeVisible();
  await expect(d.getByRole("button", { name: "找你的站" })).toBeVisible();
  await expect(d.getByRole("button", { name: "更多" })).toBeVisible();
  // ③ 看城市呼吸：時間軸在底座上半
  await expect(d.getByRole("group", { name: "時間軸" })).toBeVisible();
  await shot(page, "home-01-three-paths");
});

test("搭板南線一趟：停靠開車站卡、暫停、下車", async ({ page }) => {
  await open(page);
  await deck(page).getByRole("button", { name: "搭板南線" }).click();
  const controls = page.getByRole("group", { name: "搭乘板南線" });
  await expect(controls).toBeVisible();
  // 行進中畫面上只有三顆控制，沒有卡片（先玩，再給資訊）
  await expect(controls.getByRole("button")).toHaveText([/暫停/, /下一站/, /下車/]);
  await expect(page.locator("section.card")).toHaveCount(0);
  await shot(page, "ride-01-moving");

  // 下一站：直接到站、停靠，開那站的車站卡
  await controls.getByRole("button", { name: "下一站" }).click();
  const card = page.locator('section.card[data-kind="station"]');
  await expect(card).toBeVisible();
  await expectOneCard(page);
  const station = (await card.locator("h2").textContent())?.trim() ?? "";
  expect(station).not.toBe("");
  await shot(page, "ride-02-docked-card");

  // 暫停／繼續
  await controls.getByRole("button", { name: "暫停" }).click();
  await expect(controls.getByRole("button", { name: "繼續" })).toBeVisible();

  // 下車：控制換成「在 X 下車」小卡
  await controls.getByRole("button", { name: "下車" }).click();
  const end = page.getByRole("region", { name: "搭乘結束" });
  await expect(end).toBeVisible();
  await expect(end.locator("h2")).toHaveText(`在${station}下車`);
  await shot(page, "ride-03-left");

  await end.getByRole("button", { name: "回到首頁" }).click();
  await expect(deck(page).getByRole("button", { name: "搭板南線" })).toBeVisible();
});

test("找你的站 → 車站卡 → 拉一條通勤線 → 通勤卡 → 複製連結 → 用連結重開回到同一張卡（任何時刻只有一張卡）", async ({ page, context }) => {
  await open(page);
  await deck(page).getByRole("button", { name: "找你的站" }).click();
  const search = page.getByRole("dialog", { name: "找你的站" });
  await expect(search).toBeVisible();
  await search.getByRole("searchbox", { name: "找車站" }).fill("頂溪");
  await shot(page, "find-01-search");
  await search.getByRole("button", { name: "頂溪" }).click();

  const station = page.locator('section.card[data-kind="station"]');
  await expect(station).toBeVisible();
  await expect(station.locator("h2")).toHaveText("頂溪");
  await expectOneCard(page);
  await shot(page, "find-02-station-card");

  // 拉一條通勤線：同一張卡縮成瞄準列（這一小時最常去的五站＋其他站）
  await station.getByRole("button", { name: /拉一條通勤線/ }).first().click();
  const aim = page.locator('section.card[data-kind="aim"]');
  await expect(aim).toBeVisible();
  await expect(aim.locator("h2")).toHaveText("點一站當迄站");
  await expect(aim).toHaveAttribute("data-sheet", "bar");
  await expect(aim.getByRole("button", { name: /第 1 名/ })).toBeVisible();
  await expectOneCard(page);
  await shot(page, "find-03-aim");

  // 發射：點列上的台北車站，卡片換成通勤卡（同一個位置）
  await aim.getByRole("button", { name: /台北車站/ }).click();
  const commute = page.locator('section.card[data-kind="commute"]');
  await expect(commute).toBeVisible();
  await expectOneCard(page);
  // 第一行是一句答案（od 分片載好後才有）
  const answer = commute.locator(".card-answer");
  await expect(answer).toContainText("頂溪");
  await expect(answer).toContainText("台北車站");
  // 數字一位一位跳完，字和 commuteAnswer 一樣
  await expect(answer).toHaveText(/^平日 \d+ 點，約 [\d,]+ 人和你一樣從頂溪到台北車站$/);
  const title = (await commute.locator("h2").textContent())?.trim();
  const answerText = (await answer.textContent())?.trim();
  await shot(page, "find-04-commute-card");

  // ‹ 頂溪：回到起站的車站卡（同一個位置換面），再從前 5 目的地直接拉一條線回來
  await commute.getByRole("button", { name: "‹ 頂溪" }).click();
  await expect(station).toBeVisible();
  await expect(commute).toHaveCount(0);
  await expectOneCard(page);
  await station.getByRole("button", { name: /^台北車站 .*拉一條通勤線過去$/ }).click();
  await expect(commute).toBeVisible();
  await expect(commute.locator(".card-answer")).toHaveText(answerText ?? "");

  // 分享：同一張卡翻到分享面（不另開面板），複製連結
  await commute.getByRole("button", { name: "分享" }).click();
  await expect(commute).toHaveAttribute("data-face", "share");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expectOneCard(page);
  await commute.getByRole("button", { name: "複製連結" }).click();
  await expect(commute.getByRole("button", { name: /已複製/ })).toBeVisible();
  await shot(page, "find-05-share-face");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const url = new URL(link);
  expect(url.searchParams.get("from")).not.toBeNull();
  expect(url.searchParams.get("to")).not.toBeNull();
  // ‹ 返回：回到通勤卡那一面
  await commute.getByRole("button", { name: "‹ 返回" }).click();
  await expect(commute).not.toHaveAttribute("data-face", "share");

  // 用那個連結重開：回到同一張通勤卡（同樣的起訖、時段與答案）。先關掉原本的分頁再開新的：
  // 沒有 GPU 時兩個 WebGL 分頁同時跑，新分頁可能等不到第一格
  const again = await context.newPage();
  await page.close();
  await open(again, `${url.pathname}${url.search}`, { home: false });
  const reopened = again.locator('section.card[data-kind="commute"]');
  await expect(reopened).toBeVisible();
  await expect(reopened.locator("h2")).toHaveText(title ?? "");
  await expect(reopened.locator(".card-answer")).toHaveText(answerText ?? "");
  await expectOneCard(again);
  await shot(again, "find-06-link-reopened");
  // 返回回到起站的車站卡
  await reopened.getByRole("button", { name: "‹ 頂溪" }).click();
  await expect(again.locator('section.card[data-kind="station"] h2')).toHaveText("頂溪");
  await expectOneCard(again);
});

test("拉一條通勤線：場景裡點台北車站的目標環 → 弧線與標籤 → 換時段 → 返回、不找了", async ({ page }) => {
  await open(page, `/?month=2026-09&day=weekday&hour=8&station=${DINGXI}`, { home: false });
  const station = page.locator('section.card[data-kind="station"]');
  await expect(station.locator("h2")).toHaveText("頂溪");

  // 瞄準：這一小時最常去的五站畫目標環（環裡是名次，和列上一樣），起站是發射台
  await station.getByRole("button", { name: /拉一條通勤線/ }).first().click();
  const aim = page.locator('section.card[data-kind="aim"]');
  await expect(aim).toHaveAttribute("data-sheet", "bar");
  await expect(page.locator("g[data-ring]")).toHaveCount(5);
  await expect.poll(() => ringAt(page, TAIPEI), { message: "台北車站的目標環要畫在場景裡" }).not.toBeNull();
  await expect(page.locator(`g[data-ring="${TAIPEI}"] .c-rank`)).toHaveText("4");
  await expect(aim.getByRole("button", { name: /第 4 名，台北車站/ })).toBeVisible();
  await expectOneCard(page);
  await shot(page, "aim-01-rings");

  // 發射：點場景裡的環（不是列上的按鈕），卡片換成通勤卡，弧頂標籤寫起訖與人數
  const [x, y] = (await ringAt(page, TAIPEI))!;
  await page.touchscreen.tap(x, y);
  const commute = page.locator('section.card[data-kind="commute"]');
  await expect(commute.locator("h2")).toHaveText(/頂溪 → 到?台北車站/);
  await expect.poll(() => commuteLabel(page), { message: "弧頂標籤" }).toBe("頂溪 → 台北車站 296 人");
  await expect(page.locator("g[data-ring]")).toHaveCount(0);
  await expectParam(page, "to", TAIPEI);
  await expectOneCard(page);
  await shot(page, "aim-02-launched");

  // 換時段：晚一小時，場景標籤與答案的數字一起換（9 點 194 人）
  await commute.getByRole("button", { name: /9 點/ }).first().click();
  await expect.poll(() => commuteLabel(page)).toBe("頂溪 → 台北車站 194 人");
  await expect(commute.locator(".card-answer")).toHaveText("平日 9 點，約 194 人和你一樣從頂溪到台北車站");
  await expectParam(page, "at", "9");
  await expectOneCard(page);

  // ‹ 頂溪：回到車站卡，弧線與標籤收起
  await commute.getByRole("button", { name: "‹ 頂溪" }).click();
  await expect(station).toBeVisible();
  await expect.poll(() => commuteLabel(page)).toBeNull();

  // 再瞄準一次，點環以外的地方＝不找了，回到車站卡（不選區）
  await station.getByRole("button", { name: /拉一條通勤線/ }).first().click();
  await expect(aim).toBeVisible();
  await page.touchscreen.tap(195, 480);
  await expect(station).toBeVisible();
  await expect(aim).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("district")).toBeNull();
  await expectOneCard(page);
});

test.describe("減少動態", () => {
  test.use({ reducedMotion: "reduce" });
  test("拉一條通勤線：環不呼吸，發射後弧線直接畫好、數字直接出現", async ({ page }) => {
    await open(page, `/?month=2026-09&day=weekday&hour=8&station=${DINGXI}`, { home: false });
    const station = page.locator('section.card[data-kind="station"]');
    await station.getByRole("button", { name: /拉一條通勤線/ }).first().click();
    const aim = page.locator('section.card[data-kind="aim"]');
    await expect(aim).toBeVisible();
    await expect(page.locator("g[data-ring]")).toHaveCount(5);
    await expect(page.locator(".c-pulse")).toHaveCount(0);
    await aim.getByRole("button", { name: /台北車站/ }).click();
    await expect.poll(() => commuteLabel(page)).toBe("頂溪 → 台北車站 296 人");
    // 數字直接換：沒有正在滑出去的舊字
    await expect(page.locator(".clabel .odo-old, .card-answer .odo-old")).toHaveCount(0);
    await expectOneCard(page);
    await shot(page, "aim-03-reduced-motion");
  });
});

test("「⋯更多」→ 關於與資料來源", async ({ page }) => {
  await open(page);
  await deck(page).getByRole("button", { name: "更多" }).click();
  const menu = deck(page).getByRole("list", { name: "更多" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("button").first()).toHaveText("關於與資料來源");
  await shot(page, "more-01-menu");

  await menu.getByRole("button", { name: "關於與資料來源" }).click();
  const about = page.getByRole("dialog", { name: "關於" });
  await expect(about).toBeVisible();
  await expect(about).toContainText("城市呼吸");
  await shot(page, "more-02-about");
  await about.getByRole("button", { name: "關閉關於" }).click();
  await expect(about).toHaveCount(0);
  await expect(deck(page)).toBeVisible();
});

test("點地圖上的行政區開行政區卡，× 關掉", async ({ page }) => {
  await open(page);
  // 區名是貼在台地上的 DOM 字（不擋點擊）：點它的位置＝點那一區的地塊
  const label = page.locator(".dlabel:not([hidden])", { hasText: /^文山$/ });
  await expect(label).toBeVisible();
  const box = (await label.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  const card = page.locator('section.card[data-kind="district"]');
  await expect(card).toBeVisible();
  await expectOneCard(page);
  await expect(card.locator("h2")).toHaveText("文山區");
  await expect(card.locator(".card-answer")).not.toBeEmpty();
  await shot(page, "district-01-card");

  await card.getByRole("button", { name: "關閉" }).click();
  await expect(card).toHaveCount(0);
  await expect(deck(page)).toBeVisible();
});

// ── 6.5 獨立審查後補的（場景點選 M1、分享卡 M2） ──

test.describe("桌機", () => {
  test.use({ ...DESKTOP, viewport: { width: 1280, height: 1000 } });

  test("「找你的站」開著時點面板外的區：只收面板，不開卡", async ({ page }) => {
    // 高一點的桌機視窗：面板最高 640px，上方露出的淡水、北投點得到（手機上面板蓋住大半，露出的多半是天空）
    await open(page);
    // 先停住播放，區名不再跟著流向標籤讓位
    await deck(page).getByRole("button", { name: "暫停" }).click();
    await deck(page).getByRole("button", { name: "找你的站" }).click();
    const search = page.getByRole("dialog", { name: "找你的站" });
    await expect(search).toBeVisible();
    // 挑一個在面板外（兩旁或上方）、看得到的區名，點它的位置（區名不擋點擊，點到的是那一區的地塊）
    const sheet = (await search.boundingBox())!;
    const find = () =>
      page.locator(".dlabel:not([hidden])").evaluateAll(
        (els, r) =>
          els
            .map((e) => e.getBoundingClientRect())
            .filter((b) => b.width > 0)
            .map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))
            .find((p) => p.x < r.x - 8 || p.x > r.x + r.width + 8 || p.y < r.y - 8) ?? null,
        sheet,
      );
    let spot: { x: number; y: number } | null = null;
    await expect
      .poll(async () => (spot = spot ?? (await find())), { message: "面板外要有看得到的區名" })
      .not.toBeNull();
    await shot(page, "panel-01-search-open-desktop");
    await page.mouse.click(spot!.x, spot!.y);
    await expect(search).toHaveCount(0);
    await expect(page.locator("section.card")).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get("district")).toBeNull();
    await expect(deck(page)).toBeVisible();
  });
});

test("320px 寬的分享面不橫向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, "/?month=2026-09&day=weekday&hour=8&from=sd3f4ec1f&to=s560caae9&at=8", { home: false });
  const card = page.locator('section.card[data-kind="commute"]');
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "分享" }).click();
  // 3.25：同一張卡翻到分享面
  await expect(card.getByRole("button", { name: "複製連結" })).toBeVisible();
  const { scroll, client } = await card.locator(".share-face").evaluate((d) => ({ scroll: d.scrollWidth, client: d.clientWidth }));
  expect(scroll).toBeLessThanOrEqual(client);
  await expectOneCard(page);
  await shot(page, "share-01-face-320");
});
