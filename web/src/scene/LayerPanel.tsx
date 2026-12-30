// 圖層（3.24 起在首頁「⋯更多」裡；原本是右上角的面板）：流向、河川、綠地、捷運路線、區名的開關。開關是畫面狀態，只在 state/view.ts，不保存（AD-16）。
// 車站柱（3.1）是真實資料；建築與樹（3.13）、列車（3.14）是示意層，名稱旁標「示意」，雲是裝飾（AD-23）。
// 8.3：清單最後一列是音效（AD-24）：預設關、不保存；打開那一下才建 AudioContext 並響一聲試聽（scene/sfx.ts）。
// 3.17：原本清單下面手寫的一段來源與示意說明搬到「關於」（來源只由資料檔產生），這裡只留一行「資料：…・來源 ›」。
import { SourceLine } from "../card/SourceLine";
import { setLayer, setSound, useView, type LayerKey } from "../state/view";
import { disableSfx, enableSfx } from "./sfx";

const LAYERS: { key: LayerKey; name: string; note?: string }[] = [
  { key: "flow", name: "行政區流向", note: "前 12 大" },
  { key: "rail", name: "捷運路線" },
  { key: "station", name: "車站", note: "柱高依這小時進出，放大才出現" },
  { key: "water", name: "河川" },
  { key: "green", name: "公園綠地", note: "僅臺北市" },
  { key: "building", name: "建築與樹", note: "示意" },
  { key: "train", name: "列車", note: "示意，間隔依官方班距" },
  { key: "cloud", name: "雲", note: "裝飾" },
  { key: "label", name: "區名" },
];

/** 圖層開關清單與一行來源（3.24 起在首頁「⋯更多」的「圖層」裡展開；原本是右上角的浮層）。month 還沒載到時不放來源。 */
export function LayerList({ month }: { month?: string }) {
  const layers = useView((s) => s.layers);
  const sound = useView((s) => s.sound);
  return (
    <div className="layer-list" role="group" aria-label="圖層">
      {LAYERS.map(({ key, name, note }) => (
        <label key={key}>
          <span className={`sw sw-${key}`} aria-hidden="true">
            {key === "label" ? "字" : ""}
          </span>
          <span>
            {name}
            {note && <small> {note}</small>}
          </span>
          <input type="checkbox" checked={layers[key]} onChange={(e) => setLayer(key, e.target.checked)} />
        </label>
      ))}
      <label>
        <span className="sw sw-sound" aria-hidden="true" />
        <span>
          音效<small> 解鎖徽章時響一聲，預設關</small>
        </span>
        <input
          type="checkbox"
          checked={sound}
          onChange={(e) => {
            const on = e.target.checked;
            setSound(on);
            if (on) enableSfx();
            else disableSfx();
          }}
        />
      </label>
      {month && <SourceLine month={month} />}
    </div>
  );
}
