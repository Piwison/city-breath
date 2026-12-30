import { Component, StrictMode, Suspense, lazy, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { bootStep } from "./boot";
import { preloadHome } from "./data/load";
import { ErrorScreen } from "./error/ErrorScreen";
import { startAnalytics } from "./track";
import "./styles/app.css";

// 首頁就是微縮城市場景（3.5）。品牌載入畫面已經在 index.html（6.2）；這裡一啟動就同時開始抓首頁資料與
// three／R3F 場景分包（AD-6：不一先一後），兩邊都算進載入畫面的進度。場景拿到的資料是 load.ts 的快取（scene/homeData.ts）。
const scene = bootStep(import("./scene/ScenePage"));
for (const p of preloadHome()) bootStep(p);
const ScenePage = lazy(() => scene);

// 計數（AD-20）：只有 Vercel 上的建置會掛上
startAnalytics();

/**
 * 場景分包載不到（斷線、部署換版後舊分包不在了）或畫面丟出沒接住的錯誤：整頁錯誤畫面＋「再試一次」（6.5），
 * 不留空白。Canvas 建立失敗另由 SceneBoundary 換成不支援 3D 的替代頁。
 */
class AppBoundary extends Component<{ children: ReactNode }, { failed: string | null }> {
  state = { failed: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { failed: e instanceof Error ? e.message : String(e) };
  }
  render() {
    return this.state.failed !== null ? <ErrorScreen detail={this.state.failed} /> : this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppBoundary>
      {/* 等場景分包時畫面由品牌載入畫面蓋著，這裡不另外顯示 */}
      <Suspense fallback={null}>
        <ScenePage />
      </Suspense>
    </AppBoundary>
  </StrictMode>,
);
