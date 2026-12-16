---
title: '城市徽章'
type: 'feature'
ticket: '3'
created: '2026-12-16'
status: 'in-progress'
baseline_revision: '1d8aac06e6a706c465ed55d3e8ff5b3281ddac69'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/DESIGN.md', '{project-root}/.claude/skills/diorama-game-juice/SKILL.md', '{project-root}/design/reviews/6.5-review-picking.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 首頁沒有可以「收集」的樂趣層；Piwi 2026-12-03 把 8 個城市徽章和皇冠（8.2）一起提前到 6.6 真人測試之前，測試會問「有沒有發現發光的寶石、找到幾顆」。

**Approach:** `data/badges.ts` 用 `traits.ts` 的指標從當月 stations.json 算出 8 個「之最」的得主站（AD-26）；場景裡每個得主站上方一顆發光的寶石（InstancedMesh），點寶石或從任何地方選到得主站就解鎖（彩紙、車站卡上的徽章橫幅、寶石變青綠）；收集冊是一張卡（「⋯更多」的「城市徽章」與橫幅的「看收集冊 ›」打開），列 8 個徽章：找到的點了開那站的車站卡，沒找到的點了鏡頭飛到寶石附近。進度只經 `state/progress.ts` 存在這個瀏覽器；「⋯更多」的圖層加音效開關（預設關，WebAudio 合成）。

## Decisions（協調者 2026-12-16 交辦，票面 2026-12-03）

- 票面 hitl = false：直接實作，不做原型。
- 地標（8.1）還沒做：解鎖路徑先不含地標。提示清單（3.11）那一條不在這張。音效開關放在「⋯更多」的圖層。
- 得主只能由資料算；少於 10 人的不排名、不能得獎；不需要新欄位（全部由 stations.json 每小時進出算），不改管線與資料契約。
- 進度只在 localStorage（讀寫都 try/catch），不進網址與分享圖；關於頁「只存在這個瀏覽器」加一行徽章進度。
- 畫面上同時只有一張卡；點擊至少 `--tap`，不和皇冠、目標環、流向標籤、站的優先序衝突；寶石用 instancing、不做每格 raycast。

## Boundaries & Constraints

**Always:** 顏色只走 `:root` token（Three.js 用 `useTokenColor`）；每個動畫（解鎖、寶石發光、收集）有減少動態／靜態模式版本；經緯度經 `project()`（站珠位置讀 `StationLink.beads`）；狀態只在 `web/src/state/`、網址只由 `state/url.ts` 讀寫（這張不碰網址）；人數經 `data/format.ts`；畫面上沒有「此刻」「現在」。

**Never:** 編得主或數字；把環狀線站（只有進站）和其他站比；進度進網址、分享圖或 `track()`；音效載音檔或自動播放；在首頁加新的按鈕（體驗原則 10）；提示直接說出站名。

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| 2026-09 得主 | stations.json | 城市心臟 台北車站、臥室之王 蘆洲、上班族大本營 台大醫院、假日人氣王 動物園、夜貓子 國父紀念館、早起鳥 三重國小、尖峰衝刺 先嗇宮、祕境小站 萬芳社區 | — |
| 少於 10 人 | 指標用到的人數 < 10 | 那站不參加那個徽章 | 沒有任何站符合時那個徽章沒有寶石、收集冊寫明 |
| 解鎖 | 地圖點寶石／站、找你的站、通勤起訖、皇冠清單選到得主站 | 寶石變青綠、彩紙、車站卡橫幅「解鎖徽章：…」、進度 +1 | 搭乘自動停靠不算 |
| 儲存不能用 | localStorage 丟錯 | 照常解鎖，只是不保存 | progress.ts 退回記憶體 |
| 重新整理 | 已找到 3 個 | 進度還在；progress 的其他欄位原樣 | 壞掉的欄位當空的 |
| 減少動態 | reduced 或靜態模式 | 沒有彩紙、寶石不轉不浮不呼吸、橫幅淡入（時長 token，OS 減少動態時直接出現） | — |

</frozen-after-approval>

## Code Map

