"""逐日每站每小時輸出（1.10）：彙總、停駛小時、場館解析、場館組的隱藏，以及已提交檔案的形狀。

1.17 起逐日場館來源區格與月檔在同一次 suppress.py 隱藏（venue_month_groups、venue_day_groups），
次要隱藏優先藏逐日格，為了防反推而一併隱藏的格列在 venues[].withheld。
"""

import datetime as dt
import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from city_breath_pipeline import CONTRACT_VERSION
from city_breath_pipeline import export as export_mod
from city_breath_pipeline.aggregate import aggregate_month
from city_breath_pipeline.cluster import ClusterResult
from city_breath_pipeline.export import export_daily, export_month
from city_breath_pipeline.stations import Station
from city_breath_pipeline.suppress import unprotected, venue_day_groups, venue_month_groups
from city_breath_pipeline.venues import VENUES, Venue, VenueError, load_venues, resolve_venues

DATA = Path(__file__).resolve().parents[2] / "web" / "public" / "data"
MONTHS = sorted(p.name for p in DATA.iterdir() if (p / "daily").is_dir()) if DATA.is_dir() else []

# 3 站：A、B（區 X）、V 場館站（區 Y）、R 環狀線站（區 Y，只有進站）。9/1 平日、9/5 週六。
CSV = """﻿日期,時段,進站,出站,人次
2026-09-01,08,A,V,40
2026-09-01,08,B,V,4
2026-09-01,08,R,V,12
2026-09-01,08,V,V,3
2026-09-01,08,V,A,25
2026-09-01,09,A,B,0
2026-09-01,10,A,GV,30
2026-09-05,08,A,V,7
2026-09-05,08,B,A,100
2026-10-01,08,A,V,999
"""


@pytest.fixture
def agg(tmp_path):
    p = tmp_path / "od.csv"
    p.write_text(CSV, encoding="utf-8")
    return aggregate_month(p, "2026-09", aliases={"GV": "V"}, holidays={}, arrival_dests={"V"})


def _stations():
    mk = lambda name, rec=True: Station(id="s" + name, name=name, display=name, lon=0, lat=0, exits_recorded=rec)  # noqa: E731
    return [mk("A"), mk("B"), mk("R", rec=False), mk("V")]


DISTRICTS = SimpleNamespace(station_codes={"A": "X", "B": "X", "R": "Y", "V": "Y"}, districts=[])


# ── 彙總 ────────────────────────────────────────────────


def test_daily_hourly_sums_entries_and_exits(agg):
    dh = {(d, n, h): (e, x) for d, n, h, e, x in agg.daily_hourly}
    d1 = dt.date(2026, 9, 1)
    assert dh[(d1, "V", 8)] == (28, 59)  # 進：自己 3 + 往 A 25；出：40+4+12+3
    assert dh[(d1, "A", 8)] == (40, 25)
    assert dh[(d1, "V", 10)] == (0, 30)  # 別名 GV → V
    assert all(isinstance(e, int) and isinstance(x, int) for *_, e, x in agg.daily_hourly)
    assert all(d.month == 9 for d, *_ in agg.daily_hourly)  # 跨月列已排除


def test_daily_arrivals_only_for_requested_dests(agg):
    rows = {(d.day, o, dest, h): n for d, o, dest, h, n in agg.daily_arrivals}
    assert rows == {
        (1, "A", "V", 8): 40, (1, "B", "V", 8): 4, (1, "R", "V", 8): 12, (1, "V", "V", 8): 3,
        (1, "A", "V", 10): 30, (5, "A", "V", 8): 7,
    }


def test_no_arrivals_without_dests(tmp_path):
    p = tmp_path / "od.csv"
    p.write_text(CSV, encoding="utf-8")
    assert aggregate_month(p, "2026-09", aliases={"GV": "V"}, holidays={}).daily_arrivals == []


# ── 輸出 ────────────────────────────────────────────────


def _export(agg, stations, codes, out, monkeypatch, venues):
    # 車站類型另測（test_types.py），這裡只測起訖輸出
    monkeypatch.setattr(export_mod, "assign_types", lambda *a, **k: ClusterResult(4, {}, {}, []))
    month = export_month(agg, stations, out, codes, [], venues)
    daily = export_daily(agg, stations, codes, venues, out, month) if venues else None
    return month, daily


