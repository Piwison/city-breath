// 這個時段最忙皇冠（8.2，決定 2：不用會被當成即時的字）：場景裡一頂皇冠浮在這個時段進出最多的站上，上方第二排一塊名牌。
// 第一名只從 data/traits.ts 的 crownRanking 來（AD-26）：2026-12-16 Piwi 改成「跟自己比最忙」——這小時的進出（＝車站卡同一小時的
// 進站＋出站）是這站平常每小時的幾倍，至少 1,000 人才排；環狀線、少於 10 人不排；倍數最高的不到 1 倍時沒有皇冠。
// 播放中只在整點換（訂閱整數 hour，不內插）。點名牌或點皇冠開「這個時段最忙」卡（前 3 名，card/CrownCard.tsx）。
//
// 繪製（AD-6、AD-11）：皇冠是一個合併幾何的 mesh（一個 draw call、不投影：陰影圖只在光動時重畫，會留下舊影子），
// 位置是第一名的站珠（Stations 寫的 StationLink.beads，含柱高與區的抬起；經 project()，AD-12）再往上一點；
// 大小照鏡頭距離換算成畫面上約 30px（放大時有世界單位的下限）。顏色只從 token 來（--gem、夜裡 --gem-glow 自發光，AD-8）。
// 點擊：每格把皇冠中心投影到畫面（一次 Vector3.project，不做 raycast），寫進 CrownLink.spot，Selection 照 tap.ts 判斷。
//
// 手感（diorama-game-juice「回饋的強度」中級）：第一名換站時皇冠沿弧線跳過去（--dur-camera、power2.inOut），落地壓扁彈回
// （elastic，--dur-ripple）並在皇冠處放一圈漣漪；平常慢慢轉、上下浮。沒有第一名（停止營運）時縮小消失，回來時彈出。
// 減少動態或靜態模式（calm）：不跳、不轉、不浮、沒有漣漪，直接換位置、直接出現與消失。
import { useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap/gsap-core";
import { useEffect, useMemo, useRef } from "react";
import { BackSide, ConeGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, SphereGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CROWN_MIN_VOLUME, crownRanking, ratioText, type CrownBoard, type CrownRow } from "../data/traits";
import { stationLabel, type BaseView, type StationIndex } from "../data/views";
import { FOCUS, rescueFocus } from "../state/focus";
import { openCrown, time, useView } from "../state/view";
import { readDuration } from "../styles/tokens";
import { sunAt } from "./daylight";
import { crownHeight, crownInScene, CROWN_GAP, HOP_LIFT, HOP_LIFT_K, hopArc, plateShown } from "./crown";
import { levelHeight, project, terrainLevelAt } from "./projection";
import type { LabelBoard } from "./DistrictLabels";
import type { StationLink } from "./Stations";
import { TILE_TOP } from "./Terrain";
import { useTokenColor } from "./useTokenColor";

/** 站珠半徑（Stations.tsx BEAD_R）× 選中時放大（BEAD_ON）：皇冠一律放在放大後的站珠之上，選不選那站都不會碰到。 */
const BEAD_TOP = 0.27 * 1.6;
/** 慢慢轉（每秒弧度，約 10 秒一圈）、上下浮（皇冠高的幾成、每秒幾弧度）。 */
const SPIN = 0.6;
const BOB = 0.06;
const BOB_RATE = 2.2;
/** 流向標籤避開的皇冠範圍（px）：和點擊範圍一樣大（直徑 44px＝--tap）。 */
const RECT_PX = 44;
/** calm 時固定轉一個角度（看得出是立體的皇冠，不是正面一片）。 */
const REST_ANGLE = 0.5;

/** Canvas 內外共用：皇冠中心在畫面上的位置（點擊判斷）、畫面上的定位點（漣漪與冒煙測試讀位置）。 */
export interface CrownLink {
  spot: { id: string; x: number; y: number } | null;
  marker: HTMLDivElement | null;
}

export interface CrownTop extends CrownRow {
  id: string;
}

/** 這個時段的排名狀態（traits.ts crownRanking）。Canvas 內外各自訂閱，算法同一個純函式。 */
export function useCrownBoard(index: StationIndex): CrownBoard {
  const hour = useView((s) => s.hour);
  const dayType = useView((s) => s.dayType);
  return useMemo(() => crownRanking(index.stations, dayType, hour, 1), [index, dayType, hour]);
}

/** 這個時段戴皇冠的站（沒有＝停止營運、沒有一站夠多人、或沒有一站比自己平常忙）。 */
export function useCrownTop(index: StationIndex): CrownTop | null {
  const board = useCrownBoard(index);
  return useMemo(() => {
    const first = board.status === "crown" ? board.rows[0] : undefined;
    return first ? { ...first, id: index.stations[first.index].id } : null;
  }, [board, index]);
}

/** 皇冠的幾何：一圈底座＋五個尖角＋尖角上的小珠，合成一個 BufferGeometry；高 1、底部中心在原點。 */
export function crownGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const band = new CylinderGeometry(0.5, 0.44, 0.34, 20);
  band.translate(0, 0.17, 0);
  parts.push(band);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const spike = new ConeGeometry(0.15, 0.48, 6);
    spike.rotateZ(-0.12);
    spike.translate(0.4, 0.34 + 0.24, 0);
    spike.rotateY(a);
    parts.push(spike);
    const tip = new SphereGeometry(0.075, 8, 6);
    tip.translate(0.37, 0.34 + 0.48 + 0.04, 0);
    tip.rotateY(a);
    parts.push(tip);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  merged.computeBoundingBox();
  const h = merged.boundingBox!.max.y;
  merged.scale(1 / h, 1 / h, 1 / h);
  return merged;
}

