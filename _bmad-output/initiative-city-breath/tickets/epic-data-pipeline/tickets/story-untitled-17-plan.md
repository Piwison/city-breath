---
title: '逐日來源區與月檔一起隱藏；沒有數字的格寫「少於 10 人或不公開」'
type: 'bugfix'
ticket: '17'
created: '2026-12-03'
status: built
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
- [x] `suppress.py`、`export.py`、`cli.py`、`__init__.py` -- 聯合隱藏、withheld、清單去 null、notes、v5
- [x] `pipeline/tests/*` -- 依 verify 補測試
- [x] `docs/data-contract.md`、architecture AD-3／AD-10 -- 契約 v5、git 歷史一段
- [x] `web/src/**` -- types、load、format 兩種字樣、卡片與答案句、分享圖、關於頁、測試
- [x] `web/public/data/**` -- 12 個月逐月下載→build→刪原始檔；basemap 整份重建；station-types
- [x] 審查腳本與跨版本比對（v4 → v5 只有票面的差異），新藏格數寫進 Implementation Notes
- [x] 追加（Piwi 2026-12-05）：公開檔不輸出 `withheld`、逐日 `origins` 只列有公開數字的區、契約與網站一律寫「少於 10 人或不公開」、12 個月拿掉標記（2026-09 完整重建）、重跑驗證

**Acceptance Criteria:**
- Given 已發布月份，when 某（場館站, 來源區, 日型, 小時）每天逐日格都公開，then 月平均那格也公開；月平均 null 時逐日至少一格 null。
- Given 新輸出，when 跑 daily_cross、daily_chain、rank_leak、invariant（含新組），then 找不到反例。
- Given v4（main）與 v5，when 逐格比對，then 除了逐日場館來源區新藏的格、前 10 清單去 null、`withheld`、`v`、meta notes／generatedAt 以外逐格相同。

## Design Notes

- ~~`withheld` 用稀疏的索引路徑表~~ 2026-12-05 起不輸出（見 Plan Change Log）：兩種 `null` 不分種類，畫面一律寫「少於 10 人或不公開」。
- 分級優先藏：逐日格（大日子前端還沒上線）＞ v3 新格 ＞ 已公開過的舊格；聯合組裡永遠先藏逐日格，所以月檔格只在逐日格全藏光的退化情況才會變。

## Verification

**Commands:**
- `cd pipeline && uv run --group dev pytest` -- 全過（2026-12-16 追加後：451 passed；拿掉兩個靠標記的測試、各 12 個月，加一個不分種類的測試）
- `cd web && npm test && npm run build && npm run e2e` -- 全過（2026-12-16 追加後：vitest 52 檔 594 個；build 與 check-build 通過；冒煙測試 17 passed，11.9 分鐘，port 4391）
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- 只有已知的 order_conflict（epic-city-breath-home 等 epic-explore-shortcuts）

## Implementation Notes

- **聯合隱藏**：逐日場館來源區格 `("V", 日期, 場館站, 區, 小時)` 和月檔的 od、全日、行政區、來源區格在 `export_month` 的同一次 `suppress.apply` 處理；組多了 `venue_day_groups`（同日同站同小時各區＝當日出站）與 `venue_month_groups`（月平均來源區格＋該日型每天營運的逐日格）。次要隱藏分三級：逐日格 ＞ v3 新格 ＞ 舊格。1.10–1.16 逐日檔每天單獨隱藏時藏過的格（`venue_day_floor`，可由原始資料重現）當 `keep_hidden` 照樣藏，所以逐日格只新藏、不新公開。`export_daily` 不再自己隱藏，改讀 `export_month` 的結果。
- **重建**：12 個月逐月下載→`build`→刪原始檔（原始 OD 月檔的 sha256 與 v4 的 meta.json 記的一致，輸入相同）；`station-types` 重跑（只換 `v`）；basemap 整份重建（見下）。
- **每月新藏的逐日場館格**（v4 公開、v5 藏；AD-3「已公開過的格不再新藏」的例外，記在 `fixtures/published_v4.json` 的 `dailyVenuesNewlyHidden`）與各類次要隱藏的格數（2026-12-05 起只在管線內部、不輸出，格數不變；表頭沿用當時的 `withheld`）：

  | 月份 | 逐日新藏 | 逐日 withheld | od withheld | district-flows withheld | inbound withheld |
  | --- | --- | --- | --- | --- | --- |
  | 2025-10 | 893 | 1,838 | 440 | 259 | 6,620 |
  | 2025-11 | 906 | 1,876 | 470 | 257 | 6,978 |
  | 2025-12 | 958 | 2,014 | 495 | 276 | 6,953 |
  | 2026-01 | 920 | 1,931 | 464 | 269 | 6,750 |
  | 2026-02 | 954 | 1,747 | 461 | 275 | 6,449 |
  | 2026-03 | 931 | 2,006 | 481 | 296 | 7,040 |
  | 2026-04 | 974 | 1,934 | 471 | 268 | 6,790 |
  | 2026-05 | 959 | 1,969 | 489 | 249 | 7,022 |
  | 2026-06 | 885 | 1,870 | 456 | 296 | 6,646 |
  | 2026-07 | 2,171 | 3,053 | 442 | 285 | 6,587 |
  | 2026-08 | 929 | 1,831 | 414 | 272 | 6,611 |
  | 2026-09 | 948 | 1,821 | 409 | 255 | 6,548 |

  共 12,428 格。2026-07 特別多：7/10、7/11 全市進站只有平常的 26%、9%（events.json 的全市級異常日），那幾天小數字多，月平均的組要多藏逐日格。逐日 withheld ＝ v4 已藏的次要隱藏格（照樣藏）＋新藏的格。
