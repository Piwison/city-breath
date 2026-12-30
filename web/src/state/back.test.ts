// 手機的返回（3.26）：退一層的規則、疊了幾層的算法，以及瀏覽紀錄和畫面對得起來（用假的瀏覽紀錄跑）。
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addExtraLayer, backOne, depthOf, watchBack, type BackHost } from "./back";
import {
  closeAbout,
  closeCard,
  commuteTo,
  getView,
  launchCommute,
  openAbout,
  openAim,
  openBadges,
  openCommute,
  openCrown,
  pickBadgeStation,
  pickCrownStation,
  restoreCommute,
  restoreSelection,
  selectDistrict,
  selectStation,
  setAimStage,
  setMenu,
  setSearching,
  writeRide,
} from "./view";

function reset() {
  closeAbout();
  setMenu(false);
  setSearching(false);
  writeRide({ ride: null });
  closeCard();
}
beforeEach(reset);
afterEach(reset);

const leaveRide = () => writeRide({ ride: null, station: null });
const ride = (station: string | null = "sa") =>
  writeRide({ ride: { line: "BL", station: "sa", docked: station !== null, playing: true }, station, district: null, commute: null });

describe("backOne：退一層", () => {
  const walk = (open: () => void): string[] => {
    open();
    const seen: string[] = [];
    while (depthOf() > 0) {
      const before = depthOf();
      expect(backOne(leaveRide)).toBe(true);
      expect(depthOf()).toBe(before - 1);
      const v = getView();
      seen.push(v.commute?.aim ?? (v.station ? `站 ${v.station}` : v.ride ? "搭乘" : v.district ? "區" : v.crown ? "最忙" : v.badges ? "徽章" : "首頁"));
    }
    expect(backOne(leaveRide)).toBe(false);
    return seen;
  };

  it("首頁沒有東西可退", () => {
    expect(depthOf()).toBe(0);
    expect(backOne(leaveRide)).toBe(false);
  });
  it("一張卡、面板、更多清單：一次回到首頁", () => {
    expect(walk(() => selectStation("sa"))).toEqual(["首頁"]);
    expect(walk(() => selectDistrict("63000030"))).toEqual(["首頁"]);
    expect(walk(() => openCrown())).toEqual(["首頁"]);
    expect(walk(() => setSearching(true))).toEqual(["首頁"]);
    expect(walk(() => setMenu(true))).toEqual(["首頁"]);
    expect(walk(() => openCommute(null))).toEqual(["首頁"]);
  });
  it("從區、這個時段最忙、收集冊點進來的車站卡：先回那一張", () => {
    expect(walk(() => (selectDistrict("63000030"), selectStation("sa")))).toEqual(["區", "首頁"]);
    expect(walk(() => (openCrown(), pickCrownStation("sa")))).toEqual(["最忙", "首頁"]);
    expect(walk(() => (openBadges(), pickBadgeStation("sa")))).toEqual(["徽章", "首頁"]);
  });
  it("拉一條通勤線：其他站 → 瞄準列 → 車站卡；通勤卡 → 起站的車站卡", () => {
    expect(walk(() => (selectStation("sa"), openAim("sa"), setAimStage("search")))).toEqual(["bar", "站 sa", "首頁"]);
    expect(walk(() => (selectStation("sa"), openAim("sa"), launchCommute("sb")))).toEqual(["站 sa", "首頁"]);
    expect(walk(() => (selectDistrict("63000030"), selectStation("sa"), commuteTo("sa", "sb")))).toEqual(["站 sa", "區", "首頁"]);
  });
  it("從分享連結打開的通勤卡：底下補上起站的車站卡", () => {
    expect(walk(() => restoreCommute({ o: "sa", d: "sb", h: 8 }))).toEqual(["站 sa", "首頁"]);
  });
  it("關於蓋在卡片上：先關關於", () => {
    expect(walk(() => (selectStation("sa"), openAbout("sources")))).toEqual(["站 sa", "首頁"]);
  });
  it("搭乘：行進中、停靠開著車站卡都是一次離開；停靠時拉的通勤線先收", () => {
    expect(walk(() => ride(null))).toEqual(["首頁"]);
    expect(walk(() => ride())).toEqual(["首頁"]);
    expect(walk(() => (ride(), commuteTo("sa", "sb")))).toEqual(["站 sa", "首頁"]);
  });
  it("元件自己的一層（分享面）最先關，後開的先關", () => {
    selectStation("sa");
    const closed: string[] = [];
    const offA = addExtraLayer(() => (closed.push("a"), offA()));
    const offB = addExtraLayer(() => (closed.push("b"), offB()));
    expect(depthOf()).toBe(3);
    backOne(leaveRide);
    backOne(leaveRide);
    expect(closed).toEqual(["b", "a"]);
    expect(getView().station).toBe("sa");
  });
});

