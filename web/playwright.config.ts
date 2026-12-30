// 瀏覽器冒煙測試（6.5）：web/e2e/。建置好的網站（vite preview）＋headless Chromium、手機視窗 390×844。
// CI 沒有 GPU：WebGL 走 SwiftShader（軟體渲染），所以等待一律用畫面狀態判斷、不用固定秒數。
// 截圖統一存到 e2e/screenshots/（CI 產物「e2e-screenshots」），之後各張票的畫面對照都看這裡。
import { defineConfig, devices } from "@playwright/test";

// 不用 vite 預設的 4173：本機同時開著別的預覽時不會測到別人的網站（不重用已經在跑的伺服器）
const PORT = Number(process.env.E2E_PORT ?? 4391);

export default defineConfig({
  testDir: "e2e",
  // 場景在軟體渲染下一格要幾十毫秒，整條流程給寬一點
  timeout: 300_000,
  expect: { timeout: 30_000 },
  // CI 分 4 份跑（ci.yml 的 --shard，6.7）：以「一個測試」為單位分，不是以檔案，四份才差不多長；每份裡照樣一次跑一個
  fullyParallel: true,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "e2e/report" }]] : [["list"]],
  outputDir: "e2e/results",
  use: {
    // 點不到的東西（在畫面外、被蓋住）30 秒就說，不要等到整個測試逾時
    actionTimeout: 30_000,
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices["Pixel 7"],
    // 手機視窗 390×844（DESIGN.md 版面的基準）；用 Chromium 的觸控手機設定，但尺寸照設計稿
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: Number(process.env.E2E_DPR ?? 2),
    browserName: "chromium",
    locale: "zh-TW",
    timezoneId: "Asia/Taipei",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "retain-on-failure",
    launchOptions: {
      // 沒有 GPU 的環境用 SwiftShader 跑 WebGL
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    },
  },
  webServer: {
    // 測的是建置產物（npm run build 之後）
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
