---
title: '城市徽章'
type: 'feature'
ticket: '3'
created: '2026-12-16'
status: 'built'
baseline_revision: '1d8aac06e6a706c465ed55d3e8ff5b3281ddac69'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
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

- `web/src/data/traits.ts` -- 只讀：`stationMetrics`、`stationUsual`、`stationVolume`、`traitBoard`、`times`、`percent`（實作時改成不動 traits.ts，尖峰與人數在 badges.ts 的 `badgeMetrics` 算）。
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
- [x] `web/src/data/traits.ts`、`badges.ts` + tests -- 得主與 2026-09 手算一致、少於 10 人不得獎、環狀線不排。
- [x] `web/src/state/progress.ts`、`badges.ts`、`view.ts`、`cards.ts` + tests -- 存讀、storage 丟錯、其他欄位保留、解鎖路徑、卡片關係。
- [x] `web/src/scene/tap.ts` + test -- 寶石的優先序。
- [x] `web/src/scene/Gems.tsx`、`Confetti.tsx`、`sfx.ts`、`Selection.tsx`、`Crown.tsx`、標籤 -- 場景。
- [x] `web/src/card/BadgeCard.tsx`、`BadgeBanner.tsx`、`StationCard.tsx` + tests -- 卡與橫幅。
- [x] `web/src/scene/HomeDeck.tsx`、`LayerPanel.tsx`、`ScenePage.tsx`、css -- 接線。
- [x] `web/e2e/badges.spec.ts` -- 點寶石解鎖、找你的站解鎖、通勤解鎖、收集冊、鏡頭飛、重新整理、storage 丟錯、鍵盤、減少動態；截圖。
- [x] `DESIGN.md` -- 徽章與寶石的規則。

**Acceptance Criteria:**
- Given 首頁, when 看場景, then 8 顆發光的寶石在 8 個得主站上方，點寶石 44px 內都選到那站（不是行政區）。
- Given 點到得主站, then 彩紙、寶石變青綠、車站卡上「解鎖徽章：…」與「找到 n／8」，畫面上只有一張卡。
- Given 收集冊, when 點沒找到的列, then 鏡頭飛到寶石附近、卡留著；點找到的列換成那站的車站卡，「‹ 城市徽章」回來。
- Given 減少動態, when 解鎖, then 沒有彩紙、寶石不轉、橫幅不彈。

## Implementation Notes

### 實作紀錄（2026-12-16，commit 1d8aac0 之後）

這個執行環境開不了子代理：照 step-03「沒有子代理就直接照 plan 實作」自己做。

