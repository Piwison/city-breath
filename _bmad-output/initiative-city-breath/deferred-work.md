- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-data-pipeline/tickets/story-untitled-11-plan.md`
  summary: `stations.json` 的 `topDestinations.avg` 與 `daily.json` 的站順序每次 build 會有 ±1 或順序差異，同一份原始檔重跑結果不完全一樣。
  evidence: 1.11 重跑 2026-09 時，約 35 筆 topDestinations avg 差 1、兩組前 5 名次序互換、daily.json `stations` 鍵順序改變；原因是 export.py 以 DuckDB 未排序的結果逐筆累加浮點數（avg 為 n/20 或 n/10，常落在 .5 邊界），以及依查詢順序建 dict。修法候選：`math.fsum` 或先排序再加總、依站索引排序鍵。1.11 未修，也未提交這兩檔的重產結果。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-commute-card/tickets/story-untitled-plan.md`
  summary: 在 iPhone Safari 實機確認「存成圖片」能叫出系統分享面板，而不是因使用者手勢在產圖後失效而改走下載。
  evidence: 未驗證（maybe-false，若成立為 medium）：render 是先 await 產圖再呼叫 navigator.share，Safari 對 transient activation 較嚴；在 iPhone 按一次即可確定，若失效可改成先產圖、第二次點擊才分享。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-city-breath-home/tickets/story-untitled-plan.md`
  summary: CLAUDE.md「已知狀況」最後兩條（骨架還用 maplibre-gl＋deck.gl、`web/src/App.tsx` 是開發骨架）在 3.5 之後已過時，要刪掉或改寫。
  evidence: 3.5 刪了 `App.tsx`、`map/CityMap.tsx` 與 maplibre-gl、deck.gl（`web/src/deps.test.ts` 擋回）；CLAUDE.md 屬 agent-context 檔，build 不改，由 Piwi 或 Sofia 更新。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-city-breath-home/tickets/story-untitled-plan.md`
  summary: A→B 與 B→A 的流向緞帶走同一條曲線、互相疊住（原型也是），可考慮分左右車道；落點漣漪也還沒做。
  evidence: 2026-09 平日 18 點前三有大安→中正與中正→大安，兩條緞帶與光點重疊；漣漪原型用 16 個獨立 mesh，3.5 為守 draw call 預算沒做，可在 3.6 或 3.7 以 InstancedMesh 補。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-city-breath-home/tickets/story-untitled-6-plan.md`
  summary: 行政區只能用指標點畫布選取，鍵盤與螢幕報讀沒有進入行政區卡的路（原型同樣）。
  evidence: 3.6 的選取在 `web/src/scene/Selection.tsx` 只聽畫布的 pointer 事件；可由 4.1 的找車站搜尋加上行政區、或 3.15 的網址直接開卡補上。
  resolution: 2026-12-02 6.5 解決：Tab 順序在首頁底座之後有一顆「選行政區」按鈕（`web/src/scene/DistrictKeys.tsx`），只在鍵盤焦點落在它身上時出現；←→ 換區、Enter 開行政區卡（同一條 `selectDistrict`），焦點進卡片，Esc 關卡回到按鈕。螢幕報讀唸得到區名與用法；冒煙測試 `web/e2e/keyboard.spec.ts` 只用鍵盤走一遍。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-city-breath-home/tickets/story-untitled-6-plan.md`
  summary: 按下行政區時的壓扁只作用在 Terrain 的 `district-<id>` group，3.13 的建築與樹只跟著抬起、不跟著壓扁。
  evidence: `DistrictLift` 改 group 的 scale.y；`Blocks` 的 shader 只讀 `lift`（`lifts.ref`），沒有按壓比例。要一起壓扁得在 Blocks 加一個 uniform。

- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-city-breath-home/tickets/story-untitled-12-plan.md`
  summary: 3.12 第二個 PR：車站卡的類型標籤與一句話（整年最常見的型，管線輸出不分月份的 station-types.json，當月不同時加一行小字），含 data-contract、pytest 與 vitest。
  evidence: 產品計畫 v2（2026-11-14，決定 13、14）在 3.12 實作途中改了票面；協調者指示第一個 PR 照原 plan 範圍完成，類型標籤由同一張票的第二個 PR 補上。

- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-source-and-launch/tickets/story-vercel-plan.md`
  summary: 預覽期 robots.txt 的 Disallow all 可能讓 LINE、Threads 的連結預覽抓不到標題與圖，6.4 用真的分享連結確認。
  evidence: 未驗證（maybe-false，若成立為 medium）；尊重 robots.txt 的預覽爬蟲不會抓頁面。在 6.4 把部署網址貼到 LINE 與 Threads 看有沒有預覽即可確認；不行就移除 robots.txt 的 Disallow、只留 X-Robots-Tag: noindex。
  resolution: 2026-11-18 Piwi 同意先移除 Disallow（robots.txt 改 `Allow: /`），只留 X-Robots-Tag: noindex；6.4 仍用真的分享連結確認預覽。

- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-commute-card/tickets/story-untitled-1-plan.md`
  summary: 找你的站的站序目前由前端用同線各站座標的最小生成樹推出（`web/src/data/stationSearch.ts` lineOrder），可改由管線輸出官方站序（例如 basemap.json 加每線的站 ID 清單）。
  evidence: 資料契約沒有站序；4.1 不改契約。推出的順序對 2026-09 的八條線都和官方一致（vitest 釘住淡水信義線、文湖線、板南線、中和新蘆線），只有中和新蘆線蘆洲支線的接點落在台北橋而不是大橋頭（清單上支線整段排在主線之後，不影響找站）；新站或路線改線時要再看一次。

- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-explore-shortcuts/tickets/story-0-plan.md`
  summary: 廣慈/奉天宮被管線判成板南線（`nearest`），basemap.json 有一段從南港展覽館拉到廣慈/奉天宮約 4 km 的 BL approx 直線，地圖上看得到；它實際是信義線東延段的站。
  evidence: 1.12 起就有（basemap.json 的 `stationLines` 與 `tracks[]` approx 段），不是 8.6 造成的。8.6 的搭乘路徑不走 approx，所以不停這站。修法是在 `pipeline/config/station_lines.csv` 加人工修正（改成 R，附理由）或補信義線東延段的軌道，要 Piwi 決定這站該畫成哪條線。
  resolution: 2026-11-21 Piwi 決定改歸信義線，開票 1.16。

- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-data-pipeline/tickets/story-untitled-16-plan.md`
  summary: 拿到水利署河川河道檔（`data/raw/basemap/RIVERPOLY.zip`）時，用 `city-breath build` 整份重建 basemap.json，驗證跟現在的合併版一致。
  evidence: 1.16 重建時水利署網址回「Request Rejected」、本機沒有那份 zip，basemap.json 改用 `design/reviews/1.16-guangci-xinyi/merge_basemap.py` 把 tracks、stationLines、basemapRevision、notes 換進已發布的檔。Piwi 2026-12-01 同意合併版先上，下次拿到河川檔時整份重建一次，比對結果應與合併版逐位元組相同（不同就查原因）。
  resolution: 2026-12-03（1.17）用 Piwi 附的河川檔（sha256 ce5edd43…2aa2，與 basemap_sources.csv 相同；水利署網址仍回「Request Rejected」）整份重建：和合併版（main 的 basemap.json）逐值比對，只差契約版本 `v`（4 → 5）與 `sources` 裡「臺北捷運車站出入口座標」的取得日期（重新下載，sha256 相同）；河川、軌道、區界、地標等其餘內容完全相同，`basemapRevision` 仍是 3。`test_basemap.py` 的 revision 2 比對改成不計 `v` 與取得日期（`fixtures/basemap_r2_digest.json` 加 `sourcesWithoutRetrieved`）。

- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-source-and-launch/tickets/story-launch-quality-plan.md`
  summary: 站的點選沒有遮擋判斷：被抬起的區或山擋住的站珠，投影點在 22px 內一樣點得到（6.5 審查「場景點選」L3）。
  evidence: `web/src/scene/Stations.tsx` 算 spots 只看投影 `P.z <= 1`；審查沒有在瀏覽器找到實際被 3D 遮住的例子。修法候選：算 spots 時對 21 區地塊做一次 raycast 比深度（只在 spots 重算時做，不是每格）。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-source-and-launch/tickets/story-launch-quality-plan.md`
  summary: 站名牌只有中心 22px 點得到，名牌兩端點下去會落到後面的區或別的站（6.5 審查「場景點選」L4）。
  evidence: `Stations.tsx` 名牌只登記中心一點；名牌寬約「字數 × 11 + 20」px。修法候選：點擊時先查 `board.stationRects`（外擴到至少 44px 高）再找最近的站珠；要和 H1 的流向標籤判斷一起排優先序。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-source-and-launch/tickets/story-launch-quality-plan.md`
  summary: 長按（按著不動一陣子再放開）也算點，會選區、鏡頭飛走（6.5 審查「場景點選」L2）。
  evidence: `web/src/scene/tap.ts` 沒有時間上限；DESIGN.md 沒寫長按要怎樣。要不要加約 500ms 的上限由 Piwi 看 6.6 真人測試時有沒有人因此誤選再決定。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-data-pipeline/tickets/story-untitled-17-plan.md`
  summary: `withheld` 標出哪格是「不公開」（≥ 10）、哪格是「少於 10 人」，同一組只有一格少於 10 人、其餘 null 都是不公開的格時，少於 10 人那格的上限會縮小（總量 − 公開格 − 10 × 不公開格數），上限是 0 時兩格都被精確算出。
  evidence: 1.17 重建後只讀公開 JSON 算逐日場館的組（整數、沒有進位誤差）：12 個月 3,892 組上限低於 9、1,109 組上限 ≤ 4、24 組上限是 0（例：2026-09-16 台北小巨蛋 16 點，出站 1,006、公開格合計 996，兩格 null 一格不公開、一格少於 10 人 ⇒ 不公開那格是 10、少於 10 人那格是 0）。月檔的組也會縮小，但有進位誤差、沒逐組算。標記是票面 M1 的要求，沒有改。修法候選（要 Piwi 決定）：`suppress.py` 對「只有一格主要隱藏、其餘是次要隱藏」的組，要求剩下的差額夠大（例如 ≥ 10 × 不公開格數 + 9），不夠就再多藏一格；或不公開的格不標、統一寫「少於 10 人或不公開」。
  resolution: 2026-12-05 Piwi 決定第二案：不標記，畫面一律寫「少於 10 人或不公開」（PR #67 追加）。od 分片、district-flows、inbound 分片、逐日 `venues[]` 都不輸出 `withheld`，逐日 `origins` 只列有公開數字的區（原本只剩次要隱藏格的區也會列出，等於另一種標記），meta.json 說明改寫；隱藏規則與每一格的值不變（2026-09 完整重建與「現有輸出拿掉標記」逐位元組相同）。同一算法在 12 個月重跑：有標記時（加上跨組推算）3,940 組上限低於 9、1,114 組 ≤ 4、24 組是 0，另有 305 個少於 10 人的逐日格被算出確切的 1–9；拿掉標記後，只用公開格去認出 ≥ 10 的格再套同一算法，剩 12 組上限低於 9（3–8，沒有 0、沒有確切的 1–9），原因是組的差額本身，見下一條。
- source_plan: `_bmad-output/initiative-city-breath/tickets/epic-data-pipeline/tickets/story-untitled-17-plan.md`
  summary: 不靠任何標記，組的差額本身就會限制被藏格的範圍：公開的總量減掉公開格的差額很小時，組內每個 `null` 都不超過這個差額（差額是 0 就全是 0 人）；少數組還能用別組的公開格證明某個 `null` ≥ 10，剩下那格的上限跟著縮小。AD-3 只要求每組零格或至少兩格 `null`，沒有要求差額夠大（保護區間）。
  evidence: 2026-12-05 只讀公開 JSON，把所有組（含 1.17 的逐日↔月平均組）當等式做區間推算：逐日場館格 12 個月 329,724 個 `null`，只看單一組就有 102,405 個上限 ≤ 8，其中 75,405 個確定是 0 人；跨組推算再多 157 個，認出 ≥ 10 再縮小的組 12 個（2025-11 6、2026-03 1、2026-07 5，上限 3–8）。月檔的格也有，但要扣進位誤差。單一組的差額在 v4 以前就有，不是標記造成的；跨組的那 12 組在 v4（main）用同一支推算更多（2025-11 19 組、2026-07 10 組；2026-12-16 重跑）；1.17 追加沒有改隱藏規則。修法候選（要 Piwi 決定）：`suppress.py` 要求每組被藏的合計至少某個量（或跑區間推算檢查），不夠就再多藏，代價是多藏很多格；0 人的格要不要保護也要一起決定（契約寫「原本無人搭的格與少於 10 人無法區分」）。
