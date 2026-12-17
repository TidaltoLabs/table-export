/** 支持的表格导出格式 */
export type TableExportFormat = "csv" | "xlsx";

/** 单个工作表定义 */
export interface WorksheetSpec {
  /** 工作表名称（可选，默认 `Sheet{N}`，自动清洗非法字符并截断至 31 字符） */
  name?: string;
  /** 列标题数组 */
  headers: string[];
  /** 数据行二维数组 */
  rows: unknown[][];
  /** 是否冻结首行表头（默认 true） */
  freezeHeader?: boolean;
}

/** 单表导出配置项 */
export interface TableExportOptions {
  /** 导出目标格式（csv 或 xlsx） */
  format: TableExportFormat;
  /** 下载文件名（不含扩展名亦可，自动拼接与清洗非法字符） */
  filename?: string;
  /** 工作表名称（仅 xlsx 格式生效） */
  sheetName?: string;
  /** 表头数组 */
  headers: string[];
  /** 行数据二维数组 */
  rows: unknown[][];
  /** 是否冻结首行表头（仅 xlsx 格式生效，默认 true） */
  freezeHeader?: boolean;
}

/** 多工作表 XLSX 导出配置项 */
export interface MultiSheetExportOptions {
  /** 下载文件名（自动补充 `.xlsx` 后缀） */
  filename?: string;
  /** 待写入的工作表列表（至少包含一个工作表） */
  sheets: WorksheetSpec[];
}

/** 兼容 markdown-stream TableStreamSegment 的最小表格段结构 */
export interface TableSegmentInput {
  /** 表头数组 */
  headers: readonly string[];
  /** 行数据二维数组 */
  rows: readonly (readonly unknown[])[];
}

/** 表格段导出配置项 */
export interface ExportTableSegmentOptions {
  /** 导出目标格式（默认 xlsx） */
  format?: TableExportFormat;
  /** 下载文件名（自动补充扩展名与清洗非法字符） */
  filename?: string;
  /** 工作表名称（仅 xlsx 格式生效） */
  sheetName?: string;
  /** 是否冻结首行表头（默认 true） */
  freezeHeader?: boolean;
  /** 是否在浏览器中触发下载（默认仅当显式为 true 且处于浏览器 DOM 环境时触发） */
  download?: boolean;
}

/** exportTableSegment 返回产物结构 */
export interface TableSegmentExportResult {
  format: TableExportFormat;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

/** ZIP 归档单文件条目 */
export interface ZipEntry {
  /** 归档内相对路径（使用正斜杠分隔） */
  name: string;
  /** 原始未压缩字节数组 */
  data: Uint8Array;
}
