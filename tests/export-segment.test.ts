import { afterEach, describe, expect, it, vi } from "vitest";
import { exportTableSegment } from "../src/index.js";

describe("exportTableSegment 分段直出适配器", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("默认导出 XLSX 字节与 MIME 且支持 download=false 仅返回载荷", () => {
    const result = exportTableSegment(
      {
        headers: ["指标", "数值"],
        rows: [
          ["收入", 1200],
          ["成本", null],
        ],
      },
      { filename: "财务指标", sheetName: "汇总" },
    );

    expect(result.format).toBe("xlsx");
    expect(result.filename).toBe("财务指标.xlsx");
    expect(result.mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(result.bytes[0]).toBe(0x50);
    expect(result.bytes[1]).toBe(0x4b);
  });

  it("支持 CSV 格式、默认值兜底与触发浏览器下载", () => {
    vi.useFakeTimers();
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:seg-1");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const clickSpy = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = origCreate(tag);
      if (tag === "a") {
        el.click = clickSpy;
      }
      return el;
    });

    const csvResult = exportTableSegment(
      { headers: ["Name", "Formula"], rows: [["A", "=1+1"]] },
      { format: "csv", download: true },
    );
    expect(csvResult.format).toBe("csv");
    expect(csvResult.filename).toBe("table-export.csv");
    expect(csvResult.mimeType).toBe("text/csv;charset=utf-8;");
    const decoded = new TextDecoder().decode(csvResult.bytes);
    expect(decoded).toContain("'=1+1");
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    vi.stubGlobal("document", undefined);
    expect(() =>
      exportTableSegment({ headers: ["A"], rows: [[1]] }, { download: true }),
    ).toThrow("浏览器 DOM 环境");
  });
});
