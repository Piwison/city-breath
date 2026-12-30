// 點行政區、點站（3.6、3.1）：點擊判斷與選取後的鏡頭。
// 點擊：只有主按鍵、整段按住期間移動都 < 6px、只有一根手指才算點（拖曳、捏合、右鍵中鍵交給鏡頭）。
// 6.5 審查「場景點選」後判斷抽成 tap.ts 的純函式：面板（找你的站、通勤、關於）開著時點場景只收面板；點在流向標籤上
// 不選（標籤底下看不到的站不會被打開）；選了區之後點別區的站，行政區跟著換成那站的區。
// 優先順序：站 > 緞帶 > 區。先看站珠（螢幕距離 22px 內＝手機 44px 的目標；放大或選了區才有可點的站，
// stationRules.ts），緞帶目前不能點（聚焦從行政區卡點，之後加在這一步），再用 raycaster 打 21 區的地塊
// （一個平面陣列、不遞迴，threejs-core-raycaster）；點到空白處關卡。
// 按下時那區微微壓扁、放開彈回（DistrictLift），按在站上時不壓區；Android 輕震。
// 鏡頭：選區飛到那區、選站飛到那站、聚焦一條流向（含車站卡的站對站，3.12）飛到它的中點；減少動態或靜態模式時直接切換。
// 關卡（點空白處或 ×）只關卡片、鏡頭留在原地（產品計畫 v2 決定 6：誤觸不該讓人丟掉正在看的位置）；回全景只靠「回到全景」。
// 手機上目標往南偏，讓主體落在小卡之上（原型 lookAt）。
// 搭乘模式（8.6）：點畫面只暫停搭乘（World.tsx），不選區站、不壓扁區；停靠開卡時鏡頭歸 RideCamera，這裡不飛。
// 拉一條通勤線（3.25，原型 C）：瞄準時目標環（commuteFx.ts 的 CommuteLink.rings，挪開的也算那一站）最優先、再來是站，
// 點到就發射、其他地方＝不找了；通勤卡開著時點別站直接改射。鏡頭：發射時帶到起訖中間，返回車站卡時飛回起站。
// 這個時段最忙皇冠（8.2）：皇冠中心 22px 內（比站珠近時）＝打開「這個時段最忙」卡，排在流向標籤之後、站之前；鏡頭不動。
// 城市徽章的寶石（8.3）：和皇冠同一層，寶石、皇冠、站珠誰近就是誰（tap.ts gemAt）；點寶石＝選那一站（解鎖看選到的站），
// 鏡頭照選站飛過去。收集冊點還沒找到的那一列（state/view.ts 的 gemPeek）：鏡頭飛到那顆寶石附近，不選站。
import type { CameraControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Raycaster, Vector2, type Intersection, type Mesh, type Object3D, type PerspectiveCamera } from "three";
import { useOdShard } from "../data/useOdShard";
import { stationVolume } from "../data/traits";
import type { DayType } from "../data/types";
import { pillarHeight, stationDestinations, type BaseView, type StationIndex } from "../data/views";
import {
  cancelAim,
  clearCommute,
  closeCard,
  commuteReady,
  dismissPanels,
  getView,
  launchCommute,
  openCrown,
  panelOpen,
  refuseAim,
  selectDistrict,
  selectStation,
  setAimStage,
  setAway,
  useView,
} from "../state/view";
import type { CommuteLink } from "./commuteFx";
import type { CrownLink } from "./Crown";
import type { GemLink } from "./Gems";
import type { LabelBoard } from "./DistrictLabels";
import type { PressLink } from "./DistrictLift";
import { DOCK_LANDSCAPE, dockWidth } from "./dock";
import { frameArgs, type Spot } from "./framing";
import { liftTarget } from "./lift";
import { beadHeight, type StationLink } from "./Stations";
import { project } from "./projection";
import { crownWins, gemAt, inRects, isPrimaryPress, nearestSpot, STATION_HIT_PX, tapResult, TAP_SLOP } from "./tap";

