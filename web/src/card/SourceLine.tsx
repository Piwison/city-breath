// 卡片與圖層底部的一行來源（3.17）：「資料：2026 年 9 月・來源 ›」，按了打開「關於」並捲到來源清單。
// 來源名稱不寫在卡上，都在關於頁（由 meta.json 與 basemap.json 的 sources 產生）。點擊目標 --tap（card.css）。
import { sourceLine } from "../data/about";
import { openAbout } from "../state/view";

export function SourceLine({ month }: { month: string }) {
  const [data, link] = sourceLine(month).split("・");
  return (
    <button type="button" className="source-line" aria-haspopup="dialog" onClick={() => openAbout("sources")}>
      {data}・<span>{link} ›</span>
    </button>
  );
}
