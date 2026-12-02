---
title: '上線品質'
type: 'feature'
ticket: '5'
created: '2026-12-02'
status: built
baseline_revision: 'f492c16c5192ecad8f6f947e2cb18a61e7239b60'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'independent'
review_source: 'pinned'
lenses_ran: ['independent-suppression', 'independent-picking', 'independent-share']
review_loop_iteration: 1
context: ['{project-root}/DESIGN.md', '{project-root}/docs/data-contract.md', '{project-root}/docs/sources.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 公開上線前（產品計畫 v2，關卡 2 的一半）沒有任何瀏覽器層級的檢查、載入失敗時只有一行字或空白、行政區只能用指標選、repo 沒有授權檔與來源清單。

**Approach:** 照票面五塊：(1) `web/e2e/` 的 Playwright 冒煙測試進 CI（新必過檢查「瀏覽器冒煙測試」，截圖存成產物）；(2) 整頁錯誤畫面＋「再試一次」；(3) 鍵盤只用 Tab、Enter、方向鍵、Esc 走得完；(4) 三份獨立審查（由主 session 另派審查者，這張只寫處理結果並修 high／medium）；(5) LICENSE 與來源清單。

**Decisions（主 session 2026-12-02 交辦）：** 程式碼授權 Apache-2.0（Piwi 2026-12-02）。審查處理：場景點選 H1、M1–M4 與分享卡 M1–M3、L1、L2 在這張修；M4 照 Piwi 決定（行政區跟著換成那站的區）；少於 10 人的 C1、M1、M2、L1、L2 開 1.17；通勤卡疊在車站卡上開 3.25；6.3 等 1.17、6.6 等 3.25。CLAUDE.md 的截圖規則由主 session 改，這張不動。

## Boundaries & Constraints

**Always:** 顏色字型只走 `:root` token；每個動畫有 reduced-motion 版本；不編造數字；少於 10 人寫「少於 10 人」；畫面狀態只在 `web/src/state/`、網址只由 `state/url.ts` 讀寫；點擊目標至少 `--tap`；錯誤文字白話、說怎麼辦。

**Never:** 不改管線與資料（1.17）；不改 CLAUDE.md；不合併 PR；不 force-push。

</frozen-after-approval>

## Code Map

- `web/e2e/`（新）-- `helpers.ts`（開首頁、統一截圖、只按 Tab 找按鈕、焦點看得見）、`home.spec.ts`、`error.spec.ts`、`keyboard.spec.ts`
- `web/playwright.config.ts`（新）-- vite preview＋headless Chromium，390×844、DPR 2，SwiftShader；`E2E_PORT`、`E2E_DPR` 可覆寫
- `.github/workflows/ci.yml` -- 新 job「瀏覽器冒煙測試」，產物 `e2e-screenshots`（失敗時另有 `e2e-report`）
- `web/src/error/ErrorScreen.tsx`（新）、`main.tsx`（AppBoundary）、`scene/ScenePage.tsx`、`find/FindStation.tsx` -- 錯誤畫面
- `web/src/state/focus.ts`（新）、`scene/DistrictKeys.tsx`（新）、`card/CardFrame.tsx`、`find/Sheet.tsx`、`find/StationSearch.tsx`、`scene/HomeDeck.tsx`、`scene/scene.css` -- 鍵盤
- `web/src/scene/tap.ts`（新）、`scene/Selection.tsx`、`state/view.ts` -- 審查「場景點選」
- `web/src/share/render.ts`、`share.css`、`share/LinkNotice.tsx`（新）、`state/url.ts` -- 審查「分享卡」
- `LICENSE`、`SOURCES.md`（新，產生的）、`web/src/sources/sourcesDoc.ts`（新）、`README.md`、`docs/sources.md` -- 授權與來源清單
- `design/reviews/6.5-review-*.md` -- 三份審查紀錄與處理結果

## Tasks & Acceptance

**Execution:**
- [x] 3.17 標 done（第一個 commit）
- [x] (1) 冒煙測試：首頁三條路；搭板南線一趟（停靠開卡、暫停、下車）；找你的站 → 車站卡 → 通勤卡 → 複製連結 → 用連結重開回到同一張卡；更多 → 關於；點地圖開行政區卡；CI 必過檢查與截圖產物
- [x] (2) 整頁錯誤畫面：資料 404、斷線；不支援 3D 的替代頁維持靜態頁與找站入口
- [x] (3) 鍵盤：三種卡開得到、Esc 關得掉；三條路與搭乘三顆控制按得到；焦點看得見；deferred-work 那條標 resolution
- [x] (4) 審查紀錄放進 design/reviews/，處理結果逐條寫；high／medium 在這張修或開票
- [x] (5) LICENSE（Apache-2.0）、SOURCES.md（與關於頁同一份 sources，測試比對）、README 一句、epic Notes 的 Open question 標成已決定

**Acceptance Criteria:**
- Given CI，when PR 推上去，then 多一項「瀏覽器冒煙測試」且通過，截圖在產物 `e2e-screenshots`。
- Given 一個首頁資料檔 404，when 打開首頁，then 看到錯誤畫面與「再試一次」，不是空白。
- Given 只用 Tab、Enter、方向鍵、Esc，when 走首頁，then 開得到並關得掉行政區卡、車站卡、通勤卡，按得到三條路與搭乘三顆控制，焦點都看得見。
- Given `npm test`，when 跑 sourcesDoc.test，then SOURCES.md 與各月份關於頁的來源一致、套件都有授權、LICENSE 是 Apache 2.0 全文。

## Implementation Notes

- **冒煙測試**：測的是建置產物（`vite preview`），不重用已經在跑的伺服器（本機預設 port 4391，`E2E_PORT` 可改，避免測到別的 worktree 的預覽）。`@playwright/test` 固定 1.63.0（和本機預裝的瀏覽器同一版，本機不用另外 install；CI 用 `npx playwright install --with-deps chromium`）。沒有 GPU：`--use-angle=swiftshader --enable-unsafe-swiftshader`；本機與 CI 都約每秒 3 格，所以每張測試給 5 分鐘、`expect` 30 秒，等待一律看畫面狀態（`#boot` 消失、按鈕可按、卡片出現、`expect.poll` 等焦點），沒有固定 sleep。截圖統一在 `web/e2e/screenshots/`（gitignore），檔名「流程-序號-畫面」。vitest 只跑 `src/**/*.test.*`（不撿 `e2e/*.spec.ts`），tsconfig 把 e2e 一起型別檢查。
- **搭乘一趟**：首頁上車後按「下一站」直接到站停靠（不等軟體渲染下慢慢開過去），斷言車站卡開著、再暫停／繼續、下車看到「在 X 下車」小卡、回到首頁。
- **錯誤畫面**：`ErrorScreen` 有兩種字（`navigator.onLine === false` 時「沒有連上網路」，其他「資料沒有載入成功」），「再試一次」＝重新載入這一頁（網址不變；場景分包、資料都重抓，最不會卡在半套狀態），技術細節放小字；整頁時收起品牌載入畫面、焦點放在「再試一次」。三個入口：ScenePage 的資料錯誤、main.tsx 的 `AppBoundary`（場景分包載不到）、替代頁的資料錯誤（inline）。
- **鍵盤**：`state/focus.ts` 記上一次是鍵盤還是指標，並在下一格處理「焦點掉了交給誰」（卡片／搭乘控制／面板 > 打開卡片的元素 > 底座上一次按的那條路）；只在用鍵盤時接，點按的人焦點不跳。行政區：`DistrictKeys` 是 Tab 順序在底座之後、只在焦點落在它身上時出現的一顆按鈕（←→／↑↓ 換區、Home／End、Enter 開卡，`data-hands-focus` 讓卡片直接接走焦點，Esc 關卡回到它）。`Sheet` 改在 layout effect 記「打開它的按鈕」（原本會記到裡面自動聚焦的輸入框，關掉時焦點回不去）。找你的站清單、更多清單支援 ↑↓；鍵盤翻開更多清單時焦點進第一項。填滿主色的按鈕焦點框用 `--hud-ink`。
- **來源清單**：`SOURCES.md` 由 `web/src/sources/sourcesDoc.ts` 產生：資料與底圖兩節對每個月份呼叫關於頁同一個 `aboutSources()`，依「名稱＋網址」合併並標用到的月份；字型一節的授權和 docs/sources.md 比對；套件一節讀 `web/package-lock.json` 的非開發套件（68 個，`webgl-constants` 的 package.json 沒寫授權，照它的 LICENSE 檔補 MIT）。`sourcesDoc.test.ts` 用 `toMatchFileSnapshot` 逐字比對，CI 上不寫檔、不同就失敗；`npm run sources` 重新產生。docs/sources.md 拿掉手抄的資料表、改指向 SOURCES.md。
- **審查修正**：見 design/reviews/6.5-review-*.md 的「處理結果」。分享卡網站名移進 IG 安全區後內容區少約 160px；起訖站名都很長時先收緊「出發」那一行的間距，再不行各縮成一行加「…」（真實站名最長 8 字，不會走到）。

**沒問就決定的事（文件沒寫到、選最保守的做法）：**
1. 鍵盤選行政區用「Tab 到才出現」的一顆按鈕，不在首頁加看得到的新元素（體驗原則 10）；區的順序照 basemap.json（臺北市、新北市各依代碼）。
2. 錯誤畫面的「再試一次」是重新載入整頁，不是只重抓資料。
3. 錯誤畫面另外放一行「技術細節」小字（哪個檔、狀態碼），給回報問題的人用。
4. 用鍵盤打開的卡片，焦點移到卡片本身（整張卡有焦點框）；搭乘停靠自動開的卡不搶焦點。
5. 替代頁收到行政區卡、車站卡、搭乘的連結時的說明文案「這個連結的畫面要用 3D 模型才看得到，這個瀏覽器沒辦法顯示，先帶你查通勤。」，並清掉網址。
6. 面板開著時點場景只收面板：除了審查點名的「找你的站」「關於」，通勤面板（還在選起訖）也算。
7. 冒煙測試截圖用 DPR 2（和以往 design/reviews 的截圖一致），代價是 CI 約 9 分鐘；要更快可設 `E2E_DPR=1`。
8. SOURCES.md 只列網站用到的 npm 套件；彙總管線的 Python 套件不隨網站發布，不列（清單裡有一句說明）。
9. 1.17 的 covers 用 epic-data-pipeline 自己的需求編號 R3、R4、R6（對應 initiative 的 R13、R5 與少於 10 人）；3.25 用 epic-city-breath-home 的 R13（卡片）。主 session 指示寫的 R5／R13、R1／R2 是 initiative 層的編號，在 epic 裡對到的是別的需求。3.25 的 after 不寫 "4.2"（已完成，寫了會多一個 order_conflict）。

## Plan Change Log

- 2026-12-02（主 session 轉達 Piwi 決定）：三份審查完成後追加：審查紀錄放進 repo 並寫處理結果；場景點選 H1、M1–M4、L6 與分享卡 M1–M3、L1、L2 在這張修；開 1.17、3.25 並排序；plan 改標 built、PR 改成 ready。

## Review Triage Log

三份獨立審查（各由沒寫過那段程式的審查者做，紀錄在 design/reviews/）：
- 少於 10 人的隱藏規則：critical 1、medium 2、low 2 → 全部開票 1.17。
- 場景點選：high 1、medium 4、low 7 → H1、M1–M4、L1、L6、L7 已修；L2–L4 記 deferred-work；L5 不修（量測可接受）。
- 分享卡：medium 3、low 4 → 全部已修（M1 是保守做法，等 Piwi 用 IG 確認）。

## Verification

**Commands:**
- `cd web && npm test` -- 52 檔、591 個測試通過
- `cd web && npm run build` -- 成功、check-build 通過
- `cd web && E2E_PORT=47613 npm run e2e` -- 本機全部通過（見 PR）
- `cd pipeline && uv run --group dev pytest` -- 通過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- 通過（只有已知的 order_conflict：epic-city-breath-home 等 epic-explore-shortcuts）

**Manual checks:**
- GitHub 的 main 分支保護要把「瀏覽器冒煙測試」加進必過檢查（Piwi）。
- 分享卡網站名的位置：Piwi 用真的 IG 限動看一次。
