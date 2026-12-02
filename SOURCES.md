# 來源清單

<!-- 這份檔案由 web/src/sources/sourcesDoc.ts 產生，不要手改：在 web/ 跑 `npm run sources` 重新產生（`npm test` 會逐字比對）。 -->

城市呼吸用到的資料、底圖、字型與套件，以及它們的出處與授權。本專案的程式碼以 Apache License 2.0 授權（見 [LICENSE](LICENSE)）；下面列的資料、字型與套件各自照它們原本的授權，不因此改變。

資料與底圖兩節和網站「關於與資料來源」的來源清單出自同一份資料：`web/public/data/{月份}/meta.json` 與 `web/public/data/basemap.json` 的 `sources`（AD-1）。取得日期與檔案的 sha256 記在那兩個檔裡。

## 資料（每月，2025-10～2026-09）

| 資料集 | 提供機關 | 授權 | 用到的月份 |
| --- | --- | --- | --- |
| [臺北捷運每日分時各站 OD 流量統計資料](https://data.gov.tw/dataset/128506) | 臺北大眾捷運股份有限公司 | 政府資料開放授權條款－第1版 | 2025-10～2026-09 |
| [臺北捷運車站出入口座標](https://data.gov.tw/dataset/128428) | 臺北大眾捷運股份有限公司 | 政府資料開放授權條款－第1版 | 2025-10～2026-09 |
| [全國村里界圖（依鄉鎮市區代碼合併為鄉鎮市區界）](https://data.gov.tw/dataset/7438) | 內政部國土測繪中心 | 政府資料開放授權條款－第1版 | 2025-10～2026-09 |
| [臺北小巨蛋場地租用資訊](https://data.taipei/dataset/detail?id=f0497727-b2cd-46fa-87c8-c6af6bb9eada) | 臺北大眾捷運股份有限公司 | 政府資料開放授權條款－第1版 | 2025-10～2026-09 |
| [臺北花博公園展館資訊](https://data.taipei/dataset/detail?id=19c3ec8b-7743-460e-83db-6ddc51d10a3c) | 臺北市政府產業發展局 | 政府資料開放授權條款－第1版 | 2025-10～2025-12 |
| [中山堂演出訊息](https://data.taipei/dataset/detail?id=bf51fdc3-6823-427a-8713-5e2471dec597) | 臺北市中山堂管理所 | 政府資料開放授權條款－第1版 | 2025-10～2026-09 |

## 底圖（不分月份）

| 資料集 | 提供機關 | 授權 | 備註 |
| --- | --- | --- | --- |
| [Copernicus DEM GLO-30（N25 E121 圖塊）](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) | European Space Agency（Copernicus） | Copernicus DEM 授權（GLO-30 Public 免費提供給公眾）：© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved |  |
| [Copernicus DEM GLO-30（N24 E121 圖塊）](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) | European Space Agency（Copernicus） | Copernicus DEM 授權（GLO-30 Public 免費提供給公眾）：© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved |  |
| [臺北都會區大眾捷運系統路網圖](https://data.taipei/dataset/detail?id=afccd2ac-75b1-4362-9099-45983e332776) | 臺北市政府捷運工程局 | 政府資料開放授權條款－第1版 |  |
| [臺北市河流](https://data.taipei/dataset/detail?id=9b854e09-b44e-4e02-ae5a-47b860fdba20) | 臺北市政府工務局水利工程處 | 政府資料開放授權條款－第1版 |  |
| [臺北市水綠地圖集：公園綠地_公園](https://data.taipei/dataset/detail?id=5b277432-f534-4d09-a24c-d3f6b514e042) | 臺北市政府工務局 | 政府資料開放授權條款－第1版 |  |
| [臺北市水綠地圖集：公園綠地_河濱高灘地](https://data.taipei/dataset/detail?id=5b277432-f534-4d09-a24c-d3f6b514e042) | 臺北市政府工務局 | 政府資料開放授權條款－第1版 |  |
| [河川河道](https://data.gov.tw/dataset/25781) | 經濟部水利署 | 政府資料開放授權條款－第1版 |  |
| [臺北捷運路線資料服務](https://data.taipei/dataset/detail?id=cb9b4bd5-a648-41be-9287-11bc5b3e2343) | 臺北大眾捷運股份有限公司 | 政府資料開放授權條款－第1版 |  |
| [臺北捷運路線發車班距頻率資料服務](https://data.taipei/dataset/detail?id=6d15899a-ff77-4a39-8203-a3addfe1fa28) | 臺北大眾捷運股份有限公司 | 政府資料開放授權條款－第1版 |  |
| [OpenStreetMap：捷運板南線永寧—頂埔段軌道（way 806164088）](https://www.openstreetmap.org/way/806164088) | OpenStreetMap contributors | ODbL 1.0（© OpenStreetMap contributors；https://www.openstreetmap.org/copyright） |  |
| [地標位置（pipeline/config/landmarks.csv，每列附 Wikidata 項目網址）](https://www.wikidata.org/) | Wikidata | CC0 1.0 |  |

底圖的附註（`basemap.json` 的 `notes`）：

- 地形：Copernicus DEM GLO-30 是數值地表模型（含建物與植被），重取樣成約 60 公尺並平滑後，切成 40／120／250／400／600／850 公尺六層；高程存公尺，垂直誇張在網站端。
- 公園綠地只有臺北市資料；新北市沒有公開的公園範圍。
- 信義線東延段（象山—廣慈/奉天宮，2026-08-30 通車）用路網圖的東延段線形，含站後的尾軌。路網圖缺段以直線補上，標 approx。
- 河川：臺北市河流（河川用地）與水利署河川河道合併；河道面含高灘地，臺北市已有河濱高灘地綠地的地方畫成綠地。
- 班距是臺北捷運公司公告的發車間隔區間（分鐘），各線取 RouteID 為「線-1」的路線，另有新北投（R-3）、小碧潭（G-3）支線；同線其他 RouteID 未列。環狀線不在這份資料裡，沒有班距。
- 地標位置取自 Wikidata（CC0），造型是示意；所屬行政區由管線依國土測繪中心界線判定。
- 路網圖缺的軌道改用 OpenStreetMap 的軌道線（© OpenStreetMap contributors，ODbL 1.0）：OpenStreetMap：捷運板南線永寧—頂埔段軌道（way 806164088）；接縫是兩份圖的端點直接相連。

## 字型

| 字型 | 用在哪裡 | 檔案 | 來源 | 授權 |
| --- | --- | --- | --- | --- |
| Manrope（400、700）基本拉丁與數字子集 | 分享圖與連結預覽圖的數字與英文（--font-num） | web/public/fonts/manrope-num-400.woff2、manrope-num-700.woff2；授權全文 web/public/fonts/OFL.txt | The Manrope Project Authors（https://github.com/sharanda/manrope），經 npm 套件 @fontsource/manrope | SIL Open Font License 1.1 |

中文用使用者裝置的系統字型，不隨網站發布。網站圖示與連結預覽圖是本專案自己畫的（細節與重新產生的方法見 [docs/sources.md](docs/sources.md)）。

## 套件（網站用到的 npm 套件，68 個）

從 `web/package-lock.json` 讀出（不含只在開發、測試與建置時用的套件）；授權是各套件 `package.json` 自己寫的。彙總管線（`pipeline/`，Python）的套件只在產生資料時用，不隨網站發布，不列在這裡。

| 套件 | 版本 | 授權 |
| --- | --- | --- |
| @babel/runtime | 7.29.13 | MIT |
| @dimforge/rapier3d-compat | 0.12.0 | Apache-2.0 |
| @mediapipe/tasks-vision | 0.10.17 | Apache-2.0 |
| @monogrid/gainmap-js | 3.7.3 | MIT |
| @react-three/drei | 10.7.9 | MIT |
| @react-three/fiber | 9.8.2 | MIT |
| @tweenjs/tween.js | 23.1.3 | MIT |
| @types/draco3d | 1.4.10 | MIT |
| @types/offscreencanvas | 2019.7.3 | MIT |
| @types/react | 19.3.0 | MIT |
| @types/react-reconciler | 0.28.9 | MIT |
| @types/stats.js | 0.17.4 | MIT |
| @types/three | 0.186.0 | MIT |
| @types/webxr | 0.5.24 | MIT |
| @use-gesture/core | 10.3.1 | MIT |
| @use-gesture/react | 10.3.1 | MIT |
| @vercel/analytics | 2.0.1 | MIT |
| base64-js | 1.5.1 | MIT |
| bidi-js | 1.1.0 | MIT |
| buffer | 6.0.3 | MIT |
| camera-controls | 3.1.2 | MIT |
| cross-env | 7.0.3 | MIT |
| cross-spawn | 7.0.6 | MIT |
| csstype | 3.2.3 | MIT |
| detect-gpu | 5.0.70 | MIT |
| draco3d | 1.5.9 | Apache-2.0 |
| fflate | 0.6.11 | MIT |
| fflate | 0.8.3 | MIT |
| glsl-noise | 0.0.0 | MIT |
| gsap | 3.15.1 | Standard 'no charge' license: https://gsap.com/standard-license. |
| hls.js | 1.7.4 | Apache-2.0 |
| ieee754 | 1.2.1 | BSD-3-Clause |
| immediate | 3.0.6 | MIT |
| is-promise | 2.2.2 | MIT |
| isexe | 2.0.0 | ISC |
| its-fine | 2.1.1 | MIT |
| lie | 3.3.0 | MIT |
| maath | 0.10.8 | MIT |
| meshline | 3.3.1 | MIT |
| meshoptimizer | 1.1.1 | MIT |
| path-key | 3.1.1 | MIT |
| potpack | 1.0.2 | ISC |
| promise-worker-transferable | 1.0.4 | Apache-2.0 |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| react-use-measure | 2.1.7 | MIT |
| require-from-string | 2.0.2 | MIT |
| scheduler | 0.28.0 | MIT |
| shebang-command | 2.0.0 | MIT |
| shebang-regex | 3.0.0 | MIT |
| stats-gl | 2.4.2 | MIT |
| stats.js | 0.17.0 | MIT |
| suspend-react | 0.1.3 | MIT |
| three | 0.170.0 | MIT |
| three | 0.186.1 | MIT |
| three-mesh-bvh | 0.8.3 | MIT |
| three-stdlib | 2.36.1 | MIT |
| troika-three-text | 0.52.5 | MIT |
| troika-three-utils | 0.52.5 | MIT |
| troika-worker-utils | 0.52.0 | MIT |
| tunnel-rat | 0.1.2 | MIT |
| use-sync-external-store | 1.7.0 | MIT |
| utility-types | 3.11.0 | MIT |
| webgl-constants | 1.1.1 | MIT（package.json 沒寫，照套件的 LICENSE 檔） |
| webgl-sdf-generator | 1.1.1 | MIT |
| which | 2.0.2 | ISC |
| zustand | 4.5.7 | MIT |
| zustand | 5.1.0 | MIT |
