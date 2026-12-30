// 量介面佔掉多少畫面（6.9 從 ScenePage 拆出來）：流向標籤、站名、目標環只放在上方 HUD 與底座（或小卡）之間。
// 結果寫進 LabelBoard（場景每格讀）與 .scene-page 上的兩個 CSS 變數：--dock-top（底座或小卡上緣離畫面底多遠）、
// --hint-bottom（再加上「回到全景」膠囊）；膠囊、搭乘控制與停駛提示靠這兩個定位。
import { useEffect, type RefObject } from "react";
import type { LabelBoard } from "./DistrictLabels";

/** when：這些值變了就重新掛觀察並重量（換卡、換高度、上車、搜尋面板）。 */
export function useSafeArea(
  { main, top, dock }: { main: RefObject<HTMLElement | null>; top: RefObject<HTMLElement | null>; dock: RefObject<HTMLElement | null> },
  board: LabelBoard,
  when: readonly unknown[],
): void {
  // 流向標籤的安全區：上方 HUD 的下緣到首頁底座（或小卡）的上緣；「回到全景」膠囊出現時到它的上緣（3.24）。
  // 畫面、HUD 大小變了或換成小卡就重量。
  // 小卡兩段高度（3.22）只動 transform（大小不變），所以換段、拖曳結束與滑動結束（transitionend）也重量：標籤讓路到卡片上方
  // 時要跟著卡片的上緣（體驗原則 5）。
  useEffect(() => {
    // 底座在搜尋、通勤面板蓋著時是 hidden（量不到）：當作沒有
    const bottom = () => dock.current?.querySelector<HTMLElement>(".scene-dock:not([hidden]), .card") ?? null;
    // 「回到全景」膠囊（3.24）在底座或小卡右上方：停駛提示與流向標籤再往上讓
    const pill = () => dock.current?.querySelector<HTMLElement>(".home-recenter") ?? null;
    // 上方第二排的「這個時段最忙」名牌（8.2）：在 .scene-top 裡、絕對定位，量的時候一起算（流向標籤讓到它下面）
    const plate = () => top.current?.querySelector<HTMLElement>(".crown-plate") ?? null;
    const measure = () => {
      const tops0 = [top.current, plate()].map((el) => el?.getBoundingClientRect()).filter((r): r is DOMRect => !!r && r.height > 0);
      const t = tops0.length ? tops0.reduce((a, b) => (b.bottom > a.bottom ? b : a)) : undefined;
      const d = bottom()?.getBoundingClientRect();
      const tops = [pill()]
        .map((el) => el?.getBoundingClientRect())
        .filter((r): r is DOMRect => !!r && r.height > 0)
        .map((r) => r.top);
      const edge = d ? Math.min(d.top, ...tops) : innerHeight;
      board.safeTop = t ? Math.round(t.bottom) + 6 : 0;
      board.safeBottom = Math.round(edge) - 6;
      // 膠囊貼在底座（或小卡）上緣之上；停駛提示（決定 8）再往上，放在膠囊（沒有時是底座或小卡）正上方：距離交給 CSS
      if (d) main.current?.style.setProperty("--dock-top", `${Math.round(innerHeight - d.top)}px`);
      main.current?.style.setProperty("--hint-bottom", `${Math.round(innerHeight - edge)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const el of [top.current, bottom(), pill(), plate()]) if (el) ro.observe(el);
    // 底座在搜尋、通勤面板打開時收起、關掉時回來，膠囊出現、收起：下方換了元素或 hidden 就重量
    const mo = new MutationObserver(() => {
      for (const el of [pill(), bottom(), plate()]) if (el) ro.observe(el);
      measure();
    });
    if (dock.current) mo.observe(dock.current, { childList: true, subtree: true, attributeFilter: ["hidden"] });
    // 名牌出現、收起（開卡、上車）也重量
    if (top.current) mo.observe(top.current, { childList: true, subtree: true, attributeFilter: ["hidden"] });
    addEventListener("resize", measure);
    const d = dock.current;
    d?.addEventListener("transitionend", measure);
    d?.addEventListener("pointerup", measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      removeEventListener("resize", measure);
      d?.removeEventListener("transitionend", measure);
      d?.removeEventListener("pointerup", measure);
    };
  }, [board, ...when]);
}
