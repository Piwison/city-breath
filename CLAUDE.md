# 城市呼吸｜北捷人流脈搏

用北捷每月公開的「每日分時各站起訖人次」，做一個手機優先、可分享的城市作息網站。非商業 side project。

## 文件在哪

BMAD v7 的 initiative 是 `_bmad-output/initiative-city-breath/`（已設為 active initiative）：

- Initiative（需求 R1–R31、限制、完成條件＝產品計畫 v2 的階段與關卡）：`_bmad-output/initiative-city-breath/initiative-city-breath.md`
- 產品計畫 v2（2026-11-14 Piwi 核准；目標、體驗原則、核心旅程、30 個設計決定、上線階段與關卡、票的調整）：`_bmad-output/initiative-city-breath/product-plan-v2-2026-11-14.md`（原文與路線圖在 Claude Docs：https://claude.ai/artifact/MjairabeFqJniMiJuAqMDE ）
- PRD：`_bmad-output/initiative-city-breath/prd-city-breath-2026-10-26/`（原文在 Claude Docs：https://claude.ai/artifact/S46QYMugL6cKGNZK9ePN7r）
- 架構：`_bmad-output/initiative-city-breath/architecture-city-breath-2026-10-26/`
- Epics 與 stories：`_bmad-output/initiative-city-breath/tickets/`（`tickets.toml` 是建置順序；狀態寫在各 story 的 `*-plan.md`）
- 資料契約：`docs/data-contract.md`
- 畫面的現行規則：`DESIGN.md`（只寫正在生效的）；為什麼這樣定、改過幾次、哪些是沒問就先定的：`design/decisions.md`
- 首頁場景的檔案分工：`web/src/scene/ScenePage.tsx` 開頭；CSS 一個元件一個檔在 `web/src/scene/css/`，順序由 `scene.css` 決定

## 工作方式

- 開發流程用 BMAD v7 預覽版（`.claude/skills/bmad*`，6.13.0-next）。不確定下一步就問 `bmad`。
- 需求、切票、看板、中途改需求都找 Sofia（`bmad-agent-po`）。看進度：`uv run _bmad/method/scripts/tickets.py status`；下一張可做的：`tickets.py next`。
- 實作一張 story 用 `bmad-build`（直接給 ref，例如「build 3.1」，不需要先寫 story 檔）；審查用 `bmad-code-review`；epic 結束跑 `bmad-retrospective`。
- 視覺設計的分工見下一節。不論用哪個 skill，這幾條不可違反：顏色與字型只能用 `:root` token、每個動畫要有 reduced-motion 版本、不編造任何數字、少於 10 人不顯示數字。
- 一次以一張票為主，票切小，減少額度中斷與衝突。
- 使用者看得到的取捨以 `DESIGN.md`（與產品計畫 v2）為準；做的時候遇到文件沒寫到的，先問 Piwi 再做，一次問完。改了規則：`DESIGN.md` 直接改成新的寫法，理由與日期記進 `design/decisions.md`。
- 票依階段做：階段 0 收尾 → 階段 1 預覽版（關卡 1：6.4 真機 30 fps 與分享連結）→ 階段 2 公開上線（關卡 2：6.5 獨立審查、6.6 五位真人測試）→ 階段 3 第一次月更 → 階段 4 樂趣與深度。關卡沒過不進下一階段，開票修到過；關卡寫在各階段第一批票的 `unknown`，過了由 Sofia 移除。
- 跟 Piwi 溝通用繁體中文。

## 設計與技術 skill 的分工

都放在 `.claude/skills/`，每個資料夾的 `SOURCE.txt` 記著來源與版本（已審過內容；只有 impeccable 帶執行腳本，見其 SOURCE.txt）。

