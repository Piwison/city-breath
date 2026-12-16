---
title: '這個時段最忙皇冠'
type: 'feature'
ticket: '2'
created: '2026-12-16'
status: 'built'
baseline_revision: 'ae267432a3562d9a6b7793846bcf0be9719f7648'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/DESIGN.md', '{project-root}/.claude/skills/diorama-game-juice/SKILL.md', '{project-root}/design/reviews/6.5-review-picking.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 首頁只有流向與站柱，沒有一個一眼就看得到「這個時段哪一站最忙」的捷徑；Piwi 2026-12-03 要在 6.6 真人測試前加上，讓產品更好玩。

**Approach:** `traits.ts` 依目前日型與整點從 stations.json 排出進出前 3（AD-26）；場景裡一頂皇冠（一個 mesh）浮在第一名的站珠上方、換站時跳過去；首頁上方第二排一塊名牌「這個時段最忙・站名・進出 N 人」；點名牌或點皇冠開「這個時段最忙」卡（前 3 名），點一列在同一個位置換成那站的車站卡，「‹ 這個時段最忙」回來。

## Decisions（協調者 2026-12-16 交辦）

- 票面 hitl = false：直接實作，不做原型。
- 數字只從資料算，前端只排名；少於 10 人或不公開的不排名、不給皇冠。
- 畫面上同時只有一張卡（3.25）；點擊至少 `--tap`，不和 3.25 的目標環、流向標籤、站的點選優先序衝突；少量 draw call、不做每格 raycast。

## Boundaries & Constraints

**Always:** 顏色只走 `:root` token（Three.js 用 `useTokenColor`）；每個動畫有 reduced-motion／靜態模式版本；站的位置來自 Stations 的站珠（經 `project()`）；狀態只在 `web/src/state/`；畫面上沒有「此刻」「現在」；人數經 `data/format.ts`。

**Never:** 前端內插名牌人數（播放中只在整點變）；把環狀線站（只有進站）和其他站比；改管線或資料契約；把皇冠清單放進網址。

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| 平日 8 點 | 2026-09 | 皇冠在台北車站，名牌「進出 26,567 人」＝車站卡同小時進＋出；前 3 名台北車站、南京復興、松江南京 | — |
| 換時段 | 平日 0 點 → 1 點 | 皇冠從台北車站跳到淡水 | 減少動態：直接換位置 |
| 停止營運 | 2–5 點 | 沒有皇冠、沒有名牌 | — |
| 少於 10 人 | 某站 value < 10 | 不排名；全部 < 10 時沒有皇冠 | — |
| 環狀線 | exitsRecorded = false | 不參加排名 | — |
| 瞄準、通勤卡、搭乘中 | commute 有 aim／起訖、ride | 皇冠不畫、點不到；名牌不出 | — |

</frozen-after-approval>

## Code Map

- `web/src/data/traits.ts` -- 加 `crownRanking(stations, dayType, hour, n)`：用 `stationVolume`，只排出站有紀錄、value ≥ 10 的站。
- `web/src/state/view.ts` -- 加 `crown: boolean`（清單開著，不進網址）、`openCrown()`、`pickCrownStation(id)`；`selectDistrict`、`selectStation(id)`、`restoreSelection`、`closeCard`、上車清掉；`selectStation(null)`（返回）保留。
- `web/src/state/cards.ts` -- `cardOf` 加 `crown` 卡：通勤 > 瞄準 > 車站 > 搭乘 > 皇冠 > 行政區。
- `web/src/scene/Crown.tsx`（新） -- Canvas 內的皇冠 mesh（合併幾何、一個 draw call、不投影）＋畫布外的名牌與點擊位置標記；`CrownLink` 給 Selection。
- `web/src/card/CrownCard.tsx`（新） -- 卡框 `kind="crown"`：一句答案、前 3 名（重用 `.card-rank`）、說明。
- `web/src/scene/tap.ts`、`Selection.tsx` -- `crownWins()`；標籤之後、站之前；按在皇冠上不壓區。
- `web/src/scene/ScenePage.tsx` -- 掛 Crown、名牌（`.scene-top`）、Bottom 開 CrownCard、車站卡的 backTo；安全區量名牌。
- `web/src/scene/scene.css` -- 名牌、時段名往下讓一排。
- 不改：管線、資料契約、`url.ts`、3.25 的瞄準與通勤。