export { nearestSpot, STATION_HIT_PX, TAP_SLOP };

export function SelectionInput({
  view,
  index,
  stations,
  press,
  board,
  commute,
  crown,
  gems,
}: {
  view: BaseView;
  index: StationIndex;
  stations: StationLink;
  press: PressLink;
  board: LabelBoard;
  commute: CommuteLink;
  crown: CrownLink;
  gems: GemLink;
}) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);

  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const ndc = new Vector2();
    const hits: Intersection<Object3D>[] = [];
    let targets: Object3D[] = [];
    const meshes = () => {
      if (targets.length === view.districts.length && targets.every((m) => m.parent?.parent)) return targets;
      const { scene } = get();
      targets = view.districts.flatMap((d) => {
        const g = scene.getObjectByName(`district-${d.id}`);
        // 每區的地塊＝會投影的那個 mesh（薄片＋台地合成）；河川、綠地不擋
        const m = g?.children.find((c) => (c as Mesh).isMesh && c.castShadow);
        if (!m) return [];
        m.userData.district = d.id;
        return [m];
      });
      return targets;
    };
    const districtAt = (e: PointerEvent): string | null => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, get().camera);
      hits.length = 0;
      ray.intersectObjects(meshes(), false, hits);
      return (hits[0]?.object.userData.district as string | undefined) ?? null;
    };
    const stationDistrict = (id: string | null) => {
      const i = id === null ? undefined : index.byId.get(id);
      return i === undefined ? null : index.stations[i].district;
    };
    // 環狀線站出站未入檔，不能當迄站（url.ts planLink 的 canBeDest 同一條）
    const canBeDest = (id: string) => {
      const i = index.byId.get(id);
      return i !== undefined && index.stations[i].exitsRecorded;
    };

    // 按著的手指（pointerId）：放開可能發生在畫面外，所以放開與取消聽 window
    const active = new Set<number>();
    // 這一次按下：只記主按鍵（右鍵、中鍵、Ctrl／⌘＋點是轉動與縮放鏡頭，審查 M2）；move＝整段按住期間的最大位移（M3）
    let down: { pointer: number; x: number; y: number; id: string | null; move: number } | null = null;
    const release = () => {
      if (down?.id) press.press?.(down.id, false);
      down = null;
    };
    const onDown = (e: PointerEvent) => {
      active.add(e.pointerId);
      if (getView().ride) return;
      if (active.size > 1) {
        release();
        return;
      }
      if (!isPrimaryPress(e)) return;
      // 按在可點的站上：之後放開會選站，不壓扁後面的區；面板開著時這一下只收面板，也不壓扁
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // 瞄準時（3.25）點哪裡都不選區，也不壓扁
      const quiet =
        panelOpen() ||
        !!getView().commute?.aim ||
        inRects(board.rects, x, y) ||
        nearestSpot(stations.spots, x, y) !== null ||
        crownWins(crown.spot, stations.spots, x, y) ||
        gemAt(gems.spots, crown.spot, stations.spots, x, y) !== null;
      const id = quiet ? null : districtAt(e);
      down = { pointer: e.pointerId, x: e.clientX, y: e.clientY, id, move: 0 };
      if (id) press.press?.(id, true);
    };
    const onMove = (e: PointerEvent) => {
      const d = down;
      if (!d || e.pointerId !== d.pointer) return;
      d.move = Math.max(d.move, Math.hypot(e.clientX - d.x, e.clientY - d.y));
      // 開始拖曳（平移鏡頭）：起手那一區彈回，不像被選了（審查 L1）
      if (d.move > TAP_SLOP && d.id) {
        press.press?.(d.id, false);
        d.id = null;
      }
    };
    const onUp = (e: PointerEvent) => {
      active.delete(e.pointerId);
      const d = down;
      if (d && e.pointerId !== d.pointer) return;
      release();
      if (!d) return;
      const v = getView();
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // 1. 站：spots 只有這一格點得到的站（放大、選中的區、已選站），手指在站珠 22px 內就算點站
      const sid = nearestSpot(stations.spots, x, y);
      const c = v.commute;
      const aiming = c?.aim && c.o !== null ? { o: c.o } : null;
      // 寶石（8.3）：比皇冠、別站的站珠近才算；皇冠只在寶石沒贏時才算（瞄準、通勤卡時兩個都不畫，spots 是空的）
      const gem = gemAt(gems.spots, crown.spot, stations.spots, x, y);
      const result = tapResult({
        riding: v.ride !== null,
        primary: true,
        maxMove: Math.max(d.move, Math.hypot(e.clientX - d.x, e.clientY - d.y)),
        onCanvas: e.target === el,
        panelOpen: panelOpen(v),
        onLabel: inRects(board.rects, x, y),
        station: sid,
        stationDistrict: stationDistrict(sid),
        districtAt: () => districtAt(e),
        current: { district: v.district, station: v.station, commute: v.commute !== null },
        aim: aiming,
        route: commuteReady(c) ? { o: c.o, d: c.d } : null,
        ring: aiming ? nearestSpot(commute.rings, x, y) : null,
        canBeDest,
        // 皇冠在瞄準、通勤卡時不畫（spot 是 null），這裡照樣只看畫面上的位置
        crown: !gem && crownWins(crown.spot, stations.spots, x, y),
        gem,
        gemDistrict: stationDistrict(gem),
      });
      switch (result.kind) {
        case "launch":
          navigator.vibrate?.(6);
          launchCommute(result.id);
          return;
        case "refuse":
          // 瞄準列抖一下＋輕震＋說明（AimCard 看 commute.refused）
          refuseAim(result.id);
          return;
        case "cancelAim":
          // 其他站搜尋展開時先退回瞄準列；瞄準列時回到車站卡
          if (c?.aim === "search") setAimStage("bar");
          else cancelAim();
          return;
        case "dismiss":
          dismissPanels();
          return;
        case "crown":
          // 這個時段最忙（8.2）：開前 3 名的卡（取代開著的卡）；鏡頭不動
          navigator.vibrate?.(6);
          openCrown();
          return;
        case "station":
          navigator.vibrate?.(6);
          // 通勤卡（4.2）蓋在車站卡上：點地圖就收起通勤，露出點到的那張卡
          clearCommute();
          selectStation(result.id, result.district);
          return;
        case "district":
          navigator.vibrate?.(6);
          clearCommute();
          selectDistrict(result.id);
          return;
        case "back":
          navigator.vibrate?.(6);
          clearCommute();
          selectStation(null);
          return;
        case "close":
          closeCard();
          return;
        case "none":
          return;
      }
    };
    const onCancel = (e: PointerEvent) => {
      active.delete(e.pointerId);
      if (!down || e.pointerId === down.pointer) release();
    };
    el.addEventListener("pointerdown", onDown);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onCancel);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onCancel);
    };
  }, [gl, get, view, index, stations, press, board, commute, crown, gems]);
  return null;
}

