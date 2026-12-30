---
title: '首頁構圖與場景裡的重點（Piwi 選）'
type: 'feature'
ticket: '27'
created: '2026-12-31'
status: 'built'
baseline_revision: '7dafbad2373ca8a9bd4e51b4e5760af7f6fa3598'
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

**Problem:** 2026-12-31 全站評估裡要 Piwi 選的畫面（第 8、9、13、14、20 條）：首頁的城市只占畫面三分之一、寶石與皇冠擠在市中心、車站卡同一件事寫四次、拉線時第 1 名在畫面外、桌機的卡片蓋住選中的站。

**Approach:** 每一條先做出來、附改前改後的截圖給 Piwi 選；沒選的那條退掉再合併。

## Boundaries & Constraints

**Always:** 天光的造型、顏色、底座與三條路不動；每一站在開場都看得到；減少動態時直接切換。

**Ask first:** 五條都是使用者看得到的取捨，Piwi 選了才合併。

</frozen-after-approval>

## Code Map

- `web/src/scene/framing.ts`（新）-- 看得見一組站、又最近的鏡頭；開場（`homeArgs`）與拉線時框五站（`frameArgs`）都用它
- `web/src/scene/CameraRig.tsx` -- 開場與「回到全景」照螢幕算；`zoomOf`：離多遠 ÷ 開場的距離，雲、寶石、站柱用它判斷放大了沒有
- `web/src/scene/Gems.tsx` -- 全景時寶石縮小
- `web/src/scene/dock.ts`（新）、`card.css`、`css/deck.css`、`css/ride.css`、`css/hints.css`、`useSafeArea.ts` -- 桌機、橫放的平板與手機的小卡靠右，標籤與膠囊讓到左邊
- `web/src/scene/Selection.tsx`、`aim.test.ts`（新）-- 拉線時框住起站與五站（照站珠的實際高度）；小卡靠右時主體往左讓半張卡
- `web/src/scene/css/page.css`、`share.css`、`useSafeArea.ts` -- 最上面那幾排有什麼就佔多高，開卡時還給場景；小卡靠右時連結說明只占左邊
- `web/src/card/CardFrame.tsx`、`StationCard.tsx` -- 有時間列的卡標題不再寫一次時段；卡底不再放第二顆「拉一條通勤線」
- `web/src/scene/css/crown.css` -- 「這個時段最忙」移到最上面一排

## Results

- 有捷運的範圍在畫面上的大小：手機瀏覽器（390×664）15% → 31%，全螢幕手機（390×844）19% → 35%，平板直式 12% → 52%，筆電（1440×900）12% → 18%。
- 開場算一次鏡頭約 1 毫秒（第一次 11 毫秒）。
- 拉線的取景用真實資料全部算過：3,774 種（每一站、每小時、平日與假日）、四種畫面，起站與五個環都看得到。第一版只框地面上的點，站珠在柱頂、比地面高，390×664 有 455 種少一個環，已改成照站珠的高度算。
- 橫放的手機（844×340）：改之前摘要高度只看得到標題與一句答案、拉線時五個目標環一個都看不到；改之後卡片整張在右邊，五個環都在左邊。
