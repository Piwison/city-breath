"""suppress.py 的單元測試，以及對已提交輸出的逐組檢查（AD-3）。"""

import json
from pathlib import Path

import pytest

from city_breath_pipeline.suppress import (
    apply,
    district_groups,
    hide_priority,
    od_groups,
    primary,
    secondary,
    unprotected,
    venue_day_floor,
)

DATA = Path(__file__).resolve().parents[2] / "web" / "public" / "data"
MONTHS = sorted(p.name for p in DATA.iterdir() if p.is_dir() and (p / "od").is_dir()) if DATA.is_dir() else []


# ── 單元測試 ──────────────────────────────────────────────


def test_primary_threshold():
    assert primary(9.49) is None
    assert primary(9.5) == 10
    assert primary(None) is None
    assert primary(0) is None


def test_single_null_hides_smallest_published():
    values = {"a": 50, "b": 30, "c": None, "d": 12}
    out, hidden = secondary(values, [["a", "b", "c", "d"]])
    assert out == {"a": 50, "b": 30, "c": None, "d": None}
    assert hidden == ["d"]
    assert values["d"] == 12  # 不改動傳入的值


def test_zero_or_two_nulls_untouched():
    values = {"a": 50, "b": None, "c": None, "x": 20, "y": 30}
    out, hidden = secondary(values, [["a", "b", "c"], ["x", "y"]])
    assert out == values
    assert hidden == []


def test_cascade_across_overlapping_groups():
    # 列 r1 = (a, b, c)，欄 c1 = (b, d, e)。r1 隱藏 b 之後，c1 只剩 b 一格 null → 再藏 c1 最小的 d。
    values = {"a": None, "b": 11, "c": 40, "d": 15, "e": 90}
    out, hidden = secondary(values, [["a", "b", "c"], ["b", "d", "e"]])
    assert hidden == ["b", "d"]
    assert unprotected(out, [["a", "b", "c"], ["b", "d", "e"]]) == []


def test_cascade_stops_when_groups_settle():
    # 鏈狀：每次隱藏都讓下一組剛好一格 null，直到最後一組。
    groups = [["n", "a1", "b1"], ["a1", "a2", "big"], ["a2", "a3", "big2"]]
    values = {"n": None, "a1": 10, "b1": 99, "a2": 11, "big": 500, "a3": 12, "big2": 600}
    out, hidden = secondary(values, groups)
    assert hidden == ["a1", "a2", "a3"]
    assert unprotected(out, groups) == []


def test_tie_breaks_by_group_order_and_is_reproducible():
    values = {"p": None, "q": 20, "r": 12, "s": 12}
    first = secondary(values, [["p", "q", "r", "s"]])
    assert first[1] == ["r"]
    assert secondary(values, [["p", "q", "r", "s"]]) == first
    assert secondary(values, [["p", "q", "s", "r"]])[1] == ["s"]


def test_unprotectable_group_raises():
    with pytest.raises(ValueError):
        secondary({"only": None}, [["only"]])


def test_duplicate_keys_in_group_count_once():
    out, hidden = secondary({"a": None, "b": 30}, [["a", "a", "b"]])
    assert hidden == ["b"]


def test_apply_counts_raw_none_as_null_but_not_primary():
    raw = {"a": None, "b": 4.2, "c": 120.0, "d": 55.4}
    res = apply(raw, [["a", "c", "d"], ["b", "c"]])
    # a 原本無人搭（None），算 null 但不算主要隱藏；b 少於 10 → 主要隱藏
    assert res.primary_hidden == 1
    # 第 1 組 a 為唯一 null → 藏 d(55)；第 2 組 b 為唯一 null → 藏 c(120)
    assert res.values == {"a": None, "b": None, "c": None, "d": None}
    assert sorted(res.secondary_hidden) == ["c", "d"]


def test_prefer_hides_new_cell_even_if_larger():
    """AD-3（1.13）：組內有新格（來源區格）時只藏新格，已公開過的 od 格不動。"""
    fresh = lambda k: k.startswith("I")  # noqa: E731
    out, hidden = secondary({"I": 50, "od1": None, "od2": 12}, [["I", "od1", "od2"]], prefer=fresh)
    assert hidden == ["I"] and out["od2"] == 12
    # 沒給 prefer：照原規則藏最小的
    assert secondary({"I": 50, "od1": None, "od2": 12}, [["I", "od1", "od2"]])[1] == ["od2"]