- 得主：`web/src/data/badges.ts` `cityBadges(stations)`（WeakMap 快取）。指標用 `traits.ts` 的 `stationMetrics`（不改 traits.ts），另算 `badgeMetrics`：`spike`＝平日最忙那小時的進出 ÷ `stationUsual(s, "weekday")`（和皇冠同一個「平常」）、`peakH`、`peak`、`amIn`／`amOut`／`lateN`／`earlyN`。資格 `badgeEligible`：`ranked`（出站有紀錄、平日有進出）且這個徽章用到的人數都 ≥ `SUPPRESS_BELOW`。同分照索引；沒人符合 `index = -1`。夜貓子、早起鳥的「平均」用 `traitBoard().avg`（同車站卡個性）。不需要新欄位，沒動管線與資料契約。
- 2026-09 得主（vitest 另寫一份手算對過，12 個月份都對）：城市心臟 台北車站（平日 295,042 人次）、臥室之王 蘆洲（12.8 倍）、上班族大本營 台大醫院（7.67 倍）、假日人氣王 動物園（1.27 倍）、夜貓子 國父紀念館（7.2%）、早起鳥 三重國小（4.2%，第二名復興崗 4.1%）、尖峰衝刺 先嗇宮（8 點，4.06 倍）、祕境小站 萬芳社區（5,164 人次）。
- 進度：`state/progress.ts` 加 `badges`（{ 月份: id[] }，每月最多 16 個、最多 24 個月份）、`foundBadges`／`addBadges`／`resetBadges`／`useFoundBadges`；`STORED_ITEMS` 加「城市徽章的進度」。
- 解鎖：`state/badges.ts` `noteSelection(month, winners, view)`：選到的站＝`station`＋通勤卡起訖；搭乘中沒有。解鎖事件 `{station, ids, n}` 給橫幅、彩紙、寶石；離開那站就清掉。ScenePage 的 `BadgeWatch` 在 station／通勤起訖／上下車變了時呼叫，解鎖時 `playSfx("gem", sound)`。
- 畫面狀態：`view.ts` 加 `badges`、`gemPeek`、`sound` 與 `openBadges`／`pickBadgeStation`／`peekGem`／`setSound`；選區、選站、還原連結、關卡、上車、打開皇冠卡收起收集冊。`cards.ts`：通勤 > 瞄準 > 車站 > 搭乘 > 皇冠 > 收集冊 > 行政區。`crown.ts` 的 `plateShown`：收集冊開著時名牌讓路。
- 點選：`tap.ts` `gemAt()`（寶石、皇冠、別站站珠誰近；同一站的站珠不搶）、`TapInput.gem`／`gemDistrict`，結果是 `station`（含 M4 換區）。順序：搭乘／非主按鍵／拖曳 → 面板 → 瞄準 → 流向標籤 → 皇冠／寶石 → 通勤改射 → 站 → 區 → 空白。按在寶石上不壓區。
- 場景：`scene/Gems.tsx`（寶石 InstancedMesh＋光暈 InstancedMesh，renderOrder 12／13，畫面上約 26px，皇冠同站或站名牌出現時往上讓；`GemMarkers` 定位點給 e2e）、`scene/Confetti.tsx`（110 張，一個 InstancedMesh，鏡頭飛到一半才噴，噴著時 `.gem-spots[data-confetti]`）、`scene/sfx.ts`。`LabelBoard.gemRects`：流向標籤與區名避開寶石。`SelectionCamera` 處理 `gemPeek`（距離 56、中心偏開 5 單位，方向由站 ID 雜湊決定）。`Crown.tsx` 只把 `beadOf` export 出來。
- 卡：`card/BadgeCard.tsx`（收集冊、`BadgeBanner`、`GemIcon`、`useBadgeProgress`）；`StationCard` 與 `CommuteCard` 加 `badge` 插槽。`HomeDeck` 的「⋯更多」第二項「城市徽章 n/8」；`LayerPanel` 最後一列音效。
- 第一次截圖發現：①台北車站的寶石被選中時的站名牌蓋住 → 站名牌出現時寶石往上讓 22px；②光暈用加法混色在白天淺色地面上看不出來 → 改一般混色；③收集冊開著時皇冠名牌還在、收集冊有不相干的時間列 → 名牌讓路、`timeRow={false}`。
- 第一次全套冒煙測試（2026-12-16，29／31）抓到兩件，已修：④區名避開 8 顆寶石時「文山」整個不見（萬芳社區的寶石）→ 區名不避開寶石，只有流向標籤避開；⑤通勤卡的解鎖橫幅放在答案下面，把「早一點、晚一點出門呢？」擠到摘要高度看不到的地方（Playwright 點「9 點」時捲動了 `.scene-page`，之後的點擊落在卡片上）→ 通勤卡的橫幅移到內容後面；車站卡只有剛剛解鎖時在答案下面放橫幅，之前就找到的改成個性下面一行小字（`BadgeBanner show="fresh" | "found"`、`StationCard.badgeNote`）。
- 已知：台北車站與台大醫院離得很近，選台北車站時兩顆寶石在畫面上幾乎疊在一起（找到的青綠那顆在後面）；全景時相距約 30px，各自點得到。平日 10 點皇冠在台大醫院時會擋住台北車站的寶石，皇冠換站後就露出來。
- 沒問就定（使用者看得到）：收集冊入口在「⋯更多」第二項與橫幅；kicker「收集冊」、標題「城市徽章」；三種一句答案；列上「看這站 ›」「寶石在哪 ›」「寶石就在畫面裡：找找發光的那一顆，點它。」；橫幅「解鎖徽章：…」／「徽章：…」＋「找到 n／8 個・看收集冊 ›」；8 句提示照原型（「早上大家從哪一站出門，卻很少人在那裡下車？」等）；8 句 fact；「重新收集」；圖層「音效・解鎖徽章時響一聲，預設關」；關於「城市徽章的進度：找到了哪幾個徽章（每個資料月份各記各的），收集冊的「重新收集」可以清掉重來」。行為：搭乘自動停靠不解鎖、分享連結還原的卡會解鎖、進度按月份分開、找到的寶石留在地圖上變青綠、音效不保存、只在使用者動作後響。

## Review Triage Log

### 第 1 輪（2026-12-16，quick）

這個執行環境開不了子代理，review lens 沒有獨立跑（同 8.2），只做了自己對 diff（1d8aac0..HEAD）的逐檔檢查：沒有 high／medium。修掉的三件在實作紀錄「第一次截圖發現」。其餘看過、判定不是問題的：BadgeWatch 在連結還原時也會解鎖（照「畫面狀態裡選到的站」，記為沒問就定）；`setColorAt` 在第一格之後才建 instanceColor（three 依 program cache key 重編，截圖確認變色正常）；`foundBadges` 的快照在 `save()` 時清掉（useSyncExternalStore 拿到穩定的陣列）。

## Verification

結果（2026-12-17，commit 430c2b2 的建置）：`npm test` 59 個檔、700 個測試通過；`npm run build` 通過（首頁資料 288,353 bytes）；`npm run e2e` 31 個全過（新增 `e2e/badges.spec.ts` 6 個；`keyboard.spec.ts` 的「⋯更多」方向鍵多走一項城市徽章）；`tickets.py status` 只有已知的 order_conflict（epic-city-breath-home 等 epic-explore-shortcuts）。沒動管線，沒跑 pytest。第一次全套（2026-12-16）29／31，兩件修法見實作紀錄 ④⑤。截圖在 `design/reviews/8.3-badges/`（390×844、DPR 2）：01 首頁的寶石、02 解鎖那一刻（彩紙、橫幅）、03 找到一顆（回到全景，先嗇宮青綠）、04 收集冊、05 寶石在哪（鏡頭飛到蘆洲附近）、06 通勤解鎖、07 減少動態。

**Commands:**
- `cd web && npm test && npm run build && npm run e2e` -- expected: 全過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只有已知的 order_conflict
