const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * 防御 Excel / WPS 公式注入：以 `=`, `+`, `-`, `@`, `\t`, `\r` 开头的单元格前置单引号。
 *
 * @param raw - 原始单元格值
 * @returns 安全序列化后的文本字符串
 */
export function neutralizeCsvFormula(raw: unknown): string {
  if (raw === null || raw === undefined) {
    return "";
  }
  const text = String(raw);
  if (text.length > 0 && CSV_FORMULA_PREFIX_RE.test(text)) {
    return `'${text}`;
  }
  return text;
}

function escapeCsvCell(raw: unknown): string {
  const safe = neutralizeCsvFormula(raw);
  const escaped = safe.replaceAll('"', '""');
  return `"${escaped}"`;
}

/**
 * 构建带 UTF-8 BOM 与公式注入防护的标准 CSV 字符串（RFC 4180，CRLF 换行）。
 *
 * @param headers - 表头字段列表
 * @param rows - 表格二维数据行
 * @returns 带 UTF-8 BOM 前缀的 CSV 文本
 */
export function buildCsvContent(headers: string[], rows: unknown[][]): string {
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(",")];
  for (const row of rows) {
    lines.push(headers.map((_h, idx) => escapeCsvCell(row[idx])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

/**
 * 构建带 UTF-8 BOM 的 CSV 二进制字节数组，适用于流式下载或 Node 文件写出。
 *
 * @param headers - 表头字段列表
 * @param rows - 表格二维数据行
 * @returns UTF-8 编码字节数组
 */
export function buildCsvBytes(headers: string[], rows: unknown[][]): Uint8Array {
  return new TextEncoder().encode(buildCsvContent(headers, rows));
}