- `web/src/data/traits.ts` -- `StationMetrics` 加 `spike`（平日最忙那小時 ÷ `stationUsual`）、`peakH` 與資格用的人數（amIn、amOut、lateN、earlyN、peak）；不動現有指標與排名。
- `web/src/data/badges.ts`（新） -- `BADGES`（8 個：id、名稱、提示、指標、方向、資格、fact）、`cityBadges(stations)`（WeakMap 快取）、`badgeStations`、`badgesAt(id)`。
- `web/src/state/progress.ts` -- 加 `badges` 欄位（{ 月份: id[] }）、`foundBadges`、`addBadges`、`resetBadges`、`useFoundBadges`；`STORED_ITEMS` 加一行。
- `web/src/state/view.ts` -- `badges`（收集冊開著）、`gemPeek`（鏡頭飛到寶石附近的請求）、`sound`；`openBadges`、`pickBadgeStation`、`peekGem`、`setSound`；選區、選站、關卡、上車、openCrown 收起收集冊。
- `web/src/state/badges.ts`（新） -- 解鎖事件（`unlock{station, ids, n}`）、`noteSelection()`（看畫面狀態選到的站，寫進 progress）、`useUnlock`。
- `web/src/state/cards.ts` -- `cardOf` 加 `badges`：通勤 > 瞄準 > 車站 > 搭乘 > 皇冠 > 收集冊 > 行政區。
- `web/src/scene/tap.ts` -- `gemAt()`（寶石、皇冠、站珠誰近）、`TapInput.gem`；順序：標籤 → 皇冠／寶石 → 通勤改射 → 站 → 區。
- `web/src/scene/Gems.tsx`（新） -- 寶石 InstancedMesh＋光暈 InstancedMesh（各一個 draw call）、`GemLink`（螢幕位置）、`GemMarkers`（e2e 讀位置）、標籤避讓矩形。
- `web/src/scene/Confetti.tsx`（新） -- 彩紙 InstancedMesh（一個 draw call，只在解鎖時動）。
- `web/src/scene/sfx.ts`（新） -- WebAudio 合成；打開音效才建 `AudioContext`。
- `web/src/scene/Selection.tsx` -- 接 `gemAt`、按在寶石上不壓區；`SelectionCamera` 處理 `gemPeek`。
- `web/src/scene/Crown.tsx` -- 和寶石同站時皇冠往上讓。
- `web/src/scene/DistrictLabels.tsx`、`FlowLabels.tsx` -- `LabelBoard.gemRects`／`gemVersion`，標籤避開寶石。
- `web/src/card/BadgeCard.tsx`（新）、`BadgeBanner.tsx`（新） -- 收集冊卡、車站卡的徽章橫幅；`StationCard.tsx` 加 `badge` 插槽。
- `web/src/scene/HomeDeck.tsx`、`LayerPanel.tsx` -- 「⋯更多」第二項「城市徽章 n/8」；圖層最後一列「音效」。
- `web/src/scene/ScenePage.tsx`、`scene.css`、`card/card.css` -- 接線與樣式。
- 不改：管線、資料契約、`url.ts`、3.25 瞄準與通勤、8.2 的排名。

## Tasks & Acceptance

**Execution:**
- [ ] `web/src/data/traits.ts`、`badges.ts` + tests -- 得主與 2026-09 手算一致、少於 10 人不得獎、環狀線不排。
- [ ] `web/src/state/progress.ts`、`badges.ts`、`view.ts`、`cards.ts` + tests -- 存讀、storage 丟錯、其他欄位保留、解鎖路徑、卡片關係。
- [ ] `web/src/scene/tap.ts` + test -- 寶石的優先序。
- [ ] `web/src/scene/Gems.tsx`、`Confetti.tsx`、`sfx.ts`、`Selection.tsx`、`Crown.tsx`、標籤 -- 場景。
- [ ] `web/src/card/BadgeCard.tsx`、`BadgeBanner.tsx`、`StationCard.tsx` + tests -- 卡與橫幅。
- [ ] `web/src/scene/HomeDeck.tsx`、`LayerPanel.tsx`、`ScenePage.tsx`、css -- 接線。
- [ ] `web/e2e/badges.spec.ts` -- 點寶石解鎖、找你的站解鎖、通勤解鎖、收集冊、鏡頭飛、重新整理、storage 丟錯、鍵盤、減少動態；截圖。
- [ ] `DESIGN.md` -- 徽章與寶石的規則。

**Acceptance Criteria:**
- Given 首頁, when 看場景, then 8 顆發光的寶石在 8 個得主站上方，點寶石 44px 內都選到那站（不是行政區）。
- Given 點到得主站, then 彩紙、寶石變青綠、車站卡上「解鎖徽章：…」與「找到 n／8」，畫面上只有一張卡。
- Given 收集冊, when 點沒找到的列, then 鏡頭飛到寶石附近、卡留著；點找到的列換成那站的車站卡，「‹ 城市徽章」回來。
- Given 減少動態, when 解鎖, then 沒有彩紙、寶石不轉、橫幅不彈。

## Implementation Notes

## Verification

**Commands:**
- `cd web && npm test && npm run build && npm run e2e` -- expected: 全過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只有已知的 order_conflict