/**
 * 原型 lookAt：鏡頭朝北、俯視；手機（直式）拉遠 1.4 倍、目標往南偏，主體落在小卡之上。
 * side：小卡靠右時主體要往左讓多少（單位＝鏡頭距離的倍數，sideShift）。
 */
export function lookAtArgs(x: number, z: number, d: number, narrow: boolean, side = 0): [number, number, number, number, number, number] {
  const dd = d * (narrow ? 1.4 : 1);
  const tx = x + dd * side;
  const tz = side ? z : z + dd * (narrow ? 0.2 : 0.08);
  return [tx, dd * 0.72, tz + dd * 0.7, tx, 0, tz];
}

/** 小卡靠右（dock.ts）：主體往左讓半張卡，落在看得見的範圍正中間；小卡在下方時是 0。 */
export const sideShift = (size: { width: number; height: number }, fovDeg: number) =>
  (dockWidth(size) / 2) * ((2 * Math.tan((fovDeg * Math.PI) / 360)) / Math.max(1, size.height));

/** 拉線時畫面上下左右留給介面的 px：瞄準列（--sheet-bar 184）＋「回到全景」一排；上方與兩側留一點，目標環（半徑 13）不貼邊。 */
const AIM_WINDOW = { top: 44, bottom: 262, side: 36 };
/**
 * 同上，小卡靠右時：下方只剩「回到全景」，右邊讓給卡片。上方有連結說明時（safeTop，useSafeArea.ts 量的）讓到它下面：
 * 目標環要離安全區 12px 以上才畫（commuteFx.ts ringVisible）。
 */
