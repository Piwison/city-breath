// 首頁：微縮城市場景（畫布）、貼在場景上的字、上方名牌、下方底座或唯一的一張卡。這個檔只負責把它們擺在一起：
//
//   homeData.ts       最新月份的五個資料檔 → 場景與卡片用的樣子
//   World.tsx         畫布與每一層（地形、軌道、流向、站、皇冠、寶石、雲、鏡頭……），掛載順序＝更新順序
//   overlays.ts       畫布內外共用、不經 React 的物件（標籤位置、點擊判斷、鏡頭按鈕）
//   Bottom.tsx        下方：首頁底座（HomeDeck.tsx）或小卡（state/cards.ts 的 cardOf 決定哪一張）
//   RideControls.tsx  搭乘中的暫停、下一站、下車
//   useSharedLink.ts  分享連結的還原、寫回網址、手機的返回鍵
//   useSafeArea.ts    介面佔掉多少畫面（標籤讓路）
//   HomeWatch.tsx     徽章解鎖、分頁標題
//   scene.css         css/ 底下一個元件一個檔，依層疊順序引入
//
// 畫面狀態都在 state/（AD-16）；這裡沒有自己的狀態，只有開場時決定一次的條件（WebGL、減少動態、效能面板）。
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { About } from "../about/About";
import { cityBadges } from "../data/badges";
import { ErrorScreen } from "../error/ErrorScreen";
import { FindStation } from "../find/FindStation";
import { LinkNotice } from "../share/LinkNotice";
import { cardOf } from "../state/cards";
import { leaveRide, pauseRide } from "../state/ride";
import { setService } from "../state/service";
import { perfDebug } from "../state/url";
import { setMenu, setSearching, useView } from "../state/view";
import { Bottom } from "./Bottom";
import { CommuteLayer } from "./Commute";
import { CrownMarker, CrownPlate } from "./Crown";
import { DistrictKeys } from "./DistrictKeys";
import { DistrictLabelLayer } from "./DistrictLabels";
import { FlowLabelLayer } from "./Flows";
import { GemMarkers } from "./Gems";
import { RecenterButton } from "./HomeDeck";
import { BadgeWatch, PageTitle } from "./HomeWatch";
import { useHomeData } from "./homeData";
import { createOverlays } from "./overlays";
import { PerfPanel } from "./perf";
import { PeriodToast } from "./PeriodToast";
import { RideControls } from "./RideControls";
import { SceneBoundary, SceneFallback } from "./SceneFallback";
import { SleepHint } from "./SleepHint";
import { StationLabelLayer } from "./Stations";
import { useSafeArea } from "./useSafeArea";
import { useSharedLink } from "./useSharedLink";
import { hasWebGL, prefersReducedMotion } from "./webgl";
import { World } from "./World";
import "./scene.css";

