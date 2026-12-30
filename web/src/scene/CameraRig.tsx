// 鏡頭（drei <CameraControls>，AD-11）：地圖的操作習慣（Piwi 2026-11-11，第一次使用者測試後）。
// 手機：單指拖曳＝平移（貼著地面走）；雙指＝捏合縮放，同時拖動＝旋轉／傾斜。
// 滑鼠：左鍵平移、右鍵或 Ctrl（Mac 也可 ⌘）＋左鍵拖曳旋轉、滾輪縮放；縮放朝手指中點或游標位置。
// 傾角有上下限（不翻到接近水平），平移時鏡頭看著的點不離開底座、也不離開地面（3.26，groundTarget.ts）。
// 「回到全景」由 link.home() 觸發；減少動態或靜態模式時直接切回、不飛。使用者動了鏡頭（拖曳、捏合、滾輪）記成 away，
// 首頁的「回到全景」膠囊才出現；回到開場構圖時清掉（3.24，state/view.ts）。
// 搭乘模式（8.6）用同一個 CameraControls（AD-11）：搭乘中放寬最近距離與傾角上限（鏡頭在軌道上方約三層樓、朝前略往下看），
// 擺位由 RideCamera 每格 setLookAt；直式／橫式切換時不跳回開場鏡頭。
import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Box3, Vector3, type PerspectiveCamera } from "three";
import type { StationIndex } from "../data/views";
import { getView, setAway, useView } from "../state/view";
import { homeArgs, lookDistance } from "./framing";
import { groundReach, onGround } from "./groundTarget";
import type { PlinthBox } from "./Plinth";
import { project } from "./projection";

const { ACTION } = CameraControlsImpl;

/** 傾角：0＝正上方往下看；上限約 63°，再低城市會縮成一條。 */
export const MIN_POLAR = 0.12;
export const MAX_POLAR = 1.1;
/** 搭乘中的傾角上限（接近水平，朝前略往下看）與最近距離。 */
export const RIDE_MAX_POLAR = 1.5;
export const RIDE_MIN_DISTANCE = 0.2;
/** 離鏡頭看著的那塊地面最近、最遠多少。 */
const MIN_DISTANCE = 18;
const MAX_DISTANCE = 260;

/** 開場鏡頭離目標多遠（CameraRig 依畫面大小算好寫進來；雲與寶石每格讀，算目前放大了多少）。 */
const homeAt = { distance: 180 };

/** 鏡頭離多遠 ÷ 開場的距離：1＝全景，越小越近。 */
export function zoomOf(controls: { distance?: number } | null, camera: { position: Vector3 }): number {
  return (typeof controls?.distance === "number" ? controls.distance : camera.position.length()) / homeAt.distance;
}

/** Canvas 外的按鈕呼叫 Canvas 內的鏡頭（不是畫面狀態，不進 state/）。 */
export interface CameraLink {
  home?: () => void;
}

