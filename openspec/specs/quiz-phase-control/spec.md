# quiz-phase-control Specification

## Purpose
讓老師控制活動從等待開始進入搶答、結束並重新開始，同時讓所有使用者收到一致且受階段限制的活動狀態。

## Requirements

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

### Requirement: 老師端控制列（TECH_SPEC §10.3、§10.4；UI_SPEC §4.1）
老師端 SHALL 一直顯示 `btn-start`、`btn-end`、`btn-reset`。SETUP 三者停用；READY 僅 start 可按；RUNNING 僅 end 可按；ENDED 僅 reset 可按。

#### Scenario: 控制列按鈕依階段切換（UT-UI-CTRL-01）
- **WHEN** 控制列取得各個活動階段的 TeacherView
- **THEN** 僅該階段允許的按鈕可操作

### Requirement: 作答卡的階段與完整性控制（PRD FR-07、E1；TECH_SPEC §10.4；UI_SPEC §5.3）
AnswerCard SHALL 在 phase 非 RUNNING 時停用輸入與送出；RUNNING 未送出時，所有子題皆非空才允許送出。時間格式與題組答案文字 SHALL 依伺服器時間及子題標籤顯示。

#### Scenario: 等待開始與未完成題組不可送出（UT-UI-CARD-01、UT-UI-CARD-02、E2E-04）
- **WHEN** 作答卡在 READY，或 RUNNING 題組尚有空白子題
- **THEN** 輸入及送出按鈕依契約停用

#### Scenario: 時間與題組答案格式化（UT-UI-FMT-01、UT-UI-FMT-02、UT-UI-CLOCK-01）
- **WHEN** 前端顯示 epoch 時間、題組答案或以 serverNow 校正的倒數
- **THEN** 顯示 Asia/Taipei 時間、規定分隔格式與正確校正後時間
