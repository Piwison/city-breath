// SceneCanvas 只註冊場景用 JSX 寫到的 three.js 元素（6.8）；用到沒註冊的，執行時才會丟錯，所以在這裡先擋。
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { ELEMENTS } from "./SceneCanvas";

const sources = import.meta.glob("../**/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("SceneCanvas 的 ELEMENTS", () => {
  it("原始碼裡用 JSX 寫的 three.js 元素都有註冊，也沒有多註冊", () => {
    const used = new Set<string>();
    for (const [file, src] of Object.entries(sources)) {
      if (/\.test\.tsx$/.test(file) || !/from "(three|@react-three\/fiber)"/.test(src)) continue;
      // 小寫開頭的標籤裡，名字對得到 three.js 的類別、又不是 HTML／SVG 標籤的
      for (const [, tag] of src.matchAll(/<([a-z][A-Za-z]*)[\s/>]/g)) {
        const name = tag[0].toUpperCase() + tag.slice(1);
        if (name in THREE && !["path"].includes(tag)) used.add(name);
      }
    }
    expect([...used].sort()).toEqual(Object.keys(ELEMENTS).sort());
  });
});