- **視覺方向與新畫面**：先用 `prototype` 做多個可切換的版本給 Piwi 選；微縮城市方向已於 2026-11-10 定案為「天光」，照 `DESIGN.md` 實作。
- **打磨、稽核、評論**：`impeccable`（audit、polish、critique、animate 等指令）。
- **`hallmark` 已移除**（2026-11-03 Piwi 決定）：它的規則以一般網頁為前提，跟滿版地圖與 3D 場景衝突。保留的底線規則已寫在上方「工作方式」。
- `prototype` 與 `review-animations` 只在明確呼叫時執行（例如 `/prototype`），不會自動觸發。
- **動畫與手感**（Emil Kowalski）：`animate` 做新動畫、`review-animations` 審查、`animation-performance` 守 60fps、`emil-design-eng` 細節打磨、`apple-design` 彈簧與手勢、`mobile-native` 讓網頁在手機上像 app、`prototype` 同一元件做多版切換比較、`animation-vocabulary` 把模糊描述翻成正確術語。
- **遊戲感**：`game-feel`（回饋、緩動、juice）、`game-ui-ux`（HUD、控制列、狀態流程）。
- **地圖**（MapLibre 官方；渲染已改 Three.js，只在移除骨架或日後需要真地圖時參考）：`maplibre-v6-migration`（含打包後 worker 問題）、`maplibre-cartography`、`maplibre-terrain-rendering`、`maplibre-pmtiles-patterns`（靜態網站自帶底圖）、`maplibre-source-wiring`、`maplibre-tile-sources`、`maplibre-sprites-icons`、`maplibre-fonts-glyphs`。
- **微縮城市與遊戲手感**：`diorama-game-juice`（專案自有）。做或改場景、原型、弧線、粒子、鏡頭、點選回饋都先讀它；它把沙盤、呼吸、脈衝流向、落點漣漪、點選聚焦寫成規則，並對齊架構 AD。
- **3D**（2026-11-03 定案走 Three.js＋React Three Fiber，AD-11）：CloudAI-X 的 `threejs-*` 十一個為主（含 `threejs-textures`）；另從 Impertio 挑了 `threejs-core-raycaster`（點選大量地塊）、`threejs-impl-shadows`（陰影）、`threejs-impl-drei`（drei 元件）三個，它們以 r160 為準，版本衝突時以本專案為準。

## GitHub 流程

- `main` 是可部署的狀態，不直接 commit 到 `main`。
- 一張 story 一個分支，命名 `story/<ref>-<slug>`（例如 `story/3.3-share-card`），做完開 PR，標題帶票號（例如 `3.3 直式分享卡輸出`）。
- PR 要所有檢查跑完且通過才合併（`.github/workflows/ci.yml`：Ticket tree 檢查、彙總管線測試、網站測試與建置、瀏覽器冒煙測試；只改文件時不跑冒煙測試），由 GitHub 的 `main` 分支保護把關。
- 畫面對照由冒煙測試（`web/e2e/`）統一截圖、存成 CI 產物「e2e-screenshots」，不把截圖 commit 進 `design/reviews/`。
- 合併後把票標成 done：`uv run .claude/skills/bmad-agent-po/scripts/tickets.py --project-root . mark <ref> done`，跟著下一個 PR 一起 commit。Piwi 已授權（2026-11-11）：CI 通過的 PR 可直接合併，合併後由 Claude 代標 done。
- 新 clone 下來要先設定 active initiative（個人設定，不進版控）：在 `_bmad/custom/config.user.toml` 加上
  `[core]` 與 `active_initiative = "initiative-city-breath"`。
- 原始 OD 月檔（`data/raw/`）不進版控，需要時跑 `uv run city-breath fetch`。

## 不可違反的規則（摘自架構 AD）

