"""已公開過的格不再新藏、隱藏過的格不再新公開（AD-3，1.13 起）。

契約 v2 的 od 分片（main 5432f92 的 12 個月）已經在 git 歷史裡。v3 若把其中某格改成 null，舊值加上
v3 新公開的總量（inbound 的來源區格）就可能減出兩版都隱藏的格。所以 od 分片相對 v2 不得新增
null，例外只能是 ``fixtures/od_v2_exceptions.json`` 列出的格：

- 原因只有一種：某迄站某小時各來源區之和＝公開的 exits[h]（欄組），組裡某區少於 10 人；其餘來源區的
  站區塊 od 全部公開（等於可以直接加出來），藏哪個來源區格都沒用，只能再藏一格 od。這種格的來源區格
  一定是 null，測試也檢查這一點。

``fixtures/od_v2_public.json.gz`` 是 v2 每個 od 分片、每個日型、每個營運小時「公開格」的位元遮罩
（第 i 位＝同月 stations.json 第 i 站）。重產：``uv run python tests/test_published_cells.py <v2 的 commit>``。

契約 v5（1.17）相對 v4（main 8d25620，v4 的起訖格與 v3 逐格相同）：

- od 分片、district-flows、inbound 的 ``top`` 與 ``districts``：值與 ``null`` 的位置原封不動。1.17 原本另加
  分種類的 ``withheld``，Piwi 2026-12-05 決定不輸出（會縮小少於 10 人那格的範圍），所以檔的形狀也和 v4 相同。
- ``topDestinations`` 與 inbound ``allDay``：v4 的清單去掉 ``null`` 的那幾筆（不列、不佔名次，6.5 審查 M2），其餘不變。
- 逐日場館來源區（``daily/*.json`` 的 ``venues``）：和月檔一起隱藏（6.5 審查 C1），次要隱藏優先藏逐日格，所以有
  v4 公開、v5 新藏的格（AD-3「已公開過的格不再新藏」的例外，Piwi 2026-12-02：北捷原始檔本來就逐日公開精確的
  人次，git 歷史不動）；但 v4 藏過的格一格都不新公開——新公開會讓 v4 的總量直接減出 v4 主要隱藏的格。
  ``fixtures/daily_v4_public.json.gz`` 是 v4 每天、每個場館站、每個來源區「公開小時」的位元遮罩；新藏的格數
  記在 ``fixtures/published_v4.json`` 的 ``dailyVenuesNewlyHidden``。

``fixtures/published_v4.json`` 是 v4 每個月份、每一類輸出照上面的規則整理（去掉 ``v``，清單去 ``null``）
之後的 sha256（兩版都沒有 ``withheld``，不必去掉；再出現就比對不過）；
重產：``uv run python tests/test_published_cells.py --v4 8d25620``（遮罩一起重產），新藏格數在 v5 重建之後用
``--newly-hidden`` 寫入。
"""

from __future__ import annotations

import gzip
import hashlib
import json
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DATA = ROOT / "web" / "public" / "data"
MASK = HERE / "fixtures" / "od_v2_public.json.gz"
EXCEPTIONS = HERE / "fixtures" / "od_v2_exceptions.json"
DIGESTS = HERE / "fixtures" / "published_v4.json"
DAILY_MASK = HERE / "fixtures" / "daily_v4_public.json.gz"
DAYS = ("weekday", "holiday")


def _mask(row: list) -> str:
    return format(sum(1 << i for i, v in enumerate(row) if v is not None), "x")


def _load_baseline() -> dict:
    return json.loads(gzip.decompress(MASK.read_bytes()))


BASELINE = _load_baseline() if MASK.exists() else {}
MONTHS = sorted(m for m in BASELINE if (DATA / m / "od").is_dir())


def _new_nulls(month: str) -> tuple[set[tuple], int, list[dict]]:
    """回傳（v2 公開、現在是 null 的格 (起站 ID, 迄站索引, 日型, 小時)，v2 公開格數，現在的 stations）。"""
    stations = json.loads((DATA / month / "stations.json").read_text("utf-8"))["stations"]
    base = BASELINE[month]
    new, public = set(), 0
    for p in sorted((DATA / month / "od").glob("*.json")):
        shard = json.loads(p.read_text("utf-8"))
        old = base.get(shard["origin"])
        assert old is not None, f"{month} 多了 v2 沒有的起站分片 {shard['origin']}"
        for t in DAYS:
            for h, row in enumerate(shard[t]):
                if old[t][h] is None:
                    assert row is None, (month, shard["origin"], t, h)
                    continue
                was = int(old[t][h], 16)
                public += bin(was).count("1")
                now = int(_mask(row), 16)
                for i in range(len(row)):
                    if was >> i & 1 and not now >> i & 1:
                        new.add((shard["origin"], i, t, h))
    return new, public, stations


