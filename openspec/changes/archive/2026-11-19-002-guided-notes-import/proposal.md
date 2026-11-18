# Proposal：002-guided-notes-import

## Why

001 完成後，老師能建立活動、學生能加入組別，但系統還沒有任何題目，活動永遠停在 SETUP，無法進入搶答。002 實作 TECH_SPEC §14.1 第 2 列「002-guided-notes-import」：老師貼上 Google Sheets 網址（或 fake 模式的範例 ID），系統依「題號／作答」表頭自動辨識題號、題組與作答格（FR-01、FR-02、E1），保存每個作答格的位置與原始值供 004 寫回與還原（FR-06），並讓活動進入 READY（等待開始），作為 003 搶答的前提。

## What Changes

以下逐項對應 TECH_SPEC §14.1 第 2 列，不多也不少。

**後端範圍 [BE]**

- `server/src/sheets/a1.ts`（§7.2）：`colToLetters`、`toA1`、`quoteSheet`、`rangeA1`、`parseSpreadsheetInput`。
- `server/src/sheets/parser.ts`（§7.3）：`parseGuidedNotes`（10 步演算法，含 merge 遺失時的後備規則與 `SUBNO_MISMATCH`／`NON_CONSECUTIVE_NUMBERS` 警告）、`summarize`。
- `server/src/sheets/fakeGateway.ts`：`fetchSnapshot`、`getSnapshot`、`reset`（`writeCells` 屬於 004，本次為丟出 `SHEETS_ERROR` 的佔位）。
- `server/src/sheets/googleGateway.ts`：`createGoogleGateway(client)`、`fetchSnapshot` 與錯誤對照（403／404／其他）（`writeCells` 屬於 004，本次為佔位）。
- `repo.ts`：questions、answer_slots 的存取。
- `sessionService.importSheet`（§7.9）。
- `projections.ts`：新增 `questionInfo`；`SessionAggregate` 新增選填欄位 `importSummary`（由 `loadAggregate` 讀入）；`TeacherView.questions`、`TeacherView.importSummary`；`TeamView.questions`。
- 路由：`POST /api/teacher/sessions/:id/import`；`devRoutes`（§8.4：`GET /api/dev/fake-sheets/:spreadsheetId`、`POST /api/dev/fake-sheets/:spreadsheetId/reset`，只在 `SHEETS_MODE=fake` 掛載）。
- `config.ts` 依 `SHEETS_MODE` 組裝 gateway（取代 001 在 `index.ts` 注入的 stub）。
- 測試替身：`server/test/helpers/fixtures.ts`（TEST_SPEC §3）；`makeTestService` 預設載入 `fixture-template-a`、`fixture-template-b`。
- Fixtures：`scripts/xlsx-to-snapshot.mjs`（exceljs，`npm run fixtures`）由 `fixtures/sheets/template-*.xlsx` 產生 `fixtures/sheets/fixture-template-*.snapshot.json`；手動撰寫 `fixtures/sheets/template-*.expected.json`。

**前端範圍 [FE]**

- `ImportForm`（`import-input`、`import-submit`，匯入中停用並顯示「匯入中…」，HEADER_NOT_FOUND 附表頭格式說明）。
- `ImportSummary`（`import-summary` 固定文字「偵測到 {questionCount} 題，其中 {groupCount} 題組（共 {subQuestionCount} 子題）、{singleCount} 單題」、`import-question-count`、`import-group-count`、`import-warning-{i}`、題號清單）。
- `useTeacher.importSheet`。
- TeacherDashboard 的 READY 畫面（題號清單，題組標示子題；控制列「已匯入 n 題，等待學生加入」）；SETUP 畫面加入匯入卡。
- 學生等待畫面依 `TeamView.questions` 顯示題數（「等待老師開始／共 n 題，開始後才能作答」）；沒有題目時維持「老師尚未匯入題目」。此項超出 §14.1 第 2 列 [FE] 字面，已確認保留（理由見 design.md Open Question 8），只做提示卡、不做作答卡。

**文件**

