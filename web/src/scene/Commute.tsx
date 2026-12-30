// 拉一條通勤線（3.25，Piwi 2026-12-05 選原型 C）：場景裡的瞄準與發射。通勤在場景裡，卡片退成一條（card/AimCard.tsx）。
//
// 瞄準（commute.aim）：這一小時從起站出發最常去的五站畫目標環（一呼一吸，環裡寫名次＝瞄準列的號碼），相鄰的環挪開、
// 拉細線回站珠（commuteFx.ts placeRings），起站畫發射台。環的螢幕位置寫進 CommuteLink.rings，點擊判斷（tap.ts）讓它優先於
// 後面的行政區與流向標籤；點中挪開的環也算點那一站。
// 發射（起訖都選好）：鏡頭帶到起訖中間（Selection.tsx），等 --dur-camera 後通勤弧線從起站畫到迄站（--dur-arc，彗星頭在線的最前端），
// 落點漣漪、迄站彈一下（--dur-ripple），弧上光點一波波跑（一顆＝50 人，和場景圖例同一個公式 dotScale），弧頂標籤
// 「頂溪 → 台北車站 296 人」數字一位一位跳（Odometer）。換時段：弧線變粗變細（gsap 推寬度）、光點變多變少、數字往上或往下翻。
// 沒有數字（少於 10 人或不公開）：細虛線、沒有光點、標籤寫「少於 10 人或不公開」（format.ts）。停止營運：只有兩端，沒有弧線與標籤（卡上寫停止營運）。
// 搭乘中鏡頭跟著列車：不畫（瞄準列只有清單）。
// 減少動態或靜態模式（calm）：弧線直接畫好、沒有彗星頭、漣漪與光點，環不呼吸，粗細照樣表示人數，數字直接換（README 對照表）。
//
// 繪製（AD-6）：弧線＝一條緞帶（白底襯一條、通勤色一條，各一個 mesh；位置＝中線＋偏移×k，放大時和緞帶同一個螢幕寬度上限），
// 彗星頭一個 mesh、光點一個 InstancedMesh；環、端點、漣漪與標籤是畫布外的 SVG／DOM（每格只在鏡頭、站珠或內容變了才重寫位置，
// 不做 raycast）。顏色只從 token 讀（useTokenColor、CSS var，AD-8）；站的位置來自 Stations 的站珠（經 project()，AD-12）。
import { useFrame } from "@react-three/fiber";
import { gsap } from "gsap/gsap-core";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Object3D,
  RepeatWrapping,
  RGBAFormat,
  SphereGeometry,
  Vector3,
} from "three";
import { Odometer } from "../card/Odometer";
import { computeCommute } from "../data/commute";
import { formatCount, formatNumber } from "../data/format";
import { CLOSED } from "../data/periods";
import { useOdShard } from "../data/useOdShard";
import { stationDestinations, stationLabel, type BaseView, type StationIndex } from "../data/views";
import { commuteReady, useView } from "../state/view";
import { readDuration } from "../styles/tokens";
import { ARC_HALO_PX, arcUnits, commuteArcWidth, commuteDots, hourDir, placeCommuteLabel, placeRings, ringVisible, type CommuteLink } from "./commuteFx";
import type { LabelBoard } from "./DistrictLabels";
import { bez, bezTan, fract, scaleTo, type Arc, type Scalable } from "./flowGeometry";
import { REVEAL, SHOWN, withReveal } from "./flowMaterial";
import type { LegendLink } from "./FlowLegend";
import { levelHeight, project, terrainLevelAt } from "./projection";
import type { StationLink } from "./Stations";
import { TILE_TOP } from "./Terrain";
import { useTokenColor } from "./useTokenColor";

/** 弧線的端點在站珠中心上方多高（站珠半徑約 0.27）。 */
const END_LIFT = 0.18;
/** 白底襯線比弧線寬多少（場景單位，乘同一個 k）：在街廓與緞帶上看得清楚（原型 C：多 4px）。 */
const HALO = arcUnits(ARC_HALO_PX);
/** 彗星頭的半徑：至少 4px、弧線寬的 0.6 倍（原型 C）。 */
const COMET_MIN = arcUnits(4);
/** 光點的半徑（脈衝時 0.8–1.5 倍，約 2–4px，原型 C 的 2.2–3.8px）。 */
const DOT_R = arcUnits(2.6);
/** 光點最多幾顆（一顆 50 人：6,400 人以上才會碰到，單一起訖沒有這麼多）。 */
const DOT_MAX = 128;
/** 弧線切幾段（二次貝茲，夠圓）。 */
const SEGMENTS = 48;

