// 下方面板的外框（4.1 搜尋與通勤面板；3.17 關於）：從 FindStation.tsx 拆出來，關於面板也用，不必反過來依賴搜尋。
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { FOCUS, rescueFocus } from "../state/focus";
import "./find.css";

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 下方面板的外框：標題、×、Esc 關閉；關掉時焦點回到打開它的按鈕（還在畫面上的話）。3.17 的「關於」也用它。
 * Esc 只關面板：在捕獲階段先接住並 preventDefault，蓋在底下的車站卡（CardFrame 聽 window 的 keydown）就不跟著關。
 */
export function Sheet({
  title,
  onClose,
  children,
  wide,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  /** 另外加的 class（3.17 關於面板） */
  className?: string;
}) {
  const back = useRef<Element | null>(null);
  const ref = useRef<HTMLElement>(null);
  // 打開它的按鈕：要在裡面的輸入框搶到焦點之前記（子元件的 effect 先跑，layout effect 又比所有 effect 早）
  useLayoutEffect(() => {
    back.current = document.activeElement;
  }, []);
  useEffect(() => {
    // 鍵盤（6.5）：打開它的按鈕跟著不見（例：更多清單翻回），裡面又沒有輸入框搶焦點時，焦點接到面板本身
    rescueFocus(FOCUS.panel, () => ref.current);
    const onKey = (e: KeyboardEvent) => {
      // 分享面板（dialog）開著時 Esc 歸它；正在選字（注音、倉頡）時 Esc 是取消選字，不關面板
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      onClose();
    };
    addEventListener("keydown", onKey, true);
    return () => {
      removeEventListener("keydown", onKey, true);
      const el = back.current;
      if (el instanceof HTMLElement && el.isConnected) el.focus({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <section ref={ref} tabIndex={-1} className={`hud find-sheet${className ? ` ${className}` : ""}`} data-wide={wide ? "" : undefined} role="dialog" aria-label={title}>
      <header className="find-sheet-head">
        <h2>{title}</h2>
        <button type="button" className="find-close" aria-label={`關閉${title}`} onClick={onClose}>
          <CloseIcon />
        </button>
      </header>
      {children}
    </section>
  );
}
