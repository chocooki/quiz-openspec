# Proposal

## Why

完成 003-live-quiz 後，系統已有伺服器結算、得主、分數與學生結果資料，但尚未提供人工判錯、原試算表寫回／還原，以及 CSV 匯出。004 對應這個收尾階段，讓老師能檢視並修正最終得主、把最終得主答案寫回 Guided Notes，並下載可攜帶的結果資料。

## What Changes

以下逐項對應 `docs/TECH_SPEC.md` §14.1 的 004 列，不多也不少。

**後端範圍 [BE]**

- 新增 `server/src/sheets/exporter.ts`：`buildExportWrites`、`buildRestoreWrites`。
- 完成 `server/src/sheets/googleGateway.ts` 的 `writeCells` 與 `server/src/sheets/fakeGateway.ts` 的 `writeCells`。
- 新增 `server/src/export/csv.ts`：`buildResultsCsv`。
- 在 `server/src/domain/projections.ts` 新增 `buildCsvRows`。
- 擴充 `server/src/services/sessionService.ts`：
  - `rejectWinner`
  - `exportToSheet`
  - `restoreSheet`
  - `exportCsv`
- 新增 [TECH_SPEC §8.1](/Users/kenny/dev/se-final/quiz-openspec/docs/TECH_SPEC.md:706) 的老師路由：
  - `POST /api/teacher/sessions/:id/questions/:qid/reject-winner`
  - `POST /api/teacher/sessions/:id/export`
  - `POST /api/teacher/sessions/:id/restore`
  - `GET /api/teacher/sessions/:id/export.csv`

**前端範圍 [FE]**

- 擴充 `client/src/api.ts` 與 `client/src/hooks/useTeacher.ts`：
  - 判錯
  - 寫回試算表
  - 還原原始內容
  - 下載 CSV
- 新增 `ResultsTable`：最終得主、答案、排名、分數與判錯操作。
- 新增 `ExportPanel`：寫回、還原與下載 CSV 按鈕及完成訊息。
- 新增 `StudentResults`：ENDED 後的本組成績與逐題結果。
- 補齊 `AnswerCard` 的 `rejected` 狀態。
- 補齊 `Play` 的 ENDED 畫面：隱藏 AnswerCard、顯示 StudentResults。
- 補齊 `TeacherDashboard` 的 ENDED 畫面：分數區、ResultsTable 與 ExportPanel。

**文件與驗證**

- 更新 `README.md` 的功能清單與如何執行。
- 補齊 004 的 unit、integration、E2E 與人工驗收項目。

## Capabilities

### New Capabilities

- `results-and-scoring`：教師與學生檢視最終結果、分數、逐題得主與人工判錯遞補。
- `sheet-writeback`：最終得主答案寫回原 Guided Notes 作答格，並還原匯入時保存的原始值。
- `csv-export`：ENDED 結果轉為 UTF-8 CSV，包含完整格式、排序與安全防護規則。

### Modified Capabilities

- `quiz-phase-control`：ENDED 的結果畫面、判錯動作與匯出／還原階段限制納入既有階段契約。
- `answer-submission`：人工判錯後的 rejected submission 與遞補得主影響既有結果投影。
- `realtime-sync`：`rejectWinner` 仍依既有預設範圍推播；匯出、還原與 CSV 不推播。
- `team-membership`：ENDED 的學生本組視圖改為可提供完整 `TeamView.results`；RUNNING 隔離規則維持不變。

## Impact

- 新增：
  - `server/src/sheets/exporter.ts`
  - `server/src/export/csv.ts`
  - `client/src/components/ResultsTable.tsx`
  - `client/src/components/ExportPanel.tsx`
  - `client/src/components/StudentResults.tsx`
- 修改：
  - `server/src/sheets/googleGateway.ts`
  - `server/src/sheets/fakeGateway.ts`
  - `server/src/domain/projections.ts`
  - `server/src/services/sessionService.ts`
  - `server/src/http/teacherRoutes.ts`
  - `server/src/realtime/broadcaster.ts`（只沿用既有 publish）
  - `client/src/api.ts`
  - `client/src/hooks/useTeacher.ts`
  - `client/src/components/AnswerCard.tsx`
  - `client/src/pages/TeacherDashboard.tsx`
  - `client/src/pages/Play.tsx`
- 新增或修改測試：
  - `server/test/sheets/exporter.test.ts`
  - `server/test/export/csv.test.ts`
  - `server/test/sheets/googleGateway.test.ts`
  - `server/test/sheets/fakeGateway.test.ts`
  - `server/test/domain/projections.test.ts`
  - `server/test/services/session.*.test.ts`
  - `server/test/integration/results-export.it.test.ts`
  - `client/test/components/LiveQuiz.test.tsx`
  - `client/test/pages/Play.test.tsx`
  - `client/test/pages/TeacherDashboard.test.tsx`
  - `e2e/tests/live-quiz.spec.ts` 或 004 專用 spec
- 文件：
  - `README.md`
  - `docs/manual-test.md`（MA-03～MA-08 人工驗收紀錄）

## Non-goals

- 不提前實作未列於 004 的後續功能。
- 不新增自動批改；答案正確性仍由老師人工判錯。
- 不加入計分板、倒數介面、活動回放或對外部署功能。
