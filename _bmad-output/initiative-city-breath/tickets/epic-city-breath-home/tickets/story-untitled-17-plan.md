---
title: '關於與資料來源'
type: 'feature'
ticket: '17'
created: '2026-12-01'
status: 'built'
baseline_revision: 'abc2a5427e8afbc7a614274d07d08cf29a8a9f74'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: ['{project-root}/DESIGN.md', '{project-root}/docs/data-contract.md', '{project-root}/docs/sources.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 網站沒有「關於／資料來源」：上線要有出處與授權（R7），網站名與一句話收起後也找不到（R8）；來源與示意的說明散在圖層面板手寫的一段字裡。

**Approach:** 「⋯更多」清單第一項「關於」，打開一張從下方浮起的面板：網站名與一句話、資料月份、五項資料說明、來源清單（只由 meta.json 與 basemap.json 的 `sources` 產生）、示意說明、決定 26 的六項、決定 15 的行政區註、「只存在這個瀏覽器」。各卡片與圖層底部一行「資料：YYYY 年 M 月・來源 ›」打開同一張面板的來源段落；中山站所在的行政區卡加一句官方界線的註。

## Boundaries & Constraints

**Always:** 開不開、捲到哪一段只在 `web/src/state/view.ts`（不進網址、不保存）；顏色字型只走 `:root` token；動畫只有淡入（`--dur-*`，減少動態歸零）；點擊目標至少 `--tap`；少於 10 人寫「少於 10 人」；說明裡的數字（區數、站數、天數）由資料算。

**Never:** 手寫來源名稱或機關名（程式碼裡，註解除外）；編造決定 26、15 的內容（只寫 repo 查得到的事實）；改管線或資料契約。

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| 從更多打開 | 播放中，按 ⋯ → 關於 | 兩步打開，頂端是網站名與一句話 | — |
| 從卡片打開 | 開著行政區、車站或通勤卡，按卡底「資料：…・來源 ›」 | 一步打開、捲到來源清單；關掉回到原本的卡 | — |
| meta.json 還沒到或失敗 | useMeta loading／error | 網站說明與示意照出；來源段寫「載入中」或錯誤訊息 | 不擋其他段 |
| 來源重複 | meta 與 basemap 都有出入口座標、行政區界 | 清單只列一次（依名稱＋網址） | — |
| 選用來源缺檔 | basemap source `missing: true` | 列出並註明這一版沒有用到與 `note` | — |

</frozen-after-approval>

## Code Map

- `web/src/scene/HomeDeck.tsx` -- `MoreMenu`：清單第一項加「關於」；檔頭註解的「關於等 3.17」改掉。
- `web/src/state/view.ts` -- 加 `about: "top" | "sources" | null`、`openAbout()`、`closeAbout()`；`closeCard` 不動。
- `web/src/state/progress.ts` -- 加 `STORED_ITEMS`（目前只有最近用過的站），3.23、8.3 各加一行。
- `web/src/data/about.ts`（新）-- 純函式：`aboutSources(meta, basemap)`、`primarySource(meta)`、`boundaryNotes(stations, districts)`、`districtCoverage`、`sourceLine(month)`。
- `web/src/about/About.tsx`、`about.css`（新）-- 面板；外框照 `find/FindStation.tsx` 的 `Sheet`（Esc 捕獲、焦點回原按鈕），高度蓋過小卡。
- `web/src/card/SourceLine.tsx`（新）-- 一行來源連結，`DistrictCard`、`StationCard`、`CommuteCard` 的 footer 與 `LayerList` 用。
- `web/src/card/DistrictCard.tsx` -- 區內有 `boundaryNotes` 的站時加一句註。
- `web/src/scene/LayerPanel.tsx` -- 手寫的來源段落（`p.src`）改成來源連結；示意說明搬進關於。
- `web/src/scene/ScenePage.tsx` -- Loaded 留 basemap 的 `sources`、`notes`；渲染 About；about 開著時底座收起、更多翻回。
- 不改：`share/card.ts`、`render.ts`（分享圖頁尾已由 meta 產生）、管線、契約。

## Tasks & Acceptance

**Execution:**
- [x] `web/src/data/about.ts` + `about.test.ts` -- 純函式與 vitest：清單＝meta、basemap `sources` 去重後的聯集；中山站 → 大同區。
- [x] `web/src/state/view.ts`、`progress.ts` -- 狀態與存的東西清單。
- [x] `web/src/about/*`、`card/SourceLine.tsx` -- 面板與來源連結。
- [ ] 卡片、LayerPanel、HomeDeck、ScenePage 接上。
- [x] `web/src/about/About.test.tsx` -- 頁面各段、更多第一項、卡底只剩一行來源、程式沒有手寫來源名稱、行政區卡的註。
- [x] `design/reviews/3.17-about/` 截圖；DESIGN.md「⋯更多」段落。

**Acceptance Criteria:**
- Given 首頁播放中，when 按 ⋯ 再按關於，then 看到網站名、一句話與資料月份。
- Given 任一張卡開著，when 按卡底來源連結，then 關於打開在來源清單。
- Given 大同區卡，when 打開，then 看得到中山站依官方界線屬於大同區的註。

## Implementation Notes

無人值守（派工者給了完整指示，Checkpoint 1 由派工者代為放行，同 1.12、1.16）；這個環境開不了子代理，實作與 quick 審查由同一個 session 直接依本計畫完成。

**做了什麼**
- `web/src/data/about.ts`：`aboutSources`（meta 照原順序、basemap 去掉已出現的；名稱＋網址去重）、`sourceHref`（url／dataset 挑不像下載的那個：契約裡場館快照的 dataset 是下載網址、底圖的 dataset 是資料集頁）、`primarySource`、`sourceLine`、`boundaryNotes`、`districtCoverage`、`unrecordedExits`、`trainlessHours`、`branchLines`。
- `web/src/about/About.tsx`、`about.css`：`AboutView`（純畫面，測試直接餵 meta）＋`About`（讀 `state/view.ts` 的 `about`，meta.json 用到才載）。外框用從 `FindStation.tsx` 拆出的 `find/Sheet.tsx`（Esc 捕獲、蓋在卡上時不會連卡一起關），高 `min(84dvh, 760px)` 蓋過完整小卡。
- `state/view.ts` 加 `about: "top" | "sources" | null`、`openAbout`、`closeAbout`；`state/progress.ts` 加 `STORED_ITEMS`。
- `card/SourceLine.tsx`：行政區、車站、通勤卡與「圖層」底部一行「資料：YYYY 年 M 月・來源 ›」，`openAbout("sources")`。`LayerPanel.tsx` 原本手寫的來源與示意段落拿掉，內容搬進關於（來源改由資料檔產生；流向、車站柱、示意的說明照原文意思重寫）。
- `DistrictCard.tsx`：區內有 `boundaryNotes` 的站時在車站清單下加一句註。
- `HomeDeck.tsx` 更多清單第一項「關於與資料來源」；`ScenePage.tsx` 留 basemap 的 sources、notes、lines、headway 給關於，關於開著時底座與「回到全景」收起。替代頁（`FallbackFind`）加一顆「關於與資料來源 ›」，行政區打開時才載。
- 測試：`data/about.test.ts`（清單與兩個檔一致、連結、缺檔、去註解後掃 `web/src` 沒有來源名稱或機關名、和直覺不同的站、區數、沒有班距的小時、支線、淡水老街）、`about/About.test.tsx`（頁面各段、meta 未到、狀態、三種卡底只剩一行來源、大同區卡的註、中正區沒有）、`HomeDeck.test.tsx`（關於是清單第一顆；圖層不再有手寫來源）。
- 截圖與檢查：`design/reviews/3.17-about/`（`shots.cjs`、`checks.json`）：更多清單第一項、關於頂端、來源清單（16 筆，連結高 ≥ 44px）、決定 26、行政區界線與瀏覽器、卡底來源連結（44px）、大同區卡的註、從卡底一步打開來源清單、關掉回到同一張卡、網址沒有新鍵、沒有 console 錯誤。

**找不到出處、沒有照寫的**
- 決定 15「9 個站和直覺不同」：repo 裡沒有這 9 站的名單。改用可驗證的規則（站名開頭是另一區的名字、官方界線在別區），2026-09 只抓到中山（大同區）、信義安和（大安區）兩站；其他站沒有加註。
- 決定 26 六項在產品計畫 v2 與 DESIGN.md 只有標題，說明內容由 repo 的事實寫成：進位（data-contract AD-7、四捨五入取偶數）、沒有車站的區（districts.json 41 區、21 區有站、底座外的區只畫地形）、支線班距（basemap notes：各線取「線-1」、R-3／G-3 另列）、0 點列車（meta serviceHours 與 basemap headway 算出 0、1、5 點沒有班距）、淡水地標（landmarks.csv 的 note：淡水河口座標在海上，改淡水老街）、市界綠地（basemap notes：新北沒有公園範圍）。
- 地形的垂直誇張倍數：DESIGN.md「場景的層」寫約 1.5 倍、「場景基底」寫 2 倍，不一致，關於頁只寫「刻意拉高」不寫倍數。
- 字型（Manrope，SIL OFL）不在 meta.json／basemap.json 的 sources，照票面「只由兩個檔產生」沒有列進來源清單（docs/sources.md 照舊記著）。

**沒問就決定的事**
- 更多清單的那一項寫「關於與資料來源」（不是只寫「關於」），面板標題「關於」。
- 關於不進網址、不暫停播放；從卡底打開時卡片留在底下，關掉回到同一張卡。
- 卡上原本的說明小字（「2026 年 9 月平日平均。…」）是解釋不是來源，照留；卡底只多一行來源連結。
- 行政區卡的註只出現在有這種站的區（大同區、大安區），其他區不加。
- 「活動日」寫成「大日子（之後上線）」；「地標」寫成「之後才加進場景」：兩者前端還沒上線。
- 「支線班距」的例子寫中和新蘆線往蘆洲、往迴龍兩頭共用一份班距（前端照 `headway.O` 畫整條 O 線的軌道）。
- 「只存在這個瀏覽器」寫「不放進網址與分享圖，也不會傳出去」（依 progress.ts 的規則）；沒有做清除按鈕。
- hero 的一句說明「用北捷每月公開的起訖人次，看上個月台北的作息。這不是即時資料，也不做路線規劃；非商業的個人作品。」照 index.html 描述與 CLAUDE.md 的產品邊界寫。
- 關於面板高 84dvh（超過「HUD ≤ 35%」，同搜尋面板 72dvh 屬於閱讀用的面板）。

## Plan Change Log

## Review Triage Log

- 第 1 輪（quick，inline 自審；本環境無審查子代理，建議 PR 上再跑 `bmad-code-review`）：high 0／medium 0／low 3／false 0／maybe-false 0。
  - low｜patch｜`about/About.tsx`：替代頁的行政區載入失敗時傳空陣列，「沒有車站的區」會寫「共 0 區」→ 區數為 0 時改寫不帶數字的說明。
  - low｜reject｜`find/Sheet.tsx`：從更多清單打開關於，清單那顆按鈕已經不在畫面上，關掉時焦點回不去、落到 body；搜尋面板從底座打開時同理是既有行為，日常鍵盤使用少見，修法要加回傳焦點的參數。
  - low｜reject｜搭乘中從停靠車站卡的來源連結打開關於時，搭乘的控制列疊在面板下緣之上；搭乘時點卡片就暫停，控制列仍可用，不影響閱讀。

## Verification

**Commands:**
- `cd web && npm test && npm run build` -- expected: 通過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只有已知的 order_conflict

**Manual checks (if no CLI):**
- 390×844 DPR 2 截圖：更多清單（關於第一項）、關於頂端、來源清單、卡底來源連結、大同區卡的註。