/** 一個在場景裡的通勤：起訖、這小時的人數、名次第一的人數。 */
interface Shot {
  o: string;
  d: string;
  companions: number | null;
  top: number | null;
  /** 這小時停止營運 */
  closed: boolean;
}

/** 這個畫面要在場景裡做什麼：瞄準（五站的環）或通勤（弧線）；搭乘中、或沒在拉線時是 null。 */
function useCommuteScene(index: StationIndex) {
  const commute = useView((s) => s.commute);
  const riding = useView((s) => s.ride !== null);
  const hour = useView((s) => s.hour);
  const dayType = useView((s) => s.dayType);
  const aiming = !riding && !!commute?.aim && commute.o !== null && !commuteReady(commute);
  const route = !riding && commuteReady(commute) ? commute : null;
  const o = aiming || route ? commute!.o : null;
  const od = useOdShard(index.month, o);
  return useMemo(() => {
    const oi = o === null ? undefined : index.byId.get(o);
    if (oi === undefined || od.status !== "ok") return { aim: null, shot: null };
    if (aiming) {
      const dest = stationDestinations(od.shard, oi, dayType, hour);
      return { aim: { o: o!, ids: dest.operating ? dest.top.map((t) => index.stations[t.index].id) : [] }, shot: null };
    }
    if (!route) return { aim: null, shot: null };
    const di = index.byId.get(route.d);
    if (di === undefined) return { aim: null, shot: null };
    const res = computeCommute(od.shard, oi, di, dayType, route.h);
    const shot: Shot = {
      o: route.o,
      d: route.d,
      companions: res?.companions ?? null,
      top: res?.top[0]?.avg ?? null,
      closed: res === null,
    };
    return { aim: null, shot };
  }, [o, od, aiming, route, index, dayType, hour]);
}

/** 站珠中心的場景位置：Stations 寫的（含柱高與抬起）；沒有（車站圖層關著）就用站的地面（經 project()）。 */
function beadOf(index: StationIndex, view: BaseView, link: StationLink, id: string, out: Vector3): Vector3 | null {
  const b = link.beads?.get(id);
  if (b) return out.copy(b);
  const i = index.byId.get(id);
  if (i === undefined) return null;
  const s = index.stations[i];
  const [x, z] = project(s.lon, s.lat);
  return out.set(x, TILE_TOP + levelHeight(terrainLevelAt(s.lon, s.lat, view.grid), view.levels) + 0.6, z);
}

