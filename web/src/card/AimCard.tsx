// 拉一條通勤線（3.25，Piwi 2026-12-05 選原型 C）：車站卡「拉一條通勤線 ›」之後，同一張卡縮成底部的瞄準列。
// 瞄準列：標題「點一站當迄站」、一句說明、這一小時從起站出發最常去的五站（名次＝場景裡目標環的號碼）與「其他站」搜尋；
// 點列上的站或場景裡任何一站（Selection.tsx、tap.ts）就發射（state/view.ts launchCommute），卡片換成通勤卡。
// 其他站：同一張卡展開到完整，打開「找你的站」同一個搜尋（mode dest：環狀線站不能當迄站，說明原因）。
// 環狀線站從場景點到：不發射，瞄準列抖一下（Android 輕震）並說明；減少動態時只出文字。搭乘中鏡頭跟著列車，只有清單、沒有弧線。
// 數字一律經 data/format.ts（少於 10 人不寫數字）；五站來自 od 分片（views.ts stationDestinations，車站卡同一份）。
import { useEffect, useRef } from "react";
import { formatCount } from "../data/format";
import { whenLabel } from "../data/periods";
import type { SearchModel } from "../data/stationSearch";
import { useOdShard } from "../data/useOdShard";
import { stationDestinations, type StationIndex } from "../data/views";
import { PinIcon } from "../find/FindStation";
import { startSearch, StationSearch } from "../find/StationSearch";
import { readDuration } from "../styles/tokens";
import { cancelAim, closeCard, launchCommute, setAimStage, useView, type AimStage } from "../state/view";
import { CardFrame } from "./CardFrame";

export interface AimCardProps {
  /** 起站（站 ID） */
  o: string;
  stage: AimStage;
  stations: StationIndex;
  /** 「其他站」的搜尋模型（找你的站同一份） */
  search: SearchModel;
  /** 搭乘中：鏡頭跟著列車，場景裡沒有目標環 */
  riding: boolean;
  /** 減少動態或靜態模式：不抖動 */
  calm: boolean;
}

export function AimCard({ o, stage, stations, search, riding, calm }: AimCardProps) {
  const hour = useView((s) => s.hour);
  const dayType = useView((s) => s.dayType);
  const refused = useView((s) => s.commute?.refused ?? null);
  const od = useOdShard(stations.month, o);
  const body = useRef<HTMLDivElement>(null);
  const oi = stations.byId.get(o);

  // 點到環狀線的站：瞄準列抖一下（只動 translate）＋Android 輕震；減少動態只出文字
  useEffect(() => {
    if (!refused) return;
    const card = body.current?.closest<HTMLElement>(".card");
    const d = calm ? 0 : readDuration("--dur-enter");
    if (card && d && typeof card.animate === "function")
      card.animate([{ translate: "0 0" }, { translate: "-6px 0" }, { translate: "5px 0" }, { translate: "-3px 0" }, { translate: "0 0" }], {
        duration: d,
      });
    if (!calm) navigator.vibrate?.(6);
  }, [refused?.n, calm]);

  if (oi === undefined) return null;
  const origin = stations.stations[oi];
  const back = { label: origin.display, onClick: cancelAim };

  if (stage === "search")
    return (
      <CardFrame
        kind="aim"
        detent="full"
        title={`從${origin.display}出發，到哪一站？`}
        when={whenLabel(dayType, hour)}
        // 原型 C：搜尋的「‹ 起站」退回瞄準列（不是車站卡），Esc 同
        back={{ label: origin.display, onClick: () => setAimStage("bar") }}
        timeRow={false}
        onClose={closeCard}
      >
        <StationSearch model={search} mode="dest" label="選迄站" onPick={(id) => id !== o && launchCommute(id)} />
      </CardFrame>
    );

  const dest = od.status === "ok" ? stationDestinations(od.shard, oi, dayType, hour) : null;
  const top = dest?.operating ? dest.top : [];
  const refusedName = refused ? stations.stations[stations.byId.get(refused.id) ?? -1]?.display : undefined;
  const msg = refusedName
    ? `${refusedName}是環狀線的站：沒有出站紀錄，不能當迄站`
    : od.status === "error"
      ? `${origin.display}的起訖資料載入失敗：用「其他站」挑一站`
      : od.status !== "ok"
        ? `載入${origin.display}的起訖資料中…`
        : !dest?.operating
          ? "這個時段停止營運，沒有列車：用「其他站」挑一站，或換個時段"
          : top.length === 0
            ? "這一小時從這站出發的每個方向都少於 10 人或不公開：用「其他站」挑一站"
            : riding
              ? "搭乘中鏡頭跟著列車：從下面挑一站"
              : `紅圈是這一小時從${origin.display}出發最常去的五站（號碼同下面），場景裡任何一站都點得到`;

  return (
    <CardFrame kind="aim" detent="bar" title="點一站當迄站" when={whenLabel(dayType, hour, dest?.operating ?? true)} back={back} timeRow={false} onClose={closeCard}>
      <div ref={body} className="aim-body">
        <p className="aim-msg" role="status" data-warn={refusedName ? "" : undefined}>
          {msg}
        </p>
        <div className="aim-chips" role="group" aria-label={`這一小時從${origin.display}出發最常去的站`}>
          {top.map((t, k) => {
            const to = stations.stations[t.index];
            return (
              <button
                key={to.id}
                type="button"
                className="aim-chip"
                aria-label={`第 ${k + 1} 名，${to.display}，${formatCount(t.value)}：拉線過去`}
                onClick={() => launchCommute(to.id)}
              >
                <span className="aim-rank num" aria-hidden="true">
                  {k + 1}
                </span>
                {to.display}
                <small className="num">{formatCount(t.value)}</small>
              </button>
            );
          })}
          <button type="button" className="aim-chip" onClick={() => startSearch(() => setAimStage("search"))}>
            <PinIcon />
            其他站
          </button>
        </div>
      </div>
    </CardFrame>
  );
}
