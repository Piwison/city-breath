// 8.3 解鎖：看畫面狀態裡選到的站（車站卡、通勤卡起訖），從哪裡選到都算；搭乘自動停靠不算；進度經 progress.ts（storage 丟錯也能解鎖）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BadgeWinner } from "../data/badges";
import { currentUnlock, noteSelection, pickedStations, resetUnlockForTest } from "./badges";
import { foundBadges, resetProgressForTest } from "./progress";
import { closeCard, commuteTo, getView, launchCommute, openAim, openBadges, openCrown, pickBadgeStation, pickCrownStation, selectStation, writeRide } from "./view";

const W = (id: BadgeWinner["id"], station: string | null): BadgeWinner => ({ id, title: id, hint: "", index: station ? 0 : -1, station, fact: station ? "f" : null });
const winners = [W("heart", "sa"), W("owl", "sb"), W("spike", "sb"), W("hidden", null)];
const M = "2026-09";
const note = () => noteSelection(M, winners, getView());

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  resetProgressForTest();
  resetUnlockForTest();
});
afterEach(() => {
  closeCard();
  writeRide({ ride: null });
  vi.unstubAllGlobals();
  resetProgressForTest();
});

describe("解鎖（8.3）", () => {
  it("在地圖或找你的站選到得主站：解鎖那站的徽章，事件寫那站與新找到的徽章", () => {
    selectStation("sb");
    const u = note()!;
    expect(u).toMatchObject({ station: "sb", ids: ["owl", "spike"] });
    expect(foundBadges(M)).toEqual(["owl", "spike"]);
    // 已經找到的再選一次：不再解鎖，事件留著（還在那站）
    expect(note()).toBeNull();
    expect(currentUnlock()).toBe(u);
    // 離開那站：事件清掉
    selectStation("sx");
    note();
    expect(currentUnlock()).toBeNull();
  });

  it("不是得主的站不解鎖", () => {
    selectStation("sx");
    expect(note()).toBeNull();
    expect(foundBadges(M)).toEqual([]);
  });

  it("通勤卡的迄站（或起站）是得主站也解鎖", () => {
    commuteTo("sx", "sa");
    expect(pickedStations(getView())).toEqual(["sx", "sa"]);
    expect(note()).toMatchObject({ station: "sa", ids: ["heart"] });
    closeCard();
    selectStation("sx");
    openAim("sx");
    launchCommute("sb");
    expect(note()).toMatchObject({ station: "sb", ids: ["owl", "spike"] });
  });

  it("從皇冠清單、收集冊選到得主站也算", () => {
    openCrown();
    pickCrownStation("sa");
    expect(note()).toMatchObject({ station: "sa" });
    closeCard();
    openBadges();
    pickBadgeStation("sb");
    expect(note()).toMatchObject({ station: "sb" });
  });

  it("搭乘中自動停靠開的車站卡不算", () => {
    writeRide({ ride: { line: "BL", station: "sa", docked: true, playing: false }, station: "sa" });
    expect(pickedStations(getView())).toEqual([]);
    expect(note()).toBeNull();
    expect(foundBadges(M)).toEqual([]);
  });

  it("封鎖 localStorage（存取丟錯）時仍能解鎖，只是不保存", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    });
    resetProgressForTest();
    selectStation("sa");
    expect(note()).toMatchObject({ station: "sa", ids: ["heart"] });
    expect(foundBadges(M)).toEqual(["heart"]);
  });

  it("月份還沒載入時不解鎖", () => {
    selectStation("sa");
    expect(noteSelection(null, winners, getView())).toBeNull();
  });
});
