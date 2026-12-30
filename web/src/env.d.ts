/** vite.config 的 define：在 Vercel 上建置（VERCEL=1）時為 true，計數才送出（track.ts，AD-20）。 */
declare const __VERCEL_ANALYTICS__: boolean;
/** 資料版本（vite.config.ts，6.7）：public/data 全部內容的雜湊；資料網址的 ?v=。開發與測試時是 "dev"。 */
declare const __DATA_REV__: string;
