# @tidaltolabs/table-export

零运行时依赖、面向浏览器与 Node.js 的通用结构化表格导出工具库，支持安全 CSV（UTF-8 BOM + 公式注入防御）与原生 OOXML `.xlsx`（单/多工作表、表头冻结、CJK 字符列宽自适配、纯 STORE ZIP 打包）。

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

// 1. 生成安全 CSV 文本（自动前置 UTF-8 BOM 并转义公式前缀）
const csv = buildCsvContent(["姓名", "备注"], [["张三", "=SUM(A1:A2)"]]);

// 2. 生成单工作表 XLSX 二进制字节（适用于服务端响应或浏览器 Blob 下载）
const bytes = buildXlsxBytes(["指标", "数值"], [["准确率", 98.5]], "评测概览");

// 3. 浏览器一键触发下载（自动清理文件名非法字符）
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

## 核心特性

- **零依赖体积小**：内置标准 IEEE 802.3 CRC-32 与 ZIP STORE 打包器，无需引入重型 `xlsx`/`exceljs` 依赖。
- **CSV 公式注入防护**：自动为 `=`、`+`、`-`、`@`、`\t`、`\r` 开头单元格添加单引号前缀防护，并统一转义引号。
- **严谨数字与编号识别**：精确保留前导零编码（如 `00123`）、超长身份证/单号（>15 位）及 `NaN`/`Infinity` 为文本单元格，避免 Excel 精度丢失。
- **多工作表与样式**：内置默认样式表与表头灰底加粗样式，支持多 Sheet 自动去重与非法字符清洗（`\ / ? * [ ] :`）。
- **跨平台**：`buildCsvContent` / `buildCsvBytes` / `buildXlsxBytes` / `buildMultiSheetXlsxBytes` 可在纯 Node.js / Edge Runtime 直接运行；`exportTableData` / `exportMultiSheetXlsx` / `triggerBlobDownload` 面向浏览器 DOM 环境。

## 开发与验证

```bash
pnpm install
pnpm run check
```

## 开源协议

基于 Apache License 2.0 发布，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
