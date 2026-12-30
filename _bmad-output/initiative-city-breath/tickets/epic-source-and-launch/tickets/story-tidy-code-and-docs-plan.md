---
title: '程式與文件整理'
type: 'refactor'
ticket: '9'
created: '2026-12-31'
status: 'built'
baseline_revision: 'b4ccc54f262b083a67057aab2cf1e0806f744225'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/design/reviews/2026-12-31-site-review.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** 2026-12-31 全站評估的架構部分（第 27–30 條）：`ScenePage.tsx` 733 行管太多事；`scene.css` 845 行混在一起；開一張卡要逐一關掉其他卡，同一組欄位抄了 10 次；CLAUDE.md 有過期的規則，DESIGN.md 把現行規格和歷次決定混在一起。

**Approach:** 照票面五項，只搬位置、不改行為。

## Boundaries & Constraints

**Always:** 使用者看到的畫面、文案、網址、計數事件都不變；CSS 的層疊順序不變。

**Never:** 不順手改設計（要 Piwi 選的在 3.27、8.8）。

</frozen-after-approval>

## Code Map

- `web/src/scene/ScenePage.tsx`（752 → 145 行）-- 只負責組合，開頭寫了檔案分工
- `web/src/scene/homeData.ts`、`World.tsx`、`overlays.ts`、`Bottom.tsx`、`RideControls.tsx`、`useSharedLink.ts`、`useSafeArea.ts`、`HomeWatch.tsx`、`perf.ts`（新）
- `web/src/scene/css/*.css`（新，12 個檔）-- `scene.css` 只剩引入的順序
- `web/src/state/view.ts` -- `showCard`：開卡、換卡、關卡都走它，沒寫到的一律收起；`NO_CARD` 也給 `ride.ts` 上車用
- 刪掉沒人用的 `sfxReady`、`BADGE_IDS`、`rideRoute`，以及只有測試在用、和正式路徑重複的 `startCommute`、`closedAt`、`cardDetent`、`flowToken`、`tokenRgb`
- `DESIGN.md` -- 只留現行規則（字數少三分之一）；`design/decisions.md`（新）-- 30 個決定、時間順序、沒問就先定的
- `CLAUDE.md`、架構文件（AD-16、目錄）、`diorama-game-juice` skill -- 對齊程式

## Results

- `ScenePage.tsx` 765 → 145 行；`scene.css` 856 行拆成 12 個檔，拆檔前後在 23 個畫面（390、320、橫放、減少動態、夜晚；首頁、更多、搜尋、每一種卡、分享面、搭乘、關於）逐一比對每個元素的 computed style：只有還在滑動中的「回到全景」差零點幾 px，停下來後 10 個步驟的位置都一樣，其他沒有差別。
- `state/view.ts`：開卡、換卡、關卡 7 個動作都走 `showCard`，原本的狀態測試不改就全過。
- `DESIGN.md` 23,245 → 約 15,000 字；拿掉的歷史都在 `design/decisions.md`。
- 拆檔時順便量到三個原本就有的問題（評估第 35–37 條），修在 3.26。
- 單元測試 751 個、瀏覽器冒煙測試 38 個全過。第一次打開 622 KB（上限 650）。