export const aimWindow = (size: { width: number; height: number }, safeTop: number) => {
  const right = dockWidth(size);
  const low = size.height <= DOCK_LANDSCAPE.maxHeight;
  const w = right ? { top: low ? 32 : 80, bottom: low ? 72 : 90, side: low ? 36 : 60, right } : AIM_WINDOW;
  return { width: size.width, height: size.height, ...w, top: Math.max(w.top, safeTop + 14) };
};

/**
 * 瞄準時要看得到的點：每一站的站珠，柱子收起與長出來兩種高度都算（鏡頭拉遠到全城那麼遠時柱子會收起；目標環畫在站珠上，
 * 比地面高 20–30px，只算地面的話，上緣的環會被切掉）。
 */
export function aimSpots(view: BaseView, index: StationIndex, ids: readonly number[], dayType: DayType, hour: number, district: string | null): Spot[] {
  return ids.flatMap((i): Spot[] => {
    const s = index.stations[i];
    const [x, z] = project(s.lon, s.lat);
    const pillar = pillarHeight(stationVolume(s, dayType, hour).value, index.peak) ?? 0;
    const lift = liftTarget(district, s.district);
    return [
      [x, z, beadHeight(view, s, 0) + Math.min(0, lift)],
      [x, z, beadHeight(view, s, pillar) + Math.max(0, lift)],
    ];
  });
}