@pytest.fixture
def daily(agg, tmp_path, monkeypatch):
    _, res = _export(agg, _stations(), DISTRICTS, tmp_path, monkeypatch, {3: ["arena"]})
    files = {p.stem: json.loads(p.read_text("utf-8")) for p in (tmp_path / "2026-09" / "daily").glob("*.json")}
    return res, files


def test_one_file_per_day_with_shape(daily):
    res, files = daily
    assert sorted(files) == ["2026-09-01", "2026-09-05"]
    f = files["2026-09-01"]
    assert (f["v"], f["month"], f["date"], f["dayType"]) == (CONTRACT_VERSION, "2026-09", "2026-09-01", "weekday")
    assert files["2026-09-05"]["dayType"] == "holiday"
    assert len(f["entries"]) == 4 and all(len(r) == 24 for r in f["entries"])
    assert set(res["sizes"]) == {"daily/2026-09-01.json", "daily/2026-09-05.json"}


def test_hours_without_records_citywide_are_null(daily):
    _, files = daily
    f = files["2026-09-01"]
    # 8 點、10 點全市有人次；9 點只有 0 人次的列 → 停駛；其他小時沒有列
    for h in range(24):
        expect_open = h in (8, 10)
        assert all((r[h] is not None) == expect_open for r in f["entries"]), h
    assert f["entries"][1][10] == 0  # 全市營運、該站沒人 → 0，不是 null
    assert files["2026-09-05"]["entries"][0][10] is None  # 9/5 10 點全市無紀錄


def test_station_totals_not_suppressed_and_ring_exits_null(daily):
    _, files = daily
    f = files["2026-09-01"]
    assert f["exits"][3][8] == 59 and f["entries"][3][8] == 28
    assert f["exits"][2] is None  # 環狀線：出站未入檔
    assert files["2026-09-05"]["exits"][3][8] == 7  # 站層級少於 10 照樣公開


def test_venue_origins_suppressed_grouped_and_withheld_marked(daily):
    res, files = daily
    v = files["2026-09-01"]["venues"]
    assert [(x["station"], x["venueIds"]) for x in v] == [(3, ["arena"])]
    # 每個日型只有一天，逐日格就等於月平均的來源區格。月檔的組把 V 的來源區格全藏了（例：10 點 Y 無人、
    # X 是欄組裡唯一公開的格），聯合組（月平均＋逐日）只剩逐日一格公開 → 逐日跟著藏
    assert all(x is None for row in v[0]["arrivals"] for x in row)
    # 本身 ≥ 10 而被一併隱藏的格列在 withheld（畫面寫「不公開」）；9 點全市停駛、少於 10 人的格都不列
    pos = {c: i for i, c in enumerate(v[0]["origins"])}
    assert v[0]["withheld"] == sorted([[pos["X"], 8], [pos["X"], 10], [pos["Y"], 8]])
    # 9/5：X = 7 < 10（少於 10 人，不是 withheld）、Y 無人 → 整天沒有公開也沒有 withheld 的區不列出
    assert files["2026-09-05"]["venues"][0] == {"station": 3, "venueIds": ["arena"], "origins": [], "arrivals": [],
                                                "withheld": []}
    assert res["suppression"] == {"cells": 2 * 2 + 1 * 2, "primary": 1, "secondary": 3}


def test_venue_station_without_exits_rejected(agg, tmp_path, monkeypatch):
    with pytest.raises(ValueError):
        _export(agg, _stations(), DISTRICTS, tmp_path, monkeypatch, {2: ["ring"]})


def test_daily_needs_the_month_result_for_the_same_venues(agg, tmp_path, monkeypatch):
    month, _ = _export(agg, _stations(), DISTRICTS, tmp_path, monkeypatch, {})
    with pytest.raises(ValueError, match="同一組"):
        export_daily(agg, _stations(), DISTRICTS, {3: ["arena"]}, tmp_path, month)


# ── 聯合隱藏（1.17）：逐日場館來源區格與月平均來源區格 ──
# 區 X：A、B；區 Z：C；區 Y：V（場館站）。三個平日都是 8 點。到 V：A 30、B 12、C 20、V 自己 5（少於 10）。
# 月平均 Y 區 5 人 → null，V 的欄組只剩一格 null，月檔照舊再藏一格來源區格；那格的逐日格三天都公開，
# 不一起處理就能把月平均算回來（6.5 審查 C1）。

