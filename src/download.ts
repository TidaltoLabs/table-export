import type {
  ExportTableSegmentOptions,
  MultiSheetExportOptions,
  TableExportOptions,
  TableSegmentExportResult,
  TableSegmentInput
} from "./types.js";
import { buildCsvBytes } from "./csv.js";
import { buildMultiSheetXlsxBytes, buildXlsxBytes } from "./xlsx.js";

const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*\u0000-\u001F]/g;

/**
 * 清洗浏览器下载文件名（替换非法字符、折叠连续空白并限制最大长度）。
 *
 * @param raw - 原始文件名
 * @param fallback - 为空时回退的默认文件名（默认 `table-export`）
 * @returns 安全的下载文件名（不含扩展名处理）
 */
export function sanitizeDownloadFilename(raw?: string, fallback = "table-export"): string {
  const cleaned = (raw ?? "")
    .replaceAll(INVALID_FILENAME_CHARS_RE, "_")
    .replaceAll(/\s+/g, " ")
    .trim();
  const base = cleaned || fallback;
  return base.slice(0, 120);
}

/**
 * 在浏览器 DOM 环境创建临时 ObjectURL 并触发文件下载，完成后异步释放资源。
 *
 * @param blob - 待下载文件 Blob
 * @param filename - 浏览器保存文件名
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new TypeError("triggerBlobDownload 仅支持在浏览器 DOM 环境调用");
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

function ensureExtension(baseName: string, ext: ".csv" | ".xlsx"): string {
  return baseName.toLowerCase().endsWith(ext) ? baseName : `${baseName}${ext}`;
}

/**
 * 一键导出单表数据为 CSV 或 XLSX 并触发浏览器下载。
 *
 * @param options - 导出格式、文件名、表头与数据行配置
 */
export function exportTableData(options: TableExportOptions): void {
  const safeBase = sanitizeDownloadFilename(options.filename);
  if (options.format === "csv") {
    const bytes = buildCsvBytes(options.headers, options.rows);
    const copy = new Uint8Array(bytes);
    triggerBlobDownload(
      new Blob([copy], { type: "text/csv;charset=utf-8;" }),
      ensureExtension(safeBase, ".csv")
    );
    return;
  }

  const bytes = buildXlsxBytes(
    options.headers,
    options.rows,
    options.sheetName,
    options.freezeHeader ?? true
  );
  const copy = new Uint8Array(bytes);
  triggerBlobDownload(
    new Blob([copy], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }),
    ensureExtension(safeBase, ".xlsx")
  );
}

/**
 * 剥离单元格文本中的常见行内 Markdown 语法标记，同时保护乘法算式、`snake_case` 与反引号内字面文本。
 *
 * @param text - 原始单元格文本
 * @returns 剥离 Markdown 标记后的纯文本
 */
function stripCellMarkdown(text: string): string {
  // 1. 先暂存未转义反引号包裹的行内代码，避免其内部的 `*` / `\*` 被后续正则二次剥离
  const codeSegments: string[] = [];
  let result = text.replaceAll(/(?<!\\)`([^`]+)`/gu, (_match, code: string) => {
    const idx = codeSegments.push(code) - 1;
    return `\u0000CODE_${idx}\u0000`;
  });

  // 2. 先剥离图片再剥离超链接，支持链接目标内单层平衡括号
  result = result
    .replaceAll(/!\[([^\]]*)\]\((?:[^()\n]|(?:\([^()\n]*\)))+\)/gu, "$1")
    .replaceAll(/(?<!\\)\[([^\]]+)\]\((?:[^()\n]|(?:\([^()\n]*\)))+\)/gu, "$1");

  // 3. 依次剥离粗体、删除线、斜体（严格遵循首尾非空白约束，保护 `2 * 3 + 4 * 5` 算式）并还原转义字符
  result = result
    .replaceAll(/(?<!\\)\*\*(?=\S)(.+?)(?<=\S)(?<!\\)\*\*/gu, "$1")
    .replaceAll(/(?<!\\)~~(?=\S)(.+?)(?<=\S)(?<!\\)~~/gu, "$1")
    .replaceAll(/(^|[^\w\\*])\*(?!\s|\*)((?:[^*\\\n]|\\.)+?)(?<!\s)\*(?!\w|\*)/gu, "$1$2")
    .replaceAll(/\\([\\*_~`[\]()!])/gu, "$1");

  // 4. 还原行内代码纯文本
  return result.replaceAll(/\u0000CODE_(\d+)\u0000/gu, (_match, rawIdx: string) => {
    return codeSegments[Number(rawIdx)] ?? "";
  });
}

/**
 * 将流式或富文本解析产出的表格段直接构建为可下载或落盘的 CSV/XLSX 字节结果。
 * 兼容 `@tidaltolabs/markdown-stream` 的 `TableStreamSegment` 结构而保持零强耦合依赖。
 *
 * @param segment - 输入的表格段数据（`headers` 与 `rows`）
 * @param options - 导出格式、文件名、工作表名、Markdown 剥离与单元格转换选项
 * @returns 包含格式、规范化文件名、MIME 类型与文件字节流的导出结果
 */
export function exportTableSegment(
  segment: TableSegmentInput,
  options: ExportTableSegmentOptions = {}
): TableSegmentExportResult {
  const format = options.format ?? "xlsx";
  const safeBase = sanitizeDownloadFilename(options.filename);
  const mimeType =
    format === "csv"
      ? "text/csv;charset=utf-8;"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const filename = ensureExtension(safeBase, format === "csv" ? ".csv" : ".xlsx");

  if (segment.headers.length === 0) {
    return { format, filename, mimeType, bytes: new Uint8Array(0) };
  }

  const shouldStrip = options.stripMarkdown ?? false;
  const transform = options.transformCell;
  const mapCell = (value: unknown, rowIndex: number, colIndex: number, isHeader: boolean): unknown => {
    let next = shouldStrip && typeof value === "string" ? stripCellMarkdown(value) : value;
    if (transform) {
      next = transform(next, { rowIndex, colIndex, isHeader });
    }
    return next;
  };

  const headers = segment.headers.map((h, colIdx) => String(mapCell(h, -1, colIdx, true) ?? ""));
  const rows = segment.rows.map((r, rowIdx) =>
    r.map((cell, colIdx) => mapCell(cell, rowIdx, colIdx, false))
  );
  const hasExplicitFilename = Boolean(options.filename && options.filename.trim());
  const sheetFallbackBase = safeBase.replace(/\.(?:csv|xlsx)$/i, "");
  const resolvedSheetName = options.sheetName ?? (hasExplicitFilename ? sheetFallbackBase : undefined);

  const bytes =
    format === "csv"
      ? buildCsvBytes(headers, rows)
      : buildXlsxBytes(headers, rows, resolvedSheetName, options.freezeHeader ?? true);

  if (options.download) {
    triggerBlobDownload(new Blob([new Uint8Array(bytes)], { type: mimeType }), filename);
  }

  return { format, filename, mimeType, bytes };
}

/**
 * 一键导出多工作表 XLSX 文件并触发浏览器下载。
 *
 * @param options - 文件名与多工作表配置
 */
export function exportMultiSheetXlsx(options: MultiSheetExportOptions): void {
  const safeBase = sanitizeDownloadFilename(options.filename, "workbook-export");
  const bytes = buildMultiSheetXlsxBytes(options.sheets);
  const copy = new Uint8Array(bytes);
  triggerBlobDownload(
    new Blob([copy], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }),
    ensureExtension(safeBase, ".xlsx")
  );
}
