---
title: '關於與資料來源'
type: 'feature'
ticket: '17'
created: '2026-12-01'
status: 'in-progress'
baseline_revision: 'abc2a5427e8afbc7a614274d07d08cf29a8a9f74'
route: 'full'
route_source: 'auto'
risk: 'low'
review: ''
review_source: ''
lenses_ran: []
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
- [ ] `web/src/data/about.ts` + `about.test.ts` -- 純函式與 vitest：清單＝meta、basemap `sources` 去重後的聯集；中山站 → 大同區。
- [ ] `web/src/state/view.ts`、`progress.ts` -- 狀態與存的東西清單。
- [ ] `web/src/about/*`、`card/SourceLine.tsx` -- 面板與來源連結。
- [ ] 卡片、LayerPanel、HomeDeck、ScenePage 接上。
- [ ] `web/src/about/About.test.tsx` -- 頁面各段、更多第一項、卡底只剩一行來源、程式沒有手寫來源名稱、行政區卡的註。
- [ ] `design/reviews/3.17-about/` 截圖；DESIGN.md「⋯更多」段落。

**Acceptance Criteria:**
- Given 首頁播放中，when 按 ⋯ 再按關於，then 看到網站名、一句話與資料月份。
- Given 任一張卡開著，when 按卡底來源連結，then 關於打開在來源清單。
- Given 大同區卡，when 打開，then 看得到中山站依官方界線屬於大同區的註。

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `cd web && npm test && npm run build` -- expected: 通過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只有已知的 order_conflict

**Manual checks (if no CLI):**
- 390×844 DPR 2 截圖：更多清單（關於第一項）、關於頂端、來源清單、卡底來源連結、大同區卡的註。
