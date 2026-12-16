---
title: '卡片不重疊：拉一條通勤線（原型 C）'
type: 'feature'
ticket: '25'
created: '2026-12-05'
status: built
baseline_revision: 'd70be74a403f3e8530b4a3486fd6d9fe75feb66c'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/DESIGN.md', '{project-root}/design/prototypes/3.25-no-stacked-cards/README.md', '{project-root}/.claude/skills/diorama-game-juice/SKILL.md', '{project-root}/design/reviews/6.5-review-picking.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 從車站卡找通勤時，通勤面板與通勤卡蓋在車站卡上（兩張疊在一起；分享面板也蓋在卡上），Piwi 2026-12-02 要求任何時刻只有一張卡；2026-12-03 另要「從一站到通勤答案」這段更好玩。

**Approach:** 照 Piwi 2026-12-05 選的原型 C「拉一條線」（`design/prototypes/3.25-no-stacked-cards/`，README 的建議順序）：第一段先做卡片關係——車站卡 ⇄ 通勤卡同一個位置換面、通勤卡「‹ 起站」返回、分享翻成同一張卡的分享面、Esc 一層一層退；第二段做瞄準與發射——車站卡「拉一條通勤線 ›」縮成底部瞄準列（這一小時最常去五站＋其他站搜尋），場景裡呼吸的目標環（寫名次、相鄰的挪開拉細線）與起站發射台；點場景任一站或列上的站就發射：鏡頭帶到起訖中間、弧線帶彗星頭畫到迄站、落點漣漪、迄站彈一下、光點（一顆＝50 人，同圖例公式）、弧頂標籤數字一位一位跳。

## Decisions（主 session 2026-12-05 交辦，Piwi 選 C）

- 原型 README「自己決定的」1–11 Piwi 沒推翻，照做；分享只在卡框裡的卡（行政區、車站、通勤）翻面，「分享這一刻」與搭乘結束照舊用 3.15 的面板（它們不是卡）。
- 網址照舊（`from`/`to`/`at`，只由 `state/url.ts` 讀寫）；1.17（PR #67）合併前不動 `format.ts` 那幾句文字的邏輯。
- 搭乘中只有清單、沒有弧線；環狀線站不能當迄站（瞄準列抖一下＋說明）；少於 10 人細虛線、沒有光點、不排名。

## Boundaries & Constraints

**Always:** 顏色只走 `:root` token，Three.js 材質用 `useTokenColor`；每個動畫有 reduced-motion（與靜態模式）版本：直接畫好、沒有光點、弧線粗細照樣表示人數、數字直接換；新的動態時長進 `tokens.css`（reduced 時歸零）；經緯度只經 `project()`；點擊範圍至少 `--tap`，目標環優先於後面的行政區與流向標籤（`tap.ts`）；光點與弧線少量 draw call、不做每格 raycast；數字只由資料算；畫面狀態只在 `web/src/state/`。

**Never:** 不改管線、資料契約與 `format.ts` 文字邏輯；不新增計數事件；不改替代頁的通勤面板流程；不合併 PR、不 force-push、不碰 main。

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| 一張卡 | 任一畫面狀態（行政區、車站、瞄準、選迄站、通勤、分享） | `cardOf()` 只回傳一種卡；畫面上 `section.card` 最多一個 | — |
| 通勤網址 | `?station=o&from=o&to=d&at=8` | 開好通勤卡；「‹ 起站」回到起站車站卡 | 迄站是環狀線、起訖相同 → 退回全景（照舊） |
| 光點數 | 人數 296 | 6 顆（`dotScale`，一顆 50 人） | 少於 10 或 null → 0 顆 |
| 目標環 | 兩站螢幕距離 < 29px | 後面的環挪開、拉細線回站珠；點挪開的環＝點那一站 | 環在卡片下或畫面外 → 不畫、不可點 |
| 瞄準點環狀線站 | 點環狀線站 | 不發射、瞄準列抖一下＋文字 | 減少動態只出文字 |
| 瞄準點空白 | 點地塊或天空 | 取消瞄準、回到車站卡，不選區 | — |
| 通勤時點別站 | 通勤卡開著、點第三站 | 直接改射那一站 | 點起站或迄站本身不做事 |

</frozen-after-approval>

## Code Map

