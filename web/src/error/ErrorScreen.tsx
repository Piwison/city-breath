// 整頁錯誤畫面（6.5）：資料或場景分包載入失敗、斷線時，說清楚發生什麼事、可以怎麼辦，加一顆「再試一次」，
// 不留空白畫面。首頁（ScenePage）、場景分包本身載不到（main.tsx 的 AppBoundary）都用這一張；不支援 3D 的替代頁
// 維持原本的靜態頁，資料載不到時在頁面裡放同一段說明（inline）。
// 「再試一次」＝重新載入這一頁（網址不變，分享連結照樣還原）：場景分包、資料檔都重抓，最單純也最不會卡在半套狀態。
// 樣式只用 tokens（error.css），沒有動畫。
import { useEffect, useRef } from "react";
import { bootDone } from "../boot";
import "./error.css";

export interface ErrorCopy {
  title: string;
  body: string;
}

/**
 * 錯誤畫面的字（白話、說怎麼辦）。offline＝瀏覽器回報沒有網路（navigator.onLine === false）。
 * 技術細節（哪個檔、狀態碼）另外放在小字，給回報問題的人用。
 */
export function errorCopy(offline: boolean): ErrorCopy {
  return offline
    ? {
        title: "沒有連上網路",
        body: "這台裝置沒有連上網路，城市呼吸的資料下載不了。連上網路後，按「再試一次」。",
      }
    : {
        title: "資料沒有載入成功",
        body: "這次沒有順利下載城市呼吸的資料，可能是網路不穩，或網站暫時出了問題。按「再試一次」重新載入；一直不行的話，過幾分鐘再回來看看。",
      };
}

export const RETRY_LABEL = "再試一次";

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** 重新載入這一頁（網址不變）。 */
export const reloadPage = () => location.reload();

/**
 * 錯誤畫面。detail：技術細節（例如「載入 2026-09/stations.json 失敗：404」）；inline：放在替代頁裡（不是整頁）。
 * 整頁時收起品牌載入畫面、焦點放在「再試一次」，按 Enter 就能重來。
 */
export function ErrorScreen({ detail, inline = false, onRetry = reloadPage }: { detail?: string; inline?: boolean; onRetry?: () => void }) {
  const copy = errorCopy(isOffline());
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (inline) return;
    bootDone();
    retry.current?.focus({ preventScroll: true });
  }, [inline]);
  const body = (
    <div className={inline ? "error-box" : "hud error-card"} role="alert">
      {!inline && <p className="error-brand">城市呼吸</p>}
      <h1 className="error-title">{copy.title}</h1>
      <p className="error-body">{copy.body}</p>
      <button ref={retry} type="button" className="error-retry" onClick={onRetry}>
        {RETRY_LABEL}
      </button>
      {detail && <p className="error-detail">技術細節：{detail}</p>}
    </div>
  );
  return inline ? body : <main className="error-page">{body}</main>;
}
