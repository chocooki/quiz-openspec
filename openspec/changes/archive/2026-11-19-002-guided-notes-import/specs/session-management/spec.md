# Spec Delta：session-management

## MODIFIED Requirements

### Requirement: 查詢目前活動（PRD §5.1 步驟 2、TECH_SPEC §7.9、§8.1、§12.1）
系統 SHALL 提供 `GET /api/teacher/sessions/current`（回傳最新建立的活動的 `TeacherView`；沒有活動時回 404 `SESSION_NOT_FOUND`）與 `GET /api/teacher/sessions/:id`。`TeacherView.questions` 為已匯入題目的題目資訊（依題號升冪，`state` 為 `'open'`、`windowEndsAt` 與 `winnerTeamId` 為 null），`importSummary` 為最近一次匯入的摘要（尚未匯入時為 null）；`cells` 為空陣列、各組 `score` 為 0。

#### Scenario: 沒有活動時回 404（無對應測試 ID）
- **WHEN** 尚未建立任何活動時呼叫 `GET /api/teacher/sessions/current`
- **THEN** 回 404，錯誤碼為 `SESSION_NOT_FOUND`

#### Scenario: 有活動時回傳最新建立的活動（無對應測試 ID）
- **WHEN** 已建立活動後呼叫 `GET /api/teacher/sessions/current`
- **THEN** 回 200，內容為最新建立的活動的 `TeacherView`

#### Scenario: 匯入後的老師視圖包含題目與摘要（無對應測試 ID；於 UT-SVC-IMPORT-01 測試中加做斷言）
- **WHEN** 匯入 `fixture-template-a` 後取得老師視圖
- **THEN** `questions` 依序為第 1～4 題（第 1、2 題 `isGroup` 為 true、子題標籤 `['（1）','（2）']`），`importSummary` 為題數 4、題組 2、單題 2、題組子題 4
