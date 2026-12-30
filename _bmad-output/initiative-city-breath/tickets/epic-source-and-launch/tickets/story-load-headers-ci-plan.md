---
title: '載入更快、網站更安全、檢查更快'
type: 'chore'
ticket: '7'
created: '2026-12-31'
status: 'built'
baseline_revision: '4a21e4095aef95918f19cb08cbf79b79180741d3'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/design/reviews/2026-12-31-site-review.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 2026-12-31 全站評估的系統部分：沒有安全標頭、資料只快取 5 分鐘、首頁資料要等首包執行完才開始抓、改一行文件也要跑 13 分鐘的瀏覽器測試。

**Approach:** 照票面六塊。使用者看到的畫面不變。

## Boundaries & Constraints

**Always:** 首頁資料的清單只有一份（`web/src/data/homeFiles.ts`）；安全標頭只寫在 `vercel.json`，本機預覽讀同一份；必過的四個檢查名稱不變。

**Never:** 不改資料契約與資料檔；不拿掉 noindex（6.3）；不載外部腳本。

</frozen-after-approval>

## Code Map

- `web/src/data/homeFiles.ts`（新）、`web/src/data/load.ts`（`dataUrl()`）、`web/src/env.d.ts`（`__DATA_REV__`）
- `web/vite.config.ts` -- `dataRevision()`（public/data 的雜湊）、`preloadHome()`（index.html 的 preload）、`siteHeaders()`（vite preview 用 vercel.json 的標頭）
- `vercel.json` -- 安全標頭；帶 `?v=` 的資料快取一年
- `web/index.html`、`web/src/styles/app.css` -- `viewport-fit=cover`、關掉 JavaScript 時的說明
- `web/scripts/check-build.mjs` -- 預先抓的清單與資料版本一致、第一次打開 ≤ 700 KB（gzip）
- `.github/workflows/ci.yml`、`web/playwright.config.ts` -- 取消舊檢查、只改文件略過瀏覽器測試、分 4 份、不下載 design/

## Results

- 每個檔只抓一次，主控台沒有錯誤（冒煙測試「首頁：載入後看得到三條路」）。
- 全部到齊的時間（冷快取、本機預覽、三次取中位數）：9 Mbps／60 ms 從 821 降到 758 ms；1.6 Mbps／150 ms 從 3,804 降到 3,654 ms。頻寬是瓶頸，所以第一次打開只快一點；回訪時資料全部來自快取，不用再確認。
- 第一次打開的下載量 669 KB（gzip）。6.8 會再減少。
- 冒煙測試在有安全標頭的預覽伺服器上 31 個全過（其中 3 個錯誤畫面的攔截規則要認得 `?v=`，已改）。