/** 假的瀏覽紀錄：go 之後才非同步送 popstate；index < 0＝離開網站。 */
function fakeBrowser() {
  let entries: unknown[] = [null];
  let index = 0;
  let pop: ((state: unknown) => void) | null = null;
  const tasks: (() => void)[] = [];
  const host: BackHost = {
    history: {
      get state() {
        return entries[index];
      },
      pushState: (state) => {
        entries = [...entries.slice(0, index + 1), state];
        index++;
      },
      go: (n = 0) => {
        tasks.push(() => {
          index += n;
          if (index >= 0) pop?.(entries[index]);
        });
      },
    },
    onPop: (fn) => {
      pop = fn;
      return () => (pop = null);
    },
    later: (fn) => void tasks.push(fn),
  };
  const settle = () => {
    for (let n = 0; tasks.length; n++) {
      if (n > 100) throw new Error("停不下來");
      tasks.shift()!();
    }
  };
  return {
    host,
    settle,
    /** 使用者按返回；回傳還在不在網站裡 */
    back: () => {
      settle();
      host.history.go(-1);
      settle();
      return index >= 0;
    },
    forward: () => {
      settle();
      if (index < entries.length - 1) host.history.go(1);
      settle();
    },
    get index() {
      settle();
      return index;
    },
  };
}

describe("watchBack：瀏覽紀錄跟著畫面", () => {
  it("開一張卡加一筆，按返回關卡、留在網站；再按才離開", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    expect(b.index).toBe(0);
    selectStation("sa");
    expect(b.index).toBe(1);
    expect(b.back()).toBe(true);
    expect(getView().station).toBeNull();
    expect(b.back()).toBe(false);
    stop();
  });
  it("一層一筆：區 → 車站卡，按兩次返回回到首頁，中間不必再碰畫面", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    selectDistrict("63000030");
    b.settle();
    selectStation("sa");
    expect(b.index).toBe(2);
    b.back();
    expect(getView()).toMatchObject({ district: "63000030", station: null });
    expect(b.index).toBe(1);
    b.back();
    expect(getView().district).toBeNull();
    expect(b.index).toBe(0);
    stop();
  });
  it("用 × 關掉：多出來的紀錄退掉，首頁上按一次返回就離開", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    selectDistrict("63000030");
    b.settle();
    selectStation("sa");
    b.settle();
    closeCard();
    expect(b.index).toBe(0);
    expect(b.back()).toBe(false);
    stop();
  });
  it("關一張馬上開另一張：不多也不少", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    selectStation("sa");
    b.settle();
    closeCard();
    selectDistrict("63000030");
    expect(b.index).toBe(1);
    // 關掉之後、退紀錄的 popstate 還沒到就又開了一張
    closeCard();
    b.host.later(() => selectStation("sb"));
    expect(b.index).toBe(1);
    expect(getView().station).toBe("sb");
    expect(b.back()).toBe(true);
    expect(getView().station).toBeNull();
    stop();
  });
  it("從分享連結打開的卡：按返回離開網站，不先關卡；在卡上再開一層才算", () => {
    restoreSelection(null, "sa");
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    expect(b.index).toBe(0);
    openAim("sa");
    expect(b.index).toBe(1);
    expect(b.back()).toBe(true);
    expect(getView()).toMatchObject({ station: "sa", commute: null });
    expect(b.back()).toBe(false);
    stop();
  });
  it("連結的卡關掉之後就和平常一樣", () => {
    restoreSelection(null, "sa");
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    b.settle();
    closeCard();
    expect(b.index).toBe(0);
    selectStation("sb");
    expect(b.index).toBe(1);
    stop();
  });
  it("按返回之後又按下一頁：什麼都不會跑出來，紀錄對回來", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    selectStation("sa");
    b.back();
    b.forward();
    expect(getView().station).toBeNull();
    expect(b.index).toBe(0);
    stop();
  });
  it("搭乘：上車一筆，沿路停靠開卡不再加；按返回離開搭乘", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    ride(null);
    expect(b.index).toBe(1);
    ride("sa");
    expect(b.index).toBe(1);
    ride(null);
    expect(b.index).toBe(1);
    b.back();
    expect(getView().ride).toBeNull();
    expect(b.index).toBe(0);
    stop();
  });
  it("重新整理：接著原本的紀錄算", () => {
    const b = fakeBrowser();
    const stop = watchBack(leaveRide, b.host);
    selectStation("sa");
    b.settle();
    stop();
    // 重新載入：畫面從網址還原同一張卡，紀錄還停在第一層
    const again = watchBack(leaveRide, b.host);
    expect(b.index).toBe(1);
    b.back();
    expect(getView().station).toBeNull();
    expect(b.back()).toBe(false);
    again();
  });
});
