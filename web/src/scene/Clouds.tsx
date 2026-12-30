// 雲（3.14，純裝飾，AD-23）：幾朵低多邊形雲在沙盤上空由西往東飄，白天在地圖上投下影子；入夜與放大看細節時淡出（clouds.ts）。
// 全部雲團一個 InstancedMesh（AD-6）；顏色 --cloud（AD-8）。點不到（raycast 關掉）。
// 影子跟著淡：陰影用的深度材質依不透明度丟掉四分之一、一半、四分之三的格子（2×2 的規則排列），取樣圈剛好把它抹平。
// 6.8 之前是隨機抖動，要靠很大的取樣圈才抹得平；取樣圈縮小後會看到雜點。
// 陰影圖只在有變化時重畫（shadow.ts）：播放中雲在飄就要求重畫（播放中光本來就在動）。
// 暫停時雲也停、不再為雲重畫陰影圖（3.21 預設，Piwi 可推翻；場景讓位給卡片，體驗原則 5）；淡入淡出照補。
// lite（quality.ts）：2 朵、不投影。減少動態或靜態模式：雲停在原位不飄。
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { IcosahedronGeometry, InstancedMesh, MeshDepthMaterial, MeshStandardMaterial, Object3D, type Material } from "three";
import { getView, time, useView } from "../state/view";
import { homeDistance } from "./CameraRig";
import { cloudFade, cloudLayout, CLOUD_OPACITY, driftX } from "./clouds";
import type { PlinthBox } from "./Plinth";
import { useTier, type Tier } from "./quality";
import { markShadow } from "./shadow";
import { useTokenColor } from "./useTokenColor";

const COUNT: Record<Tier, number> = { full: 4, lite: 2 };

function buildMesh(tier: Tier, box: PlinthBox) {
  const layout = cloudLayout(box, COUNT[tier]);
  const geo = new IcosahedronGeometry(1, 1);
  const mat = new MeshStandardMaterial({ flatShading: true, transparent: true, opacity: CLOUD_OPACITY, roughness: 1, metalness: 0 });
  // 陰影的深度材質：影子跟著雲一起淡
  const shadow = { value: 1 };
  const depth = new MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.uCloudShadow = shadow;
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", "uniform float uCloudShadow;\nvoid main() {")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
         vec2 cell = mod(floor(gl_FragCoord.xy), 2.0);
         float rank = cell.x == cell.y ? cell.x : 3.0 - cell.x;
         if ((rank + 0.5) / 4.0 >= uCloudShadow) discard;`,
      );
  };
  depth.customProgramCacheKey = () => "city-breath-clouds-depth";
  const mesh = new InstancedMesh(geo, mat, layout.puffs.length);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = tier === "full";
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return { mesh, mat, depth, shadow, layout };
}

export function Clouds({ box, reduced }: { box: PlinthBox; reduced: boolean }) {
  const tier = useTier();
  const controls = useThree((s) => s.controls) as { distance?: number } | null;
  const homeAt = useThree((s) => homeDistance(s.size.width / Math.max(1, s.size.height)));
  const on = useView((s) => s.layers.cloud);
  const still = useView((s) => s.still);
  const calm = reduced || still;

  const built = useMemo(() => buildMesh(tier, box), [tier, box]);
  const { mesh, mat } = built;
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mat.dispose();
      (built.depth as Material).dispose();
      mesh.dispose();
    },
    [built, mesh, mat],
  );
  const color = useTokenColor("--cloud");
  useEffect(() => {
    mat.color.copy(color);
  }, [mat, color]);

  // 每朵雲目前的 x（從佈局的起點開始飄）
  const xs = useMemo(() => built.layout.clouds.map((c) => c.x), [built]);
  const o = useMemo(() => new Object3D(), []);
  const last = useRef({ shown: false, placed: false, fade: -1 });

  // 圖層開關、換等級：陰影圖補一次
  useEffect(() => {
    markShadow();
    last.current.placed = false;
  }, [on, built]);

  useFrame(({ camera }, dt) => {
    const v = getView();
    const L = last.current;
    const distance = typeof controls?.distance === "number" ? controls.distance : camera.position.length();
    const fade = on ? cloudFade(time.t, distance / homeAt) : 0;
    const shown = fade > 0.02;
    mesh.visible = shown;
    if (!shown) {
      if (L.shown && mesh.castShadow) markShadow();
      L.shown = false;
      return;
    }
    mat.opacity = fade;
    built.shadow.value = fade / CLOUD_OPACITY;

    // 只在播放中飄（暫停時雲也停）
    const drift = !calm && v.playing;
    if (drift || !L.placed) {
      const { clouds, puffs } = built.layout;
      const k = Math.min(dt, 0.1) * v.speed;
      if (drift) for (let c = 0; c < clouds.length; c++) xs[c] = driftX(xs[c], clouds[c].v * k, box);
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        const c = clouds[p.cloud];
        o.position.set(xs[p.cloud] + p.dx, c.y + p.dy, c.z + p.dz);
        o.scale.setScalar(p.scale);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      L.placed = true;
    }

    // 雲影：剛出現、淡入淡出或飄動（只在播放中）時補畫；暫停時雲不動，陰影圖不為雲重畫
    if (mesh.castShadow) {
      const changed = !L.shown || Math.abs(fade - L.fade) > 0.02;
      if (changed || drift) {
        markShadow();
        L.fade = fade;
      }
    }
    L.shown = true;
  });

  return <primitive object={mesh} />;
}