- README：功能清單、fake 模式可匯入的範例 ID（`fixture-template-a`、`fixture-template-b`）、Guided Notes 必須保留「題號」「作答」表頭結構（PRD §9）、Google 模式設定方式、`npm run fixtures`。

**Non-goals（屬於後續 change，這次不做）**

- 003-live-quiz：ControlBar（`btn-start`／`btn-end`／`btn-reset`）、start／end／reset、drafts／submissions repo、submit、settleWindow、ranking／settlement、題目 state 變化與 `winnerTeamId`、StatusGrid、**AnswerCard**（含等待階段的停用題目卡片）、`seed.ts`。
- 004-results-export：**`writeCells`**（google 與 fake 的實作、寫出 `data/fake-sheets/*.json`）、`exporter.ts`（`buildExportWrites`、**`buildRestoreWrites`**）、`exportToSheet`、**`restoreSheet`**、CSV、ResultsTable、ExportPanel、StudentResults。
- 不匯入、不顯示題目敘述（FR-02）。

## Capabilities

### New Capabilities

- `guided-notes-import`：Guided Notes 試算表的讀取（fake／google gateway）、題號與題組辨識、作答格定位與原始值保存、匯入流程與階段轉換、匯入摘要與警告、老師端匯入卡與 READY 題號清單、開發用 fake sheet API。

### Modified Capabilities

- `session-management`：「查詢目前活動」的 `TeacherView` 改為包含匯入後的 `questions` 與 `importSummary`。
- `team-membership`：「以 member token 取回本組狀態」的 `TeamView.questions` 改為匯入後的題目資訊；「學生頁進入條件與本組資訊」在有題目時顯示等待開始與題數。
- `realtime-sync`：「推播範圍」加入匯入成功後以預設範圍推播。

## Impact

- 新增 `server/src/sheets/{a1,parser,fakeGateway,googleGateway}.ts`、`server/src/http/devRoutes.ts`。
- 修改 `server/src/db/repo.ts`（questions、answer_slots；`import_summary` 使用 TECH_SPEC §5 既有欄位，不改 schema）、`server/src/domain/projections.ts`（`SessionAggregate` 新增選填 `importSummary`）、`server/src/services/sessionService.ts`、`server/src/http/teacherRoutes.ts`、`server/src/app.ts`（`AppDeps` 新增選填的 fake sheet 開發介面以掛載 devRoutes）、`server/src/config.ts`、`server/src/index.ts`。`server/src/realtime/broadcaster.ts`、`server/src/realtime/socket.ts` 不修改。
- 新增測試：`server/test/sheets/{a1,parser,googleGateway,fakeGateway}.test.ts`、`server/test/services/session.import.test.ts`、`server/test/helpers/fixtures.ts`、`server/test/integration/import.it.test.ts`；修改 `server/test/helpers/makeTestService.ts`、`server/test/domain/projections.test.ts`。
- 新增 `client/src/components/{ImportForm,ImportSummary}.tsx`；修改 `client/src/api.ts`、`client/src/hooks/useTeacher.ts`、`client/src/pages/{TeacherDashboard,Play}.tsx`、`client/src/styles/app.css`；新增 `client/test/components/{ImportForm,ImportSummary}.test.tsx`。
- 新增 `e2e/tests/import.spec.ts`；修改 `e2e/tests/helpers.ts`（共用 fake-sheets reset）與既有 spec 的 `beforeEach`。
- 新增 `scripts/xlsx-to-snapshot.mjs`、`fixtures/sheets/fixture-template-{a,b}.snapshot.json`、`fixtures/sheets/template-{a,b}.expected.json`；根目錄 `package.json` 新增 `fixtures` script。
- 新增相依套件：`googleapis`（server）、`exceljs`（根目錄 devDependency）；皆為純 JS，不含原生 `.node` 模組。
- 新增 API：`POST /api/teacher/sessions/:id/import`、`GET /api/dev/fake-sheets/:spreadsheetId`、`POST /api/dev/fake-sheets/:spreadsheetId/reset`。
- 文件：`README.md`、`docs/test-report.md`（待釐清記錄 fixture 檔名偏離）。
