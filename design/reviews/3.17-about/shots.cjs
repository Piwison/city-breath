// 3.17 關於與資料來源：建置版截圖與檢查。先在 web/ 跑 `npm run build && npx vite preview --port 4199`，
// 再 `PW=<playwright 路徑> node shots.cjs`。手機 390×844、DPR 2；減少動態（不自動播放、畫面靜止，好拍）。
// 拍：⋯更多打開（關於在第一項）、關於頂端、來源清單、卡片底部的來源連結、中山站所在行政區（大同區）卡的註、
// 從卡底連結一步打開關於的來源清單。檢查結果寫進 checks.json。swiftshader 很慢，等待放得長。
const { chromium } = require(process.env.PW || "playwright");
const fs = require("fs");
const path = require("path");
const OUT = __dirname;
const BASE = process.env.BASE || "http://localhost:4199";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = {};
const ok = (k, v) => {
  checks[k] = v;
  console.log(k, JSON.stringify(v));
};
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--proxy-bypass-list=<-loopback>"];
const VIEW = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" };
const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), timeout: 120000 });
const box = (p, sel) => p.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });

(async () => {
  const browser = await chromium.launch({ args: GL });
  const errors = [];
  const ctx = await browser.newContext(VIEW);
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  // 1. 首頁 → ⋯更多：關於是第一項
  await page.goto(`${BASE}/?hour=10&day=weekday`);
  await page.waitForSelector(".deck-ride:not([disabled])");
  await page.waitForSelector("#boot", { state: "detached" });
  await sleep(6000);
  await page.click(".deck-more");
  await page.waitForSelector(".deck-menu");
  await sleep(1500);
  const items = await page.$$eval(".deck-menu > li > .mitem", (bs) => bs.map((b) => b.textContent.trim()));
  ok("更多清單的項目（關於在第一項）", items);
  ok("關於那一顆的大小", await box(page, ".deck-menu > li:first-child .mitem"));
  await shot(page, "1-more-menu");

  // 2. 第二步：按關於 → 頂端是網站名、一句話與資料月份
  await page.click(".deck-menu > li:first-child .mitem");
  await page.waitForSelector(".about-sheet");
  await sleep(1500);
  ok("關於頂端", await page.$eval(".about-hero", (el) => el.innerText.split("\n").filter(Boolean)));
  ok("關於面板", await box(page, ".about-sheet"));
  await shot(page, "2-about-top");

  // 3. 來源清單（捲到那一段）
  await page.$eval("#about-sources", (el) => el.scrollIntoView({ block: "start" }));
  await sleep(800);
  ok("來源清單的連結數", await page.$$eval(".about-sources a", (as) => as.length));
  ok("來源連結最矮的高度", await page.$$eval(".about-sources a", (as) => Math.min(...as.map((a) => Math.round(a.getBoundingClientRect().height)))));
  await shot(page, "3-sources");
  await page.$$eval(".about-sources", (uls) => uls[uls.length - 1].scrollIntoView({ block: "start" }));
  await sleep(800);
  await shot(page, "3b-sources-basemap");
  // 決定 26 與只存在這個瀏覽器（頁面後段，對照用）
  await page.$eval("#about-fine", (el) => el.scrollIntoView({ block: "start" }));
  await sleep(800);
  await shot(page, "3c-decision-26");
  await page.$eval("#about-stored", (el) => el.scrollIntoView({ block: "end" }));
  await sleep(800);
  await shot(page, "3d-district-and-stored");
  await page.keyboard.press("Escape");
  await sleep(800);
  ok("Esc 關掉關於、底座回來", await page.evaluate(() => !document.querySelector(".about-sheet") && !!document.querySelector(".home-deck:not([hidden])")));
  await ctx.close();

  // 4. 中山站所在的行政區卡（大同區）：卡底的來源連結與官方界線的註
  const c2 = await browser.newContext(VIEW);
  const p2 = await c2.newPage();
  p2.setDefaultTimeout(180000);
  p2.on("pageerror", (e) => errors.push(String(e)));
  p2.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const { latest } = await (await fetch(`${BASE}/data/months.json`)).json();
  const stationsJson = await (await fetch(`${BASE}/data/${latest}/stations.json`)).json();
  const districtsJson = await (await fetch(`${BASE}/data/${latest}/districts.json`)).json();
  const zs = stationsJson.stations.find((s) => s.display === "中山");
  const dname = districtsJson.districts.find((d) => d.id === zs.district).name;
  ok("中山站所在的區（stations.json）", dname);
  await p2.goto(`${BASE}/?hour=8&day=weekday&district=${zs.district}`);
  await p2.waitForSelector(".card[data-kind='district']");
  await p2.waitForSelector("#boot", { state: "detached" });
  await sleep(8000);
  await p2.click(".card-grip");
  await sleep(1500);
  await p2.$eval(".card-scroll", (el) => (el.scrollTop = el.scrollHeight));
  await sleep(1000);
  const foot = await p2.$eval(".card-foot", (el) => ({ lines: el.querySelectorAll(".source-line").length, text: el.querySelector(".source-line").textContent }));
  ok("卡底的來源連結", foot);
  ok("卡底來源連結的大小", await box(p2, ".card-foot .source-line"));
  await shot(p2, "4-card-source-line");
  await p2.$eval(".card-boundary", (el) => el.scrollIntoView({ block: "center" }));
  await sleep(800);
  ok("行政區卡的註", await p2.$eval(".card-boundary", (el) => el.textContent));
  await shot(p2, "5-datong-note");

  // 5. 從卡底一步打開關於的來源清單；關掉回到同一張卡
  await p2.$eval(".card-scroll", (el) => (el.scrollTop = el.scrollHeight));
  await sleep(500);
  await p2.click(".card-foot .source-line");
  await p2.waitForSelector(".about-sheet");
  await sleep(1500);
  ok("從卡底打開：來源清單在面板上方", await p2.evaluate(() => {
    const s = document.querySelector(".about-scroll").getBoundingClientRect();
    const h = document.querySelector("#about-sources").getBoundingClientRect();
    return Math.round(h.top - s.top);
  }));
  await shot(p2, "6-card-to-sources");
  await p2.click(".about-sheet .find-close");
  await sleep(800);
  ok("關掉關於後卡片還在", await p2.evaluate(() => !!document.querySelector(".card[data-kind='district']") && !document.querySelector(".about-sheet")));
  ok("網址沒有關於的鍵", await p2.evaluate(() => location.search));
  await c2.close();

  ok("console 錯誤", errors);
  fs.writeFileSync(path.join(OUT, "checks.json"), JSON.stringify(checks, null, 2) + "\n");
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
