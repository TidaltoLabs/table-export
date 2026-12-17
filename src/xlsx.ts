import type { WorksheetSpec, ZipEntry } from "./types.js";

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const XML_CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;
const INVALID_SHEET_CHARS_RE = /[\\/?*[\]:]/g;
const LEADING_ZERO_INT_RE = /^0\d+$/;
const PURE_NUMBER_RE = /^-?(?:\d+\.?\d*|\.\d+)$/;

/**
 * 计算字节数组的 IEEE 802.3 标准 CRC-32 校验和。
 *
 * @param bytes - 输入字节数组
 * @returns 无符号 32 位 CRC 校验值
 */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xff_ff_ff_ff;
  for (const byte of bytes) {
    const idx = (crc ^ byte) & 0xff;
    crc = (CRC32_TABLE[idx] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

/**
 * 转义 XML 保留字符并剥除 XML 1.0 非法控制字符。
 *
 * @param value - 待转义原始值
 * @returns 可安全嵌入 XML 属性或文本节点的字符串
 */
export function escapeXml(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value)
    .replaceAll(XML_CONTROL_CHARS_RE, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * 将 0 基列下标转换为 Excel 列字母（0 -> A, 25 -> Z, 26 -> AA）。
 *
 * @param index - 0 基列序号
 * @returns Excel 列标识符
 */
export function toExcelColName(index: number): string {
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError(`列下标必须为非负整数，收到：${index}`);
  }
  let n = index + 1;
  let col = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCodePoint(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

/**
 * 估算文本在表格中的视觉展示宽度（全角/CJK 字符按 2 格宽度计）。
 *
 * @param text - 待测量文本
 * @returns 估算字符宽度
 */
export function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    w += code > 0xff ? 2 : 1;
  }
  return w;
}

/**
 * 清洗并截断工作表名称以满足 Excel 规范（移除 `\ / ? * [ ] :`，长度 <= 31）。
 *
 * @param raw - 原始工作表名称
 * @param fallback - 清空后回退默认名称（默认 `Sheet1`）
 * @returns 合法 Excel Sheet 名称
 */
export function sanitizeSheetName(raw?: string, fallback = "Sheet1"): string {
  const cleaned = (raw ?? "")
    .trim()
    .replaceAll(INVALID_SHEET_CHARS_RE, "_")
    .replace(/^'+|'+$/g, "")
    .trim();
  const truncated = (cleaned || fallback)
    .slice(0, 31)
    .replace(/^'+|'+$/g, "")
    .trim();
  return truncated || fallback.slice(0, 31);
}

/**
 * 判断单元格值是否可安全按数值写入 Excel，避开前导零编码（如 `00123`）与超 15 位长数字精度丢失。
 *
 * @param raw - 原始单元格值
 * @returns 合法安全数值则返回 number，否则返回 null（按文本写入）
 */
export function parseSafeExcelNumber(raw: unknown): null | number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || LEADING_ZERO_INT_RE.test(trimmed) || !PURE_NUMBER_RE.test(trimmed)) {
    return null;
  }
  const significantDigits = trimmed.replaceAll(/[^0-9]/g, "");
  if (significantDigits.length > 15) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildCellXml(cellRef: string, value: unknown, styleIndex?: number): string {
  const styleAttr = styleIndex !== undefined ? ` s="${styleIndex}"` : "";
  const num = parseSafeExcelNumber(value);
  if (num !== null) {
    return `<c r="${cellRef}"${styleAttr}><v>${num}</v></c>`;
  }
  const text = value === null || value === undefined ? "" : String(value);
  const preserveSpace = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
  return `<c r="${cellRef}" t="inlineStr"${styleAttr}><is><t${preserveSpace}>${escapeXml(text)}</t></is></c>`;
}

/**
 * 生成单个 OOXML Worksheet XML（自动测算 CJK 列宽、支持冻结首行与灰底加粗表头样式）。
 *
 * @param headers - 表头字段列表
 * @param rows - 二维数据行
 * @param options - 可选配置（如 `freezeHeader`）
 * @returns 完整 Worksheet XML 字符串
 */
export function buildWorksheetXml(
  headers: string[],
  rows: unknown[][],
  options: { freezeHeader?: boolean } = {}
): string {
  const freezeHeader = options.freezeHeader ?? true;
  const colWidths = headers.map((h) => Math.max(10, Math.min(60, displayWidth(h) + 4)));

  for (const row of rows) {
    for (let c = 0; c < headers.length; c++) {
      const cellText = row[c] === null || row[c] === undefined ? "" : String(row[c]);
      const needed = Math.min(60, displayWidth(cellText) + 3);
      if (needed > (colWidths[c] ?? 10)) {
        colWidths[c] = needed;
      }
    }
  }

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const sheetViewsXml = freezeHeader
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const rowXmls: string[] = [];
  if (headers.length > 0) {
    const headerCells = headers
      .map((h, c) => buildCellXml(`${toExcelColName(c)}1`, h, 1))
      .join("");
    rowXmls.push(`<row r="1">${headerCells}</row>`);
  }

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const excelRow = r + 2;
    const cells = headers
      .map((_h, c) => buildCellXml(`${toExcelColName(c)}${excelRow}`, row[c], 0))
      .join("");
    rowXmls.push(`<row r="${excelRow}">${cells}</row>`);
  }

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    sheetViewsXml,
    colsXml ? `<cols>${colsXml}</cols>` : "",
    `<sheetData>${rowXmls.join("")}</sheetData>`,
    "</worksheet>"
  ].join("");
}