def test_prefer_skips_new_cell_that_would_force_an_old_one():
    """欄組要藏一格新格：I1 的站區塊全公開，藏它會逼區塊改藏 od；I2 的區塊已有 null，藏它不會。"""
    fresh = lambda k: k.startswith("I")  # noqa: E731
    groups = [["I0", "I1", "I2"], ["I1", "a", "b"], ["I2", "c", "d"]]
    values = {"I0": None, "I1": 20, "I2": 90, "a": 11, "b": 12, "c": None, "d": 50}
    out, hidden = secondary(values, groups, prefer=fresh)
    assert hidden == ["I2"]
    assert unprotected(out, groups) == []


def test_prefer_falls_back_to_old_cells_when_forced():
    """新格都藏了仍有組只剩一格 null（站區塊 od 全公開）：只能藏舊格，照原規則取最小，仍保證每組受保護。"""
    fresh = lambda k: k.startswith("I")  # noqa: E731
    groups = [["I0", "I1"], ["I1", "a", "b"]]
    out, hidden = secondary({"I0": None, "I1": 20, "a": 11, "b": 9 + 3}, groups, prefer=fresh)
    assert hidden == ["I1", "a"]
    assert unprotected(out, groups) == []


def test_priority_levels_daily_before_new_before_old():
    """1.17：逐日場館來源區格 2 ＞ v3 新格（來源區格、v2 沒公開過的全日格）1 ＞ 舊格 0。"""
    rank = hide_priority([("A", 0, 1, "weekday")])
    assert rank(("V", "2026-09-01", 3, 0, 8)) == 2
    assert rank(("I", 0, 3, "weekday", 8)) == 1 and rank(("A", 0, 2, "weekday")) == 1
    assert rank(("A", 0, 1, "weekday")) == 0 and rank((0, 1, "weekday", 8)) == 0 and rank(("D", 0, 1, "weekday", 8)) == 0


def test_daily_cells_hidden_before_monthly_inbound_cells():
    """聯合組（月平均來源區格＋逐日格）：只剩一格 null 時藏逐日格，就算月平均那格比較小。"""
    rank = hide_priority([])
    joint = [["I", "V1", "V2", "V3"]]
    keys = {"I": ("I", 0, 3, "weekday", 8), "V1": ("V", "d1", 3, 0, 8), "V2": ("V", "d2", 3, 0, 8),
            "V3": ("V", "d3", 3, 0, 8)}
    values = {keys["I"]: 12, keys["V1"]: None, keys["V2"]: 40, keys["V3"]: 30}
    out, hidden = secondary(values, [[keys[k] for k in g] for g in joint], prefer=rank)
    assert hidden == [keys["V3"]] and out[keys["I"]] == 12
    # 逐日格都藏了、月平均是唯一公開的格：只能藏它（退化情況，仍保證受保護）
    values = {keys["I"]: 12, keys["V1"]: None, keys["V2"]: None, keys["V3"]: None}
    assert secondary(values, [[keys[k] for k in g] for g in joint], prefer=rank)[1] == []


def test_daily_candidate_that_would_force_a_monthly_cell_is_skipped():
    """要藏一格逐日格：藏 d1 會讓另一組只剩一格 null、組內又沒有別的逐日格可藏（只能改藏月平均）；藏 d2 不會。"""
    rank = hide_priority([])
    i0, i1 = ("I", 0, 3, "weekday", 8), ("I", 1, 3, "weekday", 8)
    d1, d2, d3 = (("V", "d1", 3, f, 8) for f in range(3))
    e2 = ("V", "d2", 3, 1, 8)
    groups = [[d1, d2, d3], [i0, d1], [i1, d2, e2]]  # 同日同站同小時；兩個聯合組
    values = {d1: 15, d2: 30, d3: None, i0: 15, i1: 60, e2: None}
    out, hidden = secondary(values, groups, prefer=rank)
    assert hidden == [d2] and out[i0] == 15
    assert unprotected(out, groups) == []


def test_keep_hidden_cells_stay_hidden_and_count_as_secondary():
    """已發布版本藏過的格（≥ 門檻）這一版照樣藏，算次要隱藏；少於門檻的照舊是主要隱藏。"""
    res = apply({"a": 50.0, "b": 30.0, "c": 4.0, "d": 70.0}, [["a", "b", "d"]], keep_hidden=["b", "c"])
    assert res.values["b"] is None and res.secondary_hidden[0] == "b"
    assert res.primary_keys == ["c"] and "c" not in res.secondary_hidden
    # b 藏了以後 a、b、d 這組只剩一格 null → 再藏最小的 a
    assert res.values == {"a": None, "b": None, "c": None, "d": 70}


