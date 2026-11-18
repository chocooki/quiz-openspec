# Tasks：002-guided-notes-import

> 每個 task 結尾括號註明要讓哪些 TEST_SPEC 測試 ID 通過；沒有測試 ID 的 task 註明「無測試 ID」並寫出驗證方式。測試與產品程式在同一個 task 內完成；第 4 組只放跨模組的整合與 E2E；第 5 組為文件、最終驗證與人工驗收。

## 1. 專案設定與共用

- [x] 1.1 安裝相依套件：`server` 新增 `googleapis`、根目錄 devDependency 新增 `exceljs`（皆為純 JS，不含原生 `.node` 模組），根目錄 `package.json` 新增 script `"fixtures": "node scripts/xlsx-to-snapshot.mjs"`；驗證 `npm install` 成功且 `npm ls googleapis exceljs` 列出兩者（無測試 ID）
- [x] 1.2 撰寫 `scripts/xlsx-to-snapshot.mjs`（design D8：exceljs 讀 `fixtures/sheets/template-{a,b}.xlsx`；合併範圍非左上角輸出 `''`、數值轉字串、去尾端空格與空列、以 A1 為原點；merges 轉 0-based、end 不含的 GridRange 並排序；`sheetId` 0；`spreadsheetId` 為 `fixture-template-*`；`JSON.stringify(…, null, 2) + '\n'`），執行 `npm run fixtures` 產生 `fixtures/sheets/fixture-template-a.snapshot.json`、`fixture-template-b.snapshot.json`；驗證連續執行兩次 `git diff` 無變化，且內容符合 design Context 結構表（A：B5:B6、B8:B9 合併，G5「（1）」、G6「（2）」，B5 為 `'1'`，H4 為 `''`；B：21 個合併、題號 `'1'`～`'6'`）（無測試 ID；由 2.2、2.3 的測試驗證）
- [x] 1.3 依 TECH_SPEC §7.3 與 TEST_SPEC §4 **手寫** `fixtures/sheets/template-a.expected.json`、`template-b.expected.json`（design D8 的欄位值；不得以 parser 產生），驗證兩檔為合法 JSON 且題目、作答格與 design Context 結構表逐項相符（UT-PARSE-01、UT-PARSE-02，於 2.2 驗證）
- [x] 1.4 建立 `server/test/helpers/fixtures.ts`（TEST_SPEC §3：`loadSnapshot(name)` 讀 `fixture-${name}.snapshot.json`、`loadExpected(name)` 讀 `${name}.expected.json`、`shiftGrid`、`removeMerges`、`setCell`、`prependSheet`，皆回深拷貝、不寫檔），並修改 `makeTestService` 預設 `snapshots = { 'fixture-template-a': A, 'fixture-template-b': B }`；驗證 001 既有測試仍全部通過（無測試 ID；由 2.2～2.7 的測試使用）

## 2. 後端

