// 城市徽章的寶石（8.3，原型 2.1 的 gems 移植；走查 2026-11-11 F4：寶石放大並發光）：8 個徽章的得主站上方各一顆發光的寶石，
// 是「這裡有一個之最」的線索（不寫是哪個徽章、不出數字）。得主只從 data/badges.ts 來（AD-26）；同一站拿幾個徽章都只有一顆。
// 點寶石（22px 內，直徑 44px＝--tap）＝選那一站（tap.ts gemAt），解鎖看選到的站（state/badges.ts）。
// 找到的寶石變青綠（--gem-found）、變小、不再發光，留在原地（看得出找到幾顆）。
//
// 繪製（AD-6、AD-11）：寶石一個 InstancedMesh、光暈一個 InstancedMesh（面向鏡頭的方片，加法混色），共兩個 draw call，不投影、
// 不做 raycast（點擊用螢幕距離）。位置是那站的站珠（Stations 寫的 StationLink.beads，經 project()，AD-12）再往上；皇冠在同一站時
// 寶石讓到皇冠上面。大小照鏡頭距離換算成畫面上約 24px（放大時有世界單位的下限）。顏色只從 token 來（AD-8）。
// 每格把寶石中心投影到畫面，寫進 GemLink.spots（點擊）與畫面外的定位點（冒煙測試讀位置），並把 44px 的矩形交給流向標籤與區名避開。
//
// 手感（diorama-game-juice）：慢慢轉、上下浮、光暈一呼一吸（--dur-pulse）；解鎖那一刻彈一下、從金色換成青綠（--dur-ripple）。
// 減少動態或靜態模式（calm）：不轉、不浮、光暈不呼吸，解鎖時直接換色（沒有彈跳；彩紙在 Confetti.tsx，calm 時不噴）。
import { useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap/gsap-core";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import { gemFound, gemStations, type BadgeWinner } from "../data/badges";
import type { BaseView, StationIndex } from "../data/views";
import { useUnlock } from "../state/badges";
import { useFoundBadges } from "../state/progress";
import { time, useView } from "../state/view";
import { readDuration } from "../styles/tokens";
import { zoomOf } from "./CameraRig";
import { crownHeight, crownInScene, CROWN_GAP } from "./crown";
import { beadOf, useCrownTop } from "./Crown";
import { sunAt } from "./daylight";
import type { LabelBoard } from "./DistrictLabels";
import type { StationLink } from "./Stations";
import { useTokenColor } from "./useTokenColor";

/** 寶石在畫面上大約多高（px，比皇冠的 30px 小一點）、最小的世界高度（場景單位）。 */
export const GEM_PX = 26;
export const GEM_MIN = 0.5;
/** 全景時寶石縮成幾成、光暈小多少（3.27）：八顆都擠在市中心，全景退一步，讓流向是主角；一放大就回到原本的大小。 */
export const GEM_OVERVIEW = 0.76;
const HALO_OVERVIEW = 0.8;
/** 鏡頭離多遠（÷開場的距離）時是原本的大小、多遠時是全景的大小。 */
const GEM_ZOOM: [number, number] = [0.55, 0.9];
/** 全景的程度 0–1（0＝放大到細節、1＝全景）。zoom＝鏡頭距離 ÷ 開場的距離。 */
export function overview(zoom: number): number {
  const t = Math.min(1, Math.max(0, (zoom - GEM_ZOOM[0]) / (GEM_ZOOM[1] - GEM_ZOOM[0])));
  return t * t * (3 - 2 * t);
}
/** 找到的寶石縮成幾倍（原型 0.7）。 */
export const GEM_FOUND_SCALE = 0.7;
/** 光暈是寶石高的幾倍、呼吸的幅度。 */
const HALO = 2.5;
const HALO_BREATH = 0.18;
/** 站珠頂（同 Crown.tsx：放大後的站珠之上）。 */
const BEAD_TOP = 0.27 * 1.6;
/** 慢慢轉（每秒弧度）、上下浮（寶石高的幾成、每秒弧度）。calm 時固定轉一個角度。 */
const SPIN = 0.9;
const BOB = 0.08;
const BOB_RATE = 2;
const REST_ANGLE = 0.6;
/** 站名牌出現時寶石再往上讓多少（px）：名牌高 18px＋留白。 */
const LABEL_LIFT_PX = 22;
/** 流向標籤避開的寶石範圍（px）：和點擊範圍一樣大。 */
const RECT_PX = 44;

/** Canvas 內外共用：寶石中心在畫面上的位置（點擊判斷）與畫面外的定位點（冒煙測試讀位置與找到沒）。 */
export interface GemLink {
  spots: { id: string; x: number; y: number }[];
  markers: Map<string, HTMLDivElement>;
  /** 定位點的外框：彩紙噴著的時候標 data-confetti（冒煙測試看減少動態時沒有彩紙） */
  layer?: HTMLDivElement | null;
}

/** 寶石的幾何：上下拉長的八面體，高 1、中心在原點。 */
function gemGeometry() {
  const g = new OctahedronGeometry(0.5, 0);
  g.scale(0.78, 1, 0.78);
  return g;
}

/** 發光乘上每顆的顏色（instance color）：金色的寶石發金光、青綠的發一點青綠（原型 tintEmissive）。 */
function tintEmissive(m: MeshStandardMaterial): MeshStandardMaterial {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n#if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )\n totalEmissiveRadiance *= vColor.rgb;\n#endif",
    );
  };
  return m;
}