def test_venue_day_floor_is_the_per_day_rule():
    """1.10–1.16 的逐日檔每天單獨隱藏：同日同站同小時只剩一格 null 就藏最小的公開格（同值取區索引小的）。"""
    raw = {("V", "d1", 3, 0, 8): 20, ("V", "d1", 3, 1, 8): 4, ("V", "d1", 3, 2, 8): 15,
           ("V", "d2", 3, 0, 8): 20, ("V", "d2", 3, 1, 8): 12, ("V", "d2", 3, 2, 8): 12}
    floor = venue_day_floor(raw, {"d1": [8], "d2": [8]}, [3], 3)
    assert floor == [("V", "d1", 3, 2, 8)]


def test_district_groups_shapes():
    # 站 0、1 在區 0，站 2 在區 1；站 1 出站未入檔
    groups = district_groups(
        n_districts=2, dest=[0, 1], origins=[0, 1, 2], recorded=[0, 2],
        station_district=[0, 0, 1], service_hours=[8],
    )
    # 每日型每小時：2 列組 + 2 欄組 + 4 站區塊組
    assert len(groups) == 2 * (2 + 2 + 4)
    assert [("D", 0, 0, "weekday", 8), ("D", 0, 1, "weekday", 8)] in groups  # 列
    assert [("D", 0, 1, "weekday", 8), ("D", 1, 1, "weekday", 8)] in groups  # 欄
    # 站區塊：區 0→區 1 ＝ od(0→2) + od(1→2)；迄站只含出站有紀錄的站
    assert [("D", 0, 1, "weekday", 8), (0, 2, "weekday", 8), (1, 2, "weekday", 8)] in groups
    assert [("D", 0, 0, "weekday", 8), (0, 0, "weekday", 8), (1, 0, "weekday", 8)] in groups


def test_district_block_protects_od_cell():
    """行政區格公開、區塊只剩一格 od null → 再藏一格 od；行政區格是唯一 null → 也要藏 od。"""
    groups = [[("D", 0, 1, "weekday", 8), (0, 2, "weekday", 8), (1, 2, "weekday", 8)]]
    res = apply({("D", 0, 1, "weekday", 8): 45.0, (0, 2, "weekday", 8): 40.0, (1, 2, "weekday", 8): 5.0}, groups)
    assert res.values[(0, 2, "weekday", 8)] is None and res.values[("D", 0, 1, "weekday", 8)] == 45
    _, hidden = secondary({("D", 0, 1, "weekday", 8): None, (0, 2, "weekday", 8): 30, (1, 2, "weekday", 8): 20}, groups)
    assert hidden == [(1, 2, "weekday", 8)]


def test_od_groups_shapes():
    groups = od_groups(origins=[0, 1], recorded=[0, 2], allday=[(0, 2, "weekday")], service_hours=[7, 8])
    # 每日型每小時：2 列組 + 2 欄組；weekday 另有 1 個全日組（全日格本身也是成員）
    assert len(groups) == 2 * 2 * (2 + 2) + 1
    assert [("A", 0, 2, "weekday"), (0, 2, "weekday", 7), (0, 2, "weekday", 8)] in groups
    assert [(0, 0, "holiday", 8), (0, 2, "holiday", 8)] in groups  # 列：只含出站有紀錄的迄站
    assert [(0, 2, "weekday", 7), (1, 2, "weekday", 7)] in groups  # 欄


# ── 已提交輸出逐組檢查 ───────────────────────────────────


def _load(month: str):
    root = DATA / month
    stations = json.loads((root / "stations.json").read_text("utf-8"))["stations"]
    idx = {s["id"]: i for i, s in enumerate(stations)}
    shards = {}
    for p in sorted((root / "od").glob("*.json")):
        j = json.loads(p.read_text("utf-8"))
        shards[idx[j["origin"]]] = j
    flows = json.loads((root / "district-flows.json").read_text("utf-8"))
    return stations, shards, flows


def test_committed_data_present():
    assert MONTHS, "web/public/data/ 沒有任何月份，逐組檢查不會執行"


