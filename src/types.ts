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

/** ZIP 归档单文件条目 */
export interface ZipEntry {
  /** 归档内相对路径（使用正斜杠分隔） */
  name: string;
  /** 原始未压缩字节数组 */
  data: Uint8Array;
}