## Tasks & Acceptance

**Execution:**
- [x] `web/src/data/traits.ts` + test -- crownRanking 與手算一致、<10 與環狀線排除、停止營運為空。
- [x] `web/src/state/view.ts`、`cards.ts` + tests -- 皇冠清單狀態與卡片關係。
- [x] `web/src/scene/tap.ts` + test -- 皇冠的點擊優先序。
- [x] `web/src/scene/Crown.tsx`、`web/src/card/CrownCard.tsx` + test -- 場景、名牌、卡。
- [x] `web/src/scene/ScenePage.tsx`、`Selection.tsx`、`scene.css` -- 接線。
- [x] `web/e2e/crown.spec.ts` -- 位置、換時段、點名牌與皇冠、減少動態；截圖。
- [x] `DESIGN.md` -- 皇冠規則。

**Acceptance Criteria:**
- Given 首頁平日 8 點, when 看上方, then 名牌寫「這個時段最忙」、台北車站、進出 26,567 人，畫面上沒有「此刻」。
- Given 名牌, when 點, then 開「這個時段最忙」卡列前 3 名，點一列換成那站的車站卡，畫面上只有一張卡。
- Given 場景, when 點皇冠, then 開同一張卡。
- Given 減少動態, when 換時段, then 皇冠直接換位置、不跳、不轉。

## Implementation Notes

### 實作紀錄（2026-12-16，commit 931d283 起）

- 排名：`web/src/data/traits.ts` `crownRanking(stations, dayType, hour, n = 3)`：只排出站有紀錄、`stationVolume().value` ≥ 10（`format.ts` 的 `SUPPRESS_BELOW`）的站，同人數照索引；停止營運回傳空陣列。站的進出是站層級總量，沒有「不公開」的格，所以「少於 10 人或不公開」在這裡只會是少於 10 人。不改管線、不改資料契約。
- 狀態：`state/view.ts` 加 `crown`（不進網址、不保存）、`openCrown()`、`pickCrownStation(id)`；`selectDistrict`、`selectStation(id)`、`restoreSelection`、`closeCard`、`writeRide`（上車）收起；`selectStation(null)`（車站卡的返回）保留，回到清單。`state/cards.ts` 的 `cardOf`：通勤 > 瞄準 > 車站 > 搭乘 > 皇冠 > 行政區（`crown` 是選填，舊的呼叫不用改）。
- 場景：`web/src/scene/Crown.tsx`（`Crown`、`CrownMarker`、`CrownPlate`、`CrownIcon`、`useCrownTop`、`crownGeometry`）＋純函式 `scene/crown.ts`（`crownHeight`、`hopArc`、`crownInScene`、`plateShown`）。皇冠＝合併幾何（底座＋5 尖角＋5 小珠）一個 mesh＋同幾何的背面描邊（沿法線外推 10%），排在半透明那一輪、renderOrder 10／11（流向緞帶 4–6、通勤弧線 7–9 之後），不投影。站珠位置讀 `StationLink.beads`。
- 點選：`tap.ts` `crownWins()`＋`TapInput.crown`、`TapResult` 加 `crown`；順序：搭乘／非主按鍵／拖曳 → 面板 → 瞄準 → 流向標籤 → **皇冠** → 通勤卡改射 → 站 → 區 → 空白。皇冠在瞄準、通勤卡、搭乘中不畫（`crownInScene`），spot 是 null。
- 標籤：`LabelBoard` 加 `crownRect`／`crownVersion`；`FlowLabels` 與 `DistrictLabels` 避開皇冠的 44px 矩形（不含上下浮，移動超過 2px 才改寫）。原因：第一次截圖時「板橋 → 中正」標籤壓在台北車站的皇冠上，而點在標籤上照 H1 規則不選任何東西，等於皇冠點不到。
- 名牌：`.scene-top` 裡、絕對定位在第二排（`top: 安全區 + 12px + --tap + 8px`），高 `--tap`；時段名（`.period-toast`）往下讓一排（34px → `--tap`）。ScenePage 的安全區量名牌的下緣（流向標籤讓到它下面）。卡片開著時名牌是 `hidden`（不拿掉），從名牌打開的卡關掉後鍵盤焦點回到名牌（名牌自己 `rescueFocus(FOCUS.opener)`，因為卡框記到的打開者在那一刻已經藏起來）。
- 卡：`web/src/card/CrownCard.tsx`（`kind="crown"`，沒有分享鈕、不進網址），句子在 `data/answer.ts` `crownAnswer`。前 3 名重用 `.card-rank`，每列高 `--tap`。車站卡從清單打開時 `backTo="這個時段最忙"`。
- 沒問就定（使用者看得到）：名牌文字「這個時段最忙｜站名｜進出 N 人 ›」；卡的 kicker「皇冠」、標題「這個時段最忙」、答案「平日 8 點，進出最多的是台北車站：26,567 人」、停止營運「平日 3 點捷運停止營運，沒有最忙的站」、全部少於 10 人「…每一站的進出都少於 10 人，不排名」、列上「看這站 ›」、說明段落；車站卡返回鈕「‹ 這個時段最忙」；環狀線站不排名；卡不進網址、沒有分享。

