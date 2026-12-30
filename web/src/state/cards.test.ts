// 3.25 卡片不重疊（Piwi 2026-12-02；原型 C「拉一條線」2026-12-05）：
// 1. 任何畫面狀態都只對到一張卡（cardOf）；2. 拉線的每一步都在同一個位置換面；3. 通勤卡的網址還原（AD-16），返回回到起站的車站卡。
import { afterEach, describe, expect, it } from "vitest";
import { cardDetent, cardKey, cardOf, type CardOf } from "./cards";
import { planLink, parseQuery, shareLink, urlStateOf, writeQuery } from "./url";
import {
  cancelAim,
  closeCard,
  commuteBack,
  commutePanel,
  commuteTo,
  getView,
  launchCommute,
  openAim,
  openBadges,
  openCrown,
  peekGem,
  pickBadgeStation,
  pickCrownStation,
  openCommute,
  panelOpen,
  refuseAim,
  restoreCommute,
  restoreSelection,
  selectDistrict,
  selectStation,
  setAimStage,
  setCommute,
  writeRide,
  type Commute,
  type ViewState,
} from "./view";

afterEach(() => {
  closeCard();
  writeRide({ ride: null });
});

const kinds: CardOf["kind"][] = ["none", "district", "station", "aim", "commute", "crown", "badges"];

describe("cardOf：任何畫面狀態只有一張卡", () => {
  const districts = [null, "63000030"];
  const stations = [null, "sa", "sb"];
  const commutes: (Commute | null)[] = [
    null,
    { o: null, d: null, h: 8 },
    { o: "sa", d: null, h: 8 },
    { o: "sa", d: null, h: 8, aim: "bar" },
    { o: "sa", d: null, h: 8, aim: "search" },
    { o: "sa", d: "sb", h: 8 },
    { o: "sa", d: "sa", h: 8 },
    { o: "sa", d: "sc", h: 8, aim: "bar" },
  ];
  const rides: ViewState["ride"][] = [null, { line: "BL", station: "sa", docked: true, playing: false }];

  it("每一種組合都回傳剛好一種卡，鍵與高度跟著那一種", () => {
    let n = 0;
    for (const district of districts)
      for (const station of stations)
        for (const commute of commutes)
          for (const ride of rides)
            for (const crown of [false, true])
              for (const badges of [false, true]) {
                const c = cardOf({ district, station, commute, ride, crown, badges });
                expect(kinds).toContain(c.kind);
                expect(cardKey(c) === null).toBe(c.kind === "none");
                expect(["bar", "peek", "full"]).toContain(cardDetent(c, "peek"));
                n++;
              }
    expect(n).toBe(districts.length * stations.length * commutes.length * rides.length * 4);
  });

  it("誰取代誰：通勤卡 > 瞄準列 > 車站卡 > 行政區卡；搭乘行進中沒有卡", () => {
    const v = (p: Partial<Pick<ViewState, "district" | "station" | "commute" | "ride">>) =>
      cardOf({ district: null, station: null, commute: null, ride: null, ...p });
    expect(v({ district: "D", station: "sa", commute: { o: "sa", d: "sb", h: 8 } })).toEqual({ kind: "commute", o: "sa", d: "sb", h: 8 });
    expect(v({ district: "D", station: "sa", commute: { o: "sa", d: null, h: 8, aim: "bar" } })).toEqual({ kind: "aim", o: "sa", stage: "bar" });
    // 通勤面板（沒有 aim）是面板，不是卡：底下照舊是車站卡
    expect(v({ station: "sa", commute: { o: "sa", d: null, h: 8 } })).toEqual({ kind: "station", id: "sa" });
    expect(v({ district: "D", station: "sa" })).toEqual({ kind: "station", id: "sa" });
    expect(v({ district: "D" })).toEqual({ kind: "district", id: "D" });
    expect(v({ district: "D", ride: { line: "BL", station: "sa", docked: false, playing: true } })).toEqual({ kind: "none" });
    expect(v({})).toEqual({ kind: "none" });
  });

  it("瞄準列只露出一條、其他站搜尋展開到完整；其他照兩段高度", () => {
    expect(cardDetent({ kind: "aim", o: "sa", stage: "bar" }, "full")).toBe("bar");
    expect(cardDetent({ kind: "aim", o: "sa", stage: "search" }, "peek")).toBe("full");
    expect(cardDetent({ kind: "station", id: "sa" }, "full")).toBe("full");
  });
});

