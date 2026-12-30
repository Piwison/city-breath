// 分享連結的還原（AD-16、3.15；6.9 從 ScenePage 拆出來）：開場先照網址停在那一刻，資料到了再開連結裡的那張卡，
// 然後才開始把畫面狀態寫回網址、接手機的返回鍵。連結怎麼判斷在 state/url.ts 的 planLink（純函式），這裡只照結果做。
import { useEffect, useRef, useState } from "react";
import { BAD_LINK, staleLink } from "../share/LinkNotice";
import { watchBack } from "../state/back";
import { pickHour, startClock } from "../state/clock";
import { canRide, restoreRide, setRideRoute } from "../state/ride";
import { clearViewQuery, parseQuery, planLink, syncUrl, type ParsedQuery } from "../state/url";
import { getView, restoreCommute, restoreSelection, setDayType, setMonth } from "../state/view";
import type { HomeData } from "./homeData";

/**
 * notice：連結有問題時要給使用者看的一句話（看不懂、或月份換了）；沒有是 null。
 * goHome：離開搭乘、回到全景（手機的返回鍵退到搭乘那一層時用），要是固定的函式。
 */
export function useSharedLink(data: HomeData | undefined, reduced: boolean, goHome: () => void) {
  // 開場讀網址（AD-16）：停在網址的時刻與日型；任一鍵不合法就照常從清晨播放（資料到了再退回全景並說明）。
  // 區與站要等資料載入後才查得到在不在（下一個 effect）；網址的寫回（syncUrl）也等還原完才開始，免得先把區與站洗掉。
  const link = useRef<ParsedQuery | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    const q = parseQuery();
    link.current = q;
    const bad = q.invalid.length > 0;
    if (q.state.dayType && !bad) setDayType(q.state.dayType);
    // 通勤卡的連結（4.2）：停在通勤的時段（hour 與 at 由同一份狀態寫出，通常相同；手改過時以 at 為準）
    startClock({ hour: bad ? undefined : (q.state.commute?.h ?? q.state.hour), reducedMotion: reduced });
  }, [reduced]);

  // 資料到了：還原連結裡的區與站（開好那張卡、暫停在那一刻），或退回全景並說明（3.15）
  useEffect(() => {
    if (!data) return;
    setMonth(data.month);
    // 搭乘路線（8.6）先登記，連結裡的 ride 才查得到
    setRideRoute(data.ride ? { line: data.ride.line, len: data.ride.len, stops: data.ride.stops } : null);
    const q = link.current ?? parseQuery();
    const plan = planLink(q, {
      months: data.months,
      latest: data.month,
      hasDistrict: (id) => data.districtNames.has(id),
      hasStation: (id) => data.stations.byId.has(id),
      // 環狀線站出站未入檔，不能當迄站（4.1）
      canBeDest: (id) => {
        const i = data.stations.byId.get(id);
        return i !== undefined && data.stations.stations[i].exitsRecorded;
      },
      canRide,
    });
    if (plan.kind === "fallback") {
      // 退回首頁全景：不選區站、照常從清晨播放，網址拿掉看不懂的部分
      restoreSelection(null, null);
      setDayType("weekday");
      if (!getView().playing) startClock({ reducedMotion: reduced });
      clearViewQuery();
      setNotice(BAD_LINK);
    } else if (plan.kind === "restore" && plan.ride) {
      // 搭乘的連結（8.6）：回到同一站、暫停中、車站卡開著
      restoreRide(plan.ride.line, plan.ride.station);
      if (plan.staleMonth) setNotice(staleLink(plan.staleMonth, data.month));
    } else if (plan.kind === "restore") {
      restoreSelection(plan.district, plan.station);
      // 通勤卡（4.2）：起訖與時段一起還原；3.25 起取代車站卡（同一個位置），「‹ 起站」回到起站的車站卡
      if (plan.commute) {
        pickHour(plan.commute.h);
        restoreCommute(plan.commute);
      }
      if (plan.staleMonth) setNotice(staleLink(plan.staleMonth, data.month));
    }
    const stopUrl = syncUrl();
    // 手機的返回鍵（3.26）：還原完才開始算，連結打開的那張卡不算一層
    const stopBack = watchBack(goHome);
    return () => {
      stopBack();
      stopUrl();
    };
  }, [data, reduced, goHome]);

  return { notice, closeNotice: () => setNotice(null) };
}
