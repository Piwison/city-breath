// 天光：一盞會投影的方向光（白天太陽、夜裡月亮）＋半球光＋曝光，全部由 daylight.ts 從 clock 的時刻算出（AD-8、AD-11）。
// 材質顏色不動，日夜只改這裡的光與天空。影子的範圍、取樣、偏移與重畫時機在 shadow.ts（6.8）。
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { DirectionalLight, HemisphereLight, Vector3 } from "three";
import { advance } from "../state/clock";
import { getView, time } from "../state/view";
import { lightingAt, type Lighting } from "./daylight";
import {
  CITY_HALF,
  markShadow,
  RIDE_AHEAD,
  RIDE_BELOW,
  RIDE_HALF,
  RIDE_STEP,
  SHADOW_FAR,
  SHADOW_NEAR,
  shadowBias,
  shadowRadius,
  snapCenter,
  takeShadow,
  texelOf,
  type V3,
} from "./shadow";
import { rgbaToColor } from "./useTokenColor";

/** 每格算一次的光，Sky 也讀它。 */
export interface FrameLight {
  t: number;
  lighting: Lighting | null;
}

export function Daylight({ frame, shadowMapSize }: { frame: MutableRefObject<FrameLight>; shadowMapSize: number }) {
  const gl = useThree((s) => s.gl);
  const key = useMemo(() => new DirectionalLight(), []);
  const hemi = useMemo(() => new HemisphereLight(), []);
  // live 的 CSSStyleDeclaration：每次讀的都是目前的 token 值，不是快取（AD-8）
  const read = useMemo(() => {
    const cs = getComputedStyle(document.documentElement);
    return (name: string) => cs.getPropertyValue(name).trim();
  }, []);
  /** 陰影範圍：一半寬度與中心（全城＝原點；搭乘＝鏡頭前方） */
  const area = useRef({ half: 0, center: [0, 0, 0] as V3 });
  const lastPos = useRef("");
  const dirtyFrames = useRef(3);

  useEffect(() => {
    // 陰影圖不每格自動重畫：有變化的地方呼叫 markShadow()，ShadowGate 決定什麼時候畫
    gl.shadowMap.autoUpdate = false;
    markShadow();
    return () => {
      gl.shadowMap.autoUpdate = true;
      key.dispose();
      hemi.dispose();
    };
  }, [gl, key, hemi]);

  useEffect(() => {
    key.castShadow = true;
    // 尺寸改了要丟掉舊的陰影圖，下一次陰影 pass 依新尺寸重建
    key.shadow.map?.dispose();
    key.shadow.map = null;
    key.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    key.shadow.normalBias = 0.02;
    key.shadow.radius = shadowRadius(shadowMapSize);
    area.current.half = 0;
    dirtyFrames.current = 3;
  }, [key, shadowMapSize]);

  const tmp = useMemo(() => new Vector3(), []);
  useFrame(({ camera }, dt) => {
    advance(dt);
    const t = time.t;
    const a = area.current;

    // 陰影範圍：搭乘中（鏡頭已經貼近地面）只蓋鏡頭前方，走遠了才移；其他時候蓋整個底座
    const near = getView().ride !== null && camera.position.y < RIDE_BELOW;
    const half = near ? RIDE_HALF : CITY_HALF;
    let moved = a.half !== half;
    if (near) {
      camera.getWorldDirection(tmp).setY(0).normalize().multiplyScalar(RIDE_AHEAD).add(camera.position);
      if (moved || Math.hypot(tmp.x - a.center[0], tmp.z - a.center[2]) > RIDE_STEP) {
        a.center = [tmp.x, 0, tmp.z];
        moved = true;
      }
    } else if (moved) a.center = [0, 0, 0];
    if (moved) {
      a.half = half;
      Object.assign(key.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: SHADOW_NEAR, far: SHADOW_FAR });
      key.shadow.camera.updateProjectionMatrix();
    }

    if (!moved && frame.current.lighting && frame.current.t === t && dirtyFrames.current <= 0) return;
    const L = lightingAt(t, read);
    frame.current = { t, lighting: L };
    const dir = L.key.position;
    const c = near ? snapCenter(a.center, dir, texelOf(half, shadowMapSize)) : a.center;
    key.target.position.set(...c);
    key.position.set(c[0] + dir[0], c[1] + dir[1], c[2] + dir[2]);
    key.shadow.bias = shadowBias(half, shadowMapSize, dir[1] / Math.hypot(...dir));
    key.intensity = L.key.intensity;
    rgbaToColor(L.key.color, key.color);
    rgbaToColor(L.hemi.sky, hemi.color);
    rgbaToColor(L.hemi.ground, hemi.groundColor);
    hemi.intensity = L.hemi.intensity;
    gl.toneMappingExposure = L.exposure;
    const pos = [...c, ...dir].map((v) => v.toFixed(2)).join(",");
    if (pos !== lastPos.current || dirtyFrames.current > 0) {
      lastPos.current = pos;
      markShadow();
    }
    dirtyFrames.current--;
  });

  return (
    <>
      <primitive object={hemi} />
      <primitive object={key} />
      <primitive object={key.target} />
    </>
  );
}

/** 掛在畫布的最後面（useFrame 照掛載順序跑）：這一格所有圖層都更新完了，才決定要不要重畫陰影圖。 */
export function ShadowGate() {
  const gl = useThree((s) => s.gl);
  useFrame(() => {
    if (takeShadow(performance.now(), getView().playing)) gl.shadowMap.needsUpdate = true;
  });
  return null;
}
