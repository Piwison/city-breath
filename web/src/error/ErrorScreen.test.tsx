// 6.5 整頁錯誤畫面：字是白話、說怎麼辦，有「再試一次」，技術細節放小字；替代頁裡的是同一段說明（不是整頁）。
// 點擊與 404 時真的看得到它，由瀏覽器冒煙測試（web/e2e/error.spec.ts）驗。
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ErrorScreen, RETRY_LABEL, errorCopy } from "./ErrorScreen";

describe("errorCopy", () => {
  it("沒網路時說沒有連上網路，並說連上後按再試一次", () => {
    const c = errorCopy(true);
    expect(c.title).toBe("沒有連上網路");
    expect(c.body).toContain("連上網路後");
    expect(c.body).toContain(`「${RETRY_LABEL}」`);
  });
  it("其他錯誤說資料沒有載入成功、可能的原因與怎麼辦", () => {
    const c = errorCopy(false);
    expect(c.title).toBe("資料沒有載入成功");
    expect(c.body).toContain(`按「${RETRY_LABEL}」重新載入`);
    expect(c.body).toContain("過幾分鐘再回來看看");
  });
});

describe("ErrorScreen", () => {
  it("整頁：網站名、標題、說明、再試一次與技術細節", () => {
    const html = renderToStaticMarkup(<ErrorScreen detail="載入 2026-09/stations.json 失敗：404" />);
    expect(html).toMatch(/^<main class="error-page">/);
    expect(html).toContain('role="alert"');
    expect(html).toContain("城市呼吸");
    expect(html).toContain("資料沒有載入成功");
    expect(html).toContain(`>${RETRY_LABEL}</button>`);
    expect(html).toContain("技術細節：載入 2026-09/stations.json 失敗：404");
  });
  it("替代頁裡（inline）：同一段說明與按鈕，不是整頁", () => {
    const html = renderToStaticMarkup(<ErrorScreen inline />);
    expect(html).not.toContain("<main");
    expect(html).toContain('class="error-box"');
    expect(html).toContain(`>${RETRY_LABEL}</button>`);
    expect(html).not.toContain("技術細節");
  });
});
