// 場景的畫布（6.8），取代 R3F 的 <Canvas>。
// <Canvas> 會把整個 three.js 註冊成 JSX 元素，打包時一個類別都丟不掉；這裡只註冊場景用 JSX 寫到的幾種（ELEMENTS），
// 沒用到的打包時就拿掉。其餘和 <Canvas> 一樣：跟著容器大小、場景裡丟出的錯誤交給外面的 SceneBoundary。
// 解析度跟著畫質等級（quality.ts）。R3F 的物件指標事件沒有接：點選由 Selection.tsx 自己判斷，鏡頭控制直接聽畫布。
import { createRoot, extend, type ReconcilerRoot, type RenderProps, type Size } from "@react-three/fiber";
import { Component, useEffect, useLayoutEffect, useRef, useState, type PointerEventHandler, type ReactNode } from "react";
import { Group, Line, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from "three";
import { useMaxDpr } from "./quality";

/** 場景用 JSX 寫到的 three.js 元素（sceneElements.test.ts 比對原始碼；用到新的要加進來）。 */
export const ELEMENTS = { Group, Line, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry };
extend(ELEMENTS);

/** 場景裡的錯誤傳到畫布外面。 */
class Catch extends Component<{ onError: (e: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    this.props.onError(e);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export interface SceneCanvasProps extends Pick<RenderProps<HTMLCanvasElement>, "gl" | "camera" | "shadows"> {
  className?: string;
  /** 螢幕閱讀器讀到的說明 */
  label: string;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  children: ReactNode;
}

export function SceneCanvas({ className, label, onPointerDown, children, gl, camera, shadows }: SceneCanvasProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<ReconcilerRoot<HTMLCanvasElement> | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [error, setError] = useState<{ e: unknown } | null>(null);
  const dpr = Math.min(window.devicePixelRatio || 1, useMaxDpr());
  if (error) throw error.e;

  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (s && s.width === width && s.height === height ? s : { width, height, top: 0, left: 0 }));
    });
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  // 每次重繪都把設定與內容交給場景的 root；量到大小之前不建 renderer（那時疊在場景上的標籤也都掛好了）
  useLayoutEffect(() => {
    if (!size || !(size.width > 0 && size.height > 0)) return;
    const fail = (e: unknown) => setError({ e });
    root.current ??= createRoot(canvas.current!);
    root.current.configure({ gl, camera, shadows, dpr, size }).catch(fail);
    root.current.render(<Catch onError={fail}>{children}</Catch>);
  });

  useEffect(
    () => () => {
      root.current?.unmount();
      root.current = null;
    },
    [],
  );

  return (
    <div ref={box} className={className} role="img" aria-label={label} onPointerDown={onPointerDown}>
      <canvas ref={canvas} />
    </div>
  );
}
