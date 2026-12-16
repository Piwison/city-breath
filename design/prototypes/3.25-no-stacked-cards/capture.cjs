// 3.25 卡片不重疊（原型）的背景與資料：從建置版拍真實截圖、讀畫面上的字，從 web/public/data/2026-09/ 讀數字，寫進 index.html。
//
//   cd web && npm run build && npx vite preview --port 4325 --strictPort   # 另開一個終端機
//   node design/prototypes/3.25-no-stacked-cards/capture.cjs bg            # 拍背景、讀字、算數字 → 寫進 index.html 的兩段 JSON
//                                                                          # （--no-inject：只存進暫存，之後再 inject）
//   node design/prototypes/3.25-no-stacked-cards/capture.cjs inject        # 把暫存的背景與資料寫進 index.html
//   node design/prototypes/3.25-no-stacked-cards/capture.cjs shots         # 用原型本身拍 shots/（390×844、DPR 2；步驟在 shots.json）
//
// 背景（390×844、DPR 2、藏起 HUD，存成 WebP）：
//   home-H    首頁全景，平日 H 點（7、8、9）
//   zoom-H    選過頂溪後關卡：鏡頭留在原地（決定 6），站點得到（zoomtpe-H 是台北車站）
//   ding-H    選了頂溪（車站卡開著時的鏡頭與站對站緞帶）
//   tpe-H     選了台北車站
//   dingoff-H、tpeoff-H 同 ding-H、tpe-H，但流向圖層關掉（C 瞄準時的場景；B、C 的迄站沒有 focus 截圖時用它畫通勤弧線）
//   focus-X-H 頂溪的車站卡點了目的地 X：鏡頭飛到那條緞帶的中點；流向圖層關掉（原型自己畫通勤弧線）
//   ride-H    搭板南線停靠台北車站
// 每張背景都記下畫面上各站珠的螢幕位置（場景 StationLink.spots，從 React 元件的 props 讀），原型用來畫弧線、放點擊熱點。
// 數字：站的進出、前 5 目的地、起訖人數都由這支腳本從 JSON 算，並和建置版畫面上的字逐一對照（不一致就停下來）。
// 卡上的句子（一句答案、類型、個性、去哪幾區）照抄建置版畫面上的字。
// swiftshader 一秒只畫一兩格：等待都看站珠位置是否停住，不用固定秒數。
const { chromium } = require(process.env.PW || "playwright");
const fs = require("fs");
const path = require("path");

