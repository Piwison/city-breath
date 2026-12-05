// 數字一位一位翻（3.25，原型 C 的「數字跳動」）：弧頂標籤與通勤卡第一行的人數。
// 換時段時每一位從下面（往後一小時）或上面（往前一小時）滑進來，舊的那一位滑出去後拿掉；每位數 --dur-enter、錯開 40ms。
// 只在真實的值之間換（commuteFx.ts odometerCells），不從 0 數上來。舊的那一位只是動畫：aria-hidden、滑完就移除，
// 字裡只留真實的值（答案句是 aria-live）。減少動態或靜態模式時直接換數字（--dur-enter 歸零或 calm）。動畫只動 transform。
// 平常（沒在翻）裡面就是一段純文字（和答案句的字一模一樣）；翻的時候才在這個 span 裡臨時拆成每一位一格，翻完收回純文字。
// 裡面的字由 dangerouslySetInnerHTML 給、React 不管子節點，所以臨時拆格不會和 React 的更新打架。
import { useLayoutEffect, useRef } from "react";
import { odometerCells } from "../scene/commuteFx";
import { readDuration } from "../styles/tokens";

/** 每一位錯開幾毫秒開始（原型 40ms）；只是錯開，不是時長。 */
const STAGGER = 40;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function Odometer({
  text,
  dir = 1,
  enter = false,
  calm = false,
  className = "odo num",
}: {
  text: string;
  /** 1＝往後一小時（新的一位從下面進來）、−1＝往前 */
  dir?: 1 | -1;
  /** 第一次掛上時每一位從空白跳出來（發射後） */
  enter?: boolean;
  calm?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef<string | null>(enter ? "" : text);
  const anims = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = prev.current;
    prev.current = text;
    if (!el || from === text) return;
    for (const a of anims.current) a.cancel();
    anims.current = [];
    const d = calm ? 0 : readDuration("--dur-enter");
    if (!d || typeof el.animate !== "function") {
      el.textContent = text;
      return;
    }
    const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out";
    const sgn = dir >= 0 ? 1 : -1;
    el.textContent = "";
    const running: Promise<unknown>[] = [];
    odometerCells(from === "" ? null : from, text).forEach((c, i) => {
      const cell = document.createElement("span");
      cell.className = "odo-c";
      const cur = document.createElement("span");
      cur.textContent = c.ch;
      cell.appendChild(cur);
      el.appendChild(cell);
      if (c.old === null) return;
      const a = cur.animate([{ transform: `translateY(${100 * sgn}%)` }, { transform: "none" }], { duration: d, easing, delay: i * STAGGER, fill: "backwards" });
      anims.current.push(a);
      running.push(a.finished);
      if (!c.old.trim()) return;
      const old = document.createElement("span");
      old.className = "odo-old";
      old.setAttribute("aria-hidden", "true");
      old.textContent = c.old;
      cell.appendChild(old);
      const b = old.animate([{ transform: "none" }, { transform: `translateY(${-100 * sgn}%)` }], { duration: d, easing, delay: i * STAGGER, fill: "forwards" });
      anims.current.push(b);
      running.push(b.finished);
    });
    // 翻完收回純文字（被下一次換數字取消時，下一次自己會重畫）
    Promise.all(running).then(
      () => {
        if (prev.current === text && ref.current === el) el.textContent = text;
      },
      () => {},
    );
  }, [text, dir, calm]);
  return <span ref={ref} className={className} dangerouslySetInnerHTML={{ __html: escapeHtml(text) }} />;
}
