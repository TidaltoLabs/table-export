# table-export 跨仓对接与集成指南

`@tidaltolabs/table-export` 为 `markdown-kit` 与 `agent-kit` 前端/Node 层提供轻量级本地结构化表格导出能力（特别是前端无需经过服务端即可对聊天正文内表格或 `evidence_table` 预览行毫秒级导出）。

---

## 1. 上下游协作关系

```mermaid
flowchart LR
    Stream["markdown-stream (parseRichStreamSegments 提取 extractedTables)"] --> Export["@tidaltolabs/table-export"]
    State["@tidaltolabs/agent-state (EvidenceTableView)"] --> Export
    Export -- "exportTableData / exportMultiSheetXlsx" --> Browser["浏览器一键下载 .csv / .xlsx"]
    Export -- "buildXlsxBytes / buildCsvBytes" --> Node["Node / Edge 服务端返回二进制"]
```

---

## 2. 对接要点

1. **与 `markdown-stream` 表格提取无缝对接**：
   - `parseRichStreamSegments(content, { extractTables: true })` 会把 Markdown 表格直接解析出 `headers: string[]` 与 `rows: string[][]`，原封不动透传给 `exportTableData({ format: "xlsx", headers, rows })` 即可完成“一键导出本表”。
2. **与 `agent-web-demo` / `EvidenceTablePayload` 对接**：
   - 聊天框收到少量证据预览表（`evidence_table.truncated === false` 或前端需快速下载预览视图）时，通过 `exportTableData` 原地生成；超大规模百万行导出则走后端 `agent-plugins[excel]` 的异步大表任务下载口。
3. **长编码防科学计数法坑规避**：
   - 业务表格中的订单号、身份证号、机构编码均由 `parseSafeExcelNumber` 保护，绝不会被 Excel 自动四舍五入为 `1.23E+17`。