@pytest.mark.parametrize("month", MONTHS)
def test_od_shards_every_group_has_zero_or_two_nulls(month):
    """攻擊者的視角：只用公開的 JSON 組出每一組，每組都要是零格或至少兩格 null。"""
    stations, shards, _ = _load(month)
    recorded = [i for i, s in enumerate(stations) if s["exitsRecorded"]]
    bad = []
    checked = 0
    for t in ("weekday", "holiday"):
        service = [h for h in range(24) if any(j[t][h] is not None for j in shards.values())]
        for o, j in shards.items():
            for h in service:
                # 列：各迄站之和 ＝ 該站 entries[h]（＝ 分片的 Departures[h]）
                n = sum(j[t][h][d] is None for d in recorded)
                checked += 1
                if n == 1:
                    bad.append(("row", stations[o]["id"], t, h))
            for top in stations[o]["topDestinations"][t]:
                # 全日：各小時之和 ＝ topDestinations 的 avg（avg 本身也可能是 null）
                d = top["station"]
                n = (top["avg"] is None) + sum(j[t][h][d] is None for h in service)
                checked += 1
                if n == 1:
                    bad.append(("allday", stations[o]["id"], stations[d]["id"], t))
        for d in recorded:
            for h in service:
                # 欄：各起站之和 ＝ 該站 exits[h]
                n = sum(j[t][h][d] is None for j in shards.values())
                checked += 1
                if n == 1:
                    bad.append(("col", stations[d]["id"], t, h))
    assert checked > 0
    assert bad == []


@pytest.mark.parametrize("month", MONTHS)
def test_committed_withheld_marks_only_null_cells(month):
    """1.17（6.5 審查 M1）：od 分片與 district-flows 的 withheld 列出次要隱藏的格（畫面寫「不公開」），
    每一筆都指到 null 格，照順序、不重複；兩種日型都有這個鍵。"""
    _, shards, flows = _load(month)

    def ok(paths, cell):
        assert paths == sorted(paths) and len({tuple(p) for p in paths}) == len(paths)
        assert all(cell(p) is None for p in paths)
        return len(paths)

    marked = 0
    for j in shards.values():
        assert set(j["withheld"]) == {"weekday", "holiday"}
        for t in ("weekday", "holiday"):
            marked += ok(j["withheld"][t], lambda p: j[t][p[0]][p[1]])
    assert set(flows["withheld"]) == {"weekday", "holiday"}
    for t in ("weekday", "holiday"):
        marked += ok(flows["withheld"][t], lambda p: flows[t][p[0]][p[1]][p[2]])
    assert marked > 0


@pytest.mark.parametrize("month", MONTHS)
def test_committed_unmarked_nulls_are_not_provably_ten_or_more(month):
    """1.17（6.5 審查 M1）：「少於 10 人」與「不公開」分得開。沒列在 withheld 的 null 畫面寫「少於 10 人」，
    所以不能有任何一格能用其他公開格證明 ≥ 10；列在 withheld 的格則常常可以（它們就是 M1 說的那種格）。

    下界只用公開格（每格扣 0.5 的進位）：行政區格 ≥ 區塊內公開 od 之和；來源區格 ≥ 區內公開 od 之和，
    場館站的來源區格也 ≥ 該日型各天公開逐日格之和 ÷ 天數。主要隱藏是四捨五入前 < 9.5，下界 ≥ 9.5 就是矛盾。
    """
    stations, shards, flows = _load(month)
    root = DATA / month
    days = json.loads((root / "meta.json").read_text("utf-8"))["dayCounts"]
    pos = {c: i for i, c in enumerate(flows["districts"])}
    of = [pos[s["district"]] for s in stations]
    recorded = [i for i, s in enumerate(stations) if s["exitsRecorded"]]
    daily: dict = {}
    for p in sorted((root / "daily").glob("*.json")):
        f = json.loads(p.read_text("utf-8"))
        for v in f["venues"]:
            for code, row in zip(v["origins"], v["arrivals"]):
                for h, x in enumerate(row):
                    if x is not None:
                        k = (v["station"], pos[code], f["dayType"], h)
                        daily[k] = daily.get(k, 0) + x
    unmarked, marked = [], 0

    def judge(bound: float, is_withheld: bool, where: tuple) -> None:
        nonlocal marked
        if bound >= 9.5:
            if is_withheld:
                marked += 1
            else:
                unmarked.append(where)

    for t in ("weekday", "holiday"):
        withheld_d = {tuple(x) for x in flows["withheld"][t]}
        for h in range(24):
            if flows[t][h] is None:
                continue
            block: dict = {}
            for o, j in shards.items():
                for d in recorded:
                    if (x := j[t][h][d]) is not None:
                        block[(of[o], of[d])] = block.get((of[o], of[d]), 0) + x - 0.5
            for fi, row in enumerate(flows[t][h]):
                for ti, x in enumerate(row):
                    if x is None:
                        judge(block.get((fi, ti), 0), (h, fi, ti) in withheld_d, ("D", t, h, fi, ti))
    for d in recorded:
        shard = json.loads((root / "inbound" / f"{stations[d]['id']}.json").read_text("utf-8"))
        for t in ("weekday", "holiday"):
            withheld_i = {tuple(x) for x in shard[t]["withheld"]}
            for h, row in enumerate(shard[t]["districts"]):
                if row is None:
                    continue
                block = {}
                for o, j in shards.items():
                    if (x := j[t][h][d]) is not None:
                        block[of[o]] = block.get(of[o], 0) + x - 0.5
                for fi, x in enumerate(row):
                    if x is None:
                        bound = max(block.get(fi, 0), daily.get((d, fi, t, h), 0) / days[t])
                        judge(bound, (h, fi) in withheld_i, ("I", stations[d]["name"], t, h, fi))
    assert unmarked == [], unmarked[:5]
    assert marked > 0


