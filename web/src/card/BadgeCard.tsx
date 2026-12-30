// 城市徽章的收集冊（8.3，原型 2.1 renderBadgeSheet 移植）：「⋯更多」的「城市徽章」或車站卡徽章橫幅的「看收集冊 ›」打開。
// 8 個徽章照順序列：找到的寫徽章名、得主站與一句話，點了在同一個位置換成那站的車站卡（「‹ 城市徽章」回來，3.25 一張卡）；
// 還沒找到的寫一句容易的提示（不說站名，Piwi 決定），點了鏡頭飛到那顆寶石附近（state/view.ts peekGem），卡縮回摘要、答案換成「…的寶石就在畫面裡」。
// 得主只從 data/badges.ts 來（AD-26）；進度只從 state/progress.ts 來（AD-22，只存在這個瀏覽器）。這張卡不進網址、沒有分享鈕。
// 也是車站卡橫幅（BadgeBanner）用的徽章圖示的出處。
import { cityBadges, type BadgeWinner } from "../data/badges";
import type { StationIndex } from "../data/views";
import { resetBadges, useFoundBadges } from "../state/progress";
import { closeCard, openBadges, peekGem, pickBadgeStation, useView } from "../state/view";
import { useUnlock } from "../state/badges";
import { usingKeyboard } from "../state/focus";
import { CardFrame } from "./CardFrame";
import { monthLabel } from "./DistrictCard";
import { SourceLine } from "./SourceLine";

/** 徽章（寶石）的圖示：找到的是青綠、沒找到的是空心虛線（不用 emoji 當圖示）。顏色走 CSS token。 */
export function GemIcon({ found = true }: { found?: boolean }) {
  return (
    <svg className="gem-icon" viewBox="0 0 20 20" aria-hidden="true" data-found={found ? "" : undefined}>
      <path d="M10 1.8l6.2 8.2L10 18.2 3.8 10z" />
      <path d="M3.8 10h12.4M10 1.8v16.4" className="gem-icon-facet" />
    </svg>
  );
}

/** 這個月份的得主與找到的數量（收集冊、橫幅、「⋯更多」共用）。 */
export function useBadgeProgress(stations: StationIndex): { winners: BadgeWinner[]; found: string[]; n: number; total: number } {
  const winners = cityBadges(stations.stations);
  const found = useFoundBadges(stations.month);
  const live = winners.filter((w) => w.station);
  return { winners, found, n: live.filter((w) => found.includes(w.id)).length, total: live.length };
}

