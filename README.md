# @tidaltolabs/table-export

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

零运行时依赖、面向浏览器与 Node.js 的通用结构化表格导出工具库（当前锁步版本 `0.8.1`），支持安全 CSV（UTF-8 BOM + 公式注入防御 + `stripMarkdown` / 空表保护）与原生 OOXML `.xlsx`（单/多工作表、表头冻结、CJK 字符列宽自适配、纯 STORE ZIP 打包）。

## 核心特性

- **零第三方依赖体积轻量**：内置标准 IEEE 802.3 CRC-32 与 ZIP STORE 打包器，无需引入重型 `xlsx` / `exceljs`。
- **CSV 公式注入防护**：自动为以 `=`、`+`、`-`、`@`、`\t`、`\r` 开头的单元格注入 `'` 前缀，默认附带 UTF-8 BOM（`\uFEFF`）避免 Windows Excel 中文乱码。
- **严格数值与长编号保真**：精确识别整数/小数与科学计数阈值，把带前导零编号（如 `"00123"`）、超长身份证/运单号（`>15` 位，防止 IEEE-754 精度丢失）与 `NaN`/`Infinity` 强制写入文本单元格。
- **多工作表与 OOXML 样式**：自动清洗并去重工作表名（拦截 `\ / ? * [ ] :` 与 31 字符限制），内置表头灰底加粗样式与首行冻结（`freezeHeader: true`）。
- **双端运行**：纯字节生成函数（`buildCsvContent`/`buildCsvBytes`/`buildXlsxBytes`/`buildMultiSheetXlsxBytes`）可在纯 Node.js / Edge Worker 运行；下载函数（`exportTableData`/`exportMultiSheetXlsx`）用于浏览器 DOM。

## 安装

```bash
pnpm add @tidaltolabs/table-export
```

## 快速上手

```ts
import {
  buildCsvContent,
  buildMultiSheetXlsxBytes,
  buildXlsxBytes,
  exportMultiSheetXlsx,
  exportTableData
} from "@tidaltolabs/table-export";

// 1. 生成安全 CSV 文本
const csv = buildCsvContent(["姓名", "备注"], [["张三", "=SUM(A1:A2)"]]);

// 2. 生成单工作表 XLSX 二进制字节
const bytes = buildXlsxBytes(["指标", "数值"], [["准确率", 98.5]], "评测概览");

// 3. 浏览器一键导出下载
exportTableData({
  format: "xlsx",
  filename: "指标报表",
  sheetName: "明细",
  headers: ["日期", "金额"],
  rows: [["2026-12-11", 1234.56]]
});

// 4. 多工作表 XLSX 导出
const multiBytes = buildMultiSheetXlsxBytes([
  { name: "总览", headers: ["模块", "数量"], rows: [["AI 助手", 12]], freezeHeader: true },
  { name: "异常", headers: ["ID", "原因"], rows: [["E-01", "超时"]] }
]);
```

## 文档导航

- [完整 API 与参数参考](docs/api-reference.md)
- [跨仓对接与集成指南](docs/integration.md)

## 本地验证

```bash
pnpm install
pnpm run check
```

## 开源协议

基于 Apache License 2.0 发布，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