### 改算法：跟自己比最忙（2026-12-16 Piwi，經協調者轉達）

- 原因：比進出人數時平日 20 個營運小時有 18 小時在台北車站，皇冠幾乎不動。
- `traits.ts`：`crownRanking` 改回傳 `CrownBoard { status: crown | calm | few | closed, rows }`；`stationUsual`（每個營運小時的平均進出，null 不算）；`CROWN_MIN_VOLUME = 1000`；`ratioText`（小數一位）。倍數＝這小時進出 ÷ 平常；倍數大的在前、同倍數進出多的在前、再相同照索引；倍數最高不到 1 倍＝calm（沒有皇冠）；清單只列倍數 ≥ 1 的站。
- 名牌：有皇冠時「這個時段最忙｜站名｜平常的 4.1 倍 ›」；calm／few 時名牌照樣出、寫「沒有一站比自己平常更忙」／「沒有一站進出達 1,000 人」（皇冠圖示變淡）；停止營運時藏起來。
- 卡：答案「平日 8 點，跟自己平常比最忙的是先嗇宮：進出 2,400 人，是平常每小時的 4.1 倍」；calm「平日 23 點，沒有一站比自己平常更忙」；few「平日 1 點，沒有一站進出達 1,000 人，不排名」；列上「4.1 倍・進出 2,400 人」；說明寫倍數怎麼算、門檻、環狀線與少於 10 人。
- 2026-09 重算與協調者的結果一致。協調者沒列到的：平日 1 點是 few（每站都不到 1,000 人）；假日 8 點台大醫院、9 點新店、20 點松山（「18–21 點劍潭為主」之中的一小時）。平日 15 點忠孝復興 1.173 倍、台大醫院 1.170 倍，照精確值忠孝復興在前。
- 截圖重拍（`design/reviews/8.2-crown/`）：平日 8 點先嗇宮、前 3 名、點皇冠（7 點文德）、換時段到 8 點、23 點沒有皇冠、假日 14 點大安森林公園、減少動態。

## Verification

改算法之後（2026-12-16，commit e79a354 的建置）：`npm test` 56 個檔、658 個測試通過；`npm run build` 通過；`npm run e2e` 25 個全過（`e2e/crown.spec.ts` 6 個）；`tickets.py status` 只有已知的 order_conflict。

結果（2026-12-16，commit 9397c61 之後的建置）：`npm test` 56 個檔、656 個測試通過；`npm run build` 通過（首頁資料 288,353 bytes）；`npm run e2e` 23 個全過（新增 `e2e/crown.spec.ts` 4 個）；`tickets.py status` 只有已知的 order_conflict（epic-city-breath-home 等 epic-explore-shortcuts）。沒動管線，沒跑 pytest。審查：這次執行環境開不了子代理，review lens 沒有獨立跑，只做了自己對 diff 的檢查（修了皇冠消失時直接不見、鍵盤關卡後焦點沒回到名牌兩件）。

**Commands:**
- `cd web && npm test && npm run build && npm run e2e` -- expected: 全過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只有已知的 order_conflict
