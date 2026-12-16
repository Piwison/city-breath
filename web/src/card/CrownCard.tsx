// 這個時段最忙（8.2，決定 2：不用會被當成即時的字）：點上方名牌或場景裡的皇冠打開。
// 2026-12-16 Piwi：改成「跟自己比最忙」——倍數＝這小時的進出 ÷ 這站同一日型平常每小時的進出（traits.ts crownRanking，AD-26），
// 至少 1,000 人才排；列這個時段倍數前 3 名（倍數 ≥ 1 的站），點一列在同一個位置換成那站的車站卡
// （3.25：畫面上只有一張卡；車站卡的「‹ 這個時段最忙」回來）。沒有一站比平常忙、沒有一站夠多人、停止營運時寫清楚、不列名次。
// 人數＝那站車站卡同一小時的進站＋出站（整點的值、不內插），經 format.ts；倍數小數點後一位。卡內時間列可以換時段，皇冠跟著跳。
// 這張卡只是去車站卡的捷徑：沒有分享鈕、不進網址（打開的車站卡照常可以分享）。
import { crownAnswer } from "../data/answer";
import { formatCount, SUPPRESS_BELOW } from "../data/format";
import { whenLabel } from "../data/periods";
import { CROWN_MIN_VOLUME, CROWN_TOP, crownRanking, ratioText } from "../data/traits";
import type { FlowSource, StationIndex } from "../data/views";
import { closeCard, pickCrownStation, useView } from "../state/view";
import { CrownIcon } from "../scene/Crown";
import { CardFrame } from "./CardFrame";
import { SourceLine } from "./SourceLine";

const MIN = CROWN_MIN_VOLUME.toLocaleString("zh-TW");

export function CrownCard({ stations, source }: { stations: StationIndex; source: FlowSource }) {
  const hour = useView((s) => s.hour);
  const dayType = useView((s) => s.dayType);
  const board = crownRanking(stations.stations, dayType, hour, CROWN_TOP);
  const operating = source.operating(dayType, hour) && board.status !== "closed";
  const status = operating ? board.status : "closed";
  const rows = status === "crown" ? board.rows : [];
  const all = stations.stations;
  const first = rows[0] ? { name: all[rows[0].index].display, value: rows[0].volume.value!, ratio: rows[0].ratio } : null;
  const max = rows[0]?.ratio || 1;
  const day = dayType === "weekday" ? "平日" : "假日";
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
      answer={crownAnswer({ dayType, hour, status, first, minVolume: CROWN_MIN_VOLUME })}
      footer={<SourceLine month={stations.month} />}
    >
      {rows.length > 0 ? (
        <ol className="card-rank crown-rank">
          {rows.map((r, k) => {
            const s = all[r.index];
            const times = ratioText(r.ratio);
            const count = formatCount(r.volume.value);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-label={`第 ${k + 1} 名，${s.display}，平常每小時的 ${times} 倍，進出 ${count}，看這站的車站卡`}
                  onClick={() => pickCrownStation(s.id)}
                >
                  <span className="n">
                    <span className="k num">{k + 1}</span>
                    {k === 0 && <CrownIcon />}
                    <i className="crown-line" style={{ background: `var(${stations.token(r.index)})` }} aria-hidden="true" />
                    {s.display}
                    <span className="go">看這站 ›</span>
                  </span>
                  <span className="v num">
                    <b>{times} 倍</b>・進出 {count}
                  </span>
                  <span className="s" aria-hidden="true">
                    <i style={{ width: `${((r.ratio / max) * 100).toFixed(1)}%`, background: "var(--gem)" }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="card-note">
          {status === "closed"
            ? "這個時段停止營運，沒有列車，也沒有皇冠。"
            : status === "few"
              ? `這一小時沒有一站進出達 ${MIN} 人，不排名、沒有皇冠。`
              : "這一小時每一站的進出都沒有超過自己平常每小時的平均，沒有皇冠。"}
        </p>
      )}
      <p className="card-note">
        跟自己比，不跟大站比：倍數＝這一小時的進出 ÷ 這站{day}平常每小時的進出（每個營運小時的平均）。這一小時進出至少 {MIN}{" "}
        人才排名，沒有一站超過平常（1 倍）時沒有皇冠。進出＝進站＋出站，和車站卡同一個數字（{day}每小時平均）。環狀線站只有進站紀錄（出站由新北捷運營運、未入檔）、少於 {SUPPRESS_BELOW}{" "}
        人的站不排名。
      </p>
    </CardFrame>
  );
}
