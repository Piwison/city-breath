---
title: '廣慈/奉天宮改歸信義線'
type: 'bugfix'
ticket: '16'
created: '2026-12-01'
status: done
baseline_revision: '563b1b232842c8159749ba6cecdd5535ca663e3f'
route: 'oneshot'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 廣慈/奉天宮（2026-08-30 通車，淡水信義線東延段）在管線裡沒有信義線軌道，被 `nearest` 判成板南線（BL），basemap.json 因此有一段從南港展覽館拉到這站約 4 km 的 BL approx 直線，地圖上看得到，找你的站也把它列在板南線。

**Approach:** 依官方來源（臺北市政府捷運工程局路線說明、臺北市政府通車新聞稿）在 `pipeline/config/station_lines.csv` 加人工修正列（R，附理由與來源網址）；軌道照 AD-21 用真實線形接到象山，南港展覽館那段 BL approx 自然消失；`BASEMAP_REVISION` 加一並重建 basemap.json，各月份資料夾逐格不變。

</frozen-after-approval>

## Implementation Notes

oneshot：改動集中在兩個設定檔、`basemap.py` 的版本號與說明文字、測試，加上重建的 basemap.json，估計 100 行以內。

**官方來源查證（2026-12-01）**，與票面前提一致：
- 捷運工程局〈淡水信義線-信義線東延段(廣慈/奉天宮站)路線說明〉https://www.dorts.gov.taipei/cp.aspx?n=0ac527d5fc9e596a&s=FF0FF59E0012F61C ：路線編號「R 淡水信義線」、車站 R01 廣慈/奉天宮站；從象山站尾軌東端沿信義路六段往東約 1.4 公里；115-08-30 通車，與淡水信義線銜接營運。
- 臺北市政府新聞稿〈廣慈/奉天宮站正式通車！〉https://www.gov.taipei/News_Content.aspx?n=F0DDAF49B89E9413&sms=72544237BBE4C5F6&s=A97320E75E09D797 ：8 月 30 日 14 時首班車；淡水信義線全程車為淡水—廣慈/奉天宮。
- 原始資料：2025-10～2026-07 沒有這站（119 站）；2026-08 起有，逐日檔 08-01～08-29 全 0、08-30 起才有人次（14 點起上千），09 月平日全日進站約 8,600；出口座標在出入口檔（2 個出口）。和通車日吻合，沒有異常。08-30 開通前有零星個位數到十幾人（13 點進 13、出 15，0 點進 33／出 56），像是典禮與試乘，不影響這張票。

**軌道**：用的是已登記的臺北市捷運局路網圖（`mrt_network`，sha256 沒變）裡本來就有的 `信義線東延段` 線段（約 2.06 km：從信義線象山端 0.6 m 處接出、經過廣慈/奉天宮 17 m 內，再往北約 700 m 是站後尾軌），只把 `mrt_routes.csv` 這列從「不畫」改成 `R`。是官方的真實線形，不是 approx；不需要新增 OpenStreetMap 來源（OSM 的東延段是兩條單向軌道分成 3 段 way，要接也行，但官方圖已有）。站後尾軌照畫：其他端點站（蘆洲、復興崗、動物園等）的路網圖也都帶尾軌或出入廠線。廣慈/奉天宮仍在 `station_lines.csv` 加人工修正列（R，`source_url` 欄附捷運局網址；新欄，舊兩列留空），判定方式因此是 `override`。

**重建**：`fetch-basemap` 時水利署河川河道（`gic.wra.gov.tw`）回 246 bytes 的「Request Rejected」頁（CLAUDE.md 已知狀況），本機沒有那份 zip，缺它的 build 會少掉新北河川。沒有換 mirror。軌道與每站路線跟河川無關，所以改前、改後的程式在同一份（缺河道的）原始檔各 build 一次到暫存資料夾：改前那次的 tracks、stationLines、basemapRevision 與已發布的逐字相同；改前→改後只差 tracks（少 1 段 BL approx：南港展覽館端 121.61805,25.05491 → 這站；多 1 段 R：121.57067,25.0328 → 121.58588,25.04298，14 點）、stationLines（`sdf1f96a3` BL→R）、basemapRevision、notes 的東延段那句。`design/reviews/1.16-guangci-xinyi/merge_basemap.py` 把這四樣換進已發布的 basemap.json（先驗證上述條件，序列化同 `export._write`），等於有河道時 build 出的檔。2026-09 月份資料夾除了 meta.json 的 generatedAt／取得日期（中山堂快照 sha 也換了）以外逐位元組相同，所以月份資料夾不重寫、不提交。

**測試**：`test_basemap.py` 加 4 個：設定檔（東延段→R、修正列附 `https://www.dorts.gov.taipei/` 來源）、合成資料重現改前（nearest→BL＋缺段）與改後（geometry→R、無缺段）、已發布檔（這站 R、BL 軌道離這站 150 m 外、沒有接南港展覽館的 BL approx、R 真實軌道經過這站且一端在象山 150 m 內接在信義線端點上）、與 revision 2 摘要（`tests/fixtures/basemap_r2_digest.json`）比只差這站的線別與那兩段軌道（revision 不是 3 時 skip）。把 revision 2 的檔放回去跑，已發布檔那個測試會失敗。web：`stationSearch.test.ts` 淡水信義線站序前三站改成「廣慈/奉天宮、象山、台北101/世貿」，板南線不含這站；`ridePath.test.ts` 那段註解改寫並確認這站不在板南線。

**沒問就決定的事**：(1) 用路網圖的東延段線形而非 OSM（同為真實軌跡、官方、已登記，不加新來源）；(2) 尾軌照畫；(3) 找你的站裡這站排在象山的外側、清單第一個（`lineOrder` 從南端開始，原本第一站是象山；R01 廣慈、R02 象山的官方站號也是這個順序），沒有改排序邏輯；(4) basemap.json 以合併方式重建（理由見上）。

**Piwi 2026-12-01 確認**（PR #63 合併後）：
- 找你的站裡淡水信義線站序照官方站號：廣慈/奉天宮排第一（R01）、象山第二（R02）。票面「排在象山之後」以此為準。
- basemap.json 用合併方式重建可以接受；下次拿到水利署河川檔（RIVERPOLY.zip）時整份重建一次（記在 `deferred-work.md`）。

**審查**：這個工作階段開不了子代理，quick 審查改由自己對照 diff 檢查（AD-2 線別只在管線、AD-21 來源與 revision、AD-12 前端沒有新經緯度換算、沒有色碼）；建議 PR 上再跑一次 `bmad-code-review`。

## Verification

**Commands:**
- `cd pipeline && uv run --group dev pytest` -- expected: 全過
- `cd web && npm test && npm run build` -- expected: 全過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只剩已知的 order_conflict

**Manual checks (if no CLI):**
- 全景地圖：南港展覽館往廣慈/奉天宮的板南線直線不見，信義線從象山接到廣慈/奉天宮（`design/reviews/1.16-guangci-xinyi/`）
