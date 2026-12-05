---
title: '卡片不重疊：拉一條通勤線（原型 C）'
type: 'feature'
ticket: '25'
created: '2026-12-05'
status: 'in-progress'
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
- [ ] 第一段：state（view、cards）、CardFrame 分享面與換面、SharePanel 拆分、CommuteCard back、ScenePage Bottom、FindStation、tap.ts／Selection、vitest（一張卡、通勤網址還原）、e2e 一張卡斷言 -- commit＋push
- [ ] 第二段：tokens、commuteFx、Commute.tsx、AimCard、StationCard 入口、Odometer、Flows 讓路、SelectionCamera、vitest（光點數、環挪開、點擊判斷）、e2e 瞄準與發射 -- commit＋push
- [ ] DESIGN.md、截圖 `design/reviews/3.25-card-flow/`、plan 標 built -- commit＋push、開 PR

**Acceptance Criteria:**
- Given 首頁任何操作，when 冒煙測試在每一步數 `section.card`，then 最多一個。
- Given 車站卡，when 按「拉一條通勤線 ›」再點列上的台北車站，then 場景畫出弧線、標籤寫「頂溪 → 台北車站 296 人」（平日 8 點），卡片是通勤卡、「‹ 頂溪」回到車站卡。
- Given 只用鍵盤，when 找你的站 → 車站卡 → 拉一條通勤線 → 選一站，then Esc 依序退回通勤 → 車站卡 → 首頁，焦點看得見。
- Given 減少動態，when 發射，then 弧線直接畫好、沒有光點與漣漪、數字直接出現。

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `cd web && npm test && npm run build` -- expected: 全過
- `cd web && E2E_PORT=4411 npm run e2e` -- expected: 全過
- `uv run _bmad/method/scripts/tickets.py --project-root . status _bmad-output/initiative-city-breath` -- expected: 只有已知的 order_conflict