/**
 * 使用无压缩 STORE 模式打包标准 ZIP 归档（带 UTF-8 文件名标识位 0x0800）。
 *
 * @param entries - 待写入 ZIP 条目数组
 * @returns 完整 ZIP 文件字节数组
 */
export function buildZipStore(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const sum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04_03_4b_50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x08_00, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x54_21, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02_01_4b_50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x08_00, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x54_21, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) {
    centralSize += part.length;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06_05_4b_50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  result.set(eocd, cursor);
  return result;
}

const STYLES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>',
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F4F7"/></patternFill></fill></fills>',
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
  '<cellXfs count="2">',
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>',
  "</cellXfs>",
  "</styleSheet>"
].join("");

const ROOT_RELS_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
  "</Relationships>"
].join("");

function deduplicateSheetNames(specs: WorksheetSpec[]): string[] {
  const used = new Set<string>();
  return specs.map((spec, index) => {
    const rawName = sanitizeSheetName(spec.name, `Sheet${index + 1}`);
    if (!used.has(rawName)) {
      used.add(rawName);
      return rawName;
    }
    let counter = 2;
    while (true) {
      const suffix = `_${counter}`;
      const candidate = `${rawName.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
      counter++;
    }
  });
}

/**
 * 构建包含多个工作表的标准 `.xlsx` 二进制字节数组。
 *
 * @param sheets - 工作表定义列表（至少 1 个）
 * @returns 可直接写盘或下载的 `.xlsx` Uint8Array
 */
export function buildMultiSheetXlsxBytes(sheets: WorksheetSpec[]): Uint8Array {
  if (!Array.isArray(sheets) || sheets.length === 0) {
    throw new Error("导出工作表列表不能为空");
  }

  const encoder = new TextEncoder();
  const sheetNames = deduplicateSheetNames(sheets);

  const contentTypeOverrides = [
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
  ];
  const sheetRefs: string[] = [];
  const relItems: string[] = [];
  const entries: ZipEntry[] = [
    { name: "_rels/.rels", data: encoder.encode(ROOT_RELS_XML) },
    { name: "xl/styles.xml", data: encoder.encode(STYLES_XML) }
  ];

  for (let i = 0; i < sheets.length; i++) {
    const spec = sheets[i]!;
    const sheetIndex = i + 1;
    const sheetPath = `xl/worksheets/sheet${sheetIndex}.xml`;
    const sheetName = escapeXml(sheetNames[i]);

    contentTypeOverrides.push(
      `<Override PartName="/${sheetPath}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    );
    sheetRefs.push(`<sheet name="${sheetName}" sheetId="${sheetIndex}" r:id="rId${sheetIndex}"/>`);
    relItems.push(
      `<Relationship Id="rId${sheetIndex}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetIndex}.xml"/>`
    );
    entries.push({
      name: sheetPath,
      data: encoder.encode(
        buildWorksheetXml(spec.headers, spec.rows, { freezeHeader: spec.freezeHeader })
      )
    });
  }

  const stylesRelId = `rId${sheets.length + 1}`;
  relItems.push(
    `<Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
  );

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    ...contentTypeOverrides,
    "</Types>"
  ].join("");

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<sheets>${sheetRefs.join("")}</sheets>`,
    "</workbook>"
  ].join("");

  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...relItems,
    "</Relationships>"
  ].join("");

  entries.unshift(
    { name: "[Content_Types].xml", data: encoder.encode(contentTypesXml) },
    { name: "xl/workbook.xml", data: encoder.encode(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRelsXml) }
  );

  return buildZipStore(entries);
}

/**
 * 构建单工作表 `.xlsx` 二进制字节数组。
 *
 * @param headers - 表头字段列表
 * @param rows - 二维数据行
 * @param sheetName - 可选工作表名称（默认 `Sheet1`）
 * @param freezeHeader - 是否冻结首行表头（默认 true）
 * @returns 可直接写盘或下载的 `.xlsx` Uint8Array
 */
export function buildXlsxBytes(
  headers: string[],
  rows: unknown[][],
  sheetName?: string,
  freezeHeader = true
): Uint8Array {
  return buildMultiSheetXlsxBytes([
    {
      freezeHeader,
      headers,
      name: sheetName,
      rows
    }
  ]);
}