- `web/src/state/view.ts` -- `Commute` 加 `aim?: "bar" | "search"`（瞄準列／其他站搜尋，在卡裡，不是面板）；`panelOpen`、`dismissPanels` 排除 aim；新增 `openAim`、`aimSearch`、`aimBar`、`launchCommute`、`commuteBack`。
- `web/src/state/cards.ts`（新） -- 純函式 `cardOf(v)`：畫面上唯一一張卡（none／district／station／aim／aimSearch／commute）與 `escapeOf`。
- `web/src/scene/tap.ts` -- `TapInput` 加 `aim`、`commuteOpen`、`ring`、`stationDest`（能不能當迄站）；新結果 `launch`、`refuse`、`cancelAim`。
- `web/src/scene/Selection.tsx` -- 收 ring 命中（`CommuteLink.rings`）、照新結果做事；`SelectionCamera` 通勤飛到起訖中點、返回飛回起站。
- `web/src/scene/commuteFx.ts`（新，純函式） -- `commuteDots`（`dotScale`）、`commuteArcWidth`、`placeRings`（挪開＋細線）、`placeCommuteLabel`、`odometerDigits`。
- `web/src/scene/Commute.tsx`（新） -- Canvas 內：通勤弧線（`flowGeometry` 的 `arcsOf`＋`ribbonGeometries`、`withReveal` 畫出）、彗星頭、光點（一個 InstancedMesh）、投影器（環、發射台、端點、漣漪、標籤位置，每格只在鏡頭變了才寫）；Canvas 外：`CommuteLayer`（SVG＋弧頂標籤）。站的高度沿用 Flows 站對站端點的算法。
- `web/src/card/Odometer.tsx`（新） -- 一位一位翻的數字（WAAPI，只在真實的值之間換）。
- `web/src/card/CardFrame.tsx` -- 分享面（同一張卡、‹ 返回、Esc 先退分享）、`bar` 模式（瞄準列）、換面時不重播進場（`CardSwap` context）、Esc＝有 back 先退。
- `web/src/share/SharePanel.tsx` -- 抽出 `useShareLink`／`ShareBody`；卡框裡的 `ShareAction` 翻成分享面，卡外照舊 dialog。
- `web/src/card/AimCard.tsx`（新） -- 瞄準列（五站＋其他站、搭乘中的說明、環狀線警告與抖動）與其他站搜尋（`StationSearch` mode dest）。
- `web/src/card/StationCard.tsx` -- 路線旁「拉一條通勤線 ›」、底部動作改「從這站拉一條通勤線」、前 5 目的地點了直接發射。
- `web/src/card/CommuteCard.tsx` -- `back` 可由外面給（首頁「‹ 起站」；替代頁照舊「換起訖站」）。
- `web/src/scene/ScenePage.tsx` -- Bottom 照 `cardOf` 開唯一一張卡；掛 `CommuteFx`、`CommuteLayer`；搭乘控制在瞄準列時照常。
- `web/src/find/FindStation.tsx` -- 通勤面板只在 commute 沒有 aim 時開。
- `web/src/scene/Flows.tsx` -- 瞄準、通勤時站對站緞帶讓路（不畫）。
- `web/src/styles/tokens.css` -- `--dur-camera` `--dur-arc` `--dur-ripple` `--dur-pulse` `--ease-move`（reduced 歸零）。
- `web/src/card/card.css`、`web/src/scene/scene.css` -- 瞄準列、分享面、換面、目標環、弧頂標籤。
- `web/e2e/*.spec.ts`、`helpers.ts` -- 一張卡的斷言、新流程、鍵盤。
- 不改：`data/format.ts`、`data/commute.ts`、管線、`state/url.ts` 的鍵。

## Tasks & Acceptance

**Execution:**
- [x] 第一段：state（view、cards）、CardFrame 分享面與換面、SharePanel 拆分、CommuteCard back、ScenePage Bottom、FindStation、tap.ts／Selection、vitest（一張卡、通勤網址還原）、e2e 一張卡斷言 -- commit＋push
- [x] 第二段：tokens、commuteFx、Commute.tsx、AimCard、StationCard 入口、Odometer、Flows 讓路、SelectionCamera、vitest（光點數、環挪開、點擊判斷）、e2e 瞄準與發射 -- commit＋push
- [x] DESIGN.md、截圖 `design/reviews/3.25-card-flow/`、plan 標 built -- commit＋push、開 PR

**Acceptance Criteria:**
- Given 首頁任何操作，when 冒煙測試在每一步數 `section.card`，then 最多一個。
- Given 車站卡，when 按「拉一條通勤線 ›」再點列上的台北車站，then 場景畫出弧線、標籤寫「頂溪 → 台北車站 296 人」（平日 8 點），卡片是通勤卡、「‹ 頂溪」回到車站卡。
- Given 只用鍵盤，when 找你的站 → 車站卡 → 拉一條通勤線 → 選一站，then Esc 依序退回通勤 → 車站卡 → 首頁，焦點看得見。
- Given 減少動態，when 發射，then 弧線直接畫好、沒有光點與漣漪、數字直接出現。

## Implementation Notes