export function BadgeCard({ stations }: { stations: StationIndex }) {
  const { winners, found, n, total } = useBadgeProgress(stations);
  const peek = useView((s) => s.gemPeek);
  const all = stations.stations;
  // 正在找的那一顆（點了「寶石在哪 ›」、還沒找到）
  const seeking = peek ? winners.find((w) => w.station === peek.station && !found.includes(w.id)) : undefined;
  const answer = seeking
    ? `${seeking.title}的寶石就在畫面裡：找找發光的那一顆，點它。`
    : n === 0
      ? `還沒找到徽章。地圖上有 ${total} 顆發光的寶石，點寶石或選到那一站就會解鎖。`
      : n >= total
        ? `${total} 個徽章都找到了！`
        : `找到 ${n}／${total} 個徽章，還有 ${total - n} 顆寶石在地圖上發光。`;
  return (
    <CardFrame
      kind="badges"
      kicker={
        <>
          <GemIcon />
          收集冊
        </>
      }
      title="城市徽章"
      when={monthLabel(stations.month)}
      // 徽章看整個月份，不看時段：沒有卡內時間列
      timeRow={false}
      onClose={closeCard}
      answer={answer}
      footer={<SourceLine month={stations.month} />}
    >
      <ol className="card-rank badge-list">
        {winners.map((w) => {
          const got = found.includes(w.id) && w.station !== null;
          if (w.station === null || w.index < 0)
            return (
              <li key={w.id}>
                <div className="badge-row" data-none="">
                  <GemIcon found={false} />
                  <span className="t">
                    <b>{w.title}</b>
                    <span>這個月沒有站符合（用到的人數都少於 10 人）。</span>
                  </span>
                </div>
              </li>
            );
          if (got)
            return (
              <li key={w.id}>
                <button type="button" className="badge-row" data-found="" aria-label={`${w.title}：${all[w.index].display}。${w.fact}看這站的車站卡`} onClick={() => pickBadgeStation(w.station!)}>
                  <GemIcon />
                  <span className="t">
                    <b>
                      {w.title}・{all[w.index].display}
                    </b>
                    <span>{w.fact}</span>
                  </span>
                  <span className="go">看這站 ›</span>
                </button>
              </li>
            );
          return (
            <li key={w.id}>
              <button
                type="button"
                className="badge-row"
                aria-label={`${w.title}，還沒找到。提示：${w.hint}按一下，鏡頭飛到寶石附近`}
                onClick={(e) => {
                  peekGem(w.station!);
                  // 卡片縮回摘要，這一列可能到畫面外了：用鍵盤的人焦點交給卡片
                  if (usingKeyboard()) e.currentTarget.closest<HTMLElement>(".card")?.focus({ preventScroll: true });
                }}
              >
                <GemIcon found={false} />
                <span className="t">
                  <b>{w.title}</b>
                  <span>{w.hint}</span>
                </span>
                <span className="go">寶石在哪 ›</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="card-note">
        徽章是 {monthLabel(stations.month)} 人流資料裡的「之最」，由資料算出、每月重算；平日和假日的每小時平均，出站有紀錄的站才比（環狀線只有進站，不比），用到的人數少於 10
        人的站不排。點地圖上發光的寶石、或用任何方式選到那一站（找你的站、通勤、這個時段最忙），就會解鎖。收集進度只存在這個瀏覽器。
      </p>
      {n > 0 && (
        <div className="card-actions">
          <button type="button" className="card-action badge-reset" onClick={() => resetBadges(stations.month)}>
            重新收集
          </button>
        </div>
      )}
    </CardFrame>
  );
}

/**
 * 車站卡（與通勤卡）上的徽章橫幅：這站是得主而且找到了才出（搭乘停靠時還沒找到的不洩漏答案）。
 * show＝fresh：只在剛剛在這站解鎖時出，寫「解鎖徽章」、彈一下（減少動態時淡入，時長 token 歸零＝直接出現）——車站卡放在答案下面、
 * 通勤卡放在內容後面；show＝found：之前就找到的，一行小字「徽章：…」（車站卡放在個性下面，不佔摘要高度）。
 * 「看收集冊 ›」打開收集冊（取代這張卡）。
 */
export function BadgeBanner({ stations, station, show }: { stations: StationIndex; station: string; show: "fresh" | "found" }) {
  const { winners, found, n, total } = useBadgeProgress(stations);
  const unlock = useUnlock();
  const still = useView((s) => s.still);
  const here = winners.filter((w) => w.station === station && found.includes(w.id));
  const fresh = unlock?.station === station;
  if (!here.length || (show === "fresh") !== fresh) return null;
  if (show === "found")
    return (
      <p className="badge-note">
        <GemIcon />
        <span>
          <b>徽章：{here.map((w) => w.title).join("、")}</b>　{here.map((w) => w.fact).join(" ")}
        </span>
        <button type="button" className="badge-banner-go" onClick={openBadges}>
          看收集冊 ›
        </button>
      </p>
    );
  return (
    <div className="badge-banner" data-new="" data-calm={still ? "" : undefined} role="status">
      <GemIcon />
      <div className="t">
        <b>解鎖徽章：{here.map((w) => w.title).join("、")}</b>
        {here.map((w) => (
          <span key={w.id}>{w.fact}</span>
        ))}
        <button type="button" className="badge-banner-go" onClick={openBadges}>
          找到 {n}／{total} 個・看收集冊 ›
        </button>
      </div>
    </div>
  );
}