JOINT_TRIPS = (("A", "V", 30), ("B", "V", 12), ("C", "V", 20), ("V", "V", 5), ("A", "C", 50), ("C", "A", 40),
               ("B", "C", 15), ("V", "A", 60), ("A", "B", 25), ("C", "C", 11))
JOINT = "﻿日期,時段,進站,出站,人次\n" + "".join(
    f"2026-09-0{d},08,{o},{t},{n}\n" for d in (1, 2, 3, 5, 6) for o, t, n in JOINT_TRIPS  # 9/5、9/6 是假日
)
JOINT_CODES = SimpleNamespace(station_codes={"A": "X", "B": "X", "C": "Z", "V": "Y"}, districts=[])


def _joint(tmp_path, monkeypatch, venues):
    p = tmp_path / "joint.csv"
    p.write_text(JOINT, encoding="utf-8")
    agg = aggregate_month(p, "2026-09", aliases={}, holidays={}, arrival_dests={"V"})
    mk = lambda name: Station(id="s" + name, name=name, display=name, lon=0, lat=0, exits_recorded=True)  # noqa: E731
    out = tmp_path / ("joint" if venues else "alone")
    month, _ = _export(agg, [mk("A"), mk("B"), mk("C"), mk("V")], JOINT_CODES, out, monkeypatch, venues)
    return month, out / "2026-09"


def test_daily_cells_hidden_first_monthly_cells_unchanged(tmp_path, monkeypatch):
    """次要隱藏優先藏逐日格：加進逐日格之後，月檔每一格（od、行政區、來源區、全日）的值都和沒加時相同。"""
    alone, _ = _joint(tmp_path, monkeypatch, {})
    joint, _ = _joint(tmp_path, monkeypatch, {3: ["arena"]})
    monthly = {k: v for k, v in joint["suppressed"].values.items() if k[0] != "V"}
    assert monthly == alone["suppressed"].values
    assert joint["suppression"]["venue"]["secondary"] > 0


def test_daily_all_published_implies_monthly_published(tmp_path, monkeypatch):
    """6.5 審查的判準：每天逐日格都公開 ⇒ 月平均那格也公開；月平均 null ⇒ 逐日至少一格 null。"""
    _, root = _joint(tmp_path, monkeypatch, {3: ["arena"]})
    inbound = json.loads((root / "inbound" / "sV.json").read_text("utf-8"))
    days = [json.loads(p.read_text("utf-8")) for p in sorted((root / "daily").glob("*.json"))]
    hidden_monthly = 0
    for fi, code in enumerate(inbound["districts"]):
        daily = []
        for f in days:
            v = f["venues"][0]
            daily.append(v["arrivals"][v["origins"].index(code)][8] if code in v["origins"] else None)
        monthly = inbound["weekday"]["districts"][8][fi]
        if all(x is not None for x in daily):
            assert monthly is not None, code
        if monthly is None:
            hidden_monthly += 1
            assert any(x is None for x in daily), code
    assert hidden_monthly >= 2  # Y（少於 10）與為了保護它而藏的那一區


def test_joint_groups_all_protected_and_withheld_marks_only_secondary(tmp_path, monkeypatch):
    """含新組在內，每一組都是零格或至少兩格 null；withheld 只標 null 格，且不含少於 10 人的格。"""
    month, root = _joint(tmp_path, monkeypatch, {3: ["arena"]})
    sup, cells = month["suppressed"], month["venueCells"]
    groups = venue_month_groups(cells.days, cells.open_hours, cells.stations, 3, [8])
    groups += venue_day_groups(cells.open_hours, cells.stations, 3)
    assert groups and unprotected(sup.values, groups) == []
    assert not set(sup.primary_keys) & set(sup.secondary_hidden)
    marked = 0
    for f in (root / "daily").glob("*.json"):
        for v in json.loads(f.read_text("utf-8"))["venues"]:
            for i, h in v["withheld"]:
                assert v["arrivals"][i][h] is None
                marked += 1
    assert marked == sum(k[0] == "V" for k in sup.secondary_hidden) > 0


# ── 場館解析 ────────────────────────────────────────────


