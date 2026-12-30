---
title: '介面修正：返回鍵、小螢幕、對比、鍵盤'
type: 'feature'
ticket: '26'
created: '2026-12-31'
status: 'built'
baseline_revision: '1080b11aa9e38b4f5bc026bee3b0e552e6ddf2b2'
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

**Problem:** 2026-12-31 全站評估裡不改設計決定的介面問題：手機按返回直接離開網站、320px 與橫放的版面、小字對比、整天長條要按 24 次 Tab、地圖拖曳後鏡頭離開地面。

**Approach:** 照票面九項。版面結構、文案與既有的設計決定不變。

## Boundaries & Constraints

**Always:** 返回、「‹」、Esc 是同一組函式；網址仍只由 `state/url.ts` 寫；文字顏色用 token、對比有測試。

**Never:** 不改首頁構圖、寶石與皇冠的大小、卡片標題列（那些是 3.27，Piwi 選）。

</frozen-after-approval>

## Code Map

- `web/src/state/back.ts`（新）-- `depthOf`（疊了幾層）、`backOne`（退一層）、`watchBack`（瀏覽紀錄跟著畫面）；`CardFrame`、`SharePanel` 登記分享面；`url.ts` 在返回之後重寫一次網址
- `web/src/scene/CameraRig.tsx`、`groundTarget.ts`（新）-- 平移貼著地面、按住的地方跟著手指；縮放後看著的點換回地面
- `web/src/card/DayBars.tsx`（新）-- 整天長條是一根滑桿
- `web/src/styles/tokens.css` -- `--hud-link`、`--gem-text`，`--hud-muted` 深一點；`tokens.test.ts` 算最壞情況的對比
- `web/src/scene/scene.css` -- 345px 以下、橫放的底座；圖例顏色
- `web/src/scene/labelPlace.ts` -- 標籤多找左右兩側
- `web/src/scene/pageTitle.ts`（新）、`ScenePage.tsx` -- 分頁標題、給螢幕閱讀器的網站名
- `web/src/scene/TimeBar.tsx` -- 播放中圓鈕一定跟著走；`Sheet.tsx`、`CardFrame.tsx` -- 選字中的 Esc 不關面板
- `web/e2e/interface.spec.ts`（新）

## Results

- 返回鍵：通勤卡 → 車站卡 → 首頁 → 離開，冒煙測試在真的瀏覽器走過；用 × 關掉後按一次就離開。
- 上下拖 100px：改之前看著的點升到 10（碰到上限），放到最大時鏡頭離地 22；改之後留在 0、離地 12。
- 橫放 844×390：底座 42% → 22%，加名牌約三分之一。320×568：沒有元素超出底座。
- 小字在玻璃與淡底膠囊上、底下最亮到最暗的場景，對比都在 4.5 以上（改之前金色 2.4–3.6、藍色 3.3–5.0）。
- 平日 6–23 點每個整點，最大的流向都有標籤。
- 單元測試 752 個全過；瀏覽器冒煙測試 37 個，其中「斷線」那個在機器很忙時偶爾等不到畫面（6.7 起資料和程式同時抓，測試太早斷線），已改成等程式到了才斷，單獨重跑全過。