describe("拉一條通勤線：同一個位置換面（原型 C）", () => {
  const now = () => cardOf(getView());

  it("車站卡 → 瞄準列 → 其他站 → 瞄準列 → 發射 → 通勤卡 → ‹ 起站 → 車站卡，每一步只有一張", () => {
    selectStation("sa");
    expect(now()).toEqual({ kind: "station", id: "sa" });
    openAim("sa");
    expect(now()).toMatchObject({ kind: "aim", o: "sa", stage: "bar" });
    expect(getView().playing).toBe(false);
    // 瞄準列在卡上，不是面板：點場景不只是收面板（tap.ts 的瞄準規則接手）
    expect(panelOpen()).toBe(false);
    expect(commutePanel(getView().commute)).toBe(false);
    setAimStage("search");
    expect(now()).toMatchObject({ kind: "aim", stage: "search" });
    setAimStage("bar");
    launchCommute("sb");
    expect(now()).toEqual({ kind: "commute", o: "sa", d: "sb", h: getView().hour });
    expect(getView().sheet).toBe("peek");
    // 通勤卡開著時點別站：直接改射那一站
    launchCommute("sc");
    expect(now()).toMatchObject({ kind: "commute", d: "sc" });
    commuteBack();
    expect(now()).toEqual({ kind: "station", id: "sa" });
    expect(getView().commute).toBeNull();
  });

  it("不找了：瞄準列收回車站卡；環狀線站只記下說明、不發射", () => {
    selectStation("sa");
    openAim("sa");
    refuseAim("sloop");
    expect(getView().commute?.refused?.id).toBe("sloop");
    expect(now()).toMatchObject({ kind: "aim" });
    const n = getView().commute!.refused!.n;
    refuseAim("sloop");
    expect(getView().commute!.refused!.n).toBe(n + 1);
    cancelAim();
    expect(now()).toEqual({ kind: "station", id: "sa" });
  });

  it("車站卡的前 5 目的地：點一列直接發射；換站、換區、關卡都收起通勤", () => {
    selectStation("sa");
    commuteTo("sa", "sb");
    expect(now()).toMatchObject({ kind: "commute", o: "sa", d: "sb" });
    selectStation("sc");
    expect(now()).toEqual({ kind: "station", id: "sc" });
    openAim("sc");
    selectDistrict("63000030");
    expect(now()).toEqual({ kind: "district", id: "63000030" });
    selectStation("sa");
    openAim("sa");
    closeCard();
    expect(now()).toEqual({ kind: "none" });
  });

  it("找你的站的「找通勤同路人」照舊是通勤面板（面板，不是卡）；選齊了才換成通勤卡", () => {
    openCommute(null);
    expect(commutePanel(getView().commute)).toBe(true);
    expect(panelOpen()).toBe(true);
    expect(now()).toEqual({ kind: "none" });
    setCommute({ o: "sa", d: "sb" });
    expect(now()).toMatchObject({ kind: "commute", o: "sa", d: "sb" });
    // 底下沒有車站卡：‹ 起站 換成起站的車站卡
    commuteBack();
    expect(now()).toEqual({ kind: "station", id: "sa" });
  });
});

describe("通勤卡的網址還原（AD-16）", () => {
  const data = {
    months: ["2026-09"],
    latest: "2026-09",
    hasDistrict: () => true,
    hasStation: (id: string) => ["sa", "sb", "sloop"].includes(id),
    canBeDest: (id: string) => id !== "sloop",
  };

  it("分享連結（起站車站卡＋通勤）→ 還原成同一張通勤卡；返回回到起站的車站卡；網址照舊帶 from／to／at", () => {
    selectStation("sa");
    openAim("sa");
    launchCommute("sb");
    const link = shareLink(getView(), "https://city.example/");
    const url = new URL(link);
    expect(url.searchParams.get("station")).toBe("sa");
    expect(url.searchParams.get("from")).toBe("sa");
    expect(url.searchParams.get("to")).toBe("sb");
    expect(url.searchParams.get("at")).toBe(String(getView().hour));
    // 瞄準列（還沒選迄站）不進網址
    closeCard();
    selectStation("sa");
    openAim("sa");
    expect(urlStateOf(getView()).commute).toBeUndefined();
    closeCard();

    // 打開那個連結（ScenePage 的還原順序）
    const plan = planLink(parseQuery(url.search), data);
    expect(plan).toMatchObject({ kind: "restore", station: "sa", commute: { o: "sa", d: "sb" } });
    if (plan.kind !== "restore" || !plan.commute) throw new Error("沒有還原通勤");
    restoreSelection(plan.district, plan.station);
    restoreCommute(plan.commute);
    expect(cardOf(getView())).toMatchObject({ kind: "commute", o: "sa", d: "sb" });
    // 網址寫回來和打開的一樣（同一個函式）
    const again = new URLSearchParams(writeQuery("", urlStateOf(getView())));
    expect([again.get("station"), again.get("from"), again.get("to")]).toEqual(["sa", "sa", "sb"]);
    commuteBack();
    expect(cardOf(getView())).toEqual({ kind: "station", id: "sa" });
  });

  it("只有 from／to／at 的舊連結也還原成通勤卡；迄站是環狀線站照舊退回全景", () => {
    const plan = planLink(parseQuery("?from=sa&to=sb&at=8"), data);
    expect(plan).toMatchObject({ kind: "restore", station: null, commute: { o: "sa", d: "sb", h: 8 } });
    expect(planLink(parseQuery("?from=sa&to=sloop&at=8"), data)).toEqual({ kind: "fallback", invalid: ["commute"] });
  });
});

