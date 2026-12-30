// 畫布（Canvas）內外共用的東西：場景每格把位置寫進來，畫布外的標籤、定位點與點擊判斷直接讀，不經 React（AD-16 的例外）。
// ScenePage 建一份，一路傳給 World、標籤層與底座。
import type { CameraLink } from "./CameraRig";
import type { CommuteLink } from "./commuteFx";
import type { CrownLink } from "./Crown";
import type { LabelBoard, LabelEls } from "./DistrictLabels";
import type { PressLink } from "./DistrictLift";
import type { LegendLink } from "./FlowLegend";
import type { FlowLabelEls } from "./Flows";
import type { GemLink } from "./Gems";
import type { StationLink } from "./Stations";

/** Canvas 內外共用、不經 React 的物件：標籤 DOM、標籤佔位與安全區、圖例與緞帶縮放、鏡頭按鈕、按壓、站珠位置。 */
export interface Overlays {
  labels: LabelEls;
  flowLabels: FlowLabelEls;
  board: LabelBoard;
  legend: LegendLink;
  camera: CameraLink;
  press: PressLink;
  stations: StationLink;
  /** 拉一條通勤線（3.25）：目標環的螢幕位置（點擊判斷）、場景上方的 SVG 與弧頂標籤 */
  commute: CommuteLink;
  /** 這個時段最忙皇冠（8.2）：皇冠中心的螢幕位置（點擊判斷）與畫面上的定位點 */
  crown: CrownLink;
  /** 城市徽章的寶石（8.3）：寶石中心的螢幕位置（點擊判斷）與畫面上的定位點 */
  gems: GemLink;
}

export const createOverlays = (): Overlays => ({
  labels: { current: [] },
  flowLabels: { current: [] },
  board: { rects: [], version: 0, stationRects: [], stationVersion: 0, safeTop: 0, safeBottom: Number.MAX_SAFE_INTEGER, safeRight: Number.MAX_SAFE_INTEGER },
  legend: { bars: [], px: 4, k: 1 },
  camera: {},
  press: {},
  stations: { els: new Map(), spots: [], beads: new Map(), beadVersion: 0 },
  commute: { rings: [], svg: null, label: null },
  crown: { spot: null, marker: null },
  gems: { spots: [], markers: new Map() },
});
