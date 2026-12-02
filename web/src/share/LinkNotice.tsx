// 打開的連結有問題時的說明（3.15）：上方一行、點 × 才收（不計時消失，決定 23）。3D 首頁（ScenePage）與
// 不支援 3D 的替代頁（FindStation 的 FallbackFind，6.5 審查「分享卡」M3）共用同一個元件與同一組句子。
import { monthLabel } from "./card";

/** 連結裡的站、區或時段在資料裡找不到（3D 首頁：退回全景）。 */
export const BAD_LINK = "這個連結裡的站、行政區或時段在資料裡找不到，先帶你看全城。";
/** 同上，替代頁沒有全城可看：退回通勤面板。 */
export const BAD_LINK_FALLBACK = "這個連結裡的站、行政區或時段在資料裡找不到，先帶你查通勤。";
/**
 * 替代頁收到要 3D 才畫得出來的連結（行政區卡、車站卡、搭乘）：說清楚為什麼沒有打開那張卡。
 * 6.5 沒問就定的保守文案（審查建議先問 Piwi），Piwi 可改。
 */
export const NEEDS_3D = "這個連結的畫面要用 3D 模型才看得到，這個瀏覽器沒辦法顯示，先帶你查通勤。";

/** 舊月份的連結：照樣還原，註明顯示的是最新月份。 */
export const staleLink = (stale: string, latest: string) =>
  `這個連結是 ${monthLabel(stale)}的，網站顯示的是最新的 ${monthLabel(latest)}資料。`;

export function LinkNotice({ text, onClose, inline = false }: { text: string; onClose: () => void; inline?: boolean }) {
  return (
    <div className="hud scene-notice" role="status" data-inline={inline || undefined}>
      <p>{text}</p>
      <button type="button" aria-label="知道了，關閉說明" onClick={onClose}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