1. 網站只讀 `web/public/data/` 的 JSON，不讀原始 CSV（AD-1）。改欄位要同時改 `export.py`、`types.ts`、`docs/data-contract.md`。
2. 站名正規化只在 `pipeline/stations.py` 與 `pipeline/config/`（AD-2）。
3. 起訖人次 < 10 在管線端輸出 `null`，能用總量減出來的格子也一起隱藏，只在 `pipeline/suppress.py` 做；畫面一律顯示「少於 10 人或不公開」，前端不得反推（AD-3）。
4. 停止營運時段是 `null` 不是 0（AD-5）。
5. 顏色只走 `:root` token；Three.js 材質用 `useTokenColor('--token')` 從 CSS 讀、跟著日夜相位更新，不寫死（AD-8）。
6. 站屬於哪個行政區只在管線判定（`pipeline/config/station_districts.csv`），前端不得自己推算（AD-9）。
7. 場景用 Three.js＋React Three Fiber，經緯度一律經 `web/src/scene/projection.ts` 的 `project()` 轉換（AD-11、AD-12）。
8. 異常日與活動原因只來自管線輸出的 `events.json`，前端只查表（AD-13、AD-14）。
9. 畫面狀態只在 `web/src/state/`，網址只由 `state/url.ts` 讀寫（AD-16）；畫面上只有一張卡，開卡關卡都走 `state/view.ts` 的 `showCard`；分享圖用資料重畫，不截場景（AD-17）。

## 常用指令

```bash
# 管線（Python 3.12+、uv）
cd pipeline
uv run city-breath fetch --month 2026-09    # 下載約 300 MB 月檔到 data/raw/
uv run city-breath fetch-events --month 2026-09  # 小巨蛋、花博、中山堂檔期快照到 data/raw/events/（build 需要）
uv run city-breath fetch-basemap                 # 底圖原始檔到 data/raw/basemap/（建最新月份時 build 會重寫 basemap.json，需要它）
uv run city-breath build --month 2026-09    # 彙總到 web/public/data/（約 8 秒）
uv run city-breath fit-types --months 2025-10..2026-09  # 重新擬合四型車站中心（平常不用跑；跑完要 Piwi 對照名稱，AD-27）
uv run city-breath station-types                        # 擬合或重建各月之後跑：每站整年最常見的型 → web/public/data/station-types.json（AD-27）
uv run --group dev pytest

# 網站
cd web
npm install
npm run dev
npm test
npm run build            # 含建置檢查（分包、首頁資料與第一次打開的大小）
npx playwright test      # 瀏覽器冒煙測試，要先 build；沒有 GPU 的機器約 12 分鐘，E2E_DPR=1 比較快
```

每月更新（architecture Consistency Conventions；1.15 之後改成 `city-breath monthly` 一個指令）：`fetch` → 補 `pipeline/config/holidays.csv` 與停班停課日（1.14 之後）→ `fetch-events` → `build` → 看印出的「原因未查證的站級異常」，查到來源的補進 `pipeline/config/events.csv`（每列必附網址，`verified` 填 `true`；查不到就不補，維持「原因未查證」）→ 再 `build` → 開 PR。

## 已知狀況

- 環狀線 11 站只有進站紀錄（出站由新北捷運營運、未入檔）；這些站不分群、不能當迄站。
- 原始資料迄站欄位有路線前綴（O景安、G大坪林、O頭前庄），已在別名表處理；新月份若出現新前綴，`build` 會報錯提醒。
- 假日表 `pipeline/config/holidays.csv` 要每月補；`events.json` 的全市級異常日（`anomalies[]` 中 `station` 為 `null` 者）可幫忙找漏列的假日，`build` 也會對「平日卻少 15% 以上」的日子印出提示。
- 場館檔期：花博公園的年度檔常晚發布（2026-11 時最新仍是 114 年度），`fetch-events` 記為 missing、`build` 會提醒；那幾個月花博站（圓山）的異常只能靠人工活動表。
- 底圖：水利署河川河道的 SHP（gic.wra.gov.tw）在部分網路連不到，`fetch-basemap` 會印手動下載說明；手動檔放 `data/raw/basemap/RIVERPOLY.zip`，再跑一次 `fetch-basemap` 登記 sha256。底圖來源換版後把 `basemap.py` 的 `BASEMAP_REVISION` 加一。
- 首頁已是 Three.js 場景（3.5，2026-11-11）：maplibre-gl、deck.gl 與舊骨架 `App.tsx` 已移除；網址 `?hour=&day=` 可停在某一刻。原型 `design/prototypes/2.1-diorama/` 留到 8.5（探索捷徑的 Refactor sweep）才刪，地標還要照它移植。
