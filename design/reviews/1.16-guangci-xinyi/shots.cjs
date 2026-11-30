// 1.16 廣慈/奉天宮改歸信義線：改前、改後各拍一張全景（同一個時刻、同一個鏡頭）。
// node shots.cjs <prefix> [outDir] [base]；先 `npx vite preview --port 4199`（改前的建置另開一個 port）。
// 減少動態＝不自動播放、雲不動，畫面靜止；swiftshader 慢，等場景畫好再拍（拍法同 8.7 compare.cjs 的全景）。
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const ARGS = process.argv.slice(2);
const PREFIX = ARGS[0] || "after";
const OUT = ARGS[1] || __dirname;
const BASE = ARGS[2] || "http://localhost:4199";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--proxy-bypass-list=<-loopback>"];
// 桌機寬的全景：手機寬時信義、南港一帶太小，看不出那條直線
const W = 1440;
const H = 1000;

(async () => {
  const browser = await chromium.launch({ args: GL });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) => console.error("pageerror", String(e)));
  await page.goto(`${BASE}/?hour=10&day=weekday`);
  await page.waitForSelector(".deck-ride:not([disabled])", { timeout: 180000 });
  await page.waitForSelector("#boot", { state: "detached", timeout: 180000 });
  await sleep(8000);
  await page.screenshot({ path: path.join(OUT, `${PREFIX}-overview.png`) });
  await ctx.close();

  // 近看：選廣慈/奉天宮（站 ID 不分月份，AD-2），鏡頭飛到這站，南港展覽館、象山都在畫面裡
  const c2 = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const p2 = await c2.newPage();
  p2.setDefaultTimeout(180000);
  p2.on("pageerror", (e) => console.error("pageerror", String(e)));
  await p2.goto(`${BASE}/?hour=10&day=weekday&station=sdf1f96a3`);
  await p2.waitForSelector("#boot", { state: "detached", timeout: 180000 });
  await sleep(10000);
  await p2.screenshot({ path: path.join(OUT, `${PREFIX}-guangci.png`) });
  await c2.close();
  await browser.close();
})();
