// 「關於與資料來源」（3.17；R7、R8；產品計畫 v2 決定 15、26）：首頁「⋯更多」的第一項，或卡片、圖層底部的
// 「資料：…・來源 ›」打開。從下方浮起的面板（外框同「找你的站」，find/Sheet.tsx），蓋在底座或小卡上面，
// 關掉回到原本的畫面。開不開、捲到哪一段在 state/view.ts 的 about（不進網址、不保存）。
// 內容：網站名與一句話、資料月份、五項資料說明、來源清單（只由 meta.json 與 basemap.json 的 sources 產生，
// data/about.ts）、畫面上哪些是示意、決定 26 的六項、決定 15 的行政區界線、只存在這個瀏覽器的東西（state/progress.ts）。
// 程式裡不寫來源名稱與機關名（about.test.ts 擋）；說明裡的區數、站數、天數、時段都由資料算。
// 動畫只有面板的淡入（find.css 的 --dur-enter），減少動態時直接出現。
import { useEffect, useRef } from "react";
import {
  aboutSources,
  boundaryNotes,
  branchLines,
  districtCoverage,
  primarySource,
  trainlessHours,
  unrecordedExits,
  type SourceRow,
} from "../data/about";
import { HIDDEN } from "../data/format";
import type { BasemapFile, District, Station } from "../data/types";
import { useMeta, type MetaState } from "../data/useMeta";
import { Sheet } from "../find/Sheet";
import { monthLabel } from "../share/card";
import { STORED_ITEMS } from "../state/progress";
import { closeAbout, useView, type AboutSection } from "../state/view";
import "./about.css";

/** 網站名與一句話（6.2 載入畫面、3.11 同一句；Piwi 2026-11-11 定稿）。 */
export const SITE_NAME = "城市呼吸";
export const TAGLINE = "台北捷運的一天：每小時誰去了哪";

export type AboutBasemap = Pick<BasemapFile, "sources" | "notes" | "lines" | "headway">;

export interface AboutProps {
  month: string;
  basemap: AboutBasemap;
  /** 當月 stations.json 的站（環狀線站數、行政區界線的例子） */
  stations: readonly Pick<Station, "id" | "display" | "district" | "exitsRecorded">[];
  /** 當月 districts.json 的區（區數、行政區界線的例子） */
  districts: readonly Pick<District, "id" | "name" | "city" | "stations">[];
}

const joinHours = (hours: number[]) => hours.map((h) => `${h} 點`).join("、");

