// 首頁的資料（6.9 從 ScenePage 拆出來）：最新月份的五個檔載好、檢查月份一致，整理成場景與卡片直接能用的樣子。
// 只在這裡載首頁資料；其他檔（起訖分片、meta、車站類型）由用到的卡片自己載（AD-6）。
import { useEffect, useState } from "react";
import type { AboutBasemap } from "../about/About";
import { loadBasemap, loadDistrictFlows, loadDistricts, loadMonths, loadStations } from "../data/load";
import { searchModel, type SearchModel } from "../data/stationSearch";
import type { BasemapFile, DistrictFlowsFile, DistrictsFile, LineId } from "../data/types";
import { baseView, flowSource, stationIndex, type BaseView, type FlowSource, type StationIndex } from "../data/views";
import { plinthBox, type PlinthBox } from "./Plinth";
import { buildRidePath, type RidePath } from "./ridePath";

/** 搭乘模式第 0 期只開板南線（8.6）。 */
export const RIDE_LINE: LineId = "BL";

export interface HomeData {
  view: BaseView;
  flows: FlowSource;
  flowsFile: DistrictFlowsFile;
  districts: DistrictsFile;
  stations: StationIndex;
  lineNames: Map<LineId, string>;
  /** 行政區代碼 → 名稱（車站卡的所在區、去哪幾區） */
  districtNames: Map<string, string>;
  box: PlinthBox;
  month: string;
  /** 官方班距（第一班車約幾點，3.4） */
  headway: BasemapFile["headway"];
  /** months.json 列的所有月份（分享連結的月份檢查，3.15） */
  months: string[];
  /** 「找你的站」的搜尋模型（4.1：依路線分組、站序照路線） */
  search: SearchModel;
  /** 搭乘模式（8.6）：板南線的真實軌道路徑與停靠站；建不出來是 null（不出搭乘入口） */
  ride: RidePath | null;
  /** 「關於」（3.17）用的 basemap.json 部分：來源、附註、路線名與班距 */
  aboutBasemap: AboutBasemap;
}

async function loadHome(): Promise<HomeData> {
  const { latest, months } = await loadMonths();
  const [basemap, districts, flows, stations] = await Promise.all([loadBasemap(), loadDistricts(latest), loadDistrictFlows(latest), loadStations(latest)]);
  if (flows.month !== districts.month || stations.month !== districts.month)
    throw new Error("district-flows.json、stations.json 與 districts.json 的月份不同");
  const view = baseView(basemap, districts);
  // 搭乘路徑（8.6）：板南線的真實軌道（不含 approx 直線補段）與這條線的站
  const rideStations = stations.stations.filter((s) => basemap.stationLines[s.id]?.includes(RIDE_LINE));
  return {
    view,
    flows: flowSource(flows),
    flowsFile: flows,
    districts,
    stations: stationIndex(stations, basemap.stationLines),
    lineNames: new Map(basemap.lines.map((l) => [l.id, l.name])),
    districtNames: new Map(districts.districts.map((d) => [d.id, d.name])),
    box: plinthBox(view.bbox),
    month: districts.month,
    headway: basemap.headway,
    months,
    search: searchModel(stations.stations, basemap.stationLines, basemap.lines),
    ride: buildRidePath(view.tracks, RIDE_LINE, rideStations),
    aboutBasemap: { sources: basemap.sources, notes: basemap.notes, lines: basemap.lines, headway: basemap.headway },
  };
}

/** 首頁資料：載好之前 data 是 undefined；失敗時 error 有說明（整頁錯誤畫面）。on＝false（不支援 WebGL）時不載。 */
export function useHomeData(on: boolean): { data?: HomeData; error?: string } {
  const [state, setState] = useState<{ data?: HomeData; error?: string }>({});
  useEffect(() => {
    if (!on) return;
    let alive = true;
    loadHome().then(
      (data) => alive && setState({ data }),
      (e: Error) => alive && setState({ error: e.message }),
    );
    return () => {
      alive = false;
    };
  }, [on]);
  return state;
}