export function CameraRig({
  reduced: reducedMotion,
  box,
  index,
  link,
}: {
  reduced: boolean;
  box: PlinthBox;
  /** 開場要框住的站 */
  index: StationIndex;
  link: CameraLink;
}) {
  const ref = useRef<CameraControls>(null);
  const still = useView((s) => s.still);
  const riding = useView((s) => s.ride !== null);
  const reduced = reducedMotion || still;
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  // 開場鏡頭（3.27）：剛好看得見每一站與海平線。搭乘中 FOV 會放寬，所以記第一次的
  const fov = useRef(camera.fov).current;
  const points = useMemo(() => index.stations.map((s) => project(s.lon, s.lat)), [index]);
  const home = useMemo(() => homeArgs(points, box.cz - box.d / 2, size, fov), [points, box, size, fov]);

  // 開場、轉直橫、視窗大小變了：還停在全景（沒有動過鏡頭、沒選東西）就重新框好；動過就不打斷使用者的視角
  const started = useRef(false);
  useEffect(() => {
    homeAt.distance = lookDistance(home);
    if (getView().ride || (started.current && getView().away)) return;
    started.current = true;
    ref.current?.setLookAt(...home, false);
    setAway(false);
  }, [home]);

  useEffect(() => {
    link.home = () => {
      ref.current?.setLookAt(...home, !reduced);
      setAway(false);
    };
    return () => {
      link.home = undefined;
    };
  }, [link, home, reduced]);

  // 地圖式操作的設定；平移範圍＝底座。SCREEN_PAN（camera-controls 3 的名字）＝上下拖是貼著地面往前往後；
  // TRUCK 會把鏡頭看著的點抬到空中或壓到地下，之後放大就太遠或鑽進山裡（3.26）
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.mouseButtons.left = ACTION.SCREEN_PAN;
    c.mouseButtons.right = ACTION.ROTATE;
    c.mouseButtons.middle = ACTION.DOLLY;
    c.mouseButtons.wheel = ACTION.DOLLY;
    c.touches.one = ACTION.TOUCH_SCREEN_PAN;
    c.touches.two = ACTION.TOUCH_DOLLY_ROTATE;
    c.touches.three = ACTION.TOUCH_DOLLY_ROTATE;
    // 地面跟著手指：斜著看時地面在畫面上被壓扁，往前的距離除以 cos(傾角)，按住的地方才不會滑開
    const forward = CameraControlsImpl.prototype.forward;
    c.forward = (distance, smooth) => forward.call(c, distance / Math.max(0.4, Math.cos(c.polarAngle)), smooth);
    c.dollyToCursor = true;
    c.setBoundary(
      new Box3(new Vector3(box.cx - box.w / 2, -10, box.cz - box.d / 2), new Vector3(box.cx + box.w / 2, 10, box.cz + box.d / 2)),
    );
  }, [box]);

  // 使用者動了鏡頭（camera-controls 的 'control'：拖曳移動、捏合、滾輪才送，單純點一下不送）＝離開開場構圖。
  // 搭乘中鏡頭歸搭乘，不算（下車回首頁時 home() 會清掉）
  const at = useMemo(() => ({ p: new Vector3(), t: new Vector3() }), []);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let byHand = false;
    const moved = () => {
      if (getView().ride) return;
      byHand = true;
      setAway(true);
    };
    // 朝游標縮放會把看著的點帶離地面。停下來時換成同一條視線落在地面的那一點：畫面不變，之後平移、縮放才對得準
    const rest = () => {
      if (!byHand || getView().ride) return;
      byHand = false;
      const g = onGround(c.getPosition(at.p), c.getTarget(at.t));
      if (g && Math.abs(at.t.y) > 0.01) c.setLookAt(at.p.x, at.p.y, at.p.z, ...g, false);
    };
    c.addEventListener("control", moved);
    c.addEventListener("rest", rest);
    return () => {
      c.removeEventListener("control", moved);
      c.removeEventListener("rest", rest);
    };
  }, [at]);

  // 看著的點離開地面的那段時間，遠近上下限照它離地面多遠換算：離地面最近的距離永遠一樣，不會鑽進山裡、也不會放不大
  useFrame(() => {
    const c = ref.current;
    if (!c) return;
    const off = groundReach(c.getTarget(at.t).y, c.polarAngle);
    c.minDistance = getView().ride ? RIDE_MIN_DISTANCE : Math.max(1, MIN_DISTANCE - off);
    c.maxDistance = MAX_DISTANCE - off;
  });

  // Ctrl／⌘＋左鍵拖曳＝旋轉：在 camera-controls 收到 pointerdown 之前（capture）換掉左鍵的動作，放開再換回
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const c = ref.current;
      if (!c || e.pointerType !== "mouse" || e.button !== 0) return;
      c.mouseButtons.left = e.ctrlKey || e.metaKey ? ACTION.ROTATE : ACTION.SCREEN_PAN;
    };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, []);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minPolarAngle={MIN_POLAR}
      maxPolarAngle={riding ? RIDE_MAX_POLAR : MAX_POLAR}
      smoothTime={reduced ? 0 : 0.35}
      draggingSmoothTime={reduced ? 0 : 0.125}
    />
  );
}
