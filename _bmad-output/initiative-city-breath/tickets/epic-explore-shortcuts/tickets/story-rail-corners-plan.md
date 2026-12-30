---
title: '搭乘近看：軌道修圓、月台更圓'
type: 'feature'
ticket: '8'
created: '2026-12-31'
status: 'built'
baseline_revision: '64b65cfaac5319bb4d7624c930cde342a8467427'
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

**Problem:** 2026-12-31 全站評估第 19 條：搭乘是首頁最大的按鈕，近看時軌道是折線、轉角很尖，月台看得出是十邊形。

**Approach:** 軌道的轉角修順（離真實軌道不超過 60 公尺），月台多幾邊；維持 8.7 的細軌，不加新的東西。

## Boundaries & Constraints

**Always:** 站的位置、停靠點、班距不變；畫出來的軌道和鏡頭走的是同一條線。

**Ask first:** Piwi 看過改前改後才合併。

</frozen-after-approval>

## Code Map

- `web/src/scene/smoothTrack.ts`（新）-- 沿線加權平均、夾在 60 公尺內、頭尾不動、再拿掉多餘的點
- `web/src/scene/ridePath.ts` -- 路徑修順；`sceneTracks`：場景畫的板南線就是搭乘的路徑，其他線各自修順
- `web/src/scene/World.tsx` -- 軌道與列車用 `sceneTracks` 的結果
- `web/src/scene/Stations.tsx` -- 月台 32 邊（簡化造型 18 邊）

## Results

- 最尖的轉角 39 度 → 不到 12 度；路徑全長差不到 2%，站間距離差不到 60 公尺。
- 軌道的線段 679 → 1,954 段，仍是一個 draw call。
