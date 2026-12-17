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

  it("支持 stripMarkdown、transformCell、空表头安全短路与 sheetName 自动回退", () => {
    function parseStoreZip(zip: Uint8Array): Map<string, string> {
      const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
      const decoder = new TextDecoder();
      const files = new Map<string, string>();
      let cursor = 0;
      while (cursor + 4 <= zip.length && view.getUint32(cursor, true) === 0x04_03_4b_50) {
        const compSize = view.getUint32(cursor + 18, true);
        const nameLen = view.getUint16(cursor + 26, true);
        const extraLen = view.getUint16(cursor + 28, true);
        const name = decoder.decode(zip.subarray(cursor + 30, cursor + 30 + nameLen));
        const dataStart = cursor + 30 + nameLen + extraLen;
        files.set(name, decoder.decode(zip.subarray(dataStart, dataStart + compSize)));
        cursor = dataStart + compSize;
      }
      return files;
    }

    vi.stubGlobal("document", undefined);
    const emptyRes = exportTableSegment(
      { headers: [], rows: [["orphan"]] },
      { filename: "空表", download: true },
    );
    expect(emptyRes.bytes).toHaveLength(0);
    expect(emptyRes.filename).toBe("空表.xlsx");

    const seenContexts: Array<{ rowIndex: number; colIndex: number; isHeader: boolean }> = [];
    const mdCsv = exportTableSegment(
      {
        headers: ["**指标**", "[名称](https://example.com)", "表达式与危险值"],
        rows: [
          ["*合计* (`**keep**`)", "~~100~~", "2 * 3 + 4 * 5"],
          ["![图示](https://cdn.test/a.png)![](https://cdn.test/b.png)", "**a *b* c**", "snake_case_var"],
          ["\\*转义\\*", "[Foo](https://wiki.test/A_(B))", "**=SUM(A1)**"],
        ],
      },
      {
        format: "csv",
        filename: "季度明细",
        stripMarkdown: true,
        transformCell: (v, ctx) => {
          seenContexts.push(ctx);
          return ctx.isHeader ? String(v).trim() : v;
        },
      },
    );
    const csvText = new TextDecoder().decode(mdCsv.bytes);
    expect(csvText).toContain('"指标","名称","表达式与危险值"');
    expect(csvText).toContain('"合计 (**keep**)","100","2 * 3 + 4 * 5"');
    expect(csvText).toContain('"图示","a b c","snake_case_var"');
    expect(csvText).toContain('"*转义*","Foo","\'=SUM(A1)"');
    expect(seenContexts[0]).toEqual({ rowIndex: -1, colIndex: 0, isHeader: true });
    expect(seenContexts[3]).toEqual({ rowIndex: 0, colIndex: 0, isHeader: false });

    const mdXlsx = exportTableSegment(
      {
        headers: ["指标", "数值"],
        rows: [["测试", "**100**"]],
      },
      {
        format: "xlsx",
        filename: "销售汇总.xlsx",
        stripMarkdown: true,
      },
    );
    const mdFiles = parseStoreZip(mdXlsx.bytes);
    expect(mdFiles.get("xl/workbook.xml")).toContain('name="销售汇总"');
    expect(mdFiles.get("xl/worksheets/sheet1.xml")).toContain("<v>100</v>");

    const longSheetXlsx = exportTableSegment(
      { headers: ["A"], rows: [[1]] },
      { filename: "123456789012345678901234567890'abc" },
    );
    const longFiles = parseStoreZip(longSheetXlsx.bytes);
    expect(longFiles.get("xl/workbook.xml")).toContain('name="123456789012345678901234567890"');

    const blankFnXlsx = exportTableSegment(
      { headers: ["A"], rows: [[1]] },
      { filename: "   " },
    );
    const blankFiles = parseStoreZip(blankFnXlsx.bytes);
    expect(blankFiles.get("xl/workbook.xml")).toContain('name="Sheet1"');
  });
});