def test_baseline_present():
    assert MONTHS, "沒有 v2 基準或沒有對得上的月份，這個檢查不會執行"


@pytest.mark.parametrize("month", MONTHS)
def test_od_cells_published_in_v2_stay_published(month):
    new, _, stations = _new_nulls(month)
    allowed = {tuple(x) for x in json.loads(EXCEPTIONS.read_text("utf-8")).get(month, [])}
    assert new == allowed, f"{month}：多出 {sorted(new - allowed)[:5]}，例外表裡卻沒藏 {sorted(allowed - new)[:5]}"
    # 例外的原因：該起站所屬區到這個迄站、這個小時的來源區格是 null（見模組說明）
    pos = None
    for origin, di, t, h in new:
        shard = json.loads((DATA / month / "inbound" / f"{stations[di]['id']}.json").read_text("utf-8"))
        pos = pos or {code: i for i, code in enumerate(shard["districts"])}
        district = next(s["district"] for s in stations if s["id"] == origin)
        assert shard[t]["districts"][h][pos[district]] is None, (month, origin, di, t, h)


def _git(ref: str) -> tuple[Callable[[str], dict], Callable[[str], list[str]]]:
    """從 git 的 ``ref`` 讀 ``web/public/data/`` 底下的檔（read）與列出某資料夾的檔名（ls）。"""
    def read(path: str) -> dict:
        out = subprocess.run(["git", "-C", str(ROOT), "show", f"{ref}:web/public/data/{path}"],
                             capture_output=True, check=True).stdout
        return json.loads(out)

    def ls(folder: str) -> list[str]:
        names = subprocess.run(["git", "-C", str(ROOT), "ls-tree", "--name-only", f"{ref}:web/public/data/{folder}"],
                               capture_output=True, text=True, check=True).stdout.split()
        return sorted(n for n in names if n.endswith(".json"))

    return read, ls


def _disk() -> tuple[Callable[[str], dict], Callable[[str], list[str]]]:
    def read(path: str) -> dict:
        return json.loads((DATA / path).read_text("utf-8"))

    def ls(folder: str) -> list[str]:
        return sorted(p.name for p in (DATA / folder).glob("*.json"))

    return read, ls


def build_baseline(ref: str) -> dict:
    """從 git 的 ``ref``（v2 的 commit）讀每個月份的 od 分片，做成公開格遮罩。"""
    read, _ = _git(ref)
    names = subprocess.run(["git", "-C", str(ROOT), "ls-tree", "-r", "--name-only", ref, "web/public/data/"],
                           capture_output=True, text=True, check=True).stdout.split()
    out: dict = {}
    for name in names:
        parts = name.split("/")
        if len(parts) != 6 or parts[4] != "od":
            continue
        shard = read("/".join(parts[3:]))
        out.setdefault(parts[3], {})[shard["origin"]] = {
            t: [None if row is None else _mask(row) for row in shard[t]] for t in DAYS
        }
    return out


# ── v5 相對 v4：月檔的起訖格逐格不變，前 10 清單只去掉 null，逐日場館來源區只新藏、不新公開 ──

KINDS = ("od", "district-flows", "inbound", "topDestinations")


def _canonical(obj) -> bytes:
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _published(rows: list[dict]) -> list[dict]:
    return [x for x in rows if x["avg"] is not None]


def published_digests(month: str, read, ls) -> dict[str, str]:
    """一個月份資料夾中，經 suppress.py 的每一類月檔輸出，照 v5 的形狀整理後的 sha256（見模組說明）。"""
    def body(path: str) -> dict:
        b = read(path)
        b.pop("v", None)
        return b

    def inbound(path: str) -> dict:
        b = body(path)
        for t in DAYS:
            b[t]["allDay"] = _published(b[t]["allDay"])
        return b

    def digest(items) -> str:
        h = hashlib.sha256()
        for name, obj in items:
            h.update(name.encode() + b"\0" + _canonical(obj) + b"\n")
        return h.hexdigest()

    stations = body(f"{month}/stations.json")["stations"]
    return {
        "od": digest((n, body(f"{month}/od/{n}")) for n in ls(f"{month}/od")),
        "district-flows": digest([("district-flows.json", body(f"{month}/district-flows.json"))]),
        "inbound": digest((n, inbound(f"{month}/inbound/{n}")) for n in ls(f"{month}/inbound")),
        "topDestinations": digest((s["id"], {t: _published(s["topDestinations"][t]) for t in DAYS}) for s in stations),
    }