- **第一段（365d2c5）**：卡片關係。`state/cards.ts` 的 `cardOf` 決定唯一一張卡；`CardFrame` 換面（`CardSwap`：不重播進場，從上一面的高度滑過去、內容淡入）、分享面、`bar` 高度（瞄準列）；`SharePanel` 拆出 `useShareLink`／`ShareBody`，卡框裡翻面、卡外照舊 dialog；`tap.ts` 加瞄準與改射的結果（`launch`／`refuse`／`cancelAim`）；`Odometer`、`AimCard`、`commuteFx.ts` 的純函式與新的動態 token（`--dur-camera` 720ms、`--dur-arc` 560ms、`--dur-ripple` 640ms、`--dur-pulse` 1600ms、`--ease-move`，reduced 歸零）。
- **第二段（f08f63e、7ff78fe）**：場景。`scene/Commute.tsx`：
  - `CommuteFx`（Canvas 內）：通勤弧線是兩條緞帶 mesh（白底襯線＋通勤色，`withReveal` 從起站畫出），彗星頭一個 mesh，光點一個 InstancedMesh（最多 128 顆）。起訖兩端讀 `Stations` 新寫出的站珠中心（`StationLink.beads`／`beadVersion`，只在柱高、抬起、選取這些結構變了才改；沒有站珠時用 `project()` 的地面），站珠動了才重建弧線。換時段：同一條不重畫，寬度從舊的推到新的（gsap，`--dur-enter`）。
  - 投影器（同一個 `useFrame`）：環、發射台、端點、漣漪與弧頂標籤的螢幕位置，只在鏡頭、站珠、內容、安全區變了或弧線正在畫時才重寫；環的位置寫進 `CommuteLink.rings` 給點擊判斷。
  - `CommuteLayer`（Canvas 外）：一張 SVG（目標環、細線、發射台、端點、漣漪）與弧頂標籤（`Odometer`），顏色走 CSS token，`pointer-events: none`。
  - 弧線粗細照原型 C：放大到緞帶上限時 3–10px（人數 ÷ 起站最常去那站），少於 10 人 2.5px 虛線（alphaMap 遮罩、沒有白底、沒有光點）；和緞帶同一個 `k`，拉遠時一起變細。光點數 `commuteDots` 直接用圖例的 `dotScale`。
  - `Flows` 在瞄準與通勤時不畫站對站緞帶（README 決定 7）。`nearestSpot` 搬進 `tap.ts`（純函式），環與站共用 22px 半徑。
- **測試**：vitest `commuteFx.test.ts`（光點數＝圖例公式、粗細、環挪開與點中挪開的環、標籤不蓋起訖、數字翻動）、`cards.test.ts`（只有一張卡、通勤網址還原，第一段）、`tap.test.ts`（瞄準與改射，第一段）。e2e：`home.spec.ts` 新增「場景裡點台北車站的目標環 → 弧頂標籤 296 人 → 換到 9 點 194 人 → ‹ 頂溪 → 再瞄準點空白＝不找了」與減少動態版；原本的找你的站流程與 `keyboard.spec.ts` 的 Esc 一層一層退在第一段已改。
- **截圖**：`design/reviews/3.25-card-flow/`（1 車站卡、2 瞄準、3 發射後、4 換時段、5 沒有數字的通勤、6 搭乘停靠的通勤（6a 是搭乘中的瞄準列）、7 減少動態、8 改前改後對照；改前是 main d70be74 的建置版）。

**跟原型不同的地方：**
1. 弧線是場景裡的 3D 緞帶（弧頂抬高、會被前面的山與建築擋住一段），不是原型畫在截圖上的 2D 曲線；起訖在畫面上南北向時看起來幾乎是直線（原型也是）。
2. 鏡頭帶過去用 camera-controls 的 `setLookAt`（它自己的平滑），弧線等 `--dur-camera`（720ms）後才開始畫，不是原型那種「平移＋交叉淡入」。
3. 光點是小球（`--particle-hi`），沒有原型 SVG 點的通勤色描邊。
4. 瞄準時鏡頭不動（停在車站卡的鏡頭）：五站有幾站在畫面外時那幾站沒有環（例：頂溪 8 點的市政府），只能從列上選；原型的限制寫法相同。

**沒問就決定的事（文件沒寫到、選最保守的做法）：**
1. 弧線粗細照原型的 3–10px，不照站對站緞帶的 W_MIN–W_MAX（那樣會到 24px、蓋住光點與站名）；比例規則（÷ 起站最常去那站）照 README 決定 8。
2. 目標環的呼吸錯開 160ms 開始（五個環不同步，比較像在呼吸）；錯開不是時長，不進 token。
3. 換時段時弧線粗細的變化用 `--dur-enter`（220ms），沒有新加 token。
4. 停止營運的時段只畫兩端、沒有弧線與標籤（卡上寫停止營運）。
5. 環的點擊半徑和站一樣 22px（直徑 44px＝`--tap`），比看得到的環（26px）大。

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**（2026-12-16，併 main 17f7638（1.17 契約 v5）之後）
- `cd web && npm test` -- 54 檔、629 個測試通過
- `cd web && npm run build` -- 成功、check-build 通過（首頁資料 288,353 bytes）
- `cd web && E2E_PORT=4457 npm run e2e` -- 19 個全部通過（13.7 分鐘，本機 SwiftShader）
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- 只有已知的 order_conflict（epic-city-breath-home 等 epic-explore-shortcuts）

**Manual checks:**
- 中階 Android 實機：瞄準時五個目標環呼吸（CSS 動畫）、鏡頭飛行時每格重寫 SVG 位置、光點 InstancedMesh 一直跑，看是否維持 30 fps（AD-6）。
- 併 main 後沒有數字的通勤寫「少於 10 人或不公開」（format.ts 的 HIDDEN），弧頂標籤與瞄準列同一句。
