// 分頁標題（3.26）：開著卡時寫那張卡，瀏覽紀錄與多個分頁才分得出來；首頁是網站名（和 index.html 相同，測試會比）。
import type { CardOf } from "../state/cards";

export const SITE_TITLE = "城市呼吸｜北捷人流脈搏";

/** station／district：代碼 → 名稱；ride：正在搭的路線名（沒在搭是 null）。 */
export function pageTitle(card: CardOf, station: (id: string) => string, district: (id: string) => string, ride: string | null): string {
  const name = (() => {
    switch (card.kind) {
      case "station":
        return station(card.id);
      case "district":
        return district(card.id);
      case "commute":
        return `${station(card.o)} → ${station(card.d)}`;
      case "aim":
        return `從${station(card.o)}拉一條通勤線`;
      case "crown":
        return "這個時段最忙";
      case "badges":
        return "城市徽章";
      case "none":
        return ride && `搭${ride}`;
    }
  })();
  return name ? `${name}｜城市呼吸` : SITE_TITLE;
}
