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
- `web/src/card/CardFrame.tsx` -- 摘要高度時，只有用鍵盤移到畫面外的內容才自動展開；手指按下時不展開
- `web/src/scene/scene.css` -- `.scene-page` 用 `overflow: clip`，瀏覽器不能自己捲動整個畫面
- `web/src/state/view.ts`、`web/src/card/BadgeCard.tsx` -- 按「寶石在哪 ›」收集冊縮回摘要，答案說寶石就在畫面裡
- `web/e2e/interface.spec.ts`（新）；`helpers.ts` 的 `expand`：測試和使用者一樣，要先展開卡片才點得到下半部

## Results

- 返回鍵：通勤卡 → 車站卡 → 首頁 → 離開，冒煙測試在真的瀏覽器走過；用 × 關掉後按一次就離開。
- 上下拖 100px：改之前看著的點升到 10（碰到上限），放到最大時鏡頭離地 22；改之後留在 0、離地 12。
- 橫放 844×390：底座 42% → 22%，加名牌約三分之一。320×568：沒有元素超出底座。
- 小字在玻璃與淡底膠囊上、底下最亮到最暗的場景，對比都在 4.5 以上（改之前金色 2.4–3.6、藍色 3.3–5.0）。
- 平日 6–23 點每個整點，最大的流向都有標籤。
- 做 6.9 時又發現三個（評估第 35–37 條），一起在這張修：通勤卡「晚一小時」在 390×844 被切掉 3px，改之前用觸控點了時段不變（正式網站也重現），改之後會換；收集冊展開時按「寶石在哪 ›」，寶石改在卡片上方看得到；畫面不會再被推走。
- 手機瀏覽器工具列開著的高度（390×664）補看一輪：更多清單展開「怎麼看這張圖」「圖層」時捲到看得見（第 38 條），其他畫面沒有被切掉的按鈕。
- 單元測試 752 個、瀏覽器冒煙測試 39 個全過。「斷線」那個測試改成等程式到了才斷（6.7 起資料和程式同時抓，機器很忙時測試會太早斷線）；點不到的東西 30 秒就報錯，不再等到整個測試逾時。
- CI 比這裡慢，兩個測試搶快：網址還沒寫就檢查、返回用的紀錄還沒加就按返回（trace：點完只隔 14 毫秒）。改成等它們好了再繼續；網站不用改，真人看到畫面才按。
