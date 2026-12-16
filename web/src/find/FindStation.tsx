// 「找你的站」（4.1，產品計畫 v2 決定 1、15；體驗原則 1、4）：3.24 起是首頁底座下排左邊的次按鈕（HomeDeck.tsx），
// 這裡只畫面板。按了從下方浮起搜尋面板（打字、依路線分組、最近用過的站在最上面）；選一站＝selectStation()：鏡頭飛到那站（Selection.tsx
// 的 SelectionCamera，減少動態時直接切）、開車站卡（3.12），卡上的「從這站找通勤」打開通勤面板。播放中也能直接按（不暫停；
// 選了站、開了卡才暫停，和點地圖一樣）。也可以不搜尋、直接點地圖。
// 搜尋面板的開關是首頁的暫時 UI 狀態（state/view.ts 的 searching，ScenePage 經 open／onOpenChange 傳進來；不進網址、不保存）；
// 通勤面板由 state/view.ts 的 commute 決定開不開：
// 起訖還沒選齊是這裡的通勤面板，選齊了（commuteReady）換成通勤卡（4.2；首頁由 ScenePage 的 Bottom 開，替代頁在這裡開）。
// 打開搜尋送 commute_input_started（AD-20，不帶 props；StationSearch.tsx 的 startSearch）。
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CommuteCard } from "../card/CommuteCard";
import { About, type AboutBasemap } from "../about/About";
import { loadBasemap, loadDistricts, loadMeta, loadMonths, loadStations } from "../data/load";
import { searchModel, type SearchModel } from "../data/stationSearch";
import type { DistrictsFile, Station } from "../data/types";
import { useMeta } from "../data/useMeta";
import { ErrorScreen } from "../error/ErrorScreen";
import { pickHour } from "../state/clock";
import { BAD_LINK_FALLBACK, LinkNotice, NEEDS_3D, staleLink } from "../share/LinkNotice";
import { clearViewQuery, parseQuery, planLink, showLatestMonth } from "../state/url";
import {
  clearCommute,
  commutePanel,
  commuteReady,
  openAbout,
  openCommute,
  restoreCommute,
  selectStation,
  setCommute,
  setDayType,
  setMonth,
  useView,
} from "../state/view";
import { CommuteInput, type CommuteData } from "./CommutePanel";
import { StationSearch } from "./StationSearch";
import { Sheet } from "./Sheet";
import "./find.css";

/** 找你的站的放大鏡（HomeDeck 的按鈕也用）。 */
export function PinIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.4 10.4L14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 首頁的搜尋面板與通勤面板。model：首頁已載入的車站與路線；stations：同月 stations.json 的站。
 * open／onOpenChange：搜尋面板開不開（按鈕在 HomeDeck，按了經 startSearch() 打開）。
 * 搭乘模式（8.6）停靠時從車站卡「從這站找通勤」照樣打開通勤面板。
 */