- [x] 2.1 實作 `server/src/sheets/a1.ts`（design D1：`colToLetters`、`toA1`、`quoteSheet`、`rangeA1`、`parseSpreadsheetInput`），撰寫 `server/test/sheets/a1.test.ts`，驗證測試通過（UT-A1-01～07）
- [x] 2.2 實作 `server/src/sheets/parser.ts` 的 `parseGuidedNotes`（design D2 逐條對應 TECH_SPEC §7.3 的 10 步：表頭、題號、合併判定題組、後備規則、slot 與前綴、SUBNO_MISMATCH、下一列、NO_QUESTIONS／DUPLICATE_QUESTION_NUMBER／NON_CONSECUTIVE_NUMBERS、排序），撰寫 `server/test/sheets/parser.test.ts`（以 fixtures.ts 載入並變形），驗證測試通過（UT-PARSE-01、02、05～22）
- [x] 2.3 實作 `parser.ts` 的 `summarize`，於 `parser.test.ts` 新增摘要案例，驗證測試通過，且 `npm run test:coverage` 中 `server/src/sheets/parser.ts` lines ≥ 95%、branches ≥ 90%（UT-PARSE-03～04）
- [x] 2.4 實作 `server/src/sheets/fakeGateway.ts`（design D3：`createFakeGateway(dir)` 的 `fetchSnapshot`（id 驗證、讀 `${dir}/${id}.snapshot.json`、記憶體副本、深拷貝）、`getSnapshot`、`reset`；`writeCells` 為丟 `SHEETS_ERROR` 的佔位），撰寫 `server/test/sheets/fakeGateway.test.ts`，驗證測試通過（UT-GW-04）
- [x] 2.5 實作 `server/src/sheets/googleGateway.ts`（design D3：`createGoogleGateway(client)` 的 `fetchSnapshot`——`spreadsheets.get` 取 properties 與 merges、`values.batchGet` 以 `quoteSheet` 範圍與 `FORMATTED_VALUE` 取值、依回傳 range 起始格補齊為以 A1 為原點、缺少欄位補 0／`[]`；錯誤 403／404／其他對照；`writeCells` 為佔位），撰寫 `server/test/sheets/googleGateway.test.ts`（mock `sheets_v4.Sheets`，不連網），驗證測試通過（UT-GW-01、UT-GW-03）
- [x] 2.6 擴充 `server/src/db/repo.ts`（design D5：`insertQuestion`、`listQuestions`、`insertSlot`、`listSlotsBySession`、`deleteQuestionsBySession`、`updateSession` 支援 `importSummary`、`getImportSummary`），驗證 `tsc --noEmit -p server` 無錯（無測試 ID；由 2.8 的測試驗證）
- [x] 2.7 擴充 `server/src/domain/projections.ts`（design D7：`SessionAggregate` 新增選填 `importSummary?: ImportSummary | null`；新增 `questionInfo`；`projectTeacherView.questions` 含 state、windowEndsAt、`winnerTeamId: null`，`importSummary = agg.importSummary ?? null`；`projectTeamView.questions` 為 `QuestionInfo[]`，不含 state），於 `server/test/domain/projections.test.ts` 新增 UT-PROJ-01 案例，並**加做斷言**（只新增、不改動 TEST_SPEC 原有斷言）：同一份 aggregate 的 `projectTeamView(...).questions` 每一項的 key 集合恰為 `id`、`number`、`isGroup`、`subCount`、`subLabels`；驗證測試通過且 UT-PROJ-10、UT-BC-01～03 仍通過（UT-PROJ-01）
- [x] 2.8 實作 `SessionService.importSheet`（design D6：phase 檢查 → `parseSpreadsheetInput` → `fetchSnapshot` → `parseGuidedNotes` → `summarize` → 交易內再檢查 phase、刪除舊題目（cascade slots、drafts）、依題號寫入題目與作答格、更新 spreadsheetId／sheetTitle／`import_summary`（TECH_SPEC §5 既有欄位）／phase=READY → 成功後 `publish(sessionId)`；回傳 `{ view: projectTeacherView(loadAggregate(id), now), summary }`）；`loadAggregate` 改讀 questions、slots 與 `getImportSummary`（填入 `SessionAggregate.importSummary`）；撰寫 `server/test/services/session.import.test.ts`（02 以 `repo.db` 原生 SQL 插入舊草稿；03 以 `repo.updateSession` 設 RUNNING；05 以 spy 驗證 gateway 未被呼叫），並**加做斷言**（只新增、不改動 TEST_SPEC 原有斷言）：01 另驗 `TeacherView.questions` 為第 1～4 題、第 1、2 題 `isGroup` 為 true 且 `subLabels` 為 `['（1）','（2）']`、第 3、4 題為 `['']`，`importSummary` 等於回傳的 summary，且 `broadcaster.calls` 恰新增 1 次、scope 為預設；04 另驗 `broadcaster.calls` 沒有新增；驗證測試通過（UT-SVC-IMPORT-01～06）
- [x] 2.9 新增路由 `POST /api/teacher/sessions/:id/import`（zod `{ spreadsheet: z.string() }`，async handler 以 `next(err)` 傳遞錯誤，成功 200 `{ view, summary }`）；`createSocketBroadcaster` 與 `realtime/socket.ts` 不修改（`importSummary` 經由 `loadAggregate` → `projectTeacherView` 自然出現在推送中）；驗證 `tsc --noEmit -p server` 無錯，且 UT-BC-01～03、IT-AUTH-01～03、IT-ONLINE-01 仍通過（無測試 ID；由 4.1 驗證）
- [x] 2.10 新增 `server/src/http/devRoutes.ts`（`GET /api/dev/fake-sheets/:spreadsheetId` → 200 snapshot；`POST …/reset` → 204），`app.ts` 的 `AppDeps` 新增選填 `devSheets`，有值時才掛載 `/api/dev`；驗證 `tsc --noEmit -p server` 無錯（無測試 ID；由 4.1 驗證）
- [x] 2.11 `server/src/config.ts` 新增 `createSheetsGateway(config)`（design D4：fake → `createFakeGateway(fakeSheetsDir)` 並作為 `devSheets`；google → GoogleAuth（keyFile、spreadsheets scope）建立 `sheets_v4` client 後 `createGoogleGateway`，`devSheets = null`；建立 GoogleAuth 的分支標註覆蓋率排除），`server/src/index.ts` 移除 001 的 stub 改用它；驗證 `npm run dev` 後在 fake 模式以老師 token 呼叫 `POST /api/teacher/sessions/:id/import`（`{ "spreadsheet": "fixture-template-a" }`）回 200，且 `GET http://localhost:3000/api/dev/fake-sheets/fixture-template-a` 回 200（無測試 ID）

