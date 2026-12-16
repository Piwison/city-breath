// 這個時段最忙（8.2，決定 2：不用會被當成即時的字）：點上方名牌或場景裡的皇冠打開。皇冠照資料多半在台北車站，
// 所以先列這個時段進出前 3 名（traits.ts crownRanking，AD-26；Piwi 2026-11-11 同意），點一列在同一個位置換成那站的車站卡
// （3.25：畫面上只有一張卡；車站卡的「‹ 這個時段最忙」回來）。
// 人數＝那站車站卡同一小時的進站＋出站（整點的值、不內插），經 format.ts。卡內時間列可以換時段，皇冠跟著跳。
// 這張卡只是去車站卡的捷徑：沒有分享鈕、不進網址（打開的車站卡照常可以分享）。
import { crownAnswer } from "../data/answer";
import { formatCount, SUPPRESS_BELOW } from "../data/format";
import { whenLabel } from "../data/periods";
import { crownRanking } from "../data/traits";
import type { FlowSource, StationIndex } from "../data/views";
import { closeCard, pickCrownStation, useView } from "../state/view";
import { CrownIcon } from "../scene/Crown";
import { CardFrame } from "./CardFrame";
import { SourceLine } from "./SourceLine";

export function CrownCard({ stations, source }: { stations: StationIndex; source: FlowSource }) {
  const hour = useView((s) => s.hour);
  const dayType = useView((s) => s.dayType);
  const operating = source.operating(dayType, hour);
  const top = operating ? crownRanking(stations.stations, dayType, hour) : [];
  const all = stations.stations;
  const first = top[0] ? { name: all[top[0].index].display, value: top[0].volume.value! } : null;
  const max = top[0]?.volume.value || 1;
  return (
    <CardFrame
      kind="crown"
      kicker={
        <>
          <CrownIcon />
          皇冠
        </>
      }
      title="這個時段最忙"
      when={whenLabel(dayType, hour, operating)}
      onClose={closeCard}
      answer={crownAnswer({ dayType, hour, operating, first })}
      footer={<SourceLine month={stations.month} />}
    >
      {top.length > 0 ? (
        <ol className="card-rank crown-rank">
          {top.map((r, k) => {
            const s = all[r.index];
            const count = formatCount(r.volume.value);
            return (
              <li key={s.id}>
                <button type="button" aria-label={`第 ${k + 1} 名，${s.display}，進出 ${count}，看這站的車站卡`} onClick={() => pickCrownStation(s.id)}>
                  <span className="n">
                    <span className="k num">{k + 1}</span>
                    {k === 0 && <CrownIcon />}
                    <i className="crown-line" style={{ background: `var(${stations.token(r.index)})` }} aria-hidden="true" />
                    {s.display}
                    <span className="go">看這站 ›</span>
                  </span>
                  <span className="v num">進出 {count}</span>
                  <span className="s" aria-hidden="true">
                    <i style={{ width: `${((r.volume.value! / max) * 100).toFixed(1)}%`, background: "var(--gem)" }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="card-note">{operating ? `這一小時每一站的進出都少於 ${SUPPRESS_BELOW} 人，不排名、沒有皇冠。` : "這個時段停止營運，沒有列車，也沒有皇冠。"}</p>
      )}
      <p className="card-note">
        進出＝這一小時的進站＋出站，和車站卡同一個數字（{dayType === "weekday" ? "平日" : "假日"}每小時平均）。皇冠跟著第一名移動；
        環狀線站只有進站紀錄（出站由新北捷運營運、未入檔），不和別站比；少於 {SUPPRESS_BELOW} 人的站不排名。
      </p>
    </CardFrame>
  );
}
