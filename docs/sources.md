# 來源清單：字型與網站圖示

網站用到的外部資料與素材，以及它們的授權。3.15 建立（自帶字型，決定 19、AD-17）。

- **資料與底圖的出處與授權看 repo 根目錄的 [SOURCES.md](../SOURCES.md)**（6.5）：它和網站的「關於與資料來源」（3.17，`web/src/about/About.tsx`）由同一份資料產生——`web/public/data/{月份}/meta.json` 與 `web/public/data/basemap.json` 的 `sources[]`（名稱、機關、網址、授權、取得日期、sha256，AD-1），測試（`web/src/sources/sourcesDoc.test.ts`）逐字比對，不手寫第二份。原本 2026-11-17 抄在這裡的資料表已移除。
- 網站不向任何外部網址載入資料、圖磚、地形、字型或音檔（AD-1）；字型與圖示都在 `web/public/`。
- 這份文件只記字型與網站圖示的細節（怎麼產生、怎麼更新）；SOURCES.md 的字型一節與這裡的授權由同一個測試比對。

## 字型

| 字型 | 用在哪裡 | 檔案 | 來源 | 授權 |
| --- | --- | --- | --- | --- |
| Manrope（400、700）基本拉丁與數字子集 | 分享圖與連結預覽圖的數字與英文（`--font-num`，決定 19）；介面仍用系統字 | `web/public/fonts/manrope-num-400.woff2`、`manrope-num-700.woff2`；授權全文 `web/public/fonts/OFL.txt` | npm 套件 `@fontsource/manrope` 5.3.0 的 latin 子集，再用 `web/scripts/subset_fonts.py`（fontTools）裁成 U+0020–007E 與幾個標點；原作 The Manrope Project Authors（https://github.com/sharanda/manrope） | SIL Open Font License 1.1 |
| 中文 | 介面與分享圖的中文 | 不隨網站發布 | 使用者裝置的系統字型（`--font`：Noto Sans TC、PingFang TC、Microsoft JhengHei） | — |

改字型或子集時：更新 `@fontsource/manrope` 版本後在 `web/` 跑 `uv run --with "fonttools[woff]" python scripts/subset_fonts.py`，並改這張表。

## 網站圖示與連結預覽圖

`web/public/favicon.svg`、`apple-touch-icon.png`、`og.png` 是本專案自己畫的（`web/src/share/mark.ts`、`render.ts` 的 `drawLinkPreview`，顏色取自 tokens.css），沒有外部素材；中文字是產生時的系統字型（Noto Sans CJK，SIL OFL 1.1）點陣化在圖裡。重新產生：`npm run dev` 後跑 `node scripts/brand-assets.mjs`。
