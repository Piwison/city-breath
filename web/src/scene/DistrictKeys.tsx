// 用鍵盤選行政區（6.5；deferred-work「行政區只能用指標選取」）：一顆只在鍵盤焦點落在它身上時才看得到的按鈕，
// Tab 順序排在首頁底座之後。←→（或 ↑↓）換區、Home／End 第一區與最後一區、Enter 打開那區的行政區卡（和點地圖同一條
// 路：state/view.ts 的 selectDistrict，鏡頭照樣飛過去）。卡片打開時焦點移進卡片（data-hands-focus，state/focus.ts），
// Esc 關卡後焦點回到這裡。區的順序照 basemap.json（臺北市、新北市各依行政區代碼）。
// 點按的人看不到它（不在首頁加新的東西，體驗原則 10）；螢幕報讀聽得到它的名字與換到哪一區。
// 出現只有淡入（--dur-enter），減少動態時直接出現。
import { useState, type KeyboardEvent } from "react";
import type { BaseView } from "../data/views";
import { selectDistrict, useView } from "../state/view";

/** 換區：往前或往後一區（頭尾相接），Home／End 到第一區或最後一區；不是換區的鍵回傳 null。 */
export function stepDistrict(key: string, i: number, n: number): number | null {
  if (n <= 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (i + 1) % n;
    case "ArrowLeft":
    case "ArrowUp":
      return (i - 1 + n) % n;
    case "Home":
      return 0;
    case "End":
      return n - 1;
    default:
      return null;
  }
}

/** 按鈕的名字（螢幕報讀唸的就是這句）。 */
export const districtKeysLabel = (name: string) => `選行政區：${name}。左右方向鍵換區，Enter 打開這區的卡`;

export function DistrictKeys({ districts }: { districts: BaseView["districts"] }) {
  const selected = useView((s) => s.district);
  const [active, setActive] = useState(() => Math.max(0, districts.findIndex((d) => d.id === selected)));
  const d = districts[active] ?? districts[0];
  if (!d) return null;
  const name = `${d.label}區`;
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next = stepDistrict(e.key, active, districts.length);
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };
  return (
    <div className="district-keys">
      <button
        type="button"
        className="hud district-keys-btn"
        data-hands-focus=""
        aria-label={districtKeysLabel(name)}
        onKeyDown={onKey}
        onClick={() => selectDistrict(d.id)}
      >
        <span className="district-keys-arrow" aria-hidden="true">
          ‹
        </span>
        <span className="district-keys-name">{name}</span>
        <span className="district-keys-arrow" aria-hidden="true">
          ›
        </span>
        <small aria-hidden="true">←→ 換區・Enter 打開</small>
      </button>
      <p className="district-keys-sr" aria-live="polite">
        {name}
      </p>
    </div>
  );
}
