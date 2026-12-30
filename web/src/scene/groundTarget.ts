// 鏡頭看著的點留在地面（3.26）：camera-controls 朝游標縮放時沿著畫面平面移動那個點，會升到空中或沉到地下。純函式，CameraRig 用。

interface P {
  x: number;
  y: number;
  z: number;
}

/** 從鏡頭 p 看向 t 的視線落在地面（y＝0）的點；看不到地面（往上看、鏡頭在地面以下）是 null。 */
export function onGround(p: P, t: P): [number, number, number] | null {
  if (p.y <= 0 || t.y >= p.y) return null;
  const k = p.y / (p.y - t.y);
  return [p.x + (t.x - p.x) * k, 0, p.z + (t.z - p.z) * k];
}

/** 看著的點在離地 y 的地方時，沿視線到地面還有多遠（在地下是負的）。polar：0＝正上方往下看。 */
export function groundReach(y: number, polar: number): number {
  return y / Math.max(0.05, Math.cos(polar));
}