/** 描邊：背面、沿法線往外推一點（皇冠高的 10%，畫面上約 3px），顏色 --gem-ink；遊戲常見的卡通描邊。 */
function outlineMaterial(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ side: BackSide, transparent: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * 0.1;");
  };
  return m;
}

/** 站珠中心（Stations 寫的；車站圖層關著或還沒寫就用站的地面，經 project()）。 */
export function beadOf(index: StationIndex, view: BaseView, link: StationLink, id: string, out: Vector3): Vector3 | null {
  const b = link.beads?.get(id);
  if (b) return out.copy(b);
  const i = index.byId.get(id);
  if (i === undefined) return null;
  const s = index.stations[i];
  const [x, z] = project(s.lon, s.lat);
  return out.set(x, TILE_TOP + levelHeight(terrainLevelAt(s.lon, s.lat, view.grid), view.levels) + 0.35, z);
}

/** Canvas 內：皇冠。 */
export function Crown({
  view,
  index,
  stations,
  link,
  board,
  reduced,
}: {
  view: BaseView;
  index: StationIndex;
  stations: StationLink;
  link: CrownLink;
  /** 流向標籤避開皇冠（board.crownRect） */
  board: LabelBoard;
  reduced: boolean;
}) {
  const top = useCrownTop(index);
  const shown = useView(crownInScene);
  const still = useView((s) => s.still);
  const calm = reduced || still;
  const size = useThree((s) => s.size);
  const gem = useTokenColor("--gem");
  const glow = useTokenColor("--gem-glow");
  const ink = useTokenColor("--gem-ink");

  // 皇冠本體＋描邊（同一份幾何，各一個 draw call）。兩個都排在半透明那一輪、renderOrder 在流向緞帶（4–6）與通勤弧線（7–9）之後：
  // 金色皇冠蓋在橘色緞帶上也看得清楚；照樣做深度測試，被山擋住時不會穿過去。
  const mesh = useMemo(() => {
    const geo = crownGeometry();
    const m = new Mesh(geo, new MeshStandardMaterial({ roughness: 0.35, metalness: 0.25, transparent: true }));
    m.frustumCulled = false;
    m.visible = false;
    // 不讓 raycaster 打到：皇冠用螢幕距離挑（tap.ts crownWins），射線只打行政區地塊
    m.raycast = () => {};
    m.renderOrder = 11;
    const line = new Mesh(geo, outlineMaterial());
    line.frustumCulled = false;
    line.raycast = () => {};
    line.renderOrder = 10;
    m.add(line);
    return m;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      for (const c of mesh.children) ((c as Mesh).material as MeshBasicMaterial).dispose();
    },
    [mesh],
  );
  useEffect(() => {
    const mat = mesh.material as MeshStandardMaterial;
    mat.color.copy(gem);
    mat.emissive.copy(glow);
    ((mesh.children[0] as Mesh).material as MeshBasicMaterial).color.copy(ink);
  }, [mesh, gem, glow, ink]);

  // 動畫狀態（不經 React）：跳的進度與起點、出現的程度、落地的壓扁、轉的角度
  const st = useMemo(
    () => ({
      id: null as string | null,
      /** 畫在哪一站：消失（縮小）的那一下還畫在原本那站，id 已經是 null */
      drawId: null as string | null,
      from: new Vector3(),
      pos: new Vector3(),
      hop: { p: 1 },
      appear: { v: 0 },
      squash: { v: 1 },
      spin: REST_ANGLE,
      t: 0,
    }),
    [],
  );
  const tmp = useMemo(() => ({ T: new Vector3(), P: new Vector3() }), []);

  // 第一名換了：跳過去（calm 直接換）；沒有了：縮小消失；從沒有到有：彈出來
  const id = shown ? (top?.id ?? null) : null;
  useEffect(() => {
    const prev = st.id;
    st.id = id;
    if (id === prev) return;
    if (id !== null) st.drawId = id;
    gsap.killTweensOf(st.hop);
    gsap.killTweensOf(st.appear);
    gsap.killTweensOf(st.squash);
    st.squash.v = 1;
    const quick = calm ? 0 : readDuration("--dur-quick") / 1000;
    if (id === null) {
      if (quick) gsap.to(st.appear, { v: 0, duration: quick, ease: "power2.in" });
      else st.appear.v = 0;
      return;
    }
    if (prev === null || st.appear.v < 0.05) {
      // 從沒有到有：直接在那站彈出來
      st.hop.p = 1;
      beadOf(index, view, stations, id, st.pos);
      const pop = calm ? 0 : readDuration("--dur-ripple") / 1000;
      if (pop) {
        st.appear.v = 0;
        gsap.to(st.appear, { v: 1, duration: pop, ease: "elastic.out(1.1, 0.45)" });
      } else st.appear.v = 1;
      return;
    }
    st.appear.v = 1;
    const hop = calm ? 0 : readDuration("--dur-camera") / 1000;
    if (!hop) {
      st.hop.p = 1;
      return;
    }
    // 從畫面上的位置起跳（跳到一半又換站也接得上）
    st.from.copy(st.pos);
    st.hop.p = 0;
    gsap.to(st.hop, {
      p: 1,
      duration: hop,
      ease: "power2.inOut",
      onComplete: () => {
        // 落地：壓扁彈回＋漣漪
        st.squash.v = 0.62;
        gsap.to(st.squash, { v: 1, duration: readDuration("--dur-ripple") / 1000, ease: "elastic.out(1.1, 0.4)" });
        ripple(link.marker);
      },
    });
  }, [id, calm, st, index, view, stations, link]);
  useEffect(
    () => () => {
      gsap.killTweensOf(st.hop);
      gsap.killTweensOf(st.appear);
      gsap.killTweensOf(st.squash);
    },
    [st],
  );

  const lastSpot = useRef("");
  // 皇冠的矩形：移動超過 2px 才改寫（流向標籤只在這時重排）
  const setRect = (r: [number, number, number, number] | null) => {
    const old = board.crownRect ?? null;
    if (!r && !old) return;
    if (r && old && Math.abs(r[0] - old[0]) < 2 && Math.abs(r[1] - old[1]) < 2) return;
    board.crownRect = r;
    board.crownVersion = (board.crownVersion ?? 0) + 1;
  };
  useFrame(({ camera }, dt) => {
    const a = st.appear.v;
    const target = st.drawId ? beadOf(index, view, stations, st.drawId, tmp.T) : null;
    if (!target || a <= 0.001) {
      mesh.visible = false;
      link.spot = null;
      setRect(null);
      if (link.marker && lastSpot.current !== "") {
        lastSpot.current = "";
        link.marker.hidden = true;
      }
      return;
    }
    // 位置：跳的時候沿弧線（起點→站珠，弧頂抬高），平常就在站珠上
    if (st.hop.p < 1) {
      const p = st.hop.p;
      st.pos.lerpVectors(st.from, target, p);
      st.pos.y += hopArc(p) * (HOP_LIFT + HOP_LIFT_K * st.from.distanceTo(target));
    } else st.pos.copy(target);
    const fov = (camera as PerspectiveCamera).fov ?? 38;
    const H = crownHeight(camera.position.distanceTo(st.pos), fov, size.height);
    if (!calm) {
      st.t += Math.min(dt, 0.1);
      st.spin += SPIN * Math.min(dt, 0.1);
    } else st.spin = REST_ANGLE;
    const bob = calm ? 0 : Math.sin(st.t * BOB_RATE) * BOB * H;
    const baseY = st.pos.y + BEAD_TOP + CROWN_GAP * H + bob;
    const s = H * a;
    mesh.position.set(st.pos.x, baseY, st.pos.z);
    mesh.scale.set(s * (2 - st.squash.v) ** 0.5, s * st.squash.v, s * (2 - st.squash.v) ** 0.5);
    mesh.rotation.y = st.spin;
    mesh.visible = true;
    // 夜裡亮（同站珠：夜裡亮的是窗、站珠、列車，天光）
    (mesh.material as MeshStandardMaterial).emissiveIntensity = 0.2 + 0.9 * sunAt(time.t).night;

    // 點擊位置：皇冠中心投影到畫面；在鏡頭後面、還沒長大（彈出中）時點不到
    tmp.P.set(st.pos.x, baseY + H * 0.5 * a, st.pos.z).project(camera);
    const front = tmp.P.z <= 1;
    const x = (tmp.P.x * 0.5 + 0.5) * size.width;
    const y = (-tmp.P.y * 0.5 + 0.5) * size.height;
    // 消失中（id 已是 null）點不到
    link.spot = front && a > 0.5 && st.id ? { id: st.id, x, y } : null;
    // 流向標籤避開的矩形：不含上下浮（皇冠在原地浮動時標籤不跟著重排），點擊範圍那麼大（44px）
    if (link.spot) {
      tmp.P.set(st.pos.x, baseY - bob + H * 0.5, st.pos.z).project(camera);
      setRect([(tmp.P.x * 0.5 + 0.5) * size.width, (-tmp.P.y * 0.5 + 0.5) * size.height, RECT_PX, RECT_PX]);
    } else setRect(null);
    const key = link.spot ? `${st.id}|${x.toFixed(0)}|${y.toFixed(0)}` : "";
    if (link.marker && key !== lastSpot.current) {
      lastSpot.current = key;
      link.marker.hidden = !link.spot;
      link.marker.dataset.station = st.id ?? "";
      link.marker.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  });

  return <primitive object={mesh} />;
}

/** 落地的漣漪（畫布外的定位點裡一圈，CSS token 的時長；減少動態時 --dur-ripple 是 0，不放）。 */
function ripple(marker: HTMLDivElement | null) {
  const ms = readDuration("--dur-ripple");
  const ring = marker?.querySelector<HTMLElement>(".crown-ripple");
  if (!ms || !ring || typeof ring.animate !== "function") return;
  const css = getComputedStyle(document.documentElement);
  const ease = css.getPropertyValue("--ease-out").trim() || "ease-out";
  ring.animate([{ transform: "translate(-50%, -50%) scale(0.6)", opacity: 0.9 }, { transform: "translate(-50%, -50%) scale(2.6)", opacity: 0 }], { duration: ms, easing: ease });
}

/** Canvas 外：皇冠在畫面上的定位點（不擋點擊、看不到，只裝落地漣漪；冒煙測試從 data-station 與位置找皇冠）。 */
export function CrownMarker({ link }: { link: CrownLink }) {
  return (
    <div
      className="crown-spot"
      aria-hidden="true"
      hidden
      ref={(el) => {
        link.marker = el;
      }}
    >
      <i className="crown-ripple" />
    </div>
  );
}

/** 皇冠的圖示（名牌、卡片用；不用 emoji 當圖示，diorama-game-juice）。顏色走 CSS（--gem）。 */
export function CrownIcon() {
  return (
    <svg className="crown-icon" viewBox="0 0 20 16" aria-hidden="true">
      <path d="M2 5l4 3.5L10 2l4 6.5L18 5l-1.6 8H3.6z" fill="var(--gem)" stroke="var(--gem-ink)" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M3.6 13h12.8" stroke="var(--gem-ink)" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 上方第二排的名牌（決定 2）：「這個時段最忙」、站名、「平常的 4.1 倍」（2026-12-16：跟自己比，一眼看得出是和這站平常比）。
 * 有營運但沒有皇冠時寫清楚為什麼（沒有一站比自己平常更忙／沒有一站進出達 1,000 人）。只在首頁出（plateShown）；
 * 點了開「這個時段最忙」卡。按鈕高 --tap（44px）。倍數小數點後一位。
 */
export function CrownPlate({ index }: { index: StationIndex }) {
  const board = useCrownBoard(index);
  const top = useCrownTop(index);
  const shown = useView((s) => plateShown(s, board.status !== "closed"));
  const s = top ? index.stations[top.index] : null;
  const ref = useRef<HTMLButtonElement>(null);
  // 鍵盤（6.5 的做法）：從名牌打開的卡關掉、名牌回來時，焦點掉了就接回名牌（比底座優先）。
  // 名牌在卡片打開那一刻就藏起來了，卡框記不到「打開它的元素」，所以由名牌自己登記。
  const opened = useRef(false);
  const visible = shown;
  useEffect(() => {
    if (!visible || !opened.current) return;
    opened.current = false;
    rescueFocus(FOCUS.opener, () => ref.current);
  }, [visible]);
  const none = board.status === "few" ? `沒有一站進出達 ${CROWN_MIN_VOLUME.toLocaleString("zh-TW")} 人` : "沒有一站比自己平常更忙";
  const label = s && top
    ? `這個時段最忙：${s.display}，是平常每小時的 ${ratioText(top.ratio)} 倍。看前 3 名`
    : board.status === "closed" ? undefined : `這個時段${none}。看說明`;
  return (
    <button
      ref={ref}
      type="button"
      className="hud crown-plate"
      data-none={s ? undefined : ""}
      hidden={!visible}
      aria-label={label}
      // 打開就停在這個整點（共用卡框掛上時暫停播放）
      onClick={() => {
        opened.current = true;
        openCrown();
      }}
    >
      <CrownIcon />
      <span className="crown-plate-k">這個時段最忙</span>
      {s && top ? (
        <>
          <span className="crown-plate-name" key={top.id}>
            <i style={{ background: `var(${index.token(top.index)})` }} aria-hidden="true" />
            {stationLabel(s.display)}
          </span>
          <span className="crown-plate-v num">平常的 {ratioText(top.ratio)} 倍</span>
        </>
      ) : (
        <span className="crown-plate-v">{none}</span>
      )}
      <span className="crown-plate-go" aria-hidden="true">
        ›
      </span>
    </button>
  );
}
