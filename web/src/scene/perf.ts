// 6.4 真機實測：`?debug=perf` 才動態載入效能面板（Canvas 內的探針＋Canvas 外的面板，同一個分包）；
// 沒帶時不抓那個分包（scripts/check-build.mjs 檢查面板程式不在首包與這個分包裡）。
import { lazy } from "react";

const load = () => import("../debug/PerfPanel");
export const PerfProbe = lazy(() => load().then((m) => ({ default: m.PerfProbe })));
export const PerfPanel = lazy(() => load().then((m) => ({ default: m.PerfPanel })));