def test_venues_resolve_through_aliases(tmp_path):
    p = tmp_path / "venues.csv"
    p.write_text("venue_id,venue_name,station_name,source\narena,場館,GV,測試\nhall,另一館,A,測試\n", encoding="utf-8")
    venues = load_venues({"GV": "V"}, p)
    assert venues[0].station == "V"
    assert resolve_venues(venues, _stations()) == {0: ["hall"], 3: ["arena"]}


def test_unknown_venue_station_fails():
    with pytest.raises(VenueError, match="對不到"):
        resolve_venues([Venue("x", "不存在", "不存在站", "")], _stations())


def test_ring_line_venue_station_fails():
    with pytest.raises(VenueError, match="環狀線"):
        resolve_venues([Venue("x", "環狀", "R", "")], _stations())


def test_duplicate_venue_id_fails(tmp_path):
    p = tmp_path / "venues.csv"
    p.write_text("venue_id,venue_name,station_name,source\na,1,A,\na,2,B,\n", encoding="utf-8")
    with pytest.raises(VenueError, match="重複"):
        load_venues({}, p)


def test_config_venues_cover_required_stations():
    names = {v.station for v in load_venues({}, VENUES)}
    assert {"台北小巨蛋", "圓山", "西門", "南港展覽館", "國父紀念館", "劍潭", "台北101/世貿"} <= names


@pytest.mark.parametrize("month", MONTHS)
def test_config_venues_resolve_against_committed_stations(month):
    raw = json.loads((DATA / month / "stations.json").read_text("utf-8"))["stations"]
    stations = [Station(s["id"], s["name"], s["display"], s["lon"], s["lat"], s["exitsRecorded"]) for s in raw]
    assert len(resolve_venues(load_venues({}, VENUES), stations)) == 7


def test_venue_day_groups_shape():
    groups = venue_day_groups({"2026-09-01": [8, 9], "2026-09-02": [8]}, [3, 7], 3)
    assert len(groups) == 2 * 2 + 1 * 2
    assert [("V", "2026-09-01", 3, fi, 8) for fi in range(3)] in groups
    assert all(len({(k[1], k[2], k[4]) for k in g}) == 1 for g in groups)


def test_venue_month_groups_shape():
    days = [("2026-09-01", "weekday"), ("2026-09-02", "weekday"), ("2026-09-05", "holiday")]
    groups = venue_month_groups(days, {"2026-09-01": [8], "2026-09-02": [8, 9], "2026-09-05": [9]}, [3], 2, [8, 9])
    assert [("I", 0, 3, "weekday", 8), ("V", "2026-09-01", 3, 0, 8), ("V", "2026-09-02", 3, 0, 8)] in groups
    assert [("I", 1, 3, "weekday", 9), ("V", "2026-09-02", 3, 1, 9)] in groups  # 9/1 9 點停駛：已知 0，不算成員
    assert [("I", 0, 3, "holiday", 9), ("V", "2026-09-05", 3, 0, 9)] in groups
    assert not any(g[0][3:] == ("holiday", 8) for g in groups)  # 假日 8 點沒有任何一天營運：不成組
    assert len(groups) == 2 * (2 + 1)


# ── 已提交的逐日檔 ──────────────────────────────────────


def test_committed_daily_present():
    assert MONTHS, "web/public/data/ 沒有任何月份的 daily/，逐組檢查不會執行"


def _month(month):
    root = DATA / month
    stations = json.loads((root / "stations.json").read_text("utf-8"))["stations"]
    files = [json.loads(p.read_text("utf-8")) for p in sorted((root / "daily").glob("*.json"))]
    return stations, files


@pytest.mark.parametrize("month", MONTHS)
def test_committed_daily_shape(month):
    stations, files = _month(month)
    meta = json.loads((DATA / month / "meta.json").read_text("utf-8"))
    assert len(files) == sum(meta["dayCounts"].values())
    for f in files:
        assert f["v"] == CONTRACT_VERSION and f["month"] == month and f["date"].startswith(month)
        assert f["dayType"] in ("weekday", "holiday")
        assert len(f["entries"]) == len(f["exits"]) == len(stations)
        closed = {h for h in range(24) if f["entries"][0][h] is None}
        for s, ent, ext in zip(stations, f["entries"], f["exits"]):
            assert len(ent) == 24 and {h for h in range(24) if ent[h] is None} == closed
            if s["exitsRecorded"]:
                assert len(ext) == 24 and {h for h in range(24) if ext[h] is None} == closed
            else:
                assert ext is None
        # 全月都停駛的小時（meta.serviceHours 以外）每天都停駛；個別日子可以多開
        # （例：2025-11-01 白晝之夜凌晨 2 點仍有進站，但當月其他天 2 點停駛）
        assert set(range(24)) - set(meta["serviceHours"]) <= closed and closed


