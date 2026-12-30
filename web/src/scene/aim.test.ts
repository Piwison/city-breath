// 拉一條通勤線的取景（3.27）：每一站、每個時段、平日與假日，起站與五個目標環都要在看得到、點得到的地方。
// 用最新月份的真實資料全部算一遍（起訖分片、站珠的實際高度、three.js 的鏡頭），畫面大小挑手機、手機橫放、筆電各一種。
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import basemapJson from "../../public/data/basemap.json";
import districtsJson from "../../public/data/2026-09/districts.json";
import stationsJson from "../../public/data/2026-09/stations.json";
import type { BasemapFile, DistrictsFile, OdShard, StationsFile } from "../data/types";
import { baseView, stationDestinations, stationIndex } from "../data/views";
import { ringVisible } from "./commuteFx";
import { dockOf, dockWidth } from "./dock";
import { frameArgs } from "./framing";
import { aimSpots, aimWindow } from "./Selection";

const basemap = basemapJson as unknown as BasemapFile;
const view = baseView(basemap, districtsJson as unknown as DistrictsFile);
const index = stationIndex(stationsJson as unknown as StationsFile, basemap.stationLines);
const OD = "public/data/2026-09/od/";
const shards = readdirSync(OD).map((f) => JSON.parse(readFileSync(OD + f, "utf8")) as OdShard);

/** 介面留下來的範圍（useSafeArea.ts 量的）：上方沒東西時從 18px 起；下方到「回到全景」膠囊（高 44）之上。 */
function area(size: { width: number; height: number }, safeTop: number) {
  const dock = dockOf(size);
  const pill = dock ? dock.gap + 44 : 184 + 8 + 44;
  return { width: size.width - dockWidth(size) + (dock?.gap ?? 0), height: size.height, top: safeTop, bottom: size.height - pill - 6 };
}

describe("拉一條通勤線：起站與最常去的五站都在畫面裡", () => {
  it.each([
    ["手機（瀏覽器工具列開著）", 390, 664, 18],
    ["手機，上方有連結說明", 390, 664, 72],
    ["手機橫放", 844, 340, 18],
    ["筆電", 1440, 900, 18],
  ])("%s %i×%i", (_, width, height, safeTop) => {
    const size = { width, height };
    const room = area(size, safeTop);
    const camera = new PerspectiveCamera(38, width / height, 0.5, 900);
    const p = new Vector3();
    const missed: string[] = [];
    let checked = 0;
    for (const shard of shards) {
      const origin = index.byId.get(shard.origin)!;
      for (const day of ["weekday", "holiday"] as const)
        for (let hour = 0; hour < 24; hour++) {
          const { operating, top } = stationDestinations(shard, origin, day, hour);
          if (!operating || top.length === 0) continue;
          checked++;
          const spots = aimSpots(view, index, [origin, ...top.map((d) => d.index)], day, hour, null);
          const [x, y, z, tx, ty, tz] = frameArgs(spots, aimWindow(size, safeTop), 38, 42, 170);
          camera.position.set(x, y, z);
          camera.lookAt(tx, ty, tz);
          camera.updateMatrixWorld();
          const seen = spots.every(([sx, sz, sy], k) => {
            p.set(sx, sy!, sz).project(camera);
            // 前兩個是起站（柱子收起、長出來），圈小一點，離邊緣近一點也畫
            return ringVisible((p.x * 0.5 + 0.5) * width, (-p.y * 0.5 + 0.5) * height, room, k < 2 ? 4 : 12);
          });
          if (!seen) missed.push(`${index.stations[origin].display} ${day} ${hour}`);
        }
    }
    expect(checked).toBeGreaterThan(3000);
    expect(missed).toEqual([]);
  });
});