export function SelectionCamera({ view, index, board, reduced }: { view: BaseView; index: StationIndex; board: LabelBoard; reduced: boolean }) {
  const controls = useThree((s) => s.controls) as unknown as CameraControls | null;
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aspect = size.width / Math.max(1, size.height);
  const district = useView((s) => s.district);
  const station = useView((s) => s.station);
  const focus = useView((s) => s.focus);
  const still = useView((s) => s.still);
  // 通勤卡（3.25）：起訖（換了迄站＝改射，鏡頭再帶一次）
  const route = useView((s) => (commuteReady(s.commute) ? `${s.commute.o}>${s.commute.d}` : null));
  // 收集冊點還沒找到的那一列（8.3）：飛到那顆寶石附近
  const peek = useView((s) => s.gemPeek);
  const calm = reduced || still;
  // 拉一條通勤線（3.27）：起站與這一小時最常去的五站（目標環）都帶進畫面，號碼和瞄準列對得起來
  const aim = useView((s) => (s.commute?.aim === "bar" && !commuteReady(s.commute) ? s.commute.o : null));
  const od = useOdShard(index.month, aim);
  const targets = useMemo(() => {
    const oi = aim === null ? undefined : index.byId.get(aim);
    if (oi === undefined || od.status !== "ok") return null;
    const { hour, dayType } = getView();
    const dest = stationDestinations(od.shard, oi, dayType, hour);
    if (!dest.operating || dest.top.length === 0) return null;
    return aimSpots(view, index, [oi, ...dest.top.map((d) => d.index)], dayType, hour, getView().district);
    // 瞄準中換不了時段；只在開始瞄準、分片到了時算一次
  }, [aim, od, index, view]);
  // 每區的中心與大小（場景單位；界線經 project()，AD-12）
  const boxes = useMemo(
    () =>
      new Map(
        view.districts.map((d) => {
          let x0 = Infinity;
          let x1 = -Infinity;
          let z0 = Infinity;
          let z1 = -Infinity;
          for (const poly of d.polygon)
            for (const ring of poly)
              for (const [lon, lat] of ring) {
                const [x, z] = project(lon, lat);
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x);
                z0 = Math.min(z0, z);
                z1 = Math.max(z1, z);
              }
          const [cx, cz] = project(d.centroid[0], d.centroid[1]);
          return [d.id, { cx, cz, size: Math.max(x1 - x0, z1 - z0) }];
        }),
      ),
    [view],
  );
  useEffect(() => {
    if (!controls || getView().ride) return;
    const narrow = aspect < 0.8;
    const side = sideShift(size, camera.fov);
    const fly = (x: number, z: number, d: number) => {
      void controls.setLookAt(...lookAtArgs(x, z, d, narrow, side), !calm);
      // 鏡頭離開了開場構圖：關卡後鏡頭留在原地（決定 6），「回到全景」照樣出現（3.24）
      setAway(true);
    };
    const at = (id: string) => {
      const i = index.byId.get(id);
      return i === undefined ? null : project(index.stations[i].lon, index.stations[i].lat);
    };
    // 發射（3.25）：鏡頭帶到起訖中間（原型 C 的「鏡頭帶過去」）；車站卡點了一個目的地（3.12）：飛到那條站對站緞帶的中點（原型 flyToArc）
    const [fromId, toId] = route?.split(">") ?? focus?.split(">") ?? [];
    const a = fromId && (route || (station && fromId === station)) ? at(fromId) : null;
    const b = a && toId ? at(toId) : null;
    if (targets) {
      void controls.setLookAt(...frameArgs(targets, aimWindow(size, board.safeTop), camera.fov, 42, 170), !calm);
      setAway(true);
    } else if (a && b) {
      const span = Math.hypot(a[0] - b[0], a[1] - b[1]);
      fly((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(42, span * 2.1));
    } else if (station) {
      const i = index.byId.get(station);
      if (i !== undefined) {
        const [x, z] = project(index.stations[i].lon, index.stations[i].lat);
        fly(x, z, 42);
      }
    } else if (focus) {
      const [from, to] = focus.split(">");
      const a = boxes.get(from);
      const b = boxes.get(to);
      if (a && b && from !== to) {
        const span = Math.hypot(a.cx - b.cx, a.cz - b.cz);
        fly((a.cx + b.cx) / 2, (a.cz + b.cz) / 2, Math.max(60, span * 2.1));
      } else if (a) fly(a.cx, a.cz, a.size * 1.9 + 34);
    } else if (district) {
      const b = boxes.get(district);
      if (b) fly(b.cx, b.cz, b.size * 1.9 + 34);
    } else if (peek) {
      // 寶石附近（不直接給答案）：鏡頭的中心偏開那站一段，寶石在畫面裡、四周的站也看得到
      const p = at(peek.station);
      if (p) {
        const [dx, dz] = gemPeekOffset(peek.station);
        fly(p[0] + dx, p[1] + dz, GEM_PEEK_DIST);
      }
    }
    // 什麼都沒選（關卡）：不動鏡頭（決定 6）
    // 只在選取換了時飛；縮放視窗、換靜態模式不重飛
  }, [controls, district, station, focus, route, peek, targets]);
  return null;
}

/** 收集冊「寶石在哪？」：鏡頭離多遠（場景單位；選站是 42，這裡拉遠一點，看得到附近幾站）、中心偏開那站多遠。 */
export const GEM_PEEK_DIST = 56;
export const GEM_PEEK_OFFSET = 5;

/** 鏡頭中心偏開寶石的方向：由站 ID 決定（同一站每次一樣、不同站不同方向），不是隨機。 */
export function gemPeekOffset(id: string, r: number = GEM_PEEK_OFFSET): [number, number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const a = ((h % 360) * Math.PI) / 180;
  return [Math.cos(a) * r, Math.sin(a) * r];
}