@pytest.mark.parametrize("month", MONTHS)
def test_committed_venue_groups_have_zero_or_two_nulls(month):
    """攻擊者的視角：某場館站某小時的各來源區之和 ＝ 同檔 exits；每組都要零格或至少兩格 null。
    withheld 只標 null 格、照順序不重複；整天沒有公開也沒有 withheld 的區不列。"""
    stations, files = _month(month)
    all_districts = sorted({s["district"] for s in stations})
    checked = 0
    for f in files:
        assert len(f["venues"]) == 7
        open_hours = {f["date"]: [h for h in range(24) if f["entries"][0][h] is not None]}
        for v in f["venues"]:
            vi = v["station"]
            assert stations[vi]["exitsRecorded"]
            assert set(v["origins"]) <= set(all_districts) and len(v["arrivals"]) == len(v["origins"])
            cells = {("V", f["date"], vi, fi, h): None for fi in range(len(all_districts)) for h in range(24)}
            for dc, row in zip(v["origins"], v["arrivals"]):
                assert len(row) == 24
                for h, x in enumerate(row):
                    assert x is None or x >= 10
                    cells[("V", f["date"], vi, all_districts.index(dc), h)] = x
            groups = venue_day_groups(open_hours, [vi], len(all_districts))
            assert unprotected(cells, groups) == [], (f["date"], stations[vi]["name"])
            for g in groups:
                h = g[0][4]
                shown = [cells[k] for k in g if cells[k] is not None]
                assert sum(shown) <= f["exits"][vi][h]
                if len(shown) == len(g):
                    assert sum(shown) == f["exits"][vi][h]
                checked += 1
            assert v["withheld"] == sorted(v["withheld"]) and len({tuple(x) for x in v["withheld"]}) == len(v["withheld"])
            for i, h in v["withheld"]:
                assert v["arrivals"][i][h] is None and h in open_hours[f["date"]]
            marked = {i for i, _ in v["withheld"]}
            assert all(i in marked or any(x is not None for x in row) for i, row in enumerate(v["arrivals"]))
    assert checked > 0


@pytest.mark.parametrize("month", MONTHS)
def test_committed_daily_and_monthly_venue_cells_protect_each_other(month):
    """1.17（6.5 審查 C1）：月平均來源區格 ＝ 該日型每天逐日格之和 ÷ 天數，這一組（venue_month_groups）要零格或
    至少兩格 null：每天都公開 ⇒ 月平均也公開；月平均是 null ⇒ 逐日至少一格 null；月平均公開 ⇒ 逐日不能剛好一格 null。
    兩邊都公開時，逐日加總 ÷ 天數四捨五入等於月平均（兩邊定義相同）。某天那個小時停止營運，那天的格已知是 0，不算未知。"""
    stations, files = _month(month)
    meta = json.loads((DATA / month / "meta.json").read_text("utf-8"))
    codes = sorted({s["district"] for s in stations})
    daily: dict = {}
    for f in files:
        open_h = [h for h in range(24) if f["entries"][0][h] is not None]
        for v in f["venues"]:
            rows = dict(zip(v["origins"], v["arrivals"]))
            for code in codes:
                for h in open_h:
                    daily.setdefault((v["station"], code, f["dayType"], h), []).append(rows.get(code, [None] * 24)[h])
    checked = consistent = 0
    shards: dict = {}
    for (vi, code, t, h), cells in daily.items():
        if vi not in shards:
            shards[vi] = json.loads((DATA / month / "inbound" / f"{stations[vi]['id']}.json").read_text("utf-8"))
        shard = shards[vi]
        monthly = shard[t]["districts"][h][shard["districts"].index(code)]
        where = (month, stations[vi]["name"], code, t, h)
        if all(x is not None for x in cells):
            assert monthly is not None, where
            assert monthly == round(sum(cells) / meta["dayCounts"][t]), where
            consistent += 1
        if monthly is None:
            assert any(x is None for x in cells), where
        assert [x is None for x in [monthly, *cells]].count(True) != 1, where
        checked += 1
    assert checked > 0 and consistent > 0