function Sources({ rows }: { rows: SourceRow[] }) {
  return (
    <ul className="about-sources">
      {rows.map((r) => (
        <li key={r.key}>
          <a href={r.href} target="_blank" rel="noopener noreferrer">
            {r.name}
          </a>
          <span>
            {r.publisher}・{r.license}
            {r.missing ? `・這一版沒有用到${r.note ? `：${r.note}` : ""}` : r.retrieved ? `・取得 ${r.retrieved}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 面板內容（meta.json 從外面給，測試可以直接餵）。 */
export function AboutView({ month, basemap, stations, districts, meta, section = "top" }: AboutProps & { meta: MetaState; section?: AboutSection }) {
  const sourcesRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const ok = meta.status === "ok" ? meta.meta : null;
  // 從卡片底部打開：捲到來源清單；從更多打開：頂端（捲動不做動畫，減少動態時也一樣）
  useEffect(() => {
    if (section === "sources") sourcesRef.current?.scrollIntoView({ block: "start" });
    else topRef.current?.scrollIntoView({ block: "start" });
  }, [section, ok]);

  const primary = ok ? primarySource(ok) : undefined;
  const list = ok ? aboutSources(ok, basemap) : null;
  const cover = districtCoverage(districts);
  const cities = [...new Set(districts.map((d) => d.city))].join("與");
  const circular = unrecordedExits(stations);
  const notes = boundaryNotes(stations, districts);
  const branches = branchLines(basemap);
  const lineO = basemap.lines.find((l) => l.id === "O")?.name;
  const noTrain = ok ? trainlessHours(ok.serviceHours, basemap.headway) : null;
  const examples = notes.map((n) => `${n.display}站在${n.district}`).join("、");

  return (
    <div className="about-body">
      <div ref={topRef} className="about-hero">
        <p className="about-name">{SITE_NAME}</p>
        <p className="about-tagline">{TAGLINE}</p>
        <p className="about-month">
          資料：{monthLabel(month)}
          {ok ? `・平日 ${ok.dayCounts.weekday} 天、假日 ${ok.dayCounts.holiday} 天的平均` : ""}
        </p>
        <p className="about-lede">用北捷每月公開的起訖人次，看上個月台北的作息。這不是即時資料，也不做路線規劃；非商業的個人作品。</p>
      </div>

      <section aria-labelledby="about-data">
        <h3 id="about-data">這份資料</h3>
        <dl className="about-dl">
          <div>
            <dt>出處</dt>
            <dd>{primary ? `${primary.publisher}〈${primary.name}〉，每月公開一次。` : meta.status === "error" ? `資料說明載入失敗：${meta.message}` : "載入中…"}</dd>
          </div>
          <div>
            <dt>授權</dt>
            <dd>{primary ? `${primary.license}。其他資料各自的授權列在下方來源清單。` : "見下方來源清單。"}</dd>
          </div>
          <div>
            <dt>起訖是什麼</dt>
            <dd>起訖是進站與出站的配對：只知道從哪一站進、哪一站出，不是實際走的路線，也不知道在哪裡轉車。小時是進站的時段；每個數字是這個月平日或假日的平均。</dd>
          </div>
          <div>
            <dt>少於 10 人或不公開、環狀線</dt>
            <dd>
              沒有數字的起訖，畫面上一律寫「{HIDDEN}」，是兩種情況之一：這個月平均少於 10 人；或是這一格公開了，就能用其他公開的數字推算出別的小數字，所以同一組再多藏一格（這種格的人數不一定少於
              10）。兩種都不顯示數字、不排名，畫面上也不分是哪一種。環狀線的 {circular}{" "}
              個站由新北捷運營運，資料裡只有進站、沒有出站：這些站的出站寫「未入檔」、不能當迄站，區內有環狀線站的行政區「誰來」會少算。
            </dd>
          </div>
          <div>
            <dt>活動日</dt>
            <dd>
              大日子（之後上線）：哪一天人特別多由資料算出，和同一個月同星期幾的平常比；原因只來自場館檔期的公開資料（列在下方來源清單）與人工查證的活動表，每筆都附來源網址。查不到來源的寫「原因未查證」，不猜。
            </dd>
          </div>
        </dl>
      </section>

      <section ref={sourcesRef} aria-labelledby="about-sources" className="about-anchor">
        <h3 id="about-sources">來源清單</h3>
        {list ? (
          <>
            <h4>這個月的資料</h4>
            <Sources rows={list.month} />
            <h4>底圖</h4>
            <Sources rows={list.basemap} />
          </>
        ) : (
          <p className="about-note" role={meta.status === "error" ? "alert" : undefined}>
            {meta.status === "error" ? `來源清單載入失敗：${meta.message}` : "載入來源清單中…"}
          </p>
        )}
        {basemap.notes.length > 0 && (
          <>
            <h4>底圖附註</h4>
            <ul className="about-list">
              {basemap.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="about-sketch">
        <h3 id="about-sketch">畫面上哪些是示意</h3>
        <ul className="about-list">
          <li>
            <b>街廓與樹</b>：不是真實建物。疏密依附近車站的平日全日進出人數，高低隨這小時區內車站的人數起伏；山上、河上與公園不蓋房子。
          </li>
          <li>
            <b>列車</b>：位置是示意，不是真實列車在哪裡。同一條線相鄰兩班的間隔，照官方公告的每小時發車班距（區間的中點）換算，尖峰比較密；環狀線沒有班距資料，不畫列車。
          </li>
          <li>
            <b>地標</b>：位置照公開資料，造型是示意（地標之後才加進場景）。
          </li>
          <li>
            <b>雲</b>：純裝飾，入夜與放大時淡出。
          </li>
        </ul>
        <p className="about-note">其他都是資料：</p>
        <ul className="about-list">
          <li>
            <b>流向</b>：各行政區之間每小時的起訖人次（這個月平日或假日的平均），線寬與人數成正比，少於 10 人或不公開的不畫。
          </li>
          <li>
            <b>車站柱</b>：各站這小時的進站＋出站，柱高依人數的平方根；全城視角不畫，放大或點一區才出現；停止營運時沒有柱、站珠熄燈。
          </li>
          <li>
            <b>地形、海、河川、綠地、捷運路線、行政區</b>：照下方來源清單的公開資料；地形的高度刻意拉高，看得出盆地；環狀線的路線色是暫定。
          </li>
        </ul>
      </section>

      <section aria-labelledby="about-fine">
        <h3 id="about-fine">幾件事先說清楚</h3>
        <ul className="about-list">
          <li>
            <b>人數怎麼進位</b>：平均＝這個月同一種日子（平日或假日）的總人次 ÷ 天數，四捨五入到整數（剛好一半時取偶數）。行政區的數字是區內各站的總人次先加起來再除以天數，所以和各站的數字相加可能差幾人。
          </li>
          <li>
            <b>沒有車站的區</b>：
            {cover.total
              ? `${cities}共 ${cover.total} 區，其中 ${cover.withStations} 區有捷運站。其他 ${cover.without} 區沒有區塊、區名與人數，也點不到；落在底座範圍裡的只畫地形與河川。`
              : "沒有捷運站的區沒有區塊、區名與人數，也點不到；落在底座範圍裡的只畫地形與河川。"}
          </li>
          <li>
            <b>支線班距</b>：{branches.length ? `${branches.join("、")}用各自公告的班距；` : ""}
            其他線上的分支{lineO ? `（例如${lineO}往蘆洲、往迴龍兩頭）` : ""}共用那條線的一份班距，所以分支上的列車間隔和主線一樣。
          </li>
          <li>
            <b>0 點的列車</b>：
            {noTrain === null
              ? "午夜到清晨有幾個小時資料裡有人進出站，但官方公告的班距沒有涵蓋，所以畫面上沒有列車。"
              : noTrain.length
                ? `${joinHours(noTrain)}資料裡有人進出站，但官方公告的班距沒有這幾個小時，所以畫面上沒有列車；流向與人數照常顯示。`
                : "每個有人進出站的小時都有官方班距。"}
          </li>
          <li>
            <b>淡水地標的位置</b>：淡水的地標（河上的船）放在淡水老街。公開地圖上「淡水河口」的座標落在海上、不在任何一區，所以改用河岸的老街；造型是示意。
          </li>
          <li>
            <b>市界外的綠地</b>：公園與河濱綠地只有臺北市的資料；新北市沒有公開的公園範圍，所以臺北市界外的公園畫成一般地面，河川照畫。
          </li>
        </ul>
      </section>

      <section aria-labelledby="about-district">
        <h3 id="about-district">行政區照官方界線</h3>
        <p className="about-note">
          車站屬於哪一區，照官方的行政區界線與車站出口的平均位置判定，和站名給人的印象不一定相同{examples ? `：${examples}` : ""}。「找你的站」依路線分組，不用知道站在哪一區。
        </p>
      </section>

      <section aria-labelledby="about-stored">
        <h3 id="about-stored">只存在這個瀏覽器</h3>
        <p className="about-note">網站沒有帳號。下面這些只存在這個瀏覽器，不放進網址與分享圖，也不會傳出去；清除這個網站的瀏覽資料就會消失。</p>
        <ul className="about-list">
          {STORED_ITEMS.map((s) => (
            <li key={s.field}>
              <b>{s.label}</b>：{s.detail}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** 「關於」面板：state/view.ts 的 about 不是 null 才畫。meta.json 用到才載（決定 29，和通勤卡同一份快取）。 */
export function About(props: AboutProps) {
  const section = useView((s) => s.about);
  const meta = useMeta(section ? props.month : undefined);
  if (!section) return null;
  return (
    <Sheet title="關於" onClose={closeAbout} className="about-sheet">
      <div className="about-scroll">
        <AboutView {...props} meta={meta} section={section} />
      </div>
    </Sheet>
  );
}
