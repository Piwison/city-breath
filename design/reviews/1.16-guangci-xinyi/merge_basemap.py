"""1.16：水利署河川河道（RIVERPOLY.zip）這次下載被拒（gic.wra.gov.tw 回「Request Rejected」），
本機也沒有那份檔，build 只能產出缺新北河川的 basemap.json。軌道與每站路線跟河川無關，所以：

1. 改之前的程式（main）在同一份原始檔（缺河道）build 一次 → before；
2. 改之後的程式 build 一次 → after；
3. 確認 before 與已發布的 basemap.json 在 tracks、stationLines、basemapRevision 完全相同（缺河道不影響這三樣），
   before → after 只差 tracks、stationLines、basemapRevision、notes；
4. 已發布的檔換上 after 的這四樣（notes 去掉「缺檔」那句），序列化方式同 export._write。

結果等於有河道時 build 出來的檔。用法：
    python3 merge_basemap.py <已發布 basemap.json> <before> <after> <輸出>
"""

import json
import sys

CHANGED = ("tracks", "stationLines", "basemapRevision", "notes")
MISSING_NOTE = "缺檔、這一版沒有用到的來源："


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


published, before, after = (load(p) for p in sys.argv[1:4])
for k in ("tracks", "stationLines", "basemapRevision"):
    assert published[k] == before[k], f"缺河道的 build 與已發布的 {k} 不同，不能合併"
diff = {k for k in set(before) | set(after) if before.get(k) != after.get(k)}
assert diff <= set(CHANGED), f"改動超出預期：{sorted(diff - set(CHANGED))}"
assert [n for n in before["notes"] if not n.startswith(MISSING_NOTE)] == published["notes"]
notes = [n for n in after["notes"] if not n.startswith(MISSING_NOTE)]
assert len(notes) == len(published["notes"])

out = {k: (notes if k == "notes" else after[k] if k in CHANGED else v) for k, v in published.items()}
data = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
with open(sys.argv[4], "w", encoding="utf-8") as f:
    f.write(data)
print(f"{sys.argv[4]}：{len(data.encode('utf-8')):,} bytes；換上 {', '.join(sorted(diff))}")
