// 跟著畫面狀態做事、自己不畫東西的兩個元件（6.9 從 ScenePage 拆出來）：徽章解鎖、分頁標題。
import { useEffect, useMemo } from "react";
import { cityBadges } from "../data/badges";
import type { StationIndex } from "../data/views";
import { noteSelection } from "../state/badges";
import { cardOf } from "../state/cards";
import { commuteReady, getView, useView } from "../state/view";
import type { HomeData } from "./homeData";
import { pageTitle } from "./pageTitle";
import { playSfx } from "./sfx";

/**
 * 城市徽章的解鎖（8.3）：畫面狀態裡選到的站（車站卡、通勤卡起訖）換了就看一次，得主站就解鎖（state/badges.ts）。
 * 音效開著時響一聲（只在使用者選了站之後；打開網站時音效一定是關的，所以分享連結還原的卡不會出聲）。
 */
export function BadgeWatch({ month, stations }: { month: string; stations: StationIndex }) {
  const winners = useMemo(() => cityBadges(stations.stations), [stations]);
  const station = useView((s) => s.station);
  const route = useView((s) => (commuteReady(s.commute) ? `${s.commute.o}>${s.commute.d}` : null));
  const riding = useView((s) => s.ride !== null);
  useEffect(() => {
    const u = noteSelection(month, winners, getView());
    if (u) playSfx("gem", getView().sound);
  }, [month, winners, station, route, riding]);
  return null;
}

/** 分頁標題跟著開著的卡（pageTitle.ts）。晚一步寫：返回用的那筆瀏覽紀錄（state/back.ts）先加好，前一筆才留著前一個標題。 */
export function PageTitle({ data }: { data: HomeData }) {
  const title = useView((s) =>
    pageTitle(
      cardOf(s),
      (id) => data.stations.stations[data.stations.byId.get(id) ?? -1]?.display ?? "",
      (id) => data.districtNames.get(id) ?? "",
      s.ride && (data.lineNames.get(s.ride.line) ?? ""),
    ),
  );
  useEffect(() => {
    const timer = setTimeout(() => (document.title = title), 0);
    return () => clearTimeout(timer);
  }, [title]);
  return null;
}