/** 光暈：面向鏡頭的方片，中心亮、往外淡（一般混色：白天淺色地面上也看得出一圈金光；不寫深度，照樣被山擋住）。 */
function haloMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color() }, uAlpha: { value: 0.8 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float a = pow(clamp(1.0 - d, 0.0, 1.0), 1.8) * uAlpha;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true,
    depthWrite: false,
  });
}

export function Gems({
  view,
  index,
  stations,
  link,
  board,
  winners,
  month,
  reduced,
}: {
  view: BaseView;
  index: StationIndex;
  stations: StationLink;
  link: GemLink;
  /** 流向標籤與區名避開寶石（board.gemRects） */
  board: LabelBoard;
  winners: readonly BadgeWinner[];
  month: string;
  reduced: boolean;
}) {
  const ids = useMemo(() => gemStations(winners), [winners]);
  const shown = useView(crownInScene);
  const still = useView((s) => s.still);
  const calm = reduced || still;
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as { distance?: number } | null;
  const found = useFoundBadges(month);
  const unlock = useUnlock();
  const crownTop = useCrownTop(index);
  const gemColor = useTokenColor("--gem");
  const foundColor = useTokenColor("--gem-found");
  const glowColor = useTokenColor("--gem-glow");

  const { gems, halos } = useMemo(() => {
    const n = Math.max(1, ids.length);
    const gems = new InstancedMesh(gemGeometry(), tintEmissive(new MeshStandardMaterial({ roughness: 0.3, metalness: 0.15, flatShading: true, emissive: 0xffffff, transparent: true })), n);
    const halos = new InstancedMesh(new PlaneGeometry(1, 1), haloMaterial(), n);
    for (const m of [gems, halos]) {
      m.frustumCulled = false;
      // 不讓 raycaster 打到：寶石用螢幕距離挑（tap.ts gemAt），射線只打行政區地塊
      m.raycast = () => {};
      m.count = ids.length;
    }
    // 排在半透明那一輪、在流向緞帶（4–6）、通勤弧線（7–9）、皇冠（10–11）之後：蓋在緞帶上也看得清楚
    halos.renderOrder = 12;
    gems.renderOrder = 13;
    return { gems, halos };
  }, [ids]);
  useEffect(
    () => () => {
      for (const m of [gems, halos]) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial | ShaderMaterial).dispose();
        m.dispose();
      }
    },
    [gems, halos],
  );
  useEffect(() => {
    (halos.material as ShaderMaterial).uniforms.uColor.value.copy(glowColor);
  }, [halos, glowColor]);

  // 每顆的動畫狀態（不經 React）：找到的程度（0 金色發光 → 1 青綠、變小、不發光）、解鎖的彈跳
  const st = useMemo(() => ids.map(() => ({ found: { v: 0 }, pop: { v: 1 } })), [ids]);
  const ready = useRef(false);
  useEffect(() => {
    ids.forEach((id, k) => {
      const want = gemFound(winners, id, found) ? 1 : 0;
      const g = st[k];
      if (g.found.v === want) return;
      gsap.killTweensOf(g.found);
      gsap.killTweensOf(g.pop);
      // 第一次（開網站時就找到的）、calm、重新收集（變回金色）：直接換
      const ms = ready.current && !calm && want === 1 ? readDuration("--dur-ripple") : 0;
      if (!ms) {
        g.found.v = want;
        g.pop.v = 1;
        return;
      }
      gsap.to(g.found, { v: 1, duration: ms / 1000, ease: "power2.out" });
      g.pop.v = 1.9;
      gsap.to(g.pop, { v: 1, duration: ms / 1000, ease: "elastic.out(1.1, 0.4)" });
    });
    ready.current = true;
  }, [ids, winners, found, st, calm, unlock]);
  useEffect(
    () => () => {
      for (const g of st) {
        gsap.killTweensOf(g.found);
        gsap.killTweensOf(g.pop);
      }
    },
    [st],
  );

  const tmp = useMemo(() => ({ T: new Vector3(), P: new Vector3(), M: new Matrix4(), Q: new Quaternion(), S: new Vector3(), C: new Color() }), []);
  const anim = useRef({ t: 0, spin: REST_ANGLE, key: "", rects: "" });
  useFrame(({ camera }, dt) => {
    const A = anim.current;
    if (!shown || ids.length === 0) {
      gems.visible = false;
      halos.visible = false;
      if (link.spots.length) link.spots = [];
      if (board.gemRects?.length) {
        board.gemRects = [];
        board.gemVersion = (board.gemVersion ?? 0) + 1;
      }
      if (A.key !== "") {
        A.key = "";
        for (const el of link.markers.values()) el.hidden = true;
      }
      return;
    }
    gems.visible = true;
    halos.visible = true;
    const d = Math.min(dt, 0.1);
    if (!calm) {
      A.t += d;
      A.spin += SPIN * d;
    } else A.spin = REST_ANGLE;
    const fov = (camera as PerspectiveCamera).fov ?? 38;
    const night = sunAt(time.t).night;
    // 光暈呼吸（--dur-pulse 一圈；calm 或減少動態時 0＝不呼吸）
    const pulseMs = calm ? 0 : readDurationCached();
    const breath = pulseMs ? 0.5 + 0.5 * Math.sin((A.t * 1000 * Math.PI * 2) / pulseMs) : 0.5;
    const crownId = crownTop?.id ?? null;
    const far = overview(zoomOf(controls, camera));
    const spots: GemLink["spots"] = [];
    const rects: [number, number, number, number][] = [];
    let key = "";
    ids.forEach((id, k) => {
      const g = st[k];
      const bead = beadOf(index, view, stations, id, tmp.T);
      if (!bead) {
        tmp.M.makeScale(0, 0, 0);
        gems.setMatrixAt(k, tmp.M);
        halos.setMatrixAt(k, tmp.M);
        return;
      }
      const H0 = crownHeight(camera.position.distanceTo(bead), fov, size.height, GEM_PX * (1 + (GEM_OVERVIEW - 1) * far), GEM_MIN);
      const H = H0 * (1 - (1 - GEM_FOUND_SCALE) * g.found.v) * g.pop.v;
      // 皇冠也在這站：讓到皇冠上面（皇冠約 30px 高，CROWN_GAP 同皇冠的離站珠距離）
      const crownH = id === crownId ? crownHeight(camera.position.distanceTo(bead), fov, size.height) : 0;
      const bob = calm ? 0 : Math.sin(A.t * BOB_RATE + k * 1.3) * BOB * H0;
      // 這站的站名牌（放大或選了區才有，貼在站珠上面）出現時，寶石讓到名牌上面，不被名牌蓋住
      const label = stations.els.get(id);
      const above = label && !label.hidden ? crownHeight(camera.position.distanceTo(bead), fov, size.height, LABEL_LIFT_PX, 0) : 0;
      const cy = bead.y + BEAD_TOP + above + (crownH ? crownH * (1 + 2 * CROWN_GAP) : 0) + CROWN_GAP * H0 + H0 * 0.5;
      tmp.P.set(bead.x, cy + bob, bead.z);
      tmp.Q.setFromAxisAngle(UP, A.spin + k * 0.9);
      tmp.S.setScalar(H);
      tmp.M.compose(tmp.P, tmp.Q, tmp.S);
      gems.setMatrixAt(k, tmp.M);
      gems.setColorAt(k, tmp.C.copy(gemColor).lerp(foundColor, g.found.v));
      // 光暈：只有還沒找到的發光；面向鏡頭
      const hs = H0 * HALO * (1 + (HALO_OVERVIEW - 1) * far) * (1 + HALO_BREATH * (breath - 0.5) * 2) * (1 - g.found.v);
      tmp.S.setScalar(Math.max(1e-4, hs));
      tmp.M.compose(tmp.P, camera.quaternion, tmp.S);
      halos.setMatrixAt(k, tmp.M);
      // 點擊位置：寶石中心投影到畫面；在鏡頭後面點不到
      tmp.P.project(camera);
      if (tmp.P.z > 1) return;
      const x = (tmp.P.x * 0.5 + 0.5) * size.width;
      const y = (-tmp.P.y * 0.5 + 0.5) * size.height;
      spots.push({ id, x, y });
      // 標籤避開的矩形：不含上下浮（寶石在原地浮動時標籤不跟著重排）
      tmp.P.set(bead.x, cy, bead.z).project(camera);
      rects.push([(tmp.P.x * 0.5 + 0.5) * size.width, (-tmp.P.y * 0.5 + 0.5) * size.height, RECT_PX, RECT_PX]);
      key += `${id}:${x.toFixed(0)},${y.toFixed(0)},${g.found.v >= 1 ? 1 : 0};`;
    });
    gems.instanceMatrix.needsUpdate = true;
    if (gems.instanceColor) gems.instanceColor.needsUpdate = true;
    halos.instanceMatrix.needsUpdate = true;
    // 夜裡亮一點（天光：夜裡亮的是窗、站珠、列車），白天也看得出在發光；光暈跟著呼吸
    const mat = gems.material as MeshStandardMaterial;
    mat.emissiveIntensity = 0.35 + 0.25 * breath + 0.7 * night;
    (halos.material as ShaderMaterial).uniforms.uAlpha.value = 0.5 + 0.2 * breath + 0.15 * night;
    link.spots = spots;
    // 標籤矩形移動超過 2px 才改寫（流向標籤只在這時重排）
    const rk = rects.map((r) => `${Math.round(r[0] / 2)},${Math.round(r[1] / 2)}`).join(";");
    if (rk !== A.rects) {
      A.rects = rk;
      board.gemRects = rects;
      board.gemVersion = (board.gemVersion ?? 0) + 1;
    }
    if (key !== A.key) {
      A.key = key;
      const on = new Map(spots.map((s) => [s.id, s]));
      ids.forEach((id, k) => {
        const el = link.markers.get(id);
        if (!el) return;
        const s = on.get(id);
        el.hidden = !s;
        if (st[k].found.v >= 1) el.dataset.found = "";
        else delete el.dataset.found;
        if (s) el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      });
    }
  });

  return (
    <>
      <primitive object={halos} />
      <primitive object={gems} />
    </>
  );
}

const UP = new Vector3(0, 1, 0);

let pulseCache = -1;
/** --dur-pulse（毫秒）；讀一次就記著（token 不會在播放中改，減少動態時是 0）。 */
function readDurationCached(): number {
  if (pulseCache < 0) pulseCache = readDuration("--dur-pulse");
  return pulseCache;
}

/** Canvas 外：每顆寶石在畫面上的定位點（看不到、不擋點擊；冒煙測試從 data-station、data-found 與位置找寶石）。 */
export function GemMarkers({ winners, link }: { winners: readonly BadgeWinner[]; link: GemLink }) {
  const ids = useMemo(() => gemStations(winners), [winners]);
  return (
    <div
      className="gem-spots"
      aria-hidden="true"
      ref={(el) => {
        link.layer = el;
      }}
    >
      {ids.map((id) => (
        <div
          key={id}
          className="gem-spot"
          data-station={id}
          hidden
          ref={(el) => {
            if (el) link.markers.set(id, el);
            else link.markers.delete(id);
          }}
        />
      ))}
    </div>
  );
}
