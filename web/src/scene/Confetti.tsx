// 彩紙（8.3；原型 2.1 的 burst 移植）：只在解鎖徽章時從那站的寶石噴出來（diorama-game-juice「回饋的強度」的重級，
// 彩紙不用在別的地方；大日子的散場高峰之後另外接）。一個 InstancedMesh（一個 draw call）、不投影、不做 raycast；
// 沒在噴的時候不畫、不更新。顏色只從 token 來（建築點綴、寶石、路線色，AD-8）。
// 減少動態或靜態模式（calm）：不噴（橫幅照樣淡入、寶石照樣換色）。
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, InstancedMesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Vector3 } from "three";
import type { BaseView, StationIndex } from "../data/views";
import { useUnlock } from "../state/badges";
import { useView } from "../state/view";
import { readDuration } from "../styles/tokens";
import { beadOf } from "./Crown";
import type { GemLink } from "./Gems";
import type { StationLink } from "./Stations";
import { useTokenColors } from "./useTokenColor";

/** 彩紙張數（原型一次 110 張）。 */
export const CONFETTI = 110;
const PALETTE = ["--accent-1", "--accent-2", "--accent-3", "--gem", "--gem-found", "--line-r", "--line-bl", "--line-o", "--line-g"] as const;
/** 一張彩紙在畫面上約幾 px（依鏡頭距離換算世界大小）。 */
const PIECE_PX = 9;
/** 重力、空氣阻力（每秒）、壽命（秒）。單位是「彩紙大小」，所以遠看近看噴得一樣開。 */
const GRAVITY = 26;
const DRAG = 1.6;
const LIFE = 1.7;

export function Confetti({
  view,
  index,
  stations,
  link,
  reduced,
}: {
  view: BaseView;
  index: StationIndex;
  stations: StationLink;
  /** 噴著的時候在定位點外框標 data-confetti */
  link: GemLink;
  reduced: boolean;
}) {
  const unlock = useUnlock();
  const still = useView((s) => s.still);
  const calm = reduced || still;
  const size = useThree((s) => s.size);
  const colors = useTokenColors(PALETTE);
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 0.22), new MeshBasicMaterial({ toneMapped: false }), CONFETTI);
    m.frustumCulled = false;
    m.raycast = () => {};
    m.visible = false;
    m.renderOrder = 14;
    return m;
  }, []);
  useEffect(() => {
    for (let k = 0; k < CONFETTI; k++) mesh.setColorAt(k, colors[k % colors.length]);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [mesh, colors]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );

  // 每張：位置、速度（以彩紙大小為單位）、轉速、剩下的壽命；origin＝噴出點、unit＝一張彩紙的世界大小
  const sim = useMemo(
    () => ({
      p: new Float32Array(CONFETTI * 3),
      v: new Float32Array(CONFETTI * 3),
      r: new Float32Array(CONFETTI * 3),
      life: new Float32Array(CONFETTI),
      alive: 0,
      delay: 0,
      origin: new Vector3(),
      unit: 0.4,
    }),
    [],
  );
  const lastN = useRef(unlock?.n ?? 0);
  useEffect(() => {
    if (!unlock || unlock.n === lastN.current) return;
    lastN.current = unlock.n;
    if (calm) return;
    if (!beadOf(index, view, stations, unlock.station, sim.origin)) return;
    // 等鏡頭飛到一半再噴（選站時鏡頭飛過去，--dur-camera）
    sim.delay = (readDuration("--dur-camera") / 1000) * 0.5;
    for (let k = 0; k < CONFETTI; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = 3 + Math.random() * 9;
      sim.p.set([0, 0, 0], k * 3);
      sim.v.set([Math.cos(a) * out, 16 + Math.random() * 14, Math.sin(a) * out], k * 3);
      sim.r.set([Math.random() * 8, Math.random() * 8, Math.random() * 8], k * 3);
      sim.life[k] = LIFE * (0.75 + Math.random() * 0.5);
    }
    sim.alive = CONFETTI;
  }, [unlock, calm, index, view, stations, sim]);

  const o = useMemo(() => new Object3D(), []);
  useFrame(({ camera }, dt) => {
    if (sim.alive <= 0) {
      if (mesh.visible) mesh.visible = false;
      if (link.layer?.dataset.confetti !== undefined) delete link.layer.dataset.confetti;
      return;
    }
    if (link.layer && link.layer.dataset.confetti === undefined) link.layer.dataset.confetti = "";
    const d = Math.min(dt, 0.05);
    if (sim.delay > 0) {
      sim.delay -= d;
      mesh.visible = false;
      return;
    }
    // 一張彩紙的世界大小：畫面上約 PIECE_PX
    const fov = (camera as PerspectiveCamera).fov ?? 38;
    const dist = camera.position.distanceTo(sim.origin);
    sim.unit = (PIECE_PX * 2 * dist * Math.tan((fov * Math.PI) / 360)) / Math.max(1, size.height);
    let alive = 0;
    for (let k = 0; k < CONFETTI; k++) {
      const i = k * 3;
      if (sim.life[k] <= 0) {
        o.scale.setScalar(0);
      } else {
        sim.life[k] -= d;
        const drag = Math.exp(-DRAG * d);
        sim.v[i] *= drag;
        sim.v[i + 2] *= drag;
        sim.v[i + 1] = sim.v[i + 1] * drag - GRAVITY * d;
        sim.p[i] += sim.v[i] * d;
        sim.p[i + 1] += sim.v[i + 1] * d;
        sim.p[i + 2] += sim.v[i + 2] * d;
        o.position.set(sim.origin.x + sim.p[i] * sim.unit, sim.origin.y + sim.p[i + 1] * sim.unit, sim.origin.z + sim.p[i + 2] * sim.unit);
        o.rotation.set(sim.r[i] * sim.life[k], sim.r[i + 1] * sim.life[k], sim.r[i + 2] * sim.life[k]);
        // 最後 0.3 秒縮小消失
        o.scale.setScalar(sim.unit * Math.min(1, sim.life[k] / 0.3));
        if (sim.life[k] > 0) alive++;
      }
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = alive > 0;
    sim.alive = alive;
  });

  return <primitive object={mesh} />;
}
