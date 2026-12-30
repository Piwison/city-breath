/// <reference types="node" />
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv, type HtmlTagDescriptor, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { homeFiles } from "./src/data/homeFiles.ts";

/**
 * index.html 的連結預覽標籤（AD-18、決定 20）：Open Graph 要絕對網址，建置時把 %SITE_URL% 換成 VITE_SITE_URL
 * （去掉結尾斜線；沒設時是空字串＝相對路徑）。這是網址唯一不經 state/url.ts 的地方，只用在預覽標籤。
 * %THEME_COLOR% 換成 tokens.css 的白天頁面底色（--sky-horizon-day，與 --page-bg 白天相同），不在 HTML 寫色碼。
 */
function previewTags(siteUrl: string): Plugin {
  const tokens = readFileSync(new URL("./src/styles/tokens.css", import.meta.url), "utf8");
  const theme = /--sky-horizon-day:\s*([^;]+);/.exec(tokens)?.[1].trim();
  if (!theme) throw new Error("tokens.css 沒有 --sky-horizon-day");
  return {
    name: "city-breath-preview-tags",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", siteUrl.replace(/\/+$/, "")).replaceAll("%THEME_COLOR%", theme),
  };
}

const DATA_DIR = fileURLToPath(new URL("./public/data", import.meta.url));

/** 資料版本（6.7）：public/data 每個檔的路徑與內容的雜湊前 10 碼。資料一改，data/ 的網址（?v=）就換。 */
function dataRevision(): string {
  const hash = createHash("sha256");
  const files = readdirSync(DATA_DIR, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .sort();
  for (const f of files) hash.update(relative(DATA_DIR, f)).update("\0").update(readFileSync(f));
  return hash.digest("hex").slice(0, 10);
}

/**
 * 首頁要的東西在 index.html 就先開始抓（6.7、AD-6）：場景分包（JS 與它的 CSS）與 homeFiles.ts 的五個資料檔。
 * 沒有這段時要等首包 JS 下載、執行完才會開始抓，其中三個還要再等 months.json。網址和 load.ts 的 dataUrl() 相同才接得上。
 */
function preloadHome(rev: string): Plugin {
  return {
    name: "city-breath-preload-home",
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle }) {
        if (!bundle) return; // 開發伺服器
        const scene = Object.values(bundle).find((f) => f.type === "chunk" && !!f.facadeModuleId?.endsWith("/src/scene/ScenePage.tsx"));
        if (scene?.type !== "chunk") throw new Error("建置產物裡找不到場景分包（src/scene/ScenePage.tsx）");
        const { latest } = JSON.parse(readFileSync(join(DATA_DIR, "months.json"), "utf8")) as { latest: string };
        const link = (attrs: Record<string, string | boolean>): HtmlTagDescriptor => ({ tag: "link", attrs, injectTo: "head" });
        return [
          link({ rel: "modulepreload", crossorigin: true, href: `/${scene.fileName}` }),
          ...[...(scene.viteMetadata?.importedCss ?? [])].map((f) => link({ rel: "preload", as: "style", crossorigin: true, href: `/${f}` })),
          ...homeFiles(latest).map((f) => link({ rel: "preload", as: "fetch", crossorigin: "anonymous", href: `/data/${f}?v=${rev}` })),
        ];
      },
    },
  };
}

/** vercel.json 給整站的標頭（6.7）：本機預覽與冒煙測試用同一組，內容安全政策擋到什麼，測試先看得到。 */
function siteHeaders(): Record<string, string> {
  const { headers } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    headers: { source: string; has?: unknown; headers: { key: string; value: string }[] }[];
  };
  return Object.fromEntries(headers.filter((r) => r.source === "/(.*)" && !r.has).flatMap((r) => r.headers.map((h) => [h.key, h.value])));
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const rev = command === "build" ? dataRevision() : "dev";
  return {
    plugins: [react(), previewTags(env.VITE_SITE_URL ?? process.env.VITE_SITE_URL ?? ""), preloadHome(rev)],
    define: {
      // 計數只在 Vercel 上建置時送出（AD-20，6.2）：Vercel 的建置環境有 VERCEL=1；本機、測試、CI 沒有
      __VERCEL_ANALYTICS__: JSON.stringify(process.env.VERCEL === "1"),
      __DATA_REV__: JSON.stringify(rev),
    },
    preview: { headers: siteHeaders() },
    // css: true 讓測試能以 ?raw 讀到 CSS 原文（tokens.test.ts 檢查色票）；只跑 src/ 的單元測試，
    // web/e2e/ 的瀏覽器冒煙測試由 Playwright 跑（npm run e2e）
    test: { environment: "node", css: true, include: ["src/**/*.test.{ts,tsx}"] },
  };
});