export default function ScenePage() {
  const [webgl] = useState(hasWebGL);
  const [reduced] = useState(prefersReducedMotion);
  const [perf] = useState(() => perfDebug());
  const [overlays] = useState(createOverlays);
  const { data, error } = useHomeData(webgl);
  const showLabels = useView((s) => s.layers.label);
  // 有小卡開著（3.25 起同一時間只會有一張）
  const cardOpen = useView((s) => cardOf(s).kind !== "none");
  const sheet = useView((s) => s.sheet);
  const riding = useView((s) => s.ride !== null);
  const still = useView((s) => s.still);
  const searching = useView((s) => s.searching);
  const menu = useView((s) => s.menu);
  const aboutOpen = useView((s) => s.about !== null);
  const calm = reduced || still;
  const main = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);

  // 開卡、上車就把更多清單翻回來（3.24）
  useEffect(() => {
    if (cardOpen || riding) setMenu(false);
  }, [cardOpen, riding]);

  /** 離開搭乘、回到全景（減少動態時直接切換），一天的播放維持暫停：「回到首頁」與手機的返回都走這裡 */
  const goHome = useCallback(() => {
    leaveRide();
    overlays.camera.home?.();
  }, [overlays]);
  const { notice, closeNotice } = useSharedLink(data, reduced, goHome);
  useSafeArea({ main, top, dock }, overlays.board, [cardOpen, sheet, data, riding, searching]);

  // 營運時段（3.4）：停駛只看流向資料（AD-5）、第一班車看官方班距；場景與提示從 state/service.ts 讀
  useEffect(() => {
    if (!data) return;
    setService({ isOpen: data.flows.operating, headway: data.headway });
    return () => setService(null);
  }, [data]);

  if (!webgl) return <SceneFallback />;
  // 資料載入失敗或斷線（6.5）：整頁錯誤畫面＋「再試一次」（收起品牌載入畫面也在裡面）；不支援 WebGL 由 SceneFallback 收
  if (error) return <ErrorScreen detail={error} />;

  return (
    <main ref={main} className="scene-page">
      {/* 品牌載入畫面收起後，畫面上沒有網站名（在「關於」裡）；標題層級留給螢幕閱讀器 */}
      <h1 className="sr-only">城市呼吸：台北捷運的一天，每小時誰去了哪</h1>
      {data && <PageTitle data={data} />}
      <SceneBoundary>
        {data && <World data={data} reduced={reduced} overlays={overlays} perf={perf} />}
      </SceneBoundary>
      {/* 貼在場景上的字與定位點：位置由畫布裡的同名元件每格寫 */}
      {data && <DistrictLabelLayer view={data.view} els={overlays.labels} visible={showLabels && !riding} />}
      {data && <StationLabelLayer index={data.stations} link={overlays.stations} />}
      {data && <FlowLabelLayer els={overlays.flowLabels} />}
      {data && <CommuteLayer index={data.stations} link={overlays.commute} />}
      {data && <CrownMarker link={overlays.crown} />}
      {data && <GemMarkers winners={cityBadges(data.stations.stations)} link={overlays.gems} />}
      {data && <BadgeWatch month={data.month} stations={data.stations} />}
      {/* 搭乘中不出時段名與停駛提示（行進中不給說明，8.6） */}
      {data && !riding && <PeriodToast source={data.flows} />}
      {data && !riding && <SleepHint />}
      {data && perf && (
        <Suspense fallback={null}>
          <PerfPanel />
        </Suspense>
      )}
      <div ref={top} className="scene-top">
        {/* 3.24 起上方不放按鈕（都收進底座的「⋯更多」）；只剩打開的連結有問題時的說明 */}
        {notice && <LinkNotice text={notice} onClose={closeNotice} />}
        {/* 第二排：這個時段最忙（8.2，決定 2）；只在首頁（沒開卡、沒在搭乘），點了開前 3 名的卡 */}
        {data && <CrownPlate index={data.stations} />}
      </div>
      {/* 搭乘中碰到卡片（停靠時的車站卡）＝暫停搭乘：讀卡時卡片不會因為出發而收起 */}
      <div ref={dock} onPointerDownCapture={riding ? pauseRide : undefined}>
        <Bottom data={data} legend={overlays.legend} calm={calm} />
        {/* 回到全景（3.24）：只在鏡頭動過或選了東西時，貼在底座或小卡右上方；更多清單、搜尋面板開著時不出 */}
        {data && <RecenterButton hidden={menu || searching || aboutOpen} onHome={() => overlays.camera.home?.()} />}
        {/* 搜尋與通勤面板（4.1）：按鈕在底座（3.24）；停靠時從車站卡打開的通勤面板照常 */}
        <FindStation
          model={data?.search}
          stations={data?.stations.stations}
          month={data?.month}
          open={searching}
          onOpenChange={setSearching}
        />
        {/* 關於與資料來源（3.17）：更多清單的第一項或卡底的來源連結打開，蓋在底座或小卡上面 */}
        {data && (
          <About month={data.month} basemap={data.aboutBasemap} stations={data.stations.stations} districts={data.districts.districts} />
        )}
      </div>
      {/* 鍵盤選行政區（6.5）：Tab 順序在底座之後，Tab 到才出現；搭乘中、搜尋與關於蓋著時不出 */}
      {data && !riding && !searching && !aboutOpen && <DistrictKeys districts={data.view.districts} />}
      {data && riding && <RideControls data={data} calm={calm} onHome={goHome} />}
    </main>
  );
}
