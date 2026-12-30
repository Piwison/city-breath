---
title: '畫面更清楚、手機更省力'
type: 'feature'
ticket: '8'
created: '2026-12-31'
status: 'built'
baseline_revision: '153a498becc9888c2dfbf7cb30a5129717c33ed9'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/design/reviews/2026-12-31-site-review.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 2026-12-31 全站評估的算繪部分：iPhone 一直用低階畫質、地面佈滿雜點、光點占掉三到四成的三角形、太慢時只降一次級。

**Approach:** 造型、構圖、顏色都不變，讓定案的天光照原本的樣子畫出來，並在手機跟不上時一階一階退。

## Boundaries & Constraints

**Always:** 畫質的判斷只在 `quality.ts`、影子的規則只在 `shadow.ts`，都是有測試的純函式；減少動態與靜態模式的行為不變；顏色只走 token。

**Never:** 不改開場鏡頭、不改物件造型與配色（構圖與大小是 3.27，Piwi 選）。

</frozen-after-approval>

## Code Map

- `web/src/scene/quality.ts` -- 五階畫質、實測升降的規則、`QualityGovernor`
- `web/src/scene/SceneCanvas.tsx`（新）-- 取代 R3F 的 `<Canvas>`：只註冊用到的 three.js 元素、解析度跟著畫質
- `web/src/scene/shadow.ts`（新）、`Daylight.tsx` -- 陰影的範圍、取樣、偏移、重畫時機；搭乘時只蓋鏡頭前方；`ShadowGate`
- `web/src/scene/geometry.ts`（`drape`）、`Terrain.tsx`、`polygon.ts`（新，自 `blockLayout.ts` 移出）、`blockLayout.ts` -- 河貼著台地、樹不種在水裡
- `web/src/scene/clouds.ts`、`Clouds.tsx` -- 淡出以開場距離為準；半淡的影子用規則排列、不用亂數
- `web/src/scene/Flows.tsx` -- 光點 112 → 30 個三角形
- 七個檔改從 `gsap/gsap-core` 匯入

## Results

- 模擬 iPhone（4 核、沒有記憶體資訊、螢幕 3 倍）：畫布從 585×1266 變成 780×1688，造型從簡化版變成完整版。
- 平日 8 點全景每格的三角形：完整 350,287 → 278,537（少 20%）、簡化 240,891 → 169,059（少 30%）；draw call 不變（79／78）。
- 場景分包 379 → 328 KB（gzip）；第一次打開 669 → 621 KB，上限改成 650 KB。
- 開場時間（CPU 節流 4 倍、各四次）前後差不多，在量測的誤差內。先平行編譯著色器也試過，沒有比較快，不採用。
- 6、8、13、17 點與搭乘 9、16 點前後對照：平地乾淨、早晚的長影子看得見。
- 軟體繪圖（約 3 fps）下實際看過五階往下降：約 25 秒降到最低，中途換造型沒有錯誤。
- 單元測試 724 個、瀏覽器冒煙測試 31 個全過。
- 沒有顯示卡，這裡量不到真正的 fps；手機的清晰度與順暢度要用 `?debug=perf` 在真機看。