const HERE = __dirname;
const ROOT = path.resolve(HERE, "../../..");
const DATA = path.join(ROOT, "web/public/data");
const MONTH = "2026-09";
const BASE = process.env.BASE || "http://localhost:4325";
const HOURS = [7, 8, 9];
const DING = "sd3f4ec1f"; // 頂溪
const TPE = "s560caae9"; // 台北車站
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--proxy-bypass-list=<-loopback>"];
const VIEW = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const HIDE = `.card,.scene-top,.home-recenter,.ride-controls,.ride-end,.home-deck,.scene-dock,.scene-notice,.find-sheet,dialog,[data-perf-panel]{visibility:hidden!important}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const lineToken = (id) => `--line-${id.toLowerCase().replace(/-/g, "")}`;
const fmt = (n) => Math.round(n).toLocaleString("zh-TW");
const count = (n) => (n === null || n < 10 ? "少於 10 人" : `${fmt(n)} 人`);

// ── 從資料算（照 web/src/data 的同名函式） ──
const stationsFile = read(`${MONTH}/stations.json`);
const ST = stationsFile.stations;
const byId = new Map(ST.map((s, i) => [s.id, i]));
const districts = new Map(read(`${MONTH}/districts.json`).districts.map((d) => [d.id, d.name]));
const basemap = read("basemap.json");
const meta = read(`${MONTH}/meta.json`);
const lineNames = new Map(basemap.lines.map((l) => [l.id, l.name]));
const od = (id) => read(`${MONTH}/od/${id}.json`);

/** stationVolume：這小時進站、出站、進出（環狀線只有進站）。 */
function volume(s, h) {
  const e = s.weekday.entries[h];
  const x = s.weekday.exits[h];
  if (e === null && x === null) return { entries: null, exits: null, total: null };
  return { entries: e, exits: s.exitsRecorded ? x : null, total: s.exitsRecorded ? (e ?? 0) + (x ?? 0) : e };
}
/** computeCommute 的排名：起站這小時去各站（不含自己）由多到少；少於 10 人的格在資料裡就是 null（AD-3）。 */
function ranked(shard, oi, h) {
  const row = shard.weekday[h];
  if (!row) return null;
  return row
    .map((avg, station) => ({ station, avg }))
    .filter((x) => x.avg !== null && x.station !== oi)
    .sort((a, b) => b.avg - a.avg);
}

function originData(id) {
  const i = byId.get(id);
  const s = ST[i];
  const shard = od(id);
  const hours = {};
  for (let h = 0; h < 24; h++) {
    const r = ranked(shard, i, h);
    hours[h] = {
      ...volume(s, h),
      departures: shard.weekdayDepartures[h] ?? null,
      // 起站這小時到每一站的平均人次（120 格，索引同 stations.json；null＝少於 10 人或停駛）
      row: shard.weekday[h],
      top: r ? r.slice(0, 5).map((x) => ({ id: ST[x.station].id, v: x.avg })) : null,
    };
  }
  const series = s.weekday.entries.map((e, h) => {
    const x = s.weekday.exits[h];
    if (e === null && x === null) return null;
    return s.exitsRecorded ? (e ?? 0) + (x ?? 0) : e;
  });
  return { id, name: s.display, district: districts.get(s.district), lines: basemap.stationLines[id], hours, series };
}

// ── 讀建置版畫面 ──
const spotsOf = (p) =>
  p.evaluate(() => {
    const el = document.querySelector(".slabel");
    if (!el) return [];
    const k = Object.keys(el).find((x) => x.startsWith("__reactFiber"));
    for (let f = el[k]; f; f = f.return) {
      const pr = f.memoizedProps;
      if (pr && pr.link && Array.isArray(pr.link.spots)) return pr.link.spots.map((s) => ({ id: s.id, x: s.x, y: s.y }));
    }
    return [];
  });
/** 每站一個位置（同一站可能有站珠與名牌兩個點，取第一個＝站珠）。 */
const spotMap = (list) => {
  const out = {};
  for (const s of list) if (!out[s.id]) out[s.id] = [Math.round(s.x * 10) / 10, Math.round(s.y * 10) / 10];
  return out;
};
/** 等鏡頭停下：某站的螢幕位置連續兩次幾乎不動。 */
async function settle(p, id, ms = 60000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < ms) {
    await sleep(1800);
    const m = spotMap(await spotsOf(p));
    const now = m[id] ?? null;
    if (now && last && Math.hypot(now[0] - last[0], now[1] - last[1]) < 0.6) return m;
    last = now;
  }
  throw new Error(`鏡頭沒停住（${id}）`);
}
const hide = (p, on) =>
  p.evaluate(
    ([css, on]) => {
      let el = document.getElementById("hud-off");
      if (!el) {
        el = document.createElement("style");
        el.id = "hud-off";
        document.head.appendChild(el);
      }
      el.textContent = on ? css : "";
    },
    [HIDE, on],
  );
const text = (p, sel) => p.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
const texts = (p, sel) => p.$$eval(sel, (els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));

async function readStationCard(p) {
  const card = ".card[data-kind=station]";
  await p.waitForSelector(`${card} .card-dest li`, { timeout: 180000 });
  return {
    kicker: await text(p, `${card} .card-kicker`),
    title: await text(p, `${card} h2`),
    when: await text(p, `${card} .card-when`),
    answer: await text(p, `${card} .card-answer`),
    lines: await texts(p, `${card} .card-lines > span`),
    stats: await texts(p, `${card} .card-stats > div`),
    typeTag: await text(p, `${card} .card-type-tag`),
    typeDesc: await text(p, `${card} .card-type p`),
    storyHead: await text(p, `${card} .card-story b`),
    story: await texts(p, `${card} .card-story p`),
    sparkHead: await text(p, `${card} .card-spark-wrap h3`),
    destHead: await text(p, `${card} .card-sec-key`),
    dest: await texts(p, `${card} .card-dest li`),
    more: await text(p, `${card} .card-more`),
    notes: await texts(p, `${card} .card-note`),
    action: await text(p, `${card} .card-action`),
    source: await text(p, `${card} .source-line`),
  };
}

async function readCommuteCard(p) {
  const card = ".card[data-kind=commute]";
  await p.waitForSelector(`${card} .commute-near button`, { timeout: 180000 });
  return {
    kicker: await text(p, `${card} .card-kicker`),
    title: await text(p, `${card} h2`),
    when: await text(p, `${card} .card-when`),
    back: await text(p, `${card} .card-back`),
    answer: await text(p, `${card} .card-answer`),
    nearHead: await text(p, `${card} .commute-near-wrap h3`),
    near: await p.$$eval(`${card} .commute-near button`, (bs) => bs.map((b) => b.getAttribute("aria-label"))),
    stats: await texts(p, `${card} .card-stats > div`),
    topHead: await p.locator(`${card} .card-sec`).nth(1).innerText(),
    top: await texts(p, `${card} .commute-top li`),
    notes: await texts(p, `${card} .card-note`),
  };
}

async function webp(conv, png) {
  return conv.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d").drawImage(img, 0, 0);
    return c.toDataURL("image/webp", 0.62);
  }, png.toString("base64"));
}

/** 檢查：兩個值不一樣就停下來（數字只能來自資料與建置版畫面）。 */
const mismatches = [];
function same(label, a, b) {
  if (JSON.stringify(a) !== JSON.stringify(b)) mismatches.push({ label, data: a, site: b });
}

async function bg() {
  const browser = await chromium.launch({ args: GL });
  const ctx = await browser.newContext(VIEW);
  const conv = await (await browser.newContext()).newPage();
  const BG = {};
  const SPOTS = {};
  const SITE = { station: {}, commute: {}, home: {} };
  const errors = [];
  const open = async (q) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(180000);
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(`${BASE}/?month=${MONTH}&day=weekday&${q}`);
    await p.waitForSelector("#boot", { state: "detached", timeout: 180000 });
    return p;
  };
  const shoot = async (p, key, spots) => {
    await hide(p, true);
    await sleep(1600);
    BG[key] = await webp(conv, await p.screenshot());
    if (spots) SPOTS[key] = spots;
    await hide(p, false);
    console.log("bg", key, Math.round(BG[key].length / 1024), "KB");
  };

  // 1. 首頁全景＋時間列的字
  for (const h of HOURS) {
    const p = await open(`hour=${h}`);
    await p.waitForSelector(".deck-ride:not([disabled])");
    await sleep(6000);
    const lines = (await p.locator(".home-deck").innerText()).split("\n").map((t) => t.trim()).filter(Boolean);
    SITE.home[h] = { clock: lines.find((t) => /^\d\d:\d\d$/.test(t)), sub: lines.find((t) => t.includes("平均")), phase: await p.evaluate(() => document.documentElement.dataset.phase || "day") };
    await shoot(p, `home-${h}`);
    if (h === 8) {
      // 「找你的站」清單（依路線分組，照建置版）
      await p.click(".deck-find");
      await p.waitForSelector(".find-item");
      SITE.groups = await p.$$eval(".find-list section[aria-label]", (secs) =>
        secs
          .filter((s) => s.getAttribute("aria-label") !== "最近用過")
          .map((s) => ({
            name: s.getAttribute("aria-label"),
            note: s.querySelector(".find-head small")?.textContent ?? null,
            items: [...s.querySelectorAll(".find-item")].map((b) => b.querySelector(".find-name").textContent),
          })),
      );
      SITE.searchPlaceholder = await p.getAttribute(".find-search input", "placeholder");
    }
    await p.close();
  }

  // 2. 頂溪、台北車站的車站卡（鏡頭、站對站緞帶）；頂溪關卡後鏡頭留在原地＝放大的首頁
  for (const [id, tag] of [
    [DING, "ding"],
    [TPE, "tpe"],
  ]) {
    for (const h of HOURS) {
      const p = await open(`hour=${h}&station=${id}`);
      await p.waitForSelector(".card[data-kind=station]");
      const spots = await settle(p, id);
      SITE.station[`${id}-${h}`] = await readStationCard(p);
      await shoot(p, `${tag}-${h}`, spots);
      // 關卡：鏡頭留在原地（決定 6），站點得到
      await p.click(".card .card-close");
      await p.waitForSelector(".deck-ride:not([disabled])");
      const z = await settle(p, id);
      await shoot(p, `${id === DING ? "zoom" : "zoomtpe"}-${h}`, z);
      await p.close();
    }
  }

  // 3. 頂溪點了目的地：鏡頭飛到緞帶中點。流向圖層先關掉（原型自己畫通勤弧線，不和真的緞帶疊在一起）
  {
    const p = await open("hour=8");
    await p.waitForSelector(".deck-ride:not([disabled])");
    await p.click(".deck-more");
    await p.click('.mitem:has-text("圖層")');
    await p.locator(".layer-list label", { hasText: "行政區流向" }).locator("input").uncheck();
    await p.click(".deck-more");
    await p.click(".deck-find");
    await p.fill(".find-search input", "頂溪");
    await p.locator(".find-item", { hasText: "頂溪" }).first().click();
    await p.waitForSelector(".card[data-kind=station] .card-dest li");
    // 選了站、流向關掉（C 瞄準時的場景、B 與 C 迄站沒有「鏡頭帶過去」截圖時的場景）：鏡頭同 ding-H
    const offHours = async (tag, id) => {
      await shoot(p, `${tag}-8`, await settle(p, id));
      await p.click('.card .card-step[aria-label="前一小時"]');
      await sleep(5000);
      await shoot(p, `${tag}-7`, await settle(p, id));
      await p.click('.card .card-step[aria-label="後一小時"]');
      await sleep(1500);
      await p.click('.card .card-step[aria-label="後一小時"]');
      await sleep(5000);
      await shoot(p, `${tag}-9`, await settle(p, id));
      await p.click('.card .card-step[aria-label="前一小時"]');
      await sleep(3000);
    };
    await offHours("dingoff", DING);
    await p.click(".card .card-grip");
    await sleep(1200);
    const top8 = originData(DING).hours[8].top;
    for (const t of top8) {
      const name = ST[byId.get(t.id)].display;
      await p.locator(".card-dest button", { hasText: name }).click();
      await sleep(2500);
      const spots = await settle(p, DING);
      await shoot(p, `focus-${t.id}-8`, spots);
      if (t.id === TPE) {
        for (const [step, h] of [
          ["前一小時", 7],
          ["後一小時", 8],
          ["後一小時", 9],
        ]) {
          await p.click(`.card .card-step[aria-label="${step}"]`);
          await sleep(5000);
          if (h !== 8) await shoot(p, `focus-${t.id}-${h}`, await settle(p, DING));
        }
        await p.click('.card .card-step[aria-label="前一小時"]');
        await sleep(3000);
      }
    }
    // 台北車站（流向一樣關著）
    await p.click(".card .card-close");
    await p.waitForSelector(".deck-find:not([disabled])");
    await p.click(".deck-find");
    await p.fill(".find-search input", "台北車站");
    await p.locator(".find-item", { hasText: "台北車站" }).first().click();
    await p.waitForSelector(".card[data-kind=station] .card-dest li");
    await offHours("tpeoff", TPE);
    await p.close();
  }

  // 4. 搭乘停靠台北車站
  for (const h of HOURS) {
    const p = await open(`hour=${h}&ride=BL&station=${TPE}`);
    await p.waitForSelector(".card[data-kind=station] .card-dest li");
    await sleep(9000);
    SITE.station[`ride-${TPE}-${h}`] = await readStationCard(p);
    SITE.rideButtons = await p.$$eval(".ride-controls button", (bs) => bs.map((b) => b.textContent.trim()));
    await shoot(p, `ride-${h}`);
    await p.close();
  }

  // 5. 通勤卡的字（建置版的通勤卡）與分享面板
  // 台北車站 → 市政府：搭乘停靠台北車站時的例子（平日 8 點從台北車站出發最常去的一站）
  const cityHall = ST.find((s) => s.display === "市政府").id;
  const pairs = [...HOURS.map((h) => [DING, TPE, h]), [TPE, cityHall, 8]];
  for (const [o, d, h] of pairs) {
    const p = await open(`hour=${h}&from=${o}&to=${d}&at=${h}`);
    SITE.commute[`${o}-${d}-${h}`] = await readCommuteCard(p);
    if (o === DING && h === 8) {
      await p.click(".card[data-kind=commute] .card-share");
      await p.waitForSelector("dialog[open] .share-btn");
      await sleep(1500);
      SITE.share = {
        title: await text(p, "dialog[open] h2"),
        buttons: await texts(p, "dialog[open] .share-btn"),
        label: await text(p, "dialog[open] .share-url span"),
        url: await p.$eval("dialog[open] .share-url input", (i) => i.value),
      };
    }
    await p.close();
  }
  await browser.close();
  if (errors.length) console.log("頁面錯誤", errors);
  return { BG, SPOTS, SITE };
}

/** 用資料算原型要的數字，和建置版畫面的字對照。 */
function buildData(SITE, SPOTS) {
  const origins = { [DING]: originData(DING), [TPE]: originData(TPE) };
  // 車站卡：這小時進出與前 5 目的地，對照建置版
  for (const [key, card] of Object.entries(SITE.station)) {
    const m = key.match(/^(?:ride-)?(s[0-9a-f]+)-(\d+)$/);
    const o = origins[m[1]];
    const h = Number(m[2]);
    const H = o.hours[h];
    same(`${key} 進出`, [fmt(H.entries), fmt(H.exits), fmt(H.total)], card.stats.map((t) => t.split(" ")[0]));
    same(`${key} 前 5`, H.top.map((t) => `${ST[byId.get(t.id)].display} ${count(t.v)}`), card.dest.map((t) => t.replace(/^\d+ /, "")));
    // 句子照抄建置版
    o.hours[h].answer = card.answer;
    o.hours[h].more = card.more;
    o.card = {
      kicker: card.kicker,
      typeTag: card.typeTag,
      typeDesc: card.typeDesc,
      storyHead: card.storyHead,
      story: card.story,
      notes: card.notes,
      destHead: card.destHead,
      sparkHead: card.sparkHead,
      source: card.source,
    };
  }
  // 通勤卡：人數、名次、這小時出發，對照建置版
  for (const [key, c] of Object.entries(SITE.commute)) {
    const [oid, did, hs] = key.split("-");
    const h = Number(hs);
    const oi = byId.get(oid);
    const di = byId.get(did);
    const r = ranked(od(oid), oi, h);
    const v = od(oid).weekday[h][di];
    const rank = r.findIndex((x) => x.station === di) + 1;
    same(`${key} 答案`, c.answer, `平日 ${h} 點，約 ${count(v)}和你一樣從${ST[oi].display}到${ST[di].display}`);
    same(`${key} 三格`, c.near, [-1, 0, 1].map((k) => {
      const hh = h + k;
      const lab = { "-1": "早一小時", 0: "這個時段", 1: "晚一小時" }[k];
      return `${lab}，${hh} 點出發：${count(od(oid).weekday[hh][di])}`;
    }));
    same(`${key} 統計`, c.stats.map((t) => t.split(" ").slice(0, t.startsWith("第") ? 2 : 1).join(" ")), [fmt(v), `第 ${rank}`, fmt(od(oid).weekdayDepartures[h])]);
    same(`${key} 共幾站`, c.stats[1].includes(`共 ${r.length} 站`), true);
  }
  // 搜尋清單：站名對到站 ID
  const groups = SITE.groups.map((g) => {
    const line = basemap.lines.find((l) => l.name === g.name);
    return {
      name: g.name,
      token: line ? lineToken(line.id) : null,
      note: g.note,
      ids: g.items.map((n) => {
        const s = ST.find((x) => x.display === n);
        if (!s) throw new Error(`清單的站名對不到資料：${n}`);
        return s.id;
      }),
    };
  });
  const stations = ST.map((s) => ({
    id: s.id,
    name: s.display,
    dest: s.exitsRecorded,
    lines: (basemap.stationLines[s.id] || []).map(lineToken),
  }));
  return {
    month: MONTH,
    monthLabel: `${Number(MONTH.slice(5))} 月`,
    monthLong: `${MONTH.slice(0, 4)} 年 ${Number(MONTH.slice(5))} 月`,
    dayCount: meta.dayCounts.weekday,
    source: { publisher: meta.source.publisher, name: meta.source.name, license: meta.source.license, url: meta.source.url.replace(/^https?:\/\//, "") },
    lineNames: Object.fromEntries(basemap.lines.map((l) => [lineToken(l.id), l.name])),
    stations,
    groups,
    searchPlaceholder: SITE.searchPlaceholder,
    home: SITE.home,
    origins,
    share: SITE.share,
    rideButtons: SITE.rideButtons,
    spots: SPOTS,
    site: SITE.commute,
  };
}

function writeInto(file, id, json) {
  const html = fs.readFileSync(file, "utf8");
  const safe = JSON.stringify(json).replace(/<\//g, "<\\/");
  const re = new RegExp(`(<script id="${id}" type="application/json">)[\\s\\S]*?(</script>)`);
  if (!re.test(html)) throw new Error(`index.html 沒有 <script id="${id}">`);
  fs.writeFileSync(file, html.replace(re, (_, a, b) => a + safe + b));
}

async function shots() {
  const browser = await chromium.launch({ args: GL });
  const file = `file://${path.join(HERE, "index.html")}`;
  const out = path.join(HERE, "shots");
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  // shots.json：每一版的畫面與走到那裡的步驟（window.__proto.play：click 選擇器、tap 站 ID、blank 點空白處、key、wait）
  const plan = JSON.parse(fs.readFileSync(path.join(HERE, "shots.json"), "utf8"));
  for (const v of ["A", "B", "C"]) {
    for (const s of plan[v]) {
      const ctx = await browser.newContext({ ...VIEW, reducedMotion: s.reduce ? "reduce" : "no-preference" });
      const p = await ctx.newPage();
      p.on("pageerror", (e) => errors.push(`${v} ${s.name}: ${e}`));
      p.on("console", (m) => m.type() === "error" && errors.push(`${v} ${s.name}: ${m.text()}`));
      await p.goto(`${file}?v=${v}&shot=1`);
      await p.waitForFunction(() => window.__proto && window.__proto.ready);
      const bad = await p.evaluate(() => window.__proto.check());
      if (bad.length) errors.push(`${v} ${s.name}: 原型算的通勤字句和建置版不一樣 ${JSON.stringify(bad)}`);
      await p.evaluate(async ([steps]) => window.__proto.play(steps), [s.steps]);
      await sleep(s.wait ?? 1500);
      // 任何時刻畫面上只有一張卡
      const cards = await p.locator(".card:not([data-leaving])").count();
      if (cards > 1) errors.push(`${v} ${s.name}: 畫面上有 ${cards} 張卡`);
      await p.screenshot({ path: path.join(out, `${v}-${s.name}.png`) });
      console.log("shot", `${v}-${s.name}`, `卡片 ${cards} 張`);
      await ctx.close();
    }
  }
  await browser.close();
  if (errors.length) {
    console.log(errors);
    process.exitCode = 1;
  }
}