describe("這個時段最忙（8.2）：名牌或皇冠 → 前 3 名的卡 → 車站卡，同一個位置、只有一張", () => {
  const now = () => cardOf(getView());

  it("打開取代原本的卡（行政區、車站、通勤都收）；點一列換成車站卡，返回回到清單；× 全部關", () => {
    selectDistrict("63000030");
    openCrown();
    expect(now()).toEqual({ kind: "crown" });
    expect(getView()).toMatchObject({ district: null, station: null, sheet: "peek" });
    pickCrownStation("sa");
    expect(now()).toEqual({ kind: "station", id: "sa" });
    expect(getView().crown).toBe(true);
    // 車站卡的「‹ 這個時段最忙」＝selectStation(null)
    selectStation(null);
    expect(now()).toEqual({ kind: "crown" });
    closeCard();
    expect(now()).toEqual({ kind: "none" });
    expect(getView().crown).toBe(false);
  });

  it("從清單開的車站卡照樣能拉一條通勤線，通勤卡「‹ 起站」回到車站卡、再返回回到清單", () => {
    openCrown();
    pickCrownStation("sa");
    openAim("sa");
    expect(now()).toMatchObject({ kind: "aim", o: "sa" });
    launchCommute("sb");
    expect(now()).toMatchObject({ kind: "commute", o: "sa", d: "sb" });
    commuteBack();
    expect(now()).toEqual({ kind: "station", id: "sa" });
    selectStation(null);
    expect(now()).toEqual({ kind: "crown" });
  });

  it("在地圖上選區、選別站、打開連結、上車都收起清單", () => {
    openCrown();
    selectDistrict("63000030");
    expect(getView().crown).toBe(false);
    openCrown();
    pickCrownStation("sa");
    selectStation("sb");
    expect(getView().crown).toBe(false);
    selectStation(null);
    expect(now()).toEqual({ kind: "none" });
    openCrown();
    restoreSelection(null, "sa");
    expect(getView().crown).toBe(false);
    openCrown();
    writeRide({ ride: { line: "BL", station: "sa", docked: false, playing: true } });
    expect(getView().crown).toBe(false);
    expect(now()).toEqual({ kind: "none" });
  });

  it("清單沒開時 pickCrownStation 不做事", () => {
    pickCrownStation("sa");
    expect(now()).toEqual({ kind: "none" });
  });
});

describe("城市徽章的收集冊（8.3）：⋯更多或橫幅 → 收集冊 → 車站卡，同一個位置、只有一張", () => {
  const now = () => cardOf(getView());

  it("打開取代原本的卡（行政區、車站、通勤、皇冠都收）；點找到的列換成車站卡，返回回到收集冊；× 全部關", () => {
    openCrown();
    openBadges();
    expect(now()).toEqual({ kind: "badges" });
    expect(getView()).toMatchObject({ crown: false, district: null, station: null, sheet: "peek" });
    selectDistrict("63000030");
    openBadges();
    expect(getView().district).toBeNull();
    pickBadgeStation("sa");
    expect(now()).toEqual({ kind: "station", id: "sa" });
    expect(getView().badges).toBe(true);
    selectStation(null);
    expect(now()).toEqual({ kind: "badges" });
    closeCard();
    expect(now()).toEqual({ kind: "none" });
    expect(getView().badges).toBe(false);
  });

  it("沒找到的列：鏡頭飛到寶石附近的請求（收集冊留著、不選站）；每點一次 n 加一", () => {
    openBadges();
    peekGem("sa");
    const a = getView().gemPeek!;
    expect(a.station).toBe("sa");
    peekGem("sa");
    expect(getView().gemPeek!.n).toBe(a.n + 1);
    expect(now()).toEqual({ kind: "badges" });
    expect(getView().station).toBeNull();
    // 選站、關卡就清掉
    pickBadgeStation("sb");
    expect(getView().gemPeek).toBeNull();
    closeCard();
    peekGem("sa");
    expect(getView().gemPeek).toBeNull();
  });

  it("在地圖上選區、選別站、打開連結、打開皇冠、上車都收起收集冊", () => {
    openBadges();
    selectDistrict("63000030");
    expect(getView().badges).toBe(false);
    openBadges();
    pickBadgeStation("sa");
    selectStation("sb");
    expect(getView().badges).toBe(false);
    openBadges();
    restoreSelection(null, "sa");
    expect(getView().badges).toBe(false);
    openBadges();
    openCrown();
    expect(getView().badges).toBe(false);
    openBadges();
    writeRide({ ride: { line: "BL", station: "sa", docked: false, playing: true } });
    expect(getView().badges).toBe(false);
  });

  it("收集冊沒開時 pickBadgeStation 不做事", () => {
    pickBadgeStation("sa");
    expect(now()).toEqual({ kind: "none" });
  });
});