## 3. 前端

- [x] 3.1 `client/src/api.ts` 新增 `importSheet(token, sessionId, spreadsheet)`；`useTeacher` 新增 `importSheet(spreadsheet): Promise<ImportSummary>`（busy 時不呼叫 API、成功 `setView`、失敗設定 `error` 並 reject）；驗證 `tsc --noEmit -p client` 無錯（無測試 ID；由 3.2、3.4 驗證）
- [x] 3.2 實作 `ImportForm`（UI_SPEC §4.3、設計稿 E3、E4 A／C：說明文字、`import-input`＋`import-submit`；`空白 || busy || importing` 時停用；匯入中輸入框停用、按鈕轉圈 SVG＋「匯入中…」、提示小字；匯入卡內 `error-banner`；HEADER_NOT_FOUND 時顯示「學習單需要的格式」說明表與 3 點規則；不顯示模式提示），撰寫 `client/test/components/ImportForm.test.tsx`，驗證測試通過（UT-UI-IMPORT-01、UT-UI-IMPORT-03、UT-UI-IMPORT-04）
- [x] 3.3 實作 `ImportSummary`（UI_SPEC §4.3、設計稿 T2、E4 B：成功訊息框第一行固定「偵測到 {questionCount} 題，其中 {groupCount} 題組（共 {subQuestionCount} 子題）、{singleCount} 單題」，數字包在 `import-question-count`、`import-group-count`；`import-warning-{i}` 警告樣式；題號小卡「第 n 題」＋「題組 · （1）（2）」或「單題」），撰寫 `client/test/components/ImportSummary.test.tsx`，驗證測試通過（UT-UI-IMPORT-02）
- [x] 3.4 修改 TeacherDashboard（UI_SPEC §4.2、§7，設計稿 E3、T2）：SETUP、READY 的左欄改為匯入卡（ImportForm＋`view.importSummary` 存在時顯示 ImportSummary）＋設定卡；READY 控制列主標題「已匯入 {n} 題，等待學生加入」；`import-input` 以 `session.spreadsheetId` 預填；於 `client/test/pages/TeacherDashboard.test.tsx` 加做 READY 畫面斷言，驗證測試通過且 UT-UI-DASH-01～03 仍通過（無測試 ID；另由 E2E-01 驗證）
- [x] 3.5 修改 Play 頁（UI_SPEC §5.2、設計稿 S2 上方深色卡）：`questions.length > 0` 時顯示時鐘 SVG＋「等待老師開始」＋「共 n 題，開始後才能作答」，不顯示題目卡片；沒有題目時維持「老師尚未匯入題目」；於 `client/test/pages/Play.test.tsx` 加做「共 4 題」斷言，驗證測試通過且 UT-UI-PLAY-01～02 仍通過（無測試 ID）
- [x] 3.6 於 `client/src/styles/app.css` 補上匯入卡強調邊框、轉圈圖示、成功／警告訊息框、題號小卡、格式說明表、學生深色提示卡樣式（UI_SPEC §2、§3、§4.3、§5.2），驗證畫面與設計稿 E3、T2、E4、S2 上方提示卡一致（無測試 ID）

## 4. 測試

- [x] 4.1 撰寫 `server/test/integration/import.it.test.ts`（以 `createApp` 啟動、`InMemorySheetsGateway` 預設載入兩份 fixture；另以 `createFakeGateway('fixtures/sheets')` 作為 `devSheets` 啟動一次）：老師以 token 匯入 `fixture-template-a` 回 200 `{ view, summary }` 且老師 Socket 收到 phase READY、`importSummary` 非 null 的 `teacher:state`；本文缺 `spreadsheet` 回 422 `INVALID_INPUT`；`GET /api/dev/fake-sheets/fixture-template-a` 回 200、reset 回 204、`nope` 回 404；未提供 `devSheets` 時 `/api/dev/...` 回 404；驗證測試通過（無測試 ID）
- [x] 4.2 依 TEST_SPEC §7 與 001 design Open Question 1 的決定，002 起**所有** E2E spec 在開始前呼叫 `POST /api/dev/fake-sheets/fixture-template-a/reset`：`e2e/tests/helpers.ts` 新增 `resetFakeSheets(request)`（斷言 204），並在既有 `join.spec.ts`（E2E-03、E2E-18）與新的 `import.spec.ts`（E2E-01、E2E-02）以 `test.beforeEach` 呼叫；同時刪除 `helpers.ts` 中「001 不呼叫 reset」的註解；驗證 `npm run test:e2e -- -g "E2E-03"`、`-g "E2E-18"` 仍通過（E2E-03、E2E-18 回歸）
- [x] 4.3 撰寫 `e2e/tests/import.spec.ts`：E2E-01 老師登入、`ensureSession`、輸入 `fixture-template-a`，量測點擊 `import-submit` 到 `import-summary` 可見 < 2000 ms，斷言 `import-question-count`=4、`import-group-count`=2；E2E-02 重新匯入 `fixture-template-b`，斷言 6 題、0 題組；每個 spec 截圖到 `e2e/artifacts/<ID>.png`；驗證 `npm run test:e2e -- -g "E2E-01"` 與 `-g "E2E-02"` 各自單獨通過（E2E-01、E2E-02）

