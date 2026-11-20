# Spec Delta

## MODIFIED Requirements

### Requirement: 老師控制搶答階段（PRD FR-03、FR-12；TECH_SPEC §6、§7.9、§8.1、§9.3）
系統 SHALL 僅允許 READY 活動在已有題目時開始、RUNNING 活動結束、ENDED 活動重設。開始時所有題目為 open；結束時先結算所有視窗；重設時清除草稿與送出、保留題目與成員、round 加一並回 READY。非法階段 SHALL 回 `INVALID_PHASE`（HTTP 409）。結果相關動作 SHALL 依 §6 階段表限制：`rejectWinner` 允許 RUNNING／ENDED，`export`／`csv` 僅允許 ENDED，`restore` 允許 READY／ENDED。

#### Scenario: 開始、結束與重設的合法轉換（UT-SVC-PHASE-02、UT-SVC-PHASE-03、UT-SVC-PHASE-05、IT-SYNC-01、E2E-05、E2E-11）
- **WHEN** 老師依序在 READY、RUNNING、ENDED 呼叫 start、end、reset
- **THEN** 所有目標使用者收到新階段快照，且資料重設結果符合各動作契約

#### Scenario: 不合法階段被拒絕（UT-SVC-PHASE-01、UT-SVC-PHASE-04、IT-PHASE-01、E2E-04）
- **WHEN** 老師或學生在不允許的階段呼叫 start、end 或送出
- **THEN** 系統不改變資料並回 `INVALID_PHASE`（HTTP 409）

#### Scenario: ENDED 允許結果匯出與重設（UT-SVC-EXPORT-01、UT-SVC-EXPORT-04、E2E-12、E2E-17）
- **WHEN** 活動為 ENDED 且老師呼叫匯出、CSV 或重設
- **THEN** 匯出與 CSV 成功；重設清除本輪送出並回 READY