export function FindStation({
  model,
  stations,
  month,
  open,
  onOpenChange,
}: {
  model?: SearchModel;
  stations?: readonly Station[];
  month?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const commuteOpen = useView((s) => s.commute !== null);
  // 起訖選齊＝通勤卡（ScenePage 的 Bottom），通勤面板收起；從車站卡拉一條通勤線（3.25）是卡上的瞄準列，也不是這個面板
  const panel = useView((s) => commutePanel(s.commute));
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  // 通勤面板打開（車站卡「從這站找通勤」）時收起搜尋
  useEffect(() => {
    if (commuteOpen) onOpenChange(false);
  }, [commuteOpen, onOpenChange]);
  return (
    <>
      {open && model && (
        <Sheet title="找你的站" onClose={close}>
          <StationSearch
            model={model}
            mode="station"
            label="找車站"
            onPick={(id) => {
              onOpenChange(false);
              selectStation(id);
            }}
            footer={
              <button
                type="button"
                className="find-link"
                onClick={() => {
                  onOpenChange(false);
                  openCommute();
                }}
              >
                找通勤同路人：選起站和迄站 ›
              </button>
            }
          />
        </Sheet>
      )}
      {panel && model && stations && month && <CommuteSheet model={model} stations={stations} month={month} />}
    </>
  );
}

/** 首頁的通勤面板：meta.json 第一次打開才載（時段選單要用；通勤卡與分享卡沿用同一份快取）。 */
function CommuteSheet({ model, stations, month }: { model: SearchModel; stations: readonly Station[]; month: string }) {
  const meta = useMeta(month);
  return (
    <Sheet title="每天有多少人跟你同路？" onClose={clearCommute} wide>
      {meta.status === "error" ? (
        <p role="alert">資料載入失敗：{meta.message}</p>
      ) : meta.status === "ok" ? (
        <CommuteInput data={{ month, stations, model, meta: meta.meta }} />
      ) : (
        <p className="commute-status">載入中…</p>
      )}
    </Sheet>
  );
}

/** 替代頁的通勤卡 ×：回到面板，起站與時段保留（替代頁一直開著通勤輸入）。 */
const closeFallbackCard = () => setCommute({ d: null });

/**
 * 不支援 3D 的替代頁（AD-11）：同一個通勤面板與搜尋，直接攤在頁面上。
 * 車站、路線與 meta 在這裡自己載（替代頁沒有場景的資料）。
 */
export function FallbackFind() {
  const [data, setData] = useState<CommuteData>();
  const [aboutBasemap, setAboutBasemap] = useState<AboutBasemap>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string | null>(null);
  const commute = useView((s) => s.commute);
  useEffect(() => {
    let alive = true;
    loadMonths()
      .then(async ({ latest, months }) => {
        const [meta, st, basemap] = await Promise.all([loadMeta(latest), loadStations(latest), loadBasemap()]);
        if (!alive) return;
        const model = searchModel(st.stations, basemap.stationLines, basemap.lines);
        setMonth(latest);
        // 通勤卡的分享連結（4.2）：替代頁也回到同一張通勤卡（日型、起訖、時段）。
        // 6.5 審查「分享卡」M3：其他連結和 3D 首頁一樣說明並整理網址——看不懂的退回通勤面板、清掉網址；
        // 行政區卡、車站卡、搭乘的連結要 3D 才畫得出來，說明後清掉網址；舊月份照樣還原通勤卡並註明、網址換成最新月份
        const query = parseQuery();
        const districtIds = new Set(basemap.districts.map((d) => d.id));
        const plan = planLink(query, {
          months,
          latest,
          hasDistrict: (id) => districtIds.has(id),
          hasStation: (id) => model.byId.has(id),
          canBeDest: (id) => model.stations[model.byId.get(id) ?? -1]?.exitsRecorded === true,
          canRide: (line, id) => basemap.stationLines[id]?.includes(line as never) ?? false,
        });
        if (plan.kind === "fallback") {
          clearViewQuery();
          setNotice(BAD_LINK_FALLBACK);
        } else if (plan.kind === "restore") {
          if (plan.commute) {
            if (query.state.dayType) setDayType(query.state.dayType);
            pickHour(plan.commute.h);
            restoreCommute(plan.commute);
            if (plan.staleMonth) {
              showLatestMonth(latest);
              setNotice(staleLink(plan.staleMonth, latest));
            }
          } else if (plan.district || plan.station || plan.ride) {
            clearViewQuery();
            setNotice(NEEDS_3D);
          } else if (plan.staleMonth) {
            showLatestMonth(latest);
            setNotice(staleLink(plan.staleMonth, latest));
          }
        }
        setAboutBasemap({ sources: basemap.sources, notes: basemap.notes, lines: basemap.lines, headway: basemap.headway });
        setData({ month: latest, meta, stations: st.stations, model });
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);
  // 替代頁一直開著通勤輸入（起訖留空）
  useEffect(() => {
    if (!commute) openCommute(null);
  }, [commute]);
  // 資料載不到（6.5）：替代頁維持原本的靜態說明，這裡放錯誤畫面同一段說明與「再試一次」
  if (error) return <ErrorScreen inline detail={error} />;
  if (!data) return <p className="commute-status">載入車站中…</p>;
  return (
    <div className="find-inline">
      {notice && <LinkNotice inline text={notice} onClose={() => setNotice(null)} />}
      <CommuteInput data={data} />
      {/* 起訖選齊：同一張通勤卡從下方浮起（4.2）；面板留在頁面上，可以直接改起訖。
          掛在 body：替代頁的外框是玻璃面（backdrop-filter），在它裡面的卡片會被它框住，不會貼齊畫面下緣 */}
      {commuteReady(commute) &&
        createPortal(
          <div className="fallback-card-layer">
            <CommuteCard
              key={`${commute.o}>${commute.d}`}
              commute={commute}
              month={data.month}
              stations={data.stations}
              byId={data.model.byId}
              meta={data.meta}
              onClose={closeFallbackCard}
            />
          </div>,
          document.body,
        )}
      {/* 關於與資料來源（3.17）：替代頁沒有「⋯更多」，放一顆連結；通勤卡底部的來源連結也打開同一張 */}
      <button type="button" className="find-link" aria-haspopup="dialog" onClick={() => openAbout("top")}>
        關於與資料來源 ›
      </button>
      {aboutBasemap && <FallbackAbout month={data.month} stations={data.stations} basemap={aboutBasemap} />}
    </div>
  );
}

/** 替代頁的關於：行政區（districts.json）打開時才載（決定 29），掛在 body（同通勤卡的理由）。 */
function FallbackAbout({ month, stations, basemap }: { month: string; stations: readonly Station[]; basemap: AboutBasemap }) {
  const open = useView((s) => s.about !== null);
  const [districts, setDistricts] = useState<DistrictsFile>();
  useEffect(() => {
    if (!open || districts) return;
    let alive = true;
    loadDistricts(month)
      .then((d) => alive && setDistricts(d))
      .catch(() => alive && setDistricts({ v: 0, month, districts: [] }));
    return () => {
      alive = false;
    };
  }, [open, districts, month]);
  if (!open || !districts) return null;
  return createPortal(
    <div className="fallback-card-layer">
      <About month={month} basemap={basemap} stations={stations} districts={districts.districts} />
    </div>,
    document.body,
  );
}