## 5. 文件、最終驗證與人工驗收

- [x] 5.1 更新 `README.md`：功能清單加入 Guided Notes 匯入（題號、題組、作答格辨識、匯入摘要與警告、重新匯入）；「如何執行」列出 fake 模式可匯入的範例 ID `fixture-template-a`、`fixture-template-b`；說明 Guided Notes 必須保留「題號」「作答」表頭結構（PRD §9 的規則：同一列同時有兩個表頭、題號欄填整數、題號格縱向合併＝題組、作答格前綴（n）、空白列略過）；Google 模式設定步驟（建立服務帳號、啟用 Google Sheets API、下載金鑰到 `secrets/service-account.json`、把試算表共用給服務帳號 email、`.env` 設 `SHEETS_MODE=google`）；`npm run fixtures` 的用途；覆蓋率排除清單加入 Google client 建立分支；驗證照 README 在 fake 模式可匯入兩個範例 ID（無測試 ID；MA-09 於 5.6 驗收）
- [x] 5.2 於 `docs/test-report.md`「待釐清」新增一筆 Q：fixture snapshot 檔名偏離 TECH_SPEC §2（第 85–86 行）與 TEST_SPEC §4（第 150、152 行），採用 `fixture-template-*.snapshot.json`，理由與 design Open Question 1 相同，影響 UT-GW-04、E2E-01、E2E-02；驗證報告中有此記錄（無測試 ID）
- [x] 5.3 執行 `npm test` 並全部通過，確認本 change 全部測試 ID 皆執行且無 skip／only（UT-A1-01～07、UT-PARSE-01～22、UT-GW-01、UT-GW-03、UT-GW-04、UT-SVC-IMPORT-01～06、UT-PROJ-01、UT-UI-IMPORT-01～04），且 001 的全部測試仍通過
- [x] 5.4 執行 `npm run lint` 無錯誤；執行 `npm run test:coverage` 並記錄結果（`parser.ts` 95%／90% 與其他門檻；未達時如實回報，不放寬門檻）（無測試 ID）
- [x] 5.5 執行本 change 的 E2E：`npm run test:e2e -- -g "E2E-01"`、`npm run test:e2e -- -g "E2E-02"`、`npm run test:e2e`（含 E2E-03、E2E-18 回歸），全部通過；更新 `docs/test-report.md` 的實際結果（E2E-01、E2E-02）
- [ ] 5.6 人工驗收（MA-09）：fake 模式下依 README 在匯入框輸入 `fixture-template-a`、`fixture-template-b` 皆可匯入，匯入畫面沒有任何模式提示；截圖 `MA-09.png` 並記錄於 `docs/manual-test.md`（MA-09）
- [ ] 5.7 人工驗收（MA-01）：依 README 建立服務帳號、啟用 Sheets API、共用試算表，設定 `SHEETS_MODE=google` 後伺服器可啟動；截圖並記錄於 `docs/manual-test.md`（需使用者以自己的 Google 帳號操作）（MA-01）
- [ ] 5.8 人工驗收（MA-02）：把 `template-a.xlsx`、`template-b.xlsx` 上傳為 Google Sheets 並共用給服務帳號，以網址匯入，題數與題組數同 E2E-01（4 題、2 題組）、E2E-02（6 題、0 題組）；截圖並記錄於 `docs/manual-test.md`（需使用者操作）（MA-02）

## Workflow follow-up

- 依 AGENTS §7 回報完成的 task、`npm test` 與 `npm run lint` 的實際結果、未通過項目與需要使用者決定的事項（MA-01、MA-02 需使用者以真實 Google 帳號操作）。
- 執行 `/openspec-verify-change`，通過後 sync specs 並封存（使用者操作 Git）。
