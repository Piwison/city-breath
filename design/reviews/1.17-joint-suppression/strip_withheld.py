"""1.17 追加（Piwi 2026-12-05）：已發布的契約 v5 月份資料夾拿掉分種類的標記，畫面一律寫「少於 10 人或不公開」。

原始 OD 月檔已刪，其他月份不重新下載，改從現有輸出拿掉標記；隱藏規則不變，所以每一格的值都不動：

- od 分片、district-flows.json、inbound 分片：刪掉 ``withheld``。
- 逐日檔 ``venues[]``：刪掉 ``withheld``；``origins`` 只留當天至少一格公開數字的區（只剩 null 的區連同那一列
  ``arrivals`` 拿掉），和改過的 ``export_daily`` 相同。
- meta.json：``notes`` 換成 ``export.META_NOTES``；``generatedAt``、``sources`` 不動（資料沒有重算）。

序列化照 ``export._write``。2026-09 另外完整重建，``compare_rebuild.py`` 確認兩者逐位元組相同
（meta.json 的 ``generatedAt`` 與 ``sources[].retrieved`` 除外），所以這支腳本的結果等於重建。

用法（在 pipeline/ 下）：
    uv run python ../design/reviews/1.17-joint-suppression/strip_withheld.py ../web/public/data 2025-10 2025-11 …
"""

import json
import sys
from pathlib import Path

from city_breath_pipeline.export import META_NOTES, _write


def load(p: Path):
    return json.loads(p.read_text("utf-8"))


def strip_month(root: Path) -> dict[str, int]:
    n = {"od": 0, "district-flows": 0, "inbound": 0, "daily": 0, "origins dropped": 0}
    for p in sorted((root / "od").glob("*.json")):
        j = load(p)
        if j.pop("withheld", None) is not None:
            n["od"] += 1
        _write(p, j)
    p = root / "district-flows.json"
    j = load(p)
    if j.pop("withheld", None) is not None:
        n["district-flows"] += 1
    _write(p, j)
    for p in sorted((root / "inbound").glob("*.json")):
        j = load(p)
        for t in ("weekday", "holiday"):
            if j[t].pop("withheld", None) is not None:
                n["inbound"] += 1
        _write(p, j)
    for p in sorted((root / "daily").glob("*.json")):
        j = load(p)
        for v in j["venues"]:
            if v.pop("withheld", None) is not None:
                n["daily"] += 1
            keep = [i for i, row in enumerate(v["arrivals"]) if any(x is not None for x in row)]
            n["origins dropped"] += len(v["origins"]) - len(keep)
            v["origins"] = [v["origins"][i] for i in keep]
            v["arrivals"] = [v["arrivals"][i] for i in keep]
        _write(p, j)
    p = root / "meta.json"
    j = load(p)
    j["notes"] = list(META_NOTES)
    _write(p, j)
    return n


if __name__ == "__main__":
    data = Path(sys.argv[1])
    for month in sys.argv[2:]:
        print(month, strip_month(data / month))
