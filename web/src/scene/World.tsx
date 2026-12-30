// 畫布與場景裡的每一層（6.9 從 ScenePage 拆出來）。掛載順序＝每格更新的順序，有前後關係的地方寫在旁邊的註解：
// 先量縮放，再畫流向，接著站（讀流向標籤佔的位置）、通勤線、皇冠、寶石（讀站珠的位置），區名最後放；影子在所有圖層更新完之後才決定。
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import { NeutralToneMapping } from "three";
import { bootDone } from "../boot";
import { cityBadges } from "../data/badges";
import { pauseRide } from "../state/ride";
import { setMenu, setPlaying, useView } from "../state/view";
import { Blocks } from "./Blocks";
import { CameraRig } from "./CameraRig";
import { Clouds } from "./Clouds";
import { CommuteFx } from "./Commute";
import { Confetti } from "./Confetti";
import { Crown } from "./Crown";
import { Daylight, ShadowGate, type FrameLight } from "./Daylight";
import { DistrictLabelProjector } from "./DistrictLabels";
import { DistrictLift } from "./DistrictLift";
import { ScaleProbe } from "./FlowLegend";
import { Flows } from "./Flows";
import { Gems } from "./Gems";
import type { HomeData } from "./homeData";
import { lifts } from "./lift";
import type { Overlays } from "./overlays";
import { PerfProbe } from "./perf";
import { Plinth } from "./Plinth";
import { QualityGovernor } from "./quality";
import { Rails } from "./Rails";
import { RideCamera } from "./RideCamera";
import { sceneTracks } from "./ridePath";
import { SceneCanvas } from "./SceneCanvas";
import { SelectionCamera, SelectionInput } from "./Selection";
import { Sky } from "./Sky";
import { Stations } from "./Stations";
import { Terrain } from "./Terrain";
import { Trains } from "./Trains";

/** renderer 設定（AD-11）：NeutralToneMapping；不開 preserveDrawingBuffer（AD-17）。物件放模組層，避免每次重繪都重新套用。 */
const GL = { antialias: true, alpha: false, powerPreference: "high-performance", toneMapping: NeutralToneMapping } as const;
const CAMERA = { fov: 38, near: 0.5, far: 900, position: [0, 90, 106] as [number, number, number] };

interface WorldProps {
  data: HomeData;
  /** 減少動態 */
  reduced: boolean;
  overlays: Overlays;
}

