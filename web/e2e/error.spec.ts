// 整頁錯誤畫面與不支援 3D 的替代頁（6.5 冒煙測試）。
// 讓一個首頁資料檔 404：看到錯誤畫面（說明＋「再試一次」）而不是空白；修好後按「再試一次」回到首頁。
// 不支援 WebGL：維持原本的靜態頁與找站（通勤）入口；那裡的資料載不到時也是同一段說明與按鈕。
import { expect, test, type Page } from "@playwright/test";
import { deck, shot } from "./helpers";

const STATIONS = "**/data/*/stations.json";

/** 不讓網頁拿到 WebGL（2D canvas 照常）：模擬不支援 3D 的裝置。 */
async function noWebGL(page: Page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null;
      return (get as (this: HTMLCanvasElement, ...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof get;
  });
}

test("資料檔 404：整頁錯誤畫面與「再試一次」，不是空白", async ({ page }) => {
  await page.route(STATIONS, (route) => route.fulfill({ status: 404, body: "not found" }));
  await page.goto("/");
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible({ timeout: 90_000 });
  await expect(alert.getByRole("heading", { name: "資料沒有載入成功" })).toBeVisible();
  await expect(alert).toContainText("按「再試一次」重新載入");
  await expect(alert).toContainText("stations.json");
  const retry = alert.getByRole("button", { name: "再試一次" });
  await expect(retry).toBeVisible();
  // 焦點在「再試一次」：鍵盤按 Enter 就能重來
  await expect(retry).toBeFocused();
  // 品牌載入畫面收起了，畫面上不是空白
  await expect(page.locator("#boot")).toHaveCount(0);
  await shot(page, "error-01-data-404");

  // 修好之後按再試一次：重新載入、回到首頁
  await page.unroute(STATIONS);
  await retry.click();
  await expect(page.locator("#boot")).toHaveCount(0, { timeout: 90_000 });
  await expect(deck(page).getByRole("button", { name: "搭板南線" })).toBeEnabled();
});

test("不支援 3D：維持靜態頁與找站（通勤）入口", async ({ page }) => {
  await noWebGL(page);
  await page.goto("/");
  const main = page.locator("main.scene-fallback");
  await expect(main).toBeVisible({ timeout: 90_000 });
  await expect(main).toContainText("這個瀏覽器沒辦法顯示 3D 的台北盆地模型");
  await expect(main.getByRole("button", { name: /^起站/ })).toBeVisible();
  await expect(main.getByRole("button", { name: /^迄站/ })).toBeVisible();
  await expect(main.getByRole("button", { name: "關於與資料來源 ›" })).toBeVisible();
  await expect(page.locator("#boot")).toHaveCount(0);
  await shot(page, "error-02-no-webgl");
});

test("不支援 3D 又載不到資料：靜態頁裡同一段說明與「再試一次」", async ({ page }) => {
  await noWebGL(page);
  await page.route(STATIONS, (route) => route.fulfill({ status: 404, body: "not found" }));
  await page.goto("/");
  const main = page.locator("main.scene-fallback");
  await expect(main).toBeVisible({ timeout: 90_000 });
  await expect(main).toContainText("這個瀏覽器沒辦法顯示 3D 的台北盆地模型");
  const alert = main.getByRole("alert");
  await expect(alert).toContainText("資料沒有載入成功");
  await expect(alert.getByRole("button", { name: "再試一次" })).toBeVisible();
  await shot(page, "error-03-no-webgl-data-404");
});

test("斷線（瀏覽器回報沒有網路）：說沒有連上網路", async ({ page, context }) => {
  // 頁面與程式先載好，首頁資料要抓時斷線
  await page.route(STATIONS, async (route) => {
    await context.setOffline(true);
    await route.abort("internetdisconnected");
  });
  await page.goto("/");
  const alert = page.getByRole("alert");
  await expect(alert.getByRole("heading", { name: "沒有連上網路" })).toBeVisible({ timeout: 90_000 });
  await expect(alert).toContainText("連上網路後，按「再試一次」");
  await shot(page, "error-04-offline");
  await context.setOffline(false);
});
