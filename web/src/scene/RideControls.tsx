// 搭乘中的控制（8.6；6.9 從 ScenePage 拆出來）。節奏與動作在 state/ride.ts，鏡頭在 RideCamera.tsx。
import { useEffect, useRef } from "react";
import { FOCUS, rescueFocus } from "../state/focus";
import { atLineEnd, endRide, nextStop, toggleRide } from "../state/ride";
import { commutePanel, commuteReady, useView } from "../state/view";
import { RideEnd, RideShare } from "./HomeDeck";
import type { HomeData } from "./homeData";

/**
 * 搭乘中的三顆控制（8.6）：暫停／繼續、下一站、下車，點擊目標 --tap；停靠開卡時在卡片上方，行進中在畫面下方。
 * 畫面上不出現站名與數字；到站時給螢幕閱讀器一句「停靠 X」（看不到的 live region）。
 */
export function RideControls({ data, calm, onHome }: { data: HomeData; calm: boolean; onHome: () => void }) {
  const ride = useView((s) => s.ride);
  const card = useView((s) => s.station !== null || commuteReady(s.commute));
  // 停靠時從車站卡打開的通勤面板、或瞄準列的其他站搜尋（卡片展開到完整）蓋住下方：先收起控制，關掉就回來（3.25）。
  // 瞄準列（只露出一條）時控制照常在它上方（原型 C）
  const picking = useView((s) => commutePanel(s.commute) || s.commute?.aim === "search");
  const first = useRef<HTMLButtonElement>(null);
  const shown = !!ride && !picking && !ride.left;
  // 鍵盤（6.5）：按「搭板南線」後底座收起、焦點掉了，就接到「暫停」
  useEffect(() => {
    if (shown) rescueFocus(FOCUS.panel, () => first.current);
  }, [shown]);
  if (!ride || picking) return null;
  const i = data.stations.byId.get(ride.station);
  const name = i === undefined ? "" : data.stations.stations[i].display;
  const line = data.lineNames.get(ride.line) ?? "";
  // 按了下車（3.24）：控制換成「在 X 下車」小卡（分享＋回到首頁）
  if (ride.left) return <RideEnd line={line} station={name} docked={ride.docked} onHome={onHome} />;
  return (
    <div className="ride-controls" role="group" aria-label="搭乘板南線" data-card={card || undefined}>
      <button ref={first} type="button" className="hud ride-btn" onClick={() => toggleRide(calm)}>
        {ride.playing ? (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M5 3v10M11 3v10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4.5 2.8v10.4L13 8z" fill="currentColor" />
          </svg>
        )}
        {ride.playing ? "暫停" : "繼續"}
      </button>
      <button type="button" className="hud ride-btn" onClick={() => nextStop(calm)}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3v10l7-5z" fill="currentColor" />
          <path d="M12.5 3v10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        下一站
      </button>
      {/* 停在終點（3.24）：多一顆分享，開分享面板（只有複製連結，回到這一站、暫停中） */}
      {atLineEnd(ride) && name && <RideShare line={line} station={name} className="hud ride-btn" />}
      <button type="button" className="hud ride-btn" onClick={endRide}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M9.5 2.5H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M7.5 8h6M11 5.2L13.8 8 11 10.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        下車
      </button>
      <p className="sr-only" aria-live="polite">
        {ride.docked && name ? `停靠${name}` : ""}
      </p>
    </div>
  );
}
