import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCsvBytes,
  buildCsvContent,
  buildMultiSheetXlsxBytes,
  buildWorksheetXml,
  buildXlsxBytes,
  buildZipStore,
  crc32,
  displayWidth,
  escapeXml,
  exportMultiSheetXlsx,
  exportTableData,
  neutralizeCsvFormula,
  parseSafeExcelNumber,
  sanitizeDownloadFilename,
  sanitizeSheetName,
  toExcelColName,
  triggerBlobDownload
} from "../src/index.js";

/** 从无压缩 STORE ZIP 中解出所有条目文本，验证 OOXML 内部真实结构 */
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
    const content = decoder.decode(zip.subarray(dataStart, dataStart + compSize));
    files.set(name, content);
    cursor = dataStart + compSize;
  }
  return files;
}

describe("table-export CSV 安全导出", () => {
  it("应中和公式前缀并保留空值与引号转义", () => {
    expect(neutralizeCsvFormula(null)).toBe("");
    expect(neutralizeCsvFormula(undefined)).toBe("");
    expect(neutralizeCsvFormula(100)).toBe("100");
    expect(neutralizeCsvFormula("=CMD()")).toBe("'=CMD()");
    expect(neutralizeCsvFormula("+SUM(A1)")).toBe("'+SUM(A1)");
    expect(neutralizeCsvFormula("-1+1")).toBe("'-1+1");
    expect(neutralizeCsvFormula("@calc")).toBe("'@calc");
    expect(neutralizeCsvFormula("\tcmd")).toBe("'\tcmd");

    const csv = buildCsvContent(["名称", "说明"], [['产品"A"', "=HYPERLINK()"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"产品""A"""');
    expect(csv).toContain('"\'=HYPERLINK()"');

    const bytes = buildCsvBytes(["col"], [["ok"]]);
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);
  });
});

describe("table-export OOXML XLSX 构建", () => {
  it("基础工具函数应正确处理列字母、宽度、XML 转义与工作表名称清洗", () => {
    expect(toExcelColName(0)).toBe("A");
    expect(toExcelColName(25)).toBe("Z");
    expect(toExcelColName(26)).toBe("AA");
    expect(() => toExcelColName(-1)).toThrow("非负整数");

    expect(displayWidth("ab中文")).toBe(6);
    expect(escapeXml(null)).toBe("");
    expect(escapeXml("A & B <tag>\u0001")).toBe("A &amp; B &lt;tag&gt;");
    expect(sanitizeSheetName(" /?:[]营收*统计' ", "Default")).toBe("_____营收_统计");
    expect(sanitizeSheetName("   ", "Fallback")).toBe("Fallback");
    expect(sanitizeSheetName("x".repeat(40))).toHaveLength(31);
  });

  it("parseSafeExcelNumber 应防止前导零编码与超 15 位身份证丢失精度", () => {
    expect(parseSafeExcelNumber(42.5)).toBe(42.5);
    expect(parseSafeExcelNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseSafeExcelNumber(" -12.34 ")).toBe(-12.34);
    expect(parseSafeExcelNumber("00123")).toBeNull();
    expect(parseSafeExcelNumber("110101199001011234")).toBeNull();
    expect(parseSafeExcelNumber("abc")).toBeNull();
    expect(parseSafeExcelNumber(true)).toBeNull();
  });

  it("buildWorksheetXml 应生成合法表头冻结与行内文本/数字单元格", () => {
    const xml = buildWorksheetXml(["编码", "金额"], [["001", 99.5], [" 带空格 ", null]], {
      freezeHeader: true
    });
    expect(xml).toContain('ySplit="1"');
    expect(xml).toContain('<c r="A2" t="inlineStr" s="0"><is><t>001</t></is></c>');
    expect(xml).toContain('<c r="B2" s="0"><v>99.5</v></c>');
    expect(xml).toContain('xml:space="preserve"');

    const unfrozen = buildWorksheetXml(["A"], [[1]], { freezeHeader: false });
    expect(unfrozen).not.toContain("ySplit");
  });

  it("单表与多表 XLSX 应打包为标准可读 ZIP 并支持同名工作表去重", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcb_f4_39_26);

    const rawZip = buildZipStore([{ name: "a.txt", data: new TextEncoder().encode("hello") }]);
    expect(parseStoreZip(rawZip).get("a.txt")).toBe("hello");

    expect(() => buildMultiSheetXlsxBytes([])).toThrow("不能为空");

    const single = buildXlsxBytes(["指标", "数值"], [["准确率", 99.2]], "总览:统计");
    const singleMap = parseStoreZip(single);
    expect(singleMap.get("xl/workbook.xml")).toContain('name="总览_统计"');
    expect(singleMap.get("xl/worksheets/sheet1.xml")).toContain("准确率");

    const multi = buildMultiSheetXlsxBytes([
      { name: "重复表", headers: ["A"], rows: [[1]] },
      { name: "重复表", headers: ["B"], rows: [[2]] }
    ]);
    const multiMap = parseStoreZip(multi);
    expect(multiMap.get("xl/workbook.xml")).toContain('name="重复表"');
    expect(multiMap.get("xl/workbook.xml")).toContain('name="重复表_2"');
    expect(multiMap.has("xl/worksheets/sheet2.xml")).toBe(true);
  });
});

describe("table-export 浏览器文件名清洗与下载触发", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("应清洗非法文件名并在浏览器环境触发 Blob 下载与资源释放", () => {
    vi.useFakeTimers();
    expect(sanitizeDownloadFilename('报表<2026>:/\\|?*"汇总  ')).toBe("报表_2026________汇总");
    expect(sanitizeDownloadFilename("   ", "default-name")).toBe("default-name");

    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-1");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const clickSpy = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = origCreate(tag);
      if (tag === "a") {
        el.click = clickSpy;
      }
      return el;
    });

    exportTableData({
      format: "csv",
      filename: "明细表",
      headers: ["列1"],
      rows: [["值1"]]
    });
    exportTableData({
      format: "xlsx",
      filename: "明细表.xlsx",
      sheetName: "明细",
      headers: ["列1"],
      rows: [[10]]
    });
    exportMultiSheetXlsx({
      filename: "多表汇总",
      sheets: [{ name: "S1", headers: ["k"], rows: [["v"]] }]
    });

    expect(createUrl).toHaveBeenCalledTimes(3);
    expect(clickSpy).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1100);
    expect(revokeUrl).toHaveBeenCalledTimes(3);

    vi.stubGlobal("document", undefined);
    expect(() => triggerBlobDownload(new Blob(["x"]), "x.csv")).toThrow("浏览器 DOM 环境");
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
