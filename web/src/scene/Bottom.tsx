// 畫面下方的那一塊（6.9 從 ScenePage 拆出來）：首頁底座，或唯一的一張卡。開哪一張只看 state/cards.ts 的 cardOf。
import { useEffect, useRef, type ReactNode } from "react";
import { AimCard } from "../card/AimCard";
import { BadgeBanner, BadgeCard } from "../card/BadgeCard";
import { CardSwap } from "../card/CardFrame";
import { CommuteCard } from "../card/CommuteCard";
import { CrownCard } from "../card/CrownCard";
import { DistrictCard } from "../card/DistrictCard";
import { StationCard } from "../card/StationCard";
import { useMeta } from "../data/useMeta";
import { startSearch } from "../find/StationSearch";
import { cardKey, cardOf } from "../state/cards";
import { canRide, startRide } from "../state/ride";
import { closeCard, commuteBack, commutePanel, openBadges, setMenu, setSearching, useView } from "../state/view";
import type { LegendLink } from "./FlowLegend";
import { HomeDeck } from "./HomeDeck";
import { RIDE_LINE, type HomeData } from "./homeData";

/**
 * 首頁的通勤卡（4.2）：meta.json 用到才載（分享卡頁尾）；換了起訖就重開一張。
 * 3.25：和車站卡同一個位置換面，「‹ 起站」回到起站的車站卡，× 整張關（鏡頭留在原地，決定 6）。
 */
function SceneCommuteCard({ data, commute }: { data: HomeData; commute: { o: string; d: string; h: number } }) {
  const meta = useMeta(data.month);
  const oi = data.stations.byId.get(commute.o);
  const origin = oi === undefined ? "" : data.stations.stations[oi].display;
  return (
    <CommuteCard
      commute={commute}
      month={data.month}
      stations={data.stations.stations}
      byId={data.stations.byId}
      meta={meta.status === "ok" ? meta.meta : undefined}
      back={{ label: origin, onClick: commuteBack }}
      onClose={closeCard}
      // 城市徽章（8.3）：起站或迄站剛剛解鎖時的橫幅
      badge={
        <>
          <BadgeBanner stations={data.stations} station={commute.o} show="fresh" />
          <BadgeBanner stations={data.stations} station={commute.d} show="fresh" />
        </>
      }
    />
  );
}

/**
 * 下方：沒選東西時是首頁底座（3.24：時間軸＋三條路）；其他時候是唯一的一張卡（3.25，state/cards.ts cardOf）：
 * 行政區卡、車站卡、瞄準列（車站卡縮成一條）、其他站搜尋或通勤卡，都在同一個位置換面（CardSwap：不重播進場）。
 */
export function Bottom({ data, legend, calm }: { data?: HomeData; legend: LegendLink; calm: boolean }) {
  const district = useView((s) => s.district);
  const station = useView((s) => s.station);
  const commute = useView((s) => s.commute);
  const ride = useView((s) => s.ride);
  const riding = ride !== null;
  const about = useView((s) => s.about !== null);
  // 首頁的暫時 UI（3.24）：搜尋面板、更多清單開不開（state/view.ts，不進網址、不保存）
  const searching = useView((s) => s.searching);
  const menu = useView((s) => s.menu);
  const crown = useView((s) => s.crown);
  const badges = useView((s) => s.badges);
  const card = cardOf({ district, station, commute, ride, crown, badges });
  const key = cardKey(card);
  // 上一張卡被這一張取代＝換面（掛上時讀一次）
  const prev = useRef<string | null>(null);
  const swap = prev.current !== null && key !== null && prev.current !== key;
  useEffect(() => {
    prev.current = key;
  }, [key]);
  let node: ReactNode = null;
  if (data && card.kind === "commute") node = <SceneCommuteCard key={key} data={data} commute={card} />;
  else if (data && card.kind === "aim")
    node = <AimCard key={key} o={card.o} stage={card.stage} stations={data.stations} search={data.search} riding={riding} calm={calm} />;
  else if (data && card.kind === "station")
    node = (
      <StationCard
        key={key}
        id={card.id}
        stations={data.stations}
        source={data.flows}
        lineNames={data.lineNames}
        districtNames={data.districtNames}
        // 從行政區卡進來回到那一區；從「這個時段最忙」點進來回到前 3 名（8.2）；從收集冊點進來回到收集冊（8.3）
        backTo={district ? data.districtNames.get(district) : crown ? "這個時段最忙" : badges ? "城市徽章" : undefined}
        // 這站拿到的城市徽章（8.3）：剛剛解鎖時答案下面一條橫幅；之前就找到的在個性下面一行小字
        badge={<BadgeBanner stations={data.stations} station={card.id} show="fresh" />}
        badgeNote={<BadgeBanner stations={data.stations} station={card.id} show="found" />}
        // 搭乘中流向不畫（8.6），卡底的緞帶圖例也不放
        legend={riding ? undefined : legend}
        // 板南線車站卡的「搭這條線」（8.6）：這站在搭乘路線上、還沒在搭
        rideLine={!riding && canRide(RIDE_LINE, card.id) ? RIDE_LINE : undefined}
        onRide={() => startRide(card.id, calm)}
      />
    );
  else if (data && card.kind === "crown") node = <CrownCard key={key} stations={data.stations} source={data.flows} />;
  else if (data && card.kind === "badges") node = <BadgeCard key={key} stations={data.stations} />;
  else if (data && card.kind === "district")
    node = (
      <DistrictCard
        key={key}
        id={card.id}
        flows={data.flowsFile}
        districts={data.districts}
        source={data.flows}
        stations={data.stations}
        legend={legend}
      />
    );
  if (node) return <CardSwap.Provider value={swap}>{node}</CardSwap.Provider>;
  // 搭乘行進中：沒有卡片、沒有時間軸（先玩，再給資訊）
  if (riding) return null;
  return (
    <HomeDeck
      month={data?.month}
      source={data?.flows}
      stations={data?.stations}
      legend={legend}
      rideReady={!!data?.ride}
      findReady={!!data}
      onRide={() => startRide(undefined, calm)}
      onFind={() => startSearch(() => setSearching(true))}
      onBadges={openBadges}
      menu={menu}
      onMenu={setMenu}
      // 搜尋面板、通勤面板（還在選起訖）、關於（3.17）蓋著時收起底座
      hidden={searching || commutePanel(commute) || about}
    />
  );
}