// 拍到的背景與讀到的字先存在暫存資料夾（CACHE，預設系統暫存），inject 再寫進 index.html
const CACHE = process.env.CACHE || path.join(require("os").tmpdir(), "city-breath-3.25");

function inject() {
  const data = JSON.parse(fs.readFileSync(path.join(CACHE, "data.json"), "utf8"));
  const BG = JSON.parse(fs.readFileSync(path.join(CACHE, "bg.json"), "utf8"));
  const file = path.join(HERE, "index.html");
  writeInto(file, "d", data);
  writeInto(file, "bg", BG);
  console.log("寫進 index.html：資料", Math.round(JSON.stringify(data).length / 1024), "KB，背景", Object.keys(BG).length, "張");
}

(async () => {
  const mode = process.argv[2];
  if (mode === "bg") {
    const { BG, SPOTS, SITE } = await bg();
    const data = buildData(SITE, SPOTS);
    fs.mkdirSync(CACHE, { recursive: true });
    // 讀到的字與對照結果（除錯用）
    fs.writeFileSync(path.join(CACHE, "site.json"), JSON.stringify({ site: SITE, mismatches }, null, 1));
    if (mismatches.length) {
      console.log("資料與建置版不一致：", JSON.stringify(mismatches, null, 1));
      process.exitCode = 1;
      return;
    }
    fs.writeFileSync(path.join(CACHE, "data.json"), JSON.stringify(data));
    fs.writeFileSync(path.join(CACHE, "bg.json"), JSON.stringify(BG));
    if (process.argv[3] !== "--no-inject") inject();
  } else if (mode === "inject") {
    inject();
  } else if (mode === "shots") {
    await shots();
  } else {
    console.log("用法：node capture.cjs bg [--no-inject] | inject | shots");
  }
})();