/** 虛線（少於 10 人）的遮罩貼圖：沿著弧線一段有、一段沒有（只是 alpha，顏色仍是頂點色）。 */
function dashTexture(): DataTexture {
  const W = 8;
  const data = new Uint8Array(W * 4);
  for (let x = 0; x < W; x++) {
    // alphaMap 讀綠色通道（three.js）：一半亮、一半暗
    const v = x < W / 2 ? 255 : 0;
    data.set([v, v, v, 255], x * 4);
  }
  const t = new DataTexture(data, W, 1, RGBAFormat);
  t.wrapS = RepeatWrapping;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** 一條通勤弧線的緞帶幾何（中線＋側向偏移，Scalable：放大時就地改寬；aReveal 給「畫出」shader；uv 給虛線）。 */
function arcGeometry(a: Arc, halfWidth: number, rgb: [number, number, number], alpha: number, period: number): Scalable {
  const P = new Vector3();
  const T = new Vector3();
  const S = new Vector3(1, 0, 0);
  const prev = new Vector3();
  const c: number[] = [];
  const o: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const rv: number[] = [];
  const idx: number[] = [];
  let acc = 0;
  for (let k = 0; k <= SEGMENTS; k++) {
    const u = k / SEGMENTS;
    bez(a, u, P);
    bezTan(a, u, T);
    const side = new Vector3(-T.z, 0, T.x);
    if (side.lengthSq() > 1e-6) S.copy(side.normalize());
    if (k) acc += P.distanceTo(prev);
    prev.copy(P);
    c.push(P.x, P.y, P.z, P.x, P.y, P.z);
    o.push(S.x * halfWidth, 0, S.z * halfWidth, -S.x * halfWidth, 0, -S.z * halfWidth);
    uv.push(acc / period, 0, acc / period, 1);
    col.push(...rgb, alpha, ...rgb, alpha);
    rv.push(u, 0, u, 0);
    if (k < SEGMENTS) {
      const b = k * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(c, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new Float32BufferAttribute(col, 4));
  geo.setAttribute("aReveal", new Float32BufferAttribute(rv, 2));
  geo.setIndex(idx);
  const s: Scalable = { geo, c: new Float32Array(c), o: new Float32Array(o), k: -1 };
  scaleTo(s, 1);
  return s;
}

/** 起訖兩顆站珠 → 二次貝茲曲線（弧頂抬高，和站對站緞帶同一種弧，flowGeometry.ts arcsOf）。 */
function commuteArc(p0: Vector3, p2: Vector3, w: number, n: number): Arc {
  const dist = p0.distanceTo(p2);
  const p1 = p0.clone().lerp(p2, 0.5);
  p1.y = Math.max(p0.y, p2.y) + 2.5 + dist * 0.32;
  return { flow: { from: "", to: "", value: null }, key: "", p0, p1, p2, w, len: dist * 1.15 + 1, phase: 0.37, n, band: 0, delay: 0 };
}

/** Canvas 內：弧線、彗星頭、光點，以及畫布外 SVG（環、端點、漣漪）與標籤的位置。 */
export function CommuteFx({
  view,
  index,
  stations,
  link,
  board,
  scale,
  reduced,
}: {
  view: BaseView;
  index: StationIndex;
  stations: StationLink;
  link: CommuteLink;
  board: LabelBoard;
  scale: LegendLink;
  reduced: boolean;
}) {
  const still = useView((s) => s.still);
  const calm = reduced || still;
  const { aim, shot } = useCommuteScene(index);
  const commuteColor = useTokenColor("--commute");
  const hi = useTokenColor("--particle-hi");

  // 弧線的材質：通勤色（頂點色）與白底襯線，都有「畫出」；少於 10 人換虛線遮罩
  const reveal = useMemo(() => ({ value: SHOWN }), []);
  const dash = useMemo(dashTexture, []);
  const [lineMat, haloMat, dashMat, cometMat, dotMat] = useMemo(() => {
    const common = { transparent: true, side: DoubleSide, forceSinglePass: true, depthWrite: false, vertexColors: true } as const;
    const line = withReveal(new MeshBasicMaterial({ ...common }), reveal);
    const halo = withReveal(new MeshBasicMaterial({ ...common, opacity: 0.8 }), reveal);
    const dashed = withReveal(new MeshBasicMaterial({ ...common, alphaMap: dash, alphaTest: 0.5 }), reveal);
    // 同一個「畫出」shader 的三個材質要分開快取（alphaMap 讓 three 自己換程式）
    return [line, halo, dashed, new MeshBasicMaterial(), new MeshBasicMaterial()];
  }, [reveal, dash]);
  useEffect(() => {
    cometMat.color.copy(hi);
    dotMat.color.copy(hi);
  }, [cometMat, dotMat, hi]);
  useEffect(
    () => () => {
      for (const m of [lineMat, haloMat, dashMat, cometMat, dotMat]) m.dispose();
      dash.dispose();
    },
    [lineMat, haloMat, dashMat, cometMat, dotMat, dash],
  );

  const meshes = useMemo(() => {
    const line = new Mesh(new BufferGeometry(), lineMat);
    const halo = new Mesh(new BufferGeometry(), haloMat);
    const comet = new Mesh(new SphereGeometry(1, 12, 8), cometMat);
    const dots = new InstancedMesh(new SphereGeometry(DOT_R, 8, 6), dotMat, DOT_MAX);
    dots.instanceMatrix.setUsage(DynamicDrawUsage);
    dots.count = 0;
    halo.renderOrder = 7;
    line.renderOrder = 8;
    comet.renderOrder = 9;
    dots.renderOrder = 9;
    for (const m of [line, halo, comet, dots]) {
      m.frustumCulled = false;
      // 光點靠 count 決定畫幾顆；弧線與彗星頭有了才出現
      m.visible = m === dots;
      m.raycast = () => {};
    }
    return { line, halo, comet, dots };
  }, [lineMat, haloMat, cometMat, dotMat]);
  useEffect(
    () => () => {
      meshes.line.geometry.dispose();
      meshes.halo.geometry.dispose();
      meshes.comet.geometry.dispose();
      meshes.dots.geometry.dispose();
      meshes.dots.dispose();
    },
    [meshes],
  );

  // 這一條的狀態（不經 React）：弧、兩條緞帶幾何、畫出進度、粗細的變化、光點、落地了沒
  const st = useRef({
    key: "",
    arc: null as Arc | null,
    line: null as Scalable | null,
    halo: null as Scalable | null,
    /** 已經畫到哪（0–1）；1＝畫好 */
    drawn: 1,
    /** 粗細倍數（換時段時從舊的寬變到新的寬） */
    widthK: { v: 1 },
    dots: 0,
    landed: true,
    t: 0,
    ends: "" as string,
  });
  const tmp = useMemo(() => ({ A: new Vector3(), B: new Vector3(), P: new Vector3(), T: new Vector3(), o: new Object3D(), m: new Matrix4() }), []);

  // 建弧線：起訖或粗細變了就重建（發射＝從起站畫出去；同一條換時段＝粗細變過去、不重畫）
  const width = shot ? commuteArcWidth(shot.companions, shot.top) : null;
  const shotKey = shot ? `${shot.o}>${shot.d}` : "";
  const build = (launch: boolean) => {
    const S = st.current;
    const A = shot && beadOf(index, view, stations, shot.o, tmp.A);
    const B = shot && beadOf(index, view, stations, shot.d, tmp.B);
    if (!shot || !width || !A || !B || shot.closed) {
      meshes.line.visible = meshes.halo.visible = meshes.comet.visible = false;
      meshes.dots.count = 0;
      S.arc = null;
      return;
    }
    const p0 = A.clone();
    p0.y += END_LIFT;
    const p2 = B.clone();
    p2.y += END_LIFT;
    const n = calm ? 0 : commuteDots(shot.companions);
    const arc = commuteArc(p0, p2, width.w, n);
    const [r, g, b] = [commuteColor.r, commuteColor.g, commuteColor.b];
    const period = width.w * 2.4 + 0.8;
    const line = arcGeometry(arc, width.w / 2, [r, g, b], 1, period);
    const halo = arcGeometry(arc, width.w / 2 + HALO / 2, [hi.r, hi.g, hi.b], 1, period);
    meshes.line.geometry.dispose();
    meshes.halo.geometry.dispose();
    meshes.line.geometry = line.geo;
    meshes.halo.geometry = halo.geo;
    meshes.line.material = width.thin ? dashMat : lineMat;
    meshes.line.visible = meshes.halo.visible = true;
    // 少於 10 人：細虛線，不襯白底（看起來就是「很少、不確定」）
    meshes.halo.visible = !width.thin;
    S.arc = arc;
    S.line = line;
    S.halo = halo;
    S.dots = n;
    S.ends = `${p0.toArray().map((v) => v.toFixed(2))}|${p2.toArray().map((v) => v.toFixed(2))}`;
    if (launch) {
      gsap.killTweensOf(S);
      gsap.killTweensOf(reveal);
      const arcMs = calm ? 0 : readDuration("--dur-arc");
      const waitMs = calm ? 0 : readDuration("--dur-camera");
      if (!arcMs) {
        S.drawn = 1;
        reveal.value = SHOWN;
        S.landed = false; // 下一格落地（不放漣漪：calm）
      } else {
        S.drawn = 0;
        reveal.value = 0;
        S.landed = false;
        gsap.to(S, {
          drawn: 1,
          duration: arcMs / 1000,
          delay: waitMs / 1000,
          ease: "none",
          onUpdate: () => void (reveal.value = S.drawn * REVEAL),
          onComplete: () => void (reveal.value = SHOWN),
        });
      }
    }
  };

  // 發射或改射（起訖換了）：重建＋畫出；同一條換時段：重建＋粗細從舊的寬變過去
  const lastKey = useRef("");
  const lastW = useRef<number | null>(null);
  useLayoutEffect(() => {
    const S = st.current;
    const launch = shotKey !== lastKey.current;
    lastKey.current = shotKey;
    const prevW = lastW.current;
    lastW.current = width?.w ?? null;
    build(launch);
    S.key = shotKey;
    gsap.killTweensOf(S.widthK);
    S.widthK.v = 1;
    if (!launch && prevW && width && !calm && prevW !== width.w) {
      const ms = readDuration("--dur-enter");
      if (ms) {
        S.widthK.v = prevW / width.w;
        gsap.to(S.widthK, { v: 1, duration: ms / 1000, ease: "power2.out" });
      }
    }
    // 起訖、人數、粗細、減少動態變了才重建
  }, [shotKey, shot?.companions, shot?.closed, width?.w, width?.thin, calm, commuteColor, hi]);
  useEffect(
    () => () => {
      gsap.killTweensOf(st.current);
      gsap.killTweensOf(st.current.widthK);
      gsap.killTweensOf(reveal);
    },
    [reveal],
  );

  // 每格：粗細（放大上限 k × 換時段的變化）、彗星頭、光點；站珠動了（柱長出、區抬起）就把弧接回站珠
  const lastBead = useRef(-1);
  useFrame((_, dt) => {
    const S = st.current;
    if (!S.arc || !S.line || !S.halo) {
      meshes.comet.visible = false;
      meshes.dots.count = 0;
      return;
    }
    if ((stations.beadVersion ?? 0) !== lastBead.current) {
      lastBead.current = stations.beadVersion ?? 0;
      const A = beadOf(index, view, stations, S.key.split(">")[0], tmp.A);
      const B = beadOf(index, view, stations, S.key.split(">")[1], tmp.B);
      const ends = A && B ? `${[A.x, A.y + END_LIFT, A.z].map((v) => v.toFixed(2))}|${[B.x, B.y + END_LIFT, B.z].map((v) => v.toFixed(2))}` : S.ends;
      if (ends !== S.ends) build(false);
      if (!S.arc || !S.line || !S.halo) return;
    }
    const k = scale.k * S.widthK.v;
    scaleTo(S.line, k);
    scaleTo(S.halo, k);
    const a = S.arc;
    // 彗星頭：在畫出中的線的最前端（和 shader 同一條 power2.out）
    const drawing = S.drawn < 1;
    meshes.comet.visible = drawing && S.drawn > 0;
    if (meshes.comet.visible) {
      const u = 1 - (1 - S.drawn) * (1 - S.drawn);
      bez(a, u, tmp.P);
      meshes.comet.position.copy(tmp.P);
      meshes.comet.scale.setScalar(Math.max(COMET_MIN, a.w * 0.6) * scale.k);
      meshes.comet.updateMatrix();
    }
    if (!drawing && !S.landed) S.landed = true;
    // 光點：畫好之後才跑，一波波往迄站（頭亮尾淡，同場景流向的脈衝）；calm 時沒有
    const n = drawing ? 0 : Math.min(DOT_MAX, S.dots);
    if (n > 0) {
      S.t += Math.min(dt, 0.1);
      const { o, P, T } = tmp;
      for (let i = 0; i < n; i++) {
        const u = 0.04 + 0.92 * fract(i / n + (S.t * 6) / a.len);
        const pulse = Math.pow(fract(S.t * 0.6 - u * 1.6 + a.phase), 3);
        bez(a, u, P);
        bezTan(a, u, T);
        o.position.set(P.x, P.y + 0.1, P.z);
        o.scale.setScalar((0.8 + 0.7 * pulse) * k);
        o.updateMatrix();
        meshes.dots.setMatrixAt(i, o.matrix);
      }
      meshes.dots.instanceMatrix.needsUpdate = true;
    }
    meshes.dots.count = n;
  });

  // 畫布外：環、發射台、端點、漣漪、標籤的位置（鏡頭、站珠、內容、安全區變了才算）
  const proj = useRef({ m: new Matrix4(), w: 0, h: 0, bv: -1, key: "", safe: "", landedKey: "" });
  useFrame(({ camera, size }) => {
    const svg = link.svg;
    if (!svg) return;
    const S = st.current;
    const L = proj.current;
    const key = aim ? `aim:${aim.o}:${aim.ids.join(",")}` : shot ? `shot:${shotKey}:${shot.closed}` : "";
    const safe = `${board.safeTop}|${board.safeBottom}`;
    // 落地＝這一條第一次畫完（換時段重建不算）
    const landing = S.arc !== null && S.landed && L.landedKey !== S.key;
    if (
      !landing &&
      L.key === key &&
      L.safe === safe &&
      L.bv === (stations.beadVersion ?? 0) &&
      L.w === size.width &&
      L.h === size.height &&
      L.m.equals(camera.matrixWorld) &&
      !(S.arc && S.drawn < 1)
    )
      return;
    L.key = key;
    L.safe = safe;
    L.bv = stations.beadVersion ?? 0;
    L.w = size.width;
    L.h = size.height;
    L.m.copy(camera.matrixWorld);
    const area = { width: size.width, height: size.height, top: board.safeTop, bottom: board.safeBottom };
    const screen = (id: string): [number, number] | null => {
      const p = beadOf(index, view, stations, id, tmp.P);
      if (!p) return null;
      p.project(camera);
      if (p.z > 1) return null;
      return [(p.x * 0.5 + 0.5) * size.width, (-p.y * 0.5 + 0.5) * size.height];
    };
    const place = (el: Element | null, at: [number, number] | null, show = true) => {
      if (!el) return;
      if (!at || !show) {
        el.setAttribute("visibility", "hidden");
        return;
      }
      el.removeAttribute("visibility");
      el.setAttribute("transform", `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`);
    };

    // 瞄準：環（挪開＋細線）、發射台
    if (aim) {
      const pts = aim.ids
        .map((id) => ({ id, at: screen(id) }))
        .filter((p): p is { id: string; at: [number, number] } => p.at !== null && ringVisible(p.at[0], p.at[1], area))
        .map((p) => ({ id: p.id, x: p.at[0], y: p.at[1] }));
      const rings = placeRings(pts);
      link.rings = rings.map((r) => ({ id: r.id, x: r.x, y: r.y }));
      const byId = new Map(rings.map((r) => [r.id, r]));
      svg.querySelectorAll<SVGGElement>("g[data-ring]").forEach((g) => {
        const r = byId.get(g.dataset.ring!);
        place(g.querySelector(".c-ring-at"), r ? [r.x, r.y] : null);
        g.toggleAttribute("data-off", !r);
        const line = g.querySelector("line");
        const core = g.querySelector(".c-bead");
        if (line && r) {
          line.setAttribute("x1", r.bx.toFixed(1));
          line.setAttribute("y1", r.by.toFixed(1));
          line.setAttribute("x2", r.x.toFixed(1));
          line.setAttribute("y2", r.y.toFixed(1));
        }
        line?.toggleAttribute("data-off", !r?.moved);
        place(core, r ? [r.bx, r.by] : null, !!r?.moved);
      });
      const o = screen(aim.o);
      place(svg.querySelector(".c-launch"), o && ringVisible(o[0], o[1], area, 4) ? o : null);
    } else link.rings = [];

    // 通勤：兩端、落地的漣漪與迄站彈一下、弧頂標籤
    if (shot) {
      const a = screen(shot.o);
      const b = screen(shot.d);
      place(svg.querySelector(".c-origin"), a);
      place(svg.querySelector(".c-dest"), b, S.landed || S.arc === null);
      if (landing) {
        L.landedKey = S.key;
        const ms = calm ? 0 : readDuration("--dur-ripple");
        const rip = svg.querySelector<SVGCircleElement>(".c-ripple");
        const dot = svg.querySelector<SVGCircleElement>(".c-dest-dot");
        if (ms && rip && typeof rip.animate === "function") {
          const css = getComputedStyle(document.documentElement);
          const ease = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
          // 落點漣漪（擴散後淡出）與迄站彈一下（按壓彈回的小一號）
          rip.animate([{ transform: "scale(1)", opacity: 0.95 }, { transform: "scale(5)", opacity: 0 }], { duration: ms, easing: ease("--ease-out", "ease-out") });
          dot?.animate([{ transform: "scale(1.7)" }, { transform: "scale(1)" }], { duration: ms, easing: ease("--ease-pop", "ease-out") });
        }
        link.onLand?.();
      }
      // 標籤：落地之後在弧頂（不蓋住起訖），停止營運沒有標籤
      const label = link.label;
      if (label) {
        const show = S.arc !== null && S.landed;
        label.hidden = !show;
        if (show && S.arc) {
          bez(S.arc, 0.5, tmp.P);
          tmp.P.y += 0.6;
          tmp.P.project(camera);
          const apex: [number, number] = [(tmp.P.x * 0.5 + 0.5) * size.width, (-tmp.P.y * 0.5 + 0.5) * size.height];
          const at = placeCommuteLabel(apex, [a, b].filter((p): p is [number, number] => p !== null), label.offsetWidth || 140, label.offsetHeight || 44, area);
          label.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
        }
      }
    } else {
      L.landedKey = "";
      if (link.label) link.label.hidden = true;
    }
  });

  return (
    <group>
      <primitive object={meshes.halo} />
      <primitive object={meshes.line} />
      <primitive object={meshes.comet} />
      <primitive object={meshes.dots} />
    </group>
  );
}

/**
 * Canvas 外：環、發射台、端點、漣漪（一張 SVG）與弧頂標籤（「頂溪 → 台北車站 296 人」）。位置由 CommuteFx 每格寫；
 * 這裡只依資料畫內容（哪幾站、名次、人數），顏色走 CSS token。不擋點擊（點擊判斷在 Selection 用 CommuteLink.rings）。
 */
export function CommuteLayer({ index, link }: { index: StationIndex; link: CommuteLink }) {
  const { aim, shot } = useCommuteScene(index);
  const still = useView((s) => s.still);
  const hour = useView((s) => (commuteReady(s.commute) ? s.commute.h : s.hour));
  const lastHour = useRef(hour);
  const dir = hourDir(lastHour.current, hour);
  useEffect(() => {
    lastHour.current = hour;
  }, [hour]);
  // 落地才出標籤（數字從空白跳出來）；改射或收起就重來
  const shotKey = shot ? `${shot.o}>${shot.d}` : "";
  const [landed, setLanded] = useState("");
  useEffect(() => {
    link.onLand = () => setLanded(shotKey);
    return () => {
      link.onLand = undefined;
    };
  }, [link, shotKey]);
  const calm = still || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const name = (id: string) => {
    const i = index.byId.get(id);
    return i === undefined ? "" : stationLabel(index.stations[i].display);
  };
  const n = shot && shot.companions !== null && shot.companions >= 10 ? formatNumber(shot.companions) : null;
  return (
    <div className="commute-layer" aria-hidden="true" data-calm={calm ? "" : undefined}>
      <svg
        className="commute-svg"
        ref={(el) => {
          link.svg = el;
        }}
      >
        {aim &&
          aim.ids.map((id, k) => (
            <g key={id} data-ring={id}>
              <line className="c-leader" data-off="" />
              <circle className="c-bead" r={3} visibility="hidden" />
              <g className="c-ring-at" visibility="hidden">
                {!calm && <circle className="c-pulse" r={13} style={{ animationDelay: `${k * 160}ms` }} />}
                <circle className="c-ring" r={13} />
                <circle className="c-core" r={9} />
                <text className="c-rank" y={4} textAnchor="middle">
                  {k + 1}
                </text>
              </g>
            </g>
          ))}
        {aim && (
          <g className="c-launch" visibility="hidden">
            <circle r={8} />
          </g>
        )}
        {shot && (
          <>
            <g className="c-origin" visibility="hidden">
              <circle r={6} />
            </g>
            <g className="c-dest" visibility="hidden">
              <circle className="c-ripple" r={6} />
              <circle className="c-dest-dot" r={6} />
            </g>
          </>
        )}
      </svg>
      <div
        className="clabel"
        hidden
        ref={(el) => {
          link.label = el;
        }}
      >
        {shot && (
          <>
            <span className="route">
              <i aria-hidden="true" />
              {name(shot.o)} → {name(shot.d)}
            </span>
            <b className="num">
              {shot.closed ? CLOSED : n === null ? formatCount(shot.companions) : landed === shotKey ? <><Odometer key={shotKey} text={n} dir={dir} enter calm={calm} /> 人</> : `${n} 人`}
            </b>
          </>
        )}
      </div>
    </div>
  );
}
