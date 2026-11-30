---
title: "搭乘畫面打磨：近看的站與軌道"
ticket: 7
status: built
---

## Intent

**Problem:** 搭乘鏡頭離地近，全景用的造型放大後很粗：深藍八角底座與站珠在近處很大顆、擋住前方；路線像一條寬藍帶；停靠時鏡頭前有大顆的珠子或列車。

**Approach:** 只在搭乘中（`v.ride` 不是 null）改比例與淡出距離，全景一個像素都不動；先做兩個版本給 Piwi 挑，選定後只留一組數字、記進 DESIGN.md 搭乘段落。

## Boundaries & Constraints

**Always:** 顏色只走 `:root` token（Three.js 用 `useTokenColor`）；減少動態照 8.6 一站一站跳；不加新資料、不編數字（AD-23）；畫面狀態只在 `web/src/state/`、網址只由 `state/url.ts` 讀寫；經緯度經 `project()`。

**Never:** 改全景的比例或版面；在鏡頭前留下會變成大球的物件。

## 實作紀錄

### 第一階段（2026-11-21～23，commit d8f6819～8252aef）

- 兩個造型用暫時的 `?ridestyle=a|b|base` 切換（`state/url.ts` 的 `rideStyleDebug()`、`scene/rideStyle.ts`）：
  - a 細軌：搭乘中線寬 0.3 × 0.14 ≈ 0.042（8.6 是 0.15）；廣場縮成貼地薄片（[0.34, 0.3]）；站珠是 8.6 搭乘時的一半（0.24 倍，半徑約 0.065），抬到 0.95（鏡頭約 0.66 之上）；站珠 2.4 開始淡出、1.5 消失；列車 6 開始淡出、3.5 消失。
  - b 月台：板南線下墊窄道床、每站兩側月台與不寫字的站牌柱（`scene/RideTrack.tsx`），行進中不畫站珠，停靠那站站牌換站燈色。
- 對照截圖（Playwright 假時鐘，同一段路同一個時刻）：`design/reviews/8.7-ride-polish/compare-02/09/03.png`（頂埔出發、台北車站往東、停靠永寧），全景三種造型與 main 逐像素相同（`main-overview.png`）。

### Piwi 的選擇（2026-11-23）

選 a 細軌（「最乾淨；浮在天上的站珠要再壓低或拿掉」）：a 的站珠抬到視線上方後，遠看像浮在天上的氣球（compare-02、09、03 中間欄）。

### 第二階段（定案）

- 拿掉 `?ridestyle`、`rideStyleDebug()` 與它的測試、`rideStyle.ts`、b 的 `RideTrack.tsx` 與 base 分支；`url.ts`、`url.test.ts`、`ScenePage.tsx` 回到和 main 相同。
- a 的數字直接寫在各圖層：`Rails.tsx` `RIDE_WIDTH = 0.14`；`Trains.tsx` `RIDE_NEAR = [6, 3.5]`；`Stations.tsx` `PLAZA_RIDE = [0.34, 0.3]`、`BEAD_RIDE = 0.24`、`BEAD_RIDE_NEAR = [2.4, 1.5]`。
- 浮在天上的站珠：**壓低，不拿掉**。站珠坐在那站的薄月台上：中心離地＝月台厚（0.08 × 0.3）＋站珠半徑（0.27 × 0.24）≈ 0.09，和路線線（`LIFT` 0.09）同高，像串在軌道上的一顆珠，遠遠高不過鏡頭（約 0.66）。大小維持 a 的一半。離鏡頭 2.4 起縮小、1.5 消失；縮小時位置跟著半徑往下（一直坐在月台上，不在半空中縮成一個點）。最大時半徑 0.065、最近 2.4，畫面上不到 2°，不會在鏡頭前變成大球。截圖三個位置前方遠處的站都看得出是站（薄月台＋珠），所以沒有改成拿掉。
- 減少動態：淡出只看距離、沒有另加動畫；減少動態時搭乘照 8.6 一站一站跳，不變。
- 截圖：`compare.cjs final` 拍 `final-02/09/03.png`；`stitch.py --final` 拼 `final-compare.png`（三列＝三個位置，由左到右 改之前（8.6）｜a 細軌（Piwi 看過的）｜定案）。全景截圖和 `main-overview.png` 逐像素相同（PIL 差異框為空；PNG 編碼的位元組不同）。`b-*.png` 刪掉，`compare-*.png` 留作選擇紀錄。`compare.cjs`、`perf.cjs` 不再帶 `?ridestyle`。
- DESIGN.md 搭乘段落加「搭乘近看的造型（8.7）」一條。

## Verification

- `npm test`：45 個檔、533 個測試通過；`npm run build` 通過（首頁資料 288,379 bytes）。
- `perf.cjs`（swiftshader，只能比相對值）：main 建置 5.6 fps、這個分支 5.5 fps（各 10 個取樣），差在取樣誤差內，不比 8.6 差；真機 30 fps 由 6.6 量。
- 全景和 main 逐像素相同；三個搭乘位置的定案截圖見 `design/reviews/8.7-ride-polish/final-compare.png`。
