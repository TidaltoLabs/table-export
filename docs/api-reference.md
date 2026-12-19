# table-export 完整 API 与参数参考

本文档列出 `@tidaltolabs/table-export@0.8.1` 的全部导出类型、CSV/XLSX 构建器与浏览器下载函数。

---

## 1. 数据结构 (`types.ts`)

| 类型 / 接口 | 字段与默认值 | 说明 |
|---|---|---|
| `TableExportFormat` | `"csv" \| "xlsx"` | 支持的导出格式 |
| `WorksheetSpec` | `name?: string`, `headers: string[]`, `rows: unknown[][]`, `freezeHeader?: boolean` (默认 `true`) | 单个工作表规格 |
| `TableExportOptions` | `format: TableExportFormat`, `filename?: string`, `sheetName?: string`, `headers: string[]`, `rows: unknown[][]`, `freezeHeader?: boolean` | 单表导出选项 |
| `MultiSheetExportOptions` | `filename?: string`, `sheets: WorksheetSpec[]` | 多表导出选项 |
| `ZipEntry` | `name: string`, `data: Uint8Array` | 底层 ZIP STORE 条目 |

---

## 2. CSV 构建 API (`csv.ts`)

| 函数签名 | 说明 |
|---|---|
| `neutralizeCsvFormula(raw: unknown): string` | 若值转为字符串后以 `=`, `+`, `-`, `@`, `\t`, `\r` 开头，前置单引号 `'` 并处理 RFC 4180 双引号转义 |
| `buildCsvContent(headers: string[], rows: unknown[][]): string` | 输出带 UTF-8 BOM `\uFEFF` 的安全 CRLF CSV 文本 |
| `buildCsvBytes(headers: string[], rows: unknown[][]): Uint8Array` | 编码为 UTF-8 `Uint8Array`（适用于服务端响应流） |

---

## 3. XLSX 构建与工具 API (`xlsx.ts`)

| 函数签名 | 说明 |
|---|---|
| `buildXlsxBytes(headers: string[], rows: unknown[][], sheetName?: string, freezeHeader?: boolean): Uint8Array` | 快捷构建单 Sheet `.xlsx` 文件字节数组 |
| `buildMultiSheetXlsxBytes(sheets: WorksheetSpec[]): Uint8Array` | 构建多工作表 `.xlsx` 文件（自动清洗重复工作表名与非法字符） |
| `buildWorksheetXml(headers, rows, options?)` | 生成符合 ECMA-376 OOXML 标准的 `sheetN.xml`（第 3 参为对象 `{ freezeHeader?: boolean } = {}`，默认冻结首行） |
| `parseSafeExcelNumber(raw: unknown): number \| null` | 仅当确定无前导零、非 >15 位编号且为有限实数时解析为数值 |
| `sanitizeSheetName(raw?: string, fallback = "Sheet1"): string` | 清洗非法字符 `\ / ? * [ ] :` 与首尾单引号并截断至 31 字符 |
| `displayWidth(text: string): number` | 按 CJK 全角=2/ASCII=1 计算视觉宽度用于自适应列宽 |
| `toExcelColName(index: number): string` | 0-based 列号转 Excel 列字母（如 `0 -> A`, `26 -> AA`） |
| `escapeXml(value: unknown): string` / `crc32(bytes)` / `buildZipStore(entries)` | 底层 XML 转义、CRC-32 与标准 STORE ZIP 归档封装 |

---

## 4. 浏览器下载 API (`download.ts`)

| 函数签名 | 说明 |
|---|---|
| `sanitizeDownloadFilename(raw?: string, fallback = "table-export"): string` | 移除路径分隔符、控制字符及 OS 保留文件名字符 |
| `triggerBlobDownload(blob: Blob, filename: string): void` | 创建临时 ObjectURL 触发 `<a>` 下载并回收对象 URL |
| `exportTableData(options: TableExportOptions): void` | 一键导出单表 CSV 或 XLSX |
| `exportMultiSheetXlsx(options: MultiSheetExportOptions): void` | 一键导出多 Sheet XLSX |
