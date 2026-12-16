"""1.17 追加（Piwi 2026-12-05）：同一個月份的「完整重建」與「現有輸出經 strip_withheld.py」逐檔比對。

除了 meta.json 的 ``generatedAt`` 與 ``sources[].retrieved``（build 的時間、重新下載的日期），每個檔都要逐位元組相同，
兩邊的檔案清單也要相同。另外可以多給幾個要逐位元組比的檔（例：兩邊的 basemap.json）。

用法：
    python3 compare_rebuild.py <重建的月份資料夾> <拿掉標記的月份資料夾> [<檔 A> <檔 B> …]
"""

import json
import sys
from pathlib import Path


def files(root: Path) -> set[str]:
    return {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}


def meta_without_times(p: Path) -> dict:
    j = json.loads(p.read_text("utf-8"))
    j.pop("generatedAt")
    for s in j["sources"]:
        s.pop("retrieved")
    return j


def main(rebuilt: Path, stripped: Path, extra: list[str]) -> int:
    a, b = files(rebuilt), files(stripped)
    problems = [f"只在重建：{x}" for x in sorted(a - b)] + [f"只在拿掉標記：{x}" for x in sorted(b - a)]
    same = 0
    for rel in sorted(a & b):
        x, y = rebuilt / rel, stripped / rel
        if rel == "meta.json":
            if meta_without_times(x) != meta_without_times(y):
                problems.append("meta.json 在 generatedAt、retrieved 以外不同")
            else:
                same += 1
                mx, my = json.loads(x.read_text("utf-8")), json.loads(y.read_text("utf-8"))
                print(f"meta.json generatedAt：{mx['generatedAt']} ↔ {my['generatedAt']}")
                for sx, sy in zip(mx["sources"], my["sources"]):
                    if sx["retrieved"] != sy["retrieved"]:
                        print(f"  {sx['name']} 取得日期：{sx['retrieved']} ↔ {sy['retrieved']}（sha256 相同）")
        elif x.read_bytes() != y.read_bytes():
            problems.append(f"位元組不同：{rel}")
        else:
            same += 1
    for fa, fb in zip(extra[::2], extra[1::2]):
        if Path(fa).read_bytes() != Path(fb).read_bytes():
            problems.append(f"位元組不同：{fa} ↔ {fb}")
        else:
            same += 1
            print(f"相同：{fa} ↔ {fb}")
    print(f"比對 {len(a & b) + len(extra) // 2} 個檔，相同 {same} 個，問題 {len(problems)} 個")
    for p in problems[:20]:
        print("  " + p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]))
