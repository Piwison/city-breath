// 首頁一打開就要的資料檔（AD-6）：load.ts 的 preloadHome() 抓的就是這幾個，vite.config.ts 也照這份清單在 index.html 放
// <link rel="preload">（6.7），瀏覽器讀到 HTML 就開始抓，不用等首包 JS 執行、也不用等 months.json 回來才知道月份。
// 兩邊共用一份，少一個或多一個都會被 scripts/check-build.mjs 與冒煙測試（每個檔只抓一次）擋下。
export const MONTHS_FILE = "months.json";
export const BASEMAP_FILE = "basemap.json";

/** 首頁要的資料檔（相對於 data/），依月份。 */
export const homeFiles = (month: string): string[] => [
  MONTHS_FILE,
  BASEMAP_FILE,
  `${month}/stations.json`,
  `${month}/districts.json`,
  `${month}/district-flows.json`,
];
