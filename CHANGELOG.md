# Changelog

All notable changes to this project will be documented in this file.

## [0.9.2] - 2026-12-26

### 变更
- 随 `markdown-kit v0.9.2` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.9.1] - 2026-12-26

### 变更
- 随 `markdown-kit v0.9.1` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.9.0] - 2026-12-23

### 变更
- 随 `markdown-kit v0.9.0` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.8.2] - 2026-12-19

### 变更
- 随 `markdown-kit v0.8.2` 全 14 仓严格锁步对齐发布。

## [0.8.1] - 2026-12-19

- 全 14 仓锁步对齐 `v0.8.1`（无功能行为变更）。

## [0.8.0] - 2026-12-19

### 变更
- 随 `markdown-kit v0.8.0` 全仓锁步升版发布，保持对外 API 与契约完全兼容。

## [0.7.4] - 2026-12-18

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.4`。

## [0.7.3] - 2026-12-18

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.3`。

## [0.7.2] - 2026-12-17

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.2`。

## [0.7.1] - 2026-12-17

- `exportTableSegment` 新增 `stripMarkdown` 与 `transformCell` 单元格清洗扩展、空表头安全短路及 `sheetName` 自动文件名回退。
- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.1`。

## [0.7.0] - 2026-12-17

- 新增 `exportTableSegment`（以及 `TableSegmentInput` / `ExportTableSegmentOptions` / `TableSegmentExportResult`）零强耦合直出适配器，支持 CSV/XLSX 字节构建与可选浏览器下载。
- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.0`。

## [0.6.0] - 2026-12-15

- 随 `markdown-kit` 全生态锁步统一升级版本号至 `0.6.0`（无接口破坏性变更）。

## [0.1.0] - 2026-12-11

### Added
- 初始独立开源版本发布 `@tidaltolabs/table-export`。
- 提供 CSV 安全导出：`neutralizeCsvFormula`、`buildCsvContent`、`buildCsvBytes`（默认 UTF-8 BOM + 公式注入前置引号转义）。
- 提供原生 OOXML XLSX 构建：`crc32`、`escapeXml`、`toExcelColName`、`displayWidth`、`sanitizeSheetName`、`parseSafeExcelNumber`、`buildWorksheetXml`、`buildZipStore`、`buildXlsxBytes`、`buildMultiSheetXlsxBytes`。
- 提供浏览器触发下载 API：`sanitizeDownloadFilename`、`triggerBlobDownload`、`exportTableData`、`exportMultiSheetXlsx`。