def daily_masks(month: str, read, ls) -> dict[str, dict[str, dict[str, str]]]:
    """逐日場館來源區的公開格：日期 → 場館站索引 → 區代碼 → 公開小時的位元遮罩（十六進位）。"""
    out: dict = {}
    for n in ls(f"{month}/daily"):
        f = read(f"{month}/daily/{n}")
        out[f["date"]] = {
            str(v["station"]): {c: _mask(row) for c, row in zip(v["origins"], v["arrivals"]) if any(x is not None for x in row)}
            for v in f["venues"]
        }
    return out


V4 = json.loads(DIGESTS.read_text("utf-8")) if DIGESTS.exists() else {}
V4_MONTHS = sorted(m for m in V4 if (DATA / m).is_dir())
DAILY_V4 = json.loads(gzip.decompress(DAILY_MASK.read_bytes())) if DAILY_MASK.exists() else {}


def test_v4_digests_present():
    assert V4_MONTHS and set(V4_MONTHS) <= set(DAILY_V4), "沒有 v4 摘要或遮罩，v5 相對 v4 的檢查不會執行"


@pytest.mark.parametrize("month", V4_MONTHS)
def test_monthly_numbers_published_in_v4_unchanged(month):
    now = published_digests(month, *_disk())
    changed = [k for k in KINDS if now[k] != V4[month][k]]
    assert not changed, f"{month}：{changed} 和 v4 不同（月檔已公開的格不得新藏或新公開，AD-3）"


def _popcount(masks: dict) -> int:
    return sum(bin(int(m, 16)).count("1") for by_code in masks.values() for m in by_code.values())


@pytest.mark.parametrize("month", V4_MONTHS)
def test_daily_venue_cells_hidden_in_v4_stay_hidden(month):
    """逐日場館來源區：v5 公開的每一格 v4 都公開過（不新公開）；新藏的格數與 fixture 記的相同。"""
    old, now = DAILY_V4[month], daily_masks(month, *_disk())
    assert sorted(now) == sorted(old)
    newly = 0
    for date, venues in now.items():
        for vi, by_code in venues.items():
            for code, mask in by_code.items():
                was = int(old[date].get(vi, {}).get(code, "0"), 16)
                cur = int(mask, 16)
                assert cur & ~was == 0, f"{date} 場館站 {vi} 區 {code}：v4 藏過的小時 {cur & ~was:b} 在 v5 公開了"
        newly += _popcount(old[date]) - _popcount(venues)
    assert newly == V4[month]["dailyVenuesNewlyHidden"], f"{month} 新藏 {newly} 格"


if __name__ == "__main__" and sys.argv[1:2] == ["--v4"]:
    read, ls = _git(sys.argv[2])
    months = read("months.json")["months"]
    body = {m: published_digests(m, read, ls) for m in months}
    old = json.loads(DIGESTS.read_text("utf-8")) if DIGESTS.exists() else {}
    for m in months:
        if "dailyVenuesNewlyHidden" in old.get(m, {}):
            body[m]["dailyVenuesNewlyHidden"] = old[m]["dailyVenuesNewlyHidden"]
    DIGESTS.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8")
    masks = json.dumps({m: daily_masks(m, read, ls) for m in months}, separators=(",", ":"), sort_keys=True).encode()
    DAILY_MASK.write_bytes(gzip.compress(masks, mtime=0))
    print(f"寫出 {DIGESTS}、{DAILY_MASK}（{DAILY_MASK.stat().st_size:,} bytes，{len(months)} 個月份）")
elif __name__ == "__main__" and sys.argv[1:] == ["--newly-hidden"]:
    # v5 重建之後：把每月逐日場館來源區新藏的格數寫進 fixture（寫之前先確認沒有新公開，跑 pytest）
    body = json.loads(DIGESTS.read_text("utf-8"))
    for m in body:
        old, now = DAILY_V4[m], daily_masks(m, *_disk())
        body[m]["dailyVenuesNewlyHidden"] = sum(_popcount(old[d]) - _popcount(now[d]) for d in old)
    DIGESTS.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8")
    print({m: v["dailyVenuesNewlyHidden"] for m, v in body.items()})
elif __name__ == "__main__" and sys.argv[1:] == ["--exceptions"]:
    # 把目前資料中「v2 公開、現在 null」的格寫成例外表；寫之前先確認每格都是上面說的那種原因（跑 pytest）
    body = {m: sorted(list(x) for x in _new_nulls(m)[0]) for m in MONTHS}
    EXCEPTIONS.write_text(json.dumps(body, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print({m: len(v) for m, v in body.items()})
elif __name__ == "__main__":
    MASK.parent.mkdir(exist_ok=True)
    body = json.dumps(build_baseline(sys.argv[1]), separators=(",", ":"), sort_keys=True).encode()
    MASK.write_bytes(gzip.compress(body, mtime=0))
    print(f"寫出 {MASK}（{MASK.stat().st_size:,} bytes）")