@pytest.mark.parametrize("month", MONTHS)
def test_committed_meta_notes_match_current_rules(month):
    """6.5 審查 L2：meta.json 的說明照現行做法（優先藏新格、不公開、前 10 不列 null），不再寫「同組最小的一格」。"""
    notes = " ".join(json.loads((DATA / month / "meta.json").read_text("utf-8"))["notes"])
    assert "最小" not in notes
    assert "少於 10 人" in notes and "不公開" in notes and "不佔名次" in notes


@pytest.mark.parametrize("month", MONTHS)
def test_unrecorded_destinations_stay_null(month):
    stations, shards, _ = _load(month)
    unrecorded = [i for i, s in enumerate(stations) if not s["exitsRecorded"]]
    for j in shards.values():
        for t in ("weekday", "holiday"):
            for row in j[t]:
                if row is not None:
                    assert all(row[d] is None for d in unrecorded)


def test_flows_json_removed():
    """AD-10：v2 不再輸出前 200 組站弧線。"""
    assert not any(DATA.glob("*/flows.json"))


@pytest.mark.parametrize("month", MONTHS)
def test_district_flows_every_group_has_zero_or_two_nulls(month):
    """攻擊者的視角：行政區列、欄，以及「行政區格＋整塊 od 格」都要是零格或至少兩格 null。"""
    stations, shards, flows = _load(month)
    pos = {code: i for i, code in enumerate(flows["districts"])}
    of = [pos[s["district"]] for s in stations]
    n = len(pos)
    recorded = [i for i, s in enumerate(stations) if s["exitsRecorded"]]
    dest = sorted({of[i] for i in recorded})
    bad = []
    checked = 0
    for t in ("weekday", "holiday"):
        for h, m in enumerate(flows[t]):
            if m is None:
                continue
            for a in range(n):
                checked += 1
                if sum(m[a][b] is None for b in dest) == 1:
                    bad.append(("row", a, t, h))
                for b in dest:
                    block = [shards[o][t][h][d] for o in shards if of[o] == a for d in recorded if of[d] == b]
                    checked += 1
                    if [m[a][b], *block].count(None) == 1:
                        bad.append(("block", a, b, t, h))
            for b in dest:
                checked += 1
                if sum(m[a][b] is None for a in range(n)) == 1:
                    bad.append(("col", b, t, h))
    assert checked > 0
    assert bad == []


@pytest.mark.parametrize("month", MONTHS)
def test_district_flows_rows_add_up_to_station_entries(month):
    """AD-7：完全公開的一列，和等於區內各站 entries 之和（只差每格四捨五入）。"""
    stations, _, flows = _load(month)
    pos = {code: i for i, code in enumerate(flows["districts"])}
    full = 0
    for t in ("weekday", "holiday"):
        for h, m in enumerate(flows[t]):
            if m is None:
                continue
            for code, a in pos.items():
                if any(v is None for v in m[a]):
                    continue
                members = [s for s in stations if s["district"] == code]
                entries = sum(s[t]["entries"][h] for s in members)
                assert abs(sum(m[a]) - entries) <= (len(m[a]) + len(members)) / 2, (code, t, h)
                full += 1
    assert full > 0
