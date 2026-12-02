---
title: '逐日來源區與月檔一起隱藏；一併隱藏的格寫「不公開」'
type: 'bugfix'
ticket: '17'
created: '2026-12-03'
status: 'in-progress'
baseline_revision: '38cfa7ae2cc7a37c4206551ca90ec47536ca8de4'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['design/reviews/6.5-review-suppression.md', 'docs/data-contract.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 6.5 審查（`design/reviews/6.5-review-suppression.md`）：逐日場館來源區格與月平均 inbound 來源區格分開隱藏，月檔被藏的格能從逐日檔算回、再接既有的組反推出少於 10 人的格（C1，每月約 300–530 格）；次要隱藏的格（可能上千人）畫面寫「少於 10 人」（M1）；`topDestinations`／`allDay` 讓 `null` 照名次排（M2）；分享圖大數字沒經 `format.ts`（L1）；`meta.json` 說明與實作不符（L2）。

**Approach:** Piwi 2026-12-02 決定（票面 1.17）：`suppress.py` 加「場館站×來源區×日型×小時」組（月平均來源區格＋該日型每天的逐日格），`export_daily` 的逐日隱藏併進 `suppress_od` 同一次處理，次要隱藏優先藏逐日格；git 歷史不動（北捷原始檔本來就公開精確的小數字，AD-3 註明）。管線分開標記「為了防反推而一併隱藏」的格，畫面寫「不公開」，真的少於 10 人照寫「少於 10 人」；前 10 清單的 `null` 不佔名次；分享圖經 `format.ts`；`meta.json` 說明改成現行做法。契約升版、三處同步、全部月份與逐日檔重建。

## Boundaries & Constraints

**Always:** 所有隱藏只在 `pipeline/src/city_breath_pipeline/suppress.py`（AD-3）；少於 10 人只在管線判定，前端不反推；停止營運是 `null`（AD-5）；契約改動 `export.py`、`web/src/data/types.ts`、`docs/data-contract.md` 同時改並升 `CONTRACT_VERSION`（AD-1、AD-18）；顏色只走 token；不編造數字。

**Never:** 不改 git 歷史；不換資料來源 mirror 或 cache；不做大日子 UI（epic-event-days）與「誰來」UI。

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| 月檔 null、逐日全公開 | 場館站某區某小時，月平均來源區格被藏、該日型每天逐日格都 ≥ 10 | 至少再藏一格逐日格（不藏月檔舊格） | — |
| 月檔公開、逐日只有一格 null | 同上，某天少於 10 人 | 再藏一格逐日格 | — |
| 某天該小時停止營運 | 逐日檔該小時 `null` | 那天不進組（已知 0） | — |
| 次要隱藏的格 | 為防反推而藏、本身 ≥ 10 | 值為 `null`，列在該檔 `withheld`，畫面寫「不公開」 | — |
| 主要隱藏 | 四捨五入後 < 10 或無人 | `null`、不在 `withheld`，畫面寫「少於 10 人」 | — |
| 前 10 清單有被藏的格 | `topDestinations`／`allDay` | `null` 不列、不佔名次（清單可少於 10 筆） | — |
| 分享圖 companions 7 | 通勤卡分享 | 不印數字、不給名次 | — |

</frozen-after-approval>

## Code Map

- `pipeline/src/city_breath_pipeline/suppress.py` -- `secondary()` 的 `prefer` 改成分級（逐日 2 ＞ v3 新格 1 ＞ 舊格 0，`forced` 只算「同級或更新的格」）；`new_in_v3` 換成分級函式；`venue_origin_groups` 改成帶日期的鍵 `("V", 日期, 場館站, 區索引, 小時)`，新增場館站×區×日型×小時的組。
- `pipeline/src/city_breath_pipeline/export.py` -- `suppress_od` 收逐日格與兩種組；`export_month` 算場館逐日原始格、寫 `withheld`、清單去 `null`、meta notes；`export_daily` 改吃 `export_month` 的隱藏結果；`suppression_summary` 加 venue。
- `pipeline/src/city_breath_pipeline/cli.py` -- `cmd_build` 把 venue_stations 給 `export_month`、把結果給 `export_daily`，摘要印逐日格。
- `pipeline/src/city_breath_pipeline/__init__.py` -- `CONTRACT_VERSION` 4 → 5。
- `pipeline/tests/` -- `test_suppress.py`（分級）、`test_daily.py`（新組、withheld、合成資料）、`test_inbound.py`（清單去 null）、`test_published_cells.py`（v4 → v5 只允許票面的差異）、新的跨檔測試（逐日全公開 ⇒ 月檔公開；月檔 null ⇒ 逐日至少一格 null；含新組的所有組零格或至少兩格 null；withheld 只標 null 格；清單沒有 null；meta notes）。
- `docs/data-contract.md`、`architecture-…md`（AD-3 補 git 歷史一段、AD-10 版本編號）-- 契約 v5。
- `web/src/data/types.ts`、`load.ts`（版本 5）、新 `withheld.ts`、`format.ts`（`WITHHELD`、`hiddenText`）、`commute.ts`、`answer.ts`、`views.ts`（`districtRanks` 的 `stayWithheld`）、`card/*`、`share/card.ts`、`share/render.ts`、`scene/FlowLegend.tsx`、`about/About.tsx` 與測試。
- `web/public/data/**` -- 12 個月重建、`basemap.json`（整份重建）、`station-types.json`（只換 `v`）。

## Tasks & Acceptance

**Execution:**
- [ ] `suppress.py`、`export.py`、`cli.py`、`__init__.py` -- 聯合隱藏、withheld、清單去 null、notes、v5
- [ ] `pipeline/tests/*` -- 依 verify 補測試
- [ ] `docs/data-contract.md`、architecture AD-3／AD-10 -- 契約 v5、git 歷史一段
- [ ] `web/src/**` -- types、load、format 兩種字樣、卡片與答案句、分享圖、關於頁、測試
- [ ] `web/public/data/**` -- 12 個月逐月下載→build→刪原始檔；basemap 整份重建；station-types
- [ ] 審查腳本與跨版本比對（v4 → v5 只有票面的差異），新藏格數寫進 Implementation Notes

**Acceptance Criteria:**
- Given 已發布月份，when 某（場館站, 來源區, 日型, 小時）每天逐日格都公開，then 月平均那格也公開；月平均 null 時逐日至少一格 null。
- Given 新輸出，when 跑 daily_cross、daily_chain、rank_leak、invariant（含新組），then 找不到反例。
- Given v4（main）與 v5，when 逐格比對，then 除了逐日場館來源區新藏的格、前 10 清單去 null、`withheld`、`v`、meta notes／generatedAt 以外逐格相同。

## Design Notes

- `withheld` 用稀疏的索引路徑表，值陣列裡照舊是 `null`：不懂 `withheld` 的程式照舊把它當沒有數字，只有顯示字樣要查它。
- 分級優先藏：逐日格（大日子前端還沒上線）＞ v3 新格 ＞ 已公開過的舊格；聯合組裡永遠先藏逐日格，所以月檔格只在逐日格全藏光的退化情況才會變。

## Verification

**Commands:**
- `cd pipeline && uv run --group dev pytest` -- 全過
- `cd web && npm test && npm run build && npm run e2e` -- 全過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- 只有已知的 order_conflict

## Implementation Notes

## Plan Change Log

## Review Triage Log