- **v4（main）↔ v5 逐格比對**（只讀公開 JSON，獨立於管線程式）：od 分片、district-flows、inbound 的 `top`／`districts`、stations.json、districts.json、events.json 除 `v` 與新的 `withheld` 外逐值相同；`topDestinations` 與 inbound `allDay` 是 v4 的清單去掉 `null`（12 個月共 6 筆與 7 筆）；逐日檔站層級總量相同，場館來源區只有 v4 公開→v5 藏（每格都列在 `withheld`），沒有新公開、沒有改值；有些區當天只剩 `withheld` 的格，現在也列在 `origins`（每月 0–6 區）。meta.json 除 `notes`、`generatedAt` 外只有 `sources`：重新下載的檔取得日期改成 2026-12-03（sha256 相同）；「中山堂演出訊息」快照上游已更新（sha256 不同），但 events.json 逐值相同。
- **審查腳本**（6.5 審查的 `daily_cross`、`daily_chain`、`rank_leak`、`invariant`，另寫一支含逐日組與逐日↔月平均組的檢查）在 12 個月的新輸出上：逐日全公開而月平均被藏 0 格（v4 2026-09 為 483 格）、連鎖反推 0 組、`null` 排在公開值之上 0 筆、每月的月內組（15.2–16.7 萬組）、逐日組（4,116–4,557 組）、逐日↔月平均組（6,174–6,321 組）都沒有只剩一格 `null` 的組；逐日與月平均都公開的 1,432–3,112 格兩邊一致（0 不符）。
- ~~**「不公開」與「少於 10 人」分得開**~~（2026-12-05 起不輸出標記，這項檢查與 `test_committed_unmarked_nulls_are_not_provably_ten_or_more` 一起拿掉）：當時沒列在 `withheld` 的 `null` 沒有任何一格能用其他公開格證明 ≥ 10（每月 0 格）；列在 `withheld` 的每月 4,239–4,737 格可以，正是 M1 說的那種格。
- **basemap.json**：用 Piwi 附的 `data/raw/basemap/RIVERPOLY.zip`（sha256 與 basemap_sources.csv 相同）整份重建，和 main 的合併版比只差 `v` 與「臺北捷運車站出入口座標」的取得日期，`basemapRevision` 仍是 3；deferred-work 那條已標 resolution。`test_basemap.py` 的 revision 2 比對改成不計 `v` 與取得日期。
- **發現（2026-12-05 已決定，見下方追加紀錄）**：`withheld` 讓人知道哪格 ≥ 10、哪格 < 10，同組只有一格少於 10 人、其餘是不公開的格時，少於 10 人那格的上限會縮小。逐日場館的組是整數、沒有進位誤差，12 個月 3,892 組上限低於 9、1,109 組上限 ≤ 4，其中 24 組上限是 0（少於 10 人那格確定是 0 人、不公開那格確定是 10 人；例：2026-09-16 台北小巨蛋 16 點）。月檔的組有進位誤差，同樣會縮小但不精確（沒逐組算）。單組推算下，除了這 24 組的 0 人，沒有少於 10 人的格能精確算出。

**沒問就決定的事（文件沒寫到、選最保守的做法）：**
1. M2 選「`null` 不列、不佔名次」（票面兩案之一），清單可能少於 10 筆。
2. 1.10–1.16 逐日檔藏過的格照樣藏（不新公開），票面只說「優先藏逐日格」。
3. ~~逐日檔 `origins` 也列只剩「不公開」格的區~~（2026-12-05 改回只列有公開數字的區）。
4. ~~「不公開」與「少於 10 人」分開的字句~~（2026-12-05 改成一律「少於 10 人或不公開」，見追加紀錄）。
5. ~~行政區卡「留在區內」的「不公開」~~（2026-12-05 拿掉）。
6. 分享圖 companions 是 0–9 的數字時（資料不會給）也當少於 10 人：不印數字、不給名次。
7. meta.json 的 `sources` 照實記這次 build 用到的檔（取得日期 2026-12-03、中山堂新快照的 sha256），不改回 v4 的值。
8. `test_basemap.py` 的 revision 2 比對不計 `v`（契約版本）與 `sources` 的取得日期，sha256 照樣要相同。

