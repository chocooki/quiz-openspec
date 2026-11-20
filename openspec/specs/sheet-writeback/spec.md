# sheet-writeback Specification

## Purpose
把本輪最終得主答案依原 Guided Notes 作答格動態定位寫回試算表，並提供精確還原匯入前內容的能力。

## Requirements

### Requirement: 寫回純函式保留作答格前綴（PRD FR-06、業務規則 §9；TECH_SPEC §7.4）

系統 SHALL 對每個有得主的題目逐一輸出 slot 寫入內容：題組為前綴加得主答案，單題前綴為空時直接使用答案；無得主題目不產生寫入；結果 SHALL 按 `sheetTitle、row、col` 排序。

#### Scenario: 範例 A 寫回三格（UT-EXP-01）
- **WHEN** 第 1 題得主答案為 `['CPU','作業系統']`、第 3 題為 `['0']`
- **THEN** 實際寫入恰為 G5 `（1）CPU`、G6 `（2）作業系統`、G11 `0`

#### Scenario: 沒有得主（UT-EXP-02）
- **WHEN** 活動結果沒有任何得主
- **THEN** `buildExportWrites` 回傳空陣列

#### Scenario: 單題沒有前綴（UT-EXP-03）
- **WHEN** 單題 slot.prefix 為空字串
- **THEN** 寫入值等於答案本身

#### Scenario: 還原每格原始值（UT-EXP-04）
- **WHEN** 呼叫 `buildRestoreWrites`
- **THEN** 每個 slot 一筆寫入且 value 等於該 slot.originalValue

### Requirement: Google 與 fake Gateway 寫入（TECH_SPEC §7.4）

系統 SHALL 透過 `SheetsGateway.writeCells` 寫入；Google 模式 SHALL 使用 `RAW`、fake 模式 SHALL 更新記憑副本並保存可觀察檔案；writeCells SHALL 支援工作表名稱、A1 位址與批次寫入。

#### Scenario: Google 呼叫批次更新（UT-GW-02）
- **WHEN** 呼叫 Google Gateway 寫入工作表 `學習單` 的 G5
- **THEN** 呼叫 `spreadsheets.values.batchUpdate`，`valueInputOption` 為 `RAW`，range 為 `'學習單'!G5`

#### Scenario: fake 寫入後可讀並可重設（UT-GW-05）
- **WHEN** fake Gateway 寫入後取得 snapshot，再呼叫 reset
- **THEN** 寫入可見，reset 後恢復匯入前原值

### Requirement: 試算表匯出與還原服務（PRD FR-06、TECH_SPEC §7.9）

`exportToSheet` SHALL 僅允許在 `ENDED` 執行且具有 spreadsheetId，呼叫 `buildExportWrites` 後寫入；`restoreSheet` SHALL 僅允許在 `READY` 或 `ENDED` 執行，回寫所有 slot 原始值；階段不符或 gateway 失敗 SHALL 回對應錯誤且不得額外推播。

#### Scenario: ENDED 寫回三格（UT-SVC-EXPORT-01）
- **WHEN** 範例 A 活動結束後匯出
- **THEN** gateway 收到 G5、G6、G11 三筆，回傳 `updatedCells` 為 3

#### Scenario: RUNNING 不可寫回（UT-SVC-EXPORT-02）
- **WHEN** 活動為 `RUNNING` 呼叫匯出
- **THEN** 回 `INVALID_PHASE`（HTTP 409），gateway 不被呼叫

#### Scenario: 還原六格（UT-SVC-EXPORT-03）
- **WHEN** 活動呼叫還原
- **THEN** gateway 收到六筆且每格 value 等於 originalValue

#### Scenario: Gateway 寫入失敗（UT-SVC-EXPORT-06）
- **WHEN** sheets gateway 回傳 `SHEETS_ERROR`
- **THEN** `exportToSheet` 或 `restoreSheet` 回傳 `SHEETS_ERROR`

### Requirement: 匯出結果前端（UI_SPEC §4.8）

匯出面板 SHALL 提供 `btn-export-sheet`、`btn-restore-sheet`、`btn-download-csv` 與 `export-result`。寫回成功 SHALL 顯示「已寫回 n 格」，還原成功 SHALL 顯示「已還原 n 格」。

#### Scenario: 寫回成功訊息（UT-UI-EXP-01）
- **WHEN** 寫回服務回傳匯出三格
- **THEN** `export-result` 顯示「已寫回 3 格」

#### Scenario: 實際 fake sheet 寫回（E2E-14）
- **WHEN** 老師按下 `btn-export-sheet`
- **THEN** `export-result` 顯示格數，對應儲存格為「前綴＋答案」，其他儲存格與 fixture 相同

#### Scenario: 實際 fake sheet 還原（E2E-15）
- **WHEN** 老師按下 `btn-restore-sheet`
- **THEN** fake sheet 與 fixture 完全相同