function Layers({ data, reduced, overlays }: WorldProps) {
  const { view, flows, stations, headway, box, ride, month } = data;
  const frame = useRef<FrameLight>({ t: -1, lighting: null });
  // 搭乘中不標區名（行進中不給資訊，8.6）
  const showLabels = useView((s) => s.layers.label && s.ride === null);
  // 手機上 2048 的陰影圖太吃記憶體與填充率（AD-6）；短邊 < 600px 用 1024
  const shadowMapSize = useThree((s) => (Math.min(s.size.width, s.size.height) < 600 ? 1024 : 2048));
  const farEdge = useMemo<[number, number, number]>(() => [box.cx, 0, box.cz - box.d / 2], [box]);
  const ids = useMemo(() => view.districts.map((d) => d.id), [view]);
  // 軌道修順；能搭的線和鏡頭走同一條（8.8）
  const tracks = useMemo(() => sceneTracks(view.tracks, ride), [view, ride]);
  // 城市徽章的得主（8.3，data/badges.ts，同一份 stations 只算一次）
  const winners = useMemo(() => cityBadges(stations.stations), [stations]);
  return (
    <>
      <Daylight frame={frame} shadowMapSize={shadowMapSize} />
      <Sky frame={frame} farEdge={farEdge} />
      <Plinth box={box} frame={frame} />
      <Terrain view={view} />
      {/* 選區的抬起與按壓（改 Terrain 的 district-<id> group），軌道、區名、站珠讀同一份高度 */}
      <DistrictLift view={view} reduced={reduced} link={overlays.press} />
      <Rails tracks={tracks} ids={ids} reduced={reduced} />
      {/* 列車（3.14，示意）：在車站之前掛，第一班車的波紋在同一格交給站珠 */}
      <Trains tracks={tracks} headway={headway} ids={ids} reduced={reduced} />
      {/* 先量縮放倍數（緞帶、光點、圖例同一格用），再畫流向；流向標籤先放，區名再避開它們 */}
      <ScaleProbe link={overlays.legend} />
      <Flows
        view={view}
        source={flows}
        stations={stations}
        labels={overlays.flowLabels}
        board={overlays.board}
        scale={overlays.legend}
        reduced={reduced}
      />
      {/* 車站柱（3.1）：站名在流向標籤之後、區名之前放（掛載順序＝useFrame 順序） */}
      <Stations
        view={view}
        index={stations}
        link={overlays.stations}
        board={overlays.board}
        scale={overlays.legend}
        reduced={reduced}
      />
      {/* 拉一條通勤線（3.25）：目標環、通勤弧線、光點；站珠位置在 Stations 之後讀（同一格） */}
      <CommuteFx view={view} index={stations} stations={overlays.stations} link={overlays.commute} board={overlays.board} scale={overlays.legend} reduced={reduced} />
      {/* 這個時段最忙皇冠（8.2）：浮在第一名的站珠上（站珠位置在 Stations 之後讀，同一格） */}
      <Crown view={view} index={stations} stations={overlays.stations} link={overlays.crown} board={overlays.board} reduced={reduced} />
      {/* 城市徽章的寶石與解鎖彩紙（8.3）：浮在得主站的站珠上（站珠位置在 Stations 之後讀，同一格）；皇冠同站時寶石讓到上面 */}
      <Gems view={view} index={stations} stations={overlays.stations} link={overlays.gems} board={overlays.board} winners={winners} month={month} reduced={reduced} />
      <Confetti view={view} index={stations} stations={overlays.stations} link={overlays.gems} reduced={reduced} />
      <Clouds box={box} reduced={reduced} />
      <DistrictLabelProjector view={view} els={overlays.labels} visible={showLabels} board={overlays.board} />
      <CameraRig reduced={reduced} box={box} index={stations} link={overlays.camera} />
      <SelectionInput
        view={view}
        index={stations}
        stations={overlays.stations}
        press={overlays.press}
        board={overlays.board}
        commute={overlays.commute}
        crown={overlays.crown}
        gems={overlays.gems}
      />
      <SelectionCamera view={view} index={stations} board={overlays.board} reduced={reduced} />
      <RideCamera path={ride} view={view} reduced={reduced} />
    </>
  );
}

/** 場景畫出第一格後收起品牌載入畫面（6.2）：再等一個 rAF，確定這一格已經上螢幕。 */
function FirstFrame() {
  const fired = useRef(false);
  useFrame(() => {
    if (fired.current) return;
    fired.current = true;
    requestAnimationFrame(() => bootDone());
  });
  return null;
}

/** 場景：畫布、每一層、畫質調整。碰到場景就暫停播放。perf＝掛上效能探針（?debug=perf）。 */
export function World({ data, reduced, overlays, perf }: WorldProps & { perf: boolean }) {
  return (
    <SceneCanvas
      className="scene-canvas"
      shadows="percentage"
      gl={GL}
      camera={CAMERA}
      label={`臺北盆地的微縮模型：地形、海、河川、綠地、捷運路線、示意的建築與樹、示意的列車（間隔依官方班距）與飄過的雲、依這小時進出人數升降的車站柱（放大或點一區才出現），以及 ${data.month} 各行政區之間人數最多的流向；點一個行政區看這區的人去哪、誰來這裡，放大後可點車站`}
      onPointerDown={() => {
        setPlaying(false);
        // 碰到場景＝更多清單翻回（3.24）
        setMenu(false);
        // 搭乘中碰到場景＝暫停搭乘（和首頁碰到就暫停播放一樣），可以自己看看四周
        pauseRide();
      }}
    >
      <Layers data={data} reduced={reduced} overlays={overlays} />
      {/* 選區時建築與樹跟著區一起彈起（DistrictLift 寫 lifts.ref）；搭乘時軌道兩側走廊裡的沉下去（8.6） */}
      <Blocks view={data.view} month={data.month} reduced={reduced} lift={lifts.ref} corridor={data.ride} />
      <QualityGovernor />
      {/* 影子最後決定：上面的圖層這一格都更新完了 */}
      <ShadowGate />
      <FirstFrame />
      {perf && (
        <Suspense fallback={null}>
          <PerfProbe />
        </Suspense>
      )}
    </SceneCanvas>
  );
}