- **追加紀錄（2026-12-05 決定，2026-12-16 收尾）**：
  - 管線：`export.py` 的 od 分片、district-flows、inbound、逐日 `venues[]` 不再寫 `withheld`（`withheld_paths` 拿掉）；逐日 `origins` 只列至少一格有公開數字的區；meta notes 抽成 `export.META_NOTES`。`suppress.py` 與隱藏規則沒動，內部照樣分主要／次要，只用在 build 摘要。
  - 契約與網站：`docs/data-contract.md`、AD-3、AD-10、`types.ts` 拿掉 `withheld`，改寫「不分種類」；`format.ts` 的 `HIDDEN`＝「少於 10 人或不公開」是 `formatCount`／`formatNumber` 的 `null` 預設；拿掉 `withheld.ts`、`WITHHELD`、`hiddenText`、`stayWithheld`。契約仍是 v5（1.17 還沒合併，v5 沒發布過）。
  - 資料：2026-09 重新下載 OD 月檔（sha256 與 meta.json 相同）→ `build` → 刪原始檔；其他 11 個月用 `design/reviews/1.17-joint-suppression/strip_withheld.py` 從現有輸出拿掉標記與只剩 `null` 的 `origins` 列（每月 4–10 列），meta.json 只換 notes。
  - **等同重建的證明**（`compare_rebuild.py`，2026-12-16 重跑）：65aeb82 的 12 個月跑 `strip_withheld.py` 之後，和提交的 11 個月逐位元組相同（含 meta.json）；和提交的 2026-09 比，264 個檔只差 meta.json 的 `generatedAt` 與 OD 月檔取得日期（sha256 相同）。2026-12-16 另外再下載、獨立重建一次 2026-09（`build --out` 到暫存資料夾）：和提交的版本、和「65aeb82 拿掉標記」都是 264 個檔逐位元組相同（同樣只差 `generatedAt` 與取得日期），`basemap.json`、`months.json`、`station-types.json` 也相同。
  - **公開檔不分種類**：`web/public/data/` 沒有任何檔含 `withheld`；`docs`、`pipeline/src`、`web/src` 只剩契約版本說明與測試裡提到這個字。新測試 `test_committed_files_do_not_mark_kinds_of_null` 檢查 12 個月的欄位與逐日 `origins`。
  - **v4（main）↔ 新輸出逐格比對**：檔案形狀與 v4 相同；除了 `v`、前 10 清單去 `null`（6 筆與 7 筆）、逐日場館新藏的格（數字同上表）與 meta.json 的 notes／`generatedAt`／`sources`（取得日期；中山堂快照 sha256 換了但 events.json 逐值相同），其他逐值相同；逐日 `origins` 只因「當天公開格全部新藏」少列，12 個月共 23 列。
  - **審查腳本重跑**（daily_cross、daily_chain、rank_leak、invariant、逐日組與逐日↔月平均組）：結果同上方「審查腳本」那條，全部 0。
  - **「待 Piwi 決定」那組計算重跑**：65aeb82 用標記的單組算法重現 3,892／1,109／24 組；新輸出沒有標記，這個算法算不出任何組。更強的區間推算（只讀公開 JSON、所有組當等式、跨組推算）：有標記時 3,940 組上限低於 9、1,114 組 ≤ 4、24 組是 0，305 個少於 10 人的逐日格算出確切的 1–9；新輸出 12 組上限低於 9（2025-11 6、2026-03 1、2026-07 5，上限 3–8）、1 組 ≤ 4、0 組是 0、0 個確切的 1–9。這 12 組靠的是公開格本身（v4 main 同樣的算法：2025-11 19 組、2026-07 10 組），記在 deferred-work 的新一條，不是標記造成的。

## Plan Change Log

- 2026-12-05（Piwi）：M1 改成不分種類。公開檔不輸出 `withheld`，畫面上每個沒有數字的起訖格都寫「少於 10 人或不公開」；理由是分種類的標記會縮小少於 10 人那格的範圍（deferred-work 那條，已標 resolution）。上方凍結區的 I/O 表「次要隱藏」「主要隱藏」兩列照這條讀：兩種都是 `null`、不列標記、畫面寫「少於 10 人或不公開」。隱藏規則本身不變。

## Review Triage Log
