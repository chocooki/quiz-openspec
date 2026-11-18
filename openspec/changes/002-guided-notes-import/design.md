# Design：002-guided-notes-import

## Context

- 001 已完成骨架、`shared/` 全部契約（含 `SheetSnapshot`、`ParseResult`、`ImportSummary`、`QuestionInfo` 型別與 `HEADER_NOT_FOUND` 等錯誤碼）、§5 全部資料表（questions、answer_slots 已建立但沒有讀寫程式）、`SheetsGateway` 介面與測試替身 `InMemorySheetsGateway`。動機見 proposal.md「Why」，需求見 `specs/`。
- 現況中與本 change 相關的接點：
  - `server/src/index.ts` 注入一個任何呼叫都丟 `SHEETS_ERROR` 的 stub gateway（001 design Open Question 4），本次以真正的 gateway 取代。
  - `SessionService.loadAggregate` 的 `questions`、`slots` 固定為 `[]`；`projectTeacherView`／`projectTeamView` 的 `questions` 為 `[]`、`importSummary` 為 null。
  - `makeTestService` 預設 `snapshots = {}`；001 的 E2E 依 001 design Open Question 1 不呼叫 fake-sheets reset。
  - 老師管理頁 SETUP 時只有設定卡（001 design 刻意不顯示匯入卡）；`/play` 一律顯示「老師尚未匯入題目」。
- 兩份範本實際結構（以程式讀出 `fixtures/sheets/template-*.xlsx`，與 TECH_SPEC §7.3、TEST_SPEC §4 一致）：

| 項目 | 範例 A | 範例 B |
| --- | --- | --- |
| 工作表 | 1 張「學習單」，使用範圍 B2:H13 | 1 張「學習單」，使用範圍 B2:H16（第 16 列只有格式） |
| 表頭 | 第 4 列：B4「題號」、C4「題目」（C4:F4）、G4「作答」（G4:H4） | 同左 |
| 題目 | 1：B5:B6 合併 → G5「（1）」、G6「（2）」；2：B8:B9 → G8、G9；3：B11 → G11（G11:H11，空白）；4：B13 → G13（空白） | 1～6：B5、B7、B9、B11、B13、B15（不合併）→ G5…G15（各自 G:H 合併，空白） |
| 間隔列 | 第 7、10、12 列空白（不合併） | 第 3、6、8、10、12、14 列橫向合併 B:H（跨 1 列） |
| 題號格值 | 數值 1.0、2.0…（Google 顯示值為 `'1'`、`'2'`） | 同左 |

## Goals / Non-Goals

**Goals:**

- 兩份範本 100% 正確辨識，且解析只依內容與合併資訊，不含任何寫死的儲存格位址。
- fake 模式不需任何 Google 設定即可完整示範匯入；google 模式的 gateway 以注入的 client 撰寫，可完全以 mock 測試。
- fixtures 由可重複執行的腳本從 xlsx 產生，期望值手寫，避免「以自己的 parser 驗證自己」。

**Non-Goals:**

- `writeCells`（google／fake）、`buildExportWrites`、`buildRestoreWrites`、寫出 `data/fake-sheets/*.json`、匯出與還原（004）。
- ControlBar 三顆按鈕、題目 state 變化、得主與分數、AnswerCard（含等待階段的停用題目卡片）（003）。
- 不保存、不傳送題目敘述文字（FR-02）；`ParseResult` 與 DB 都只有題號、題組與作答格資訊。

## Decisions

### D1. `sheets/a1.ts`（TECH_SPEC §7.2）

| 函式 | 做法 |
| --- | --- |
| `colToLetters(col)` | 1-based 26 進位：`n = col + 1`；迴圈 `n--`、取 `n % 26` 對應 A–Z、`n = floor(n / 26)`，結果反轉（0→A、25→Z、26→AA、701→ZZ、702→AAA） |
| `toA1(row, col)` | `colToLetters(col) + (row + 1)` |
| `quoteSheet(title)` | `'` + `title.replaceAll("'", "''")` + `'`（一律加引號） |
| `rangeA1(title, a1)` | `quoteSheet(title) + '!' + a1` |
| `parseSpreadsheetInput(input)` | `s = input.trim()`；`/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/` 命中 → 回 id；`/^[A-Za-z0-9_-]{10,}$/` 命中 → 原樣；其他 → `AppError('INVALID_SPREADSHEET_URL')` |

### D2. `sheets/parser.ts`：`parseGuidedNotes(snapshot)` 逐條對應 TECH_SPEC §7.3

令 `cell(sheet, r, c) = sheet.values[r]?.[c] ?? ''`，`PREFIX = /^\s*[（(]\s*(\d+)\s*[）)]/`。

| §7.3 步驟 | 實作 |
| --- | --- |
| 1. 找表頭 | 依 `snapshot.sheets` 順序，對每列找 `trim(cell) === '題號'` 與 `trim(cell) === '作答'` 的欄（各取最左邊）；同一列兩者都有 → 記錄 `sheetTitle`、`headerRow`、`numberCol`、`answerCol` 並停止。全部找不到 → `AppError('HEADER_NOT_FOUND')` |
| 2. 掃描範圍 | `r` 從 `headerRow + 1` 到 `values.length - 1`；`raw = trim(cell(sheet, r, numberCol))` |
| 3. 題目起點 | `raw` 符合 `/^\d+(\.0+)?$/` → `number = parseInt(raw, 10)`（`'01'`→1、`'03.0'`→3）；否則 `r++` 繼續 |
| 4. 題組判定 | 在 `sheet.merges` 找 `startRowIndex ≤ r < endRowIndex` 且 `startColumnIndex ≤ numberCol < endColumnIndex` 的 merge；有且 `endRowIndex - startRowIndex > 1` → 題組，子題列為 `startRowIndex … endRowIndex-1`；否則單題，列為 `[r]` |
| 5. 後備規則 | 步驟 4 判為單題，且 `cell(r, answerCol)` 符合 `PREFIX` 且數字為 1 時：`k = 2`，從 `r+1` 起逐列檢查「題號欄 trim 後為空，且作答格符合 `PREFIX` 且數字為 k」，符合則加入、`k++`，否則停止；最後列數 ≥ 2 → 題組（全形、半形括號皆可，見 Open Question 3） |
| 6. 建立 slot | 每個子題列 `row`：`originalValue = cell(row, answerCol)`；`PREFIX` 命中 → `prefix = match[0]`、`subNo = Number(match[1])`；否則 `prefix = ''`、`subNo = 列序（1 起）`；單題 `subNo = 1`；`a1 = toA1(row, answerCol)`、`sheetTitle`、`col = answerCol` |
| 7. SUBNO_MISMATCH | 題組的 subNo 序列不等於 `[1..n]` → 加入警告 `{ code: 'SUBNO_MISMATCH', questionNumber, message: '第 n 題的子題編號與列序不符，已依列序重新編號' }`，並把 subNo 改為 1..n（prefix 保留原值） |
| 8. 下一列 | `r = 子題最後一列 + 1` |
| 9. 結束檢查 | 題數 0 → `AppError('NO_QUESTIONS')`；有重複題號 → `AppError('DUPLICATE_QUESTION_NUMBER', '題號重複：第 2 題')`（列出所有重複題號，以「、」分隔）；排序後不是 `1..N` → 一個 `NON_CONSECUTIVE_NUMBERS` 警告，message 依設計稿 E4 B：缺號時「題號不連續：缺少第 4 題。仍已匯入，請確認學習單是否正確。」；含題號 0 或超出範圍時「題號不連續：題號應為 1～N 的連續整數（目前為 0、2、3…）。仍已匯入，請確認學習單是否正確。」 |
| 10. 排序 | `questions` 依 `number` 升冪；`warnings` 依產生順序 |

- `ParsedQuestion = { number, isGroup, slots }`；`isGroup` 為子題列數 ≥ 2。
- `summarize(result)`：`questionCount = questions.length`、`groupCount = isGroup 數`、`singleCount = 非題組數`、`subQuestionCount = 題組的 slots 數總和`、`warnings = result.warnings`。
- 純函式、不讀時間或亂數；覆蓋率門檻 lines 95%／branches 90%（`vitest.config.ts` 已設定）。

### D3. Gateway 設計

```
           +-------------------+
           |   SheetsGateway   |  fetchSnapshot(id) / writeCells(id, writes)
           +---------+---------+
                     |
     +---------------+----------------+-------------------------+
     |                                |                         |
+----v-------------+       +----------v---------+     +---------v-----------+
| fakeGateway      |       | googleGateway      |     | InMemorySheetsGateway|
| SHEETS_MODE=fake |       | SHEETS_MODE=google |     | (test helper)        |
| reads            |       | injected           |     | snapshots in ctor    |
| <dir>/<id>.      |       | sheets_v4.Sheets   |     | failNext(code)       |
| snapshot.json    |       |                    |     |                      |
+------------------+       +--------------------+     +----------------------+
```

| 項目 | fakeGateway（`createFakeGateway(dir)`） | googleGateway（`createGoogleGateway(client)`） |
| --- | --- | --- |
| 讀取 | id 不符 `/^[A-Za-z0-9_-]+$/` → `SHEETS_NOT_FOUND`；記憶體已有副本 → 回深拷貝；否則讀 `path.join(dir, \`${id}.snapshot.json\`)`，檔案不存在 → `SHEETS_NOT_FOUND`，JSON 解析失敗 → `SHEETS_ERROR`；存入記憶體後回深拷貝 | `spreadsheets.get({ spreadsheetId, fields: 'sheets(properties(sheetId,title),merges)' })` → `spreadsheets.values.batchGet({ spreadsheetId, ranges: sheets.map(s => quoteSheet(title)), valueRenderOption: 'FORMATTED_VALUE' })` |
| 正規化 | 檔案本身已是 `SheetSnapshot` | 每個 `valueRanges[i].range` 取 `!` 後的起始儲存格（如 `B2`）算出 `(r0, c0)`，每列前面補 `c0` 個 `''`、整體前面補 `r0` 個 `[]`；沒有 `values` → `[]`；merge 欄位缺少時視為 0（Google 省略 0 值欄位）、`merges` 缺少時為 `[]`；所有值轉為字串 |
| 錯誤 | 如上 | `status = err.response?.status ?? err.status ?? err.code`（取數值）：403 → `SHEETS_PERMISSION_DENIED`、404 → `SHEETS_NOT_FOUND`、其他（含網路錯誤）→ `SHEETS_ERROR` |
| 開發用 | `getSnapshot(id)`（尚未讀過時先從檔案載入）、`reset(id)`（丟棄記憶體副本並重新讀檔） | 無 |
| `writeCells` | 004 範圍；本次丟 `AppError('SHEETS_ERROR')` 的佔位 | 同左 |

- `createFakeGateway` 回傳 `SheetsGateway & { getSnapshot(id): Promise<SheetSnapshot>; reset(id): Promise<void> }`。`getSnapshot` 與 `reset` 依 §14.1 屬於本次；004 的寫入會修改同一份記憶體副本，因此 `reset` 的「恢復原值」語意（UT-GW-05）屆時自然成立。
- Google 的 Scope：`https://www.googleapis.com/auth/spreadsheets`（§7.4）。client 建立：`new google.auth.GoogleAuth({ keyFile, scopes })` → `google.sheets({ version: 'v4', auth })`。

### D4. 組裝 gateway 與 devRoutes

- `config.ts`：`loadConfig` 維持只讀設定的純函式；另 export `createSheetsGateway(config): { sheets: SheetsGateway; devSheets: FakeSheetsDev | null }`。`fake` → `createFakeGateway(config.fakeSheetsDir)`，`devSheets` 為同一物件；`google` → 以 D3 方式建立 client 與 `createGoogleGateway`，`devSheets = null`。這同時滿足 §14.1「config.ts 依 SHEETS_MODE 組裝」與 §7.4「client 由 index.ts 建立後注入」（`index.ts` 呼叫此函式）。
- `index.ts`：移除 001 的 stub，改用 `createSheetsGateway(config)`。
- `app.ts`：`AppDeps` 新增選填欄位 `devSheets?: FakeSheetsDev`（不改既有欄位）；有值時掛載 `app.use('/api/dev', devRoutes(devSheets))`。
- `http/devRoutes.ts`：`GET /fake-sheets/:spreadsheetId` → 200 `await getSnapshot(id)`；`POST /fake-sheets/:spreadsheetId/reset` → `await reset(id)` 後 204；錯誤交給 `errorHandler`（`SHEETS_NOT_FOUND` → 404）。不需要 token（只在本機 fake 模式存在）。
- 覆蓋率：`createSheetsGateway` 中建立 GoogleAuth 的分支以 `/* v8 ignore next */` 標註排除，並列在 `docs/test-report.md` 的排除清單（TEST_SPEC §2.3 允許）。

### D5. Repo（questions、answer_slots）

| 方法 | 用途 |
| --- | --- |
| `insertQuestion(q: Question)`、`listQuestions(sessionId)`（依 `number` 升冪） | 題目；`is_group` 以 0／1 存放 |
| `insertSlot(s: AnswerSlot)`、`listSlotsBySession(sessionId)`（依題號、`sub_no` 升冪） | 作答格 |
| `deleteQuestionsBySession(sessionId)` | 刪除題目；answer_slots、drafts、submissions 由 `ON DELETE CASCADE` 一併刪除 |
| `updateSession` 擴充 `importSummary` 欄位 | 寫入 TECH_SPEC §5 既有欄位 `sessions.import_summary`（`TEXT`，存 `JSON.stringify(summary)`）；新增 `getImportSummary(sessionId): ImportSummary \| null`（讀出後 `JSON.parse`，NULL → null）。`Session` 型別沒有此欄位，不改契約；不新增資料表或欄位 |

### D6. 匯入流程與交易（`SessionService.importSheet`）

```
importSheet(sessionId, input)
  |
  |-- session = requireSession(id)                  -> SESSION_NOT_FOUND
  |-- assertPhase(session.phase, 'import')          -> INVALID_PHASE
  |-- spreadsheetId = parseSpreadsheetInput(input)  -> INVALID_SPREADSHEET_URL (gateway not called)
  |-- snapshot = await sheets.fetchSnapshot(id)     -> SHEETS_*
  |-- result = parseGuidedNotes(snapshot)           -> HEADER_NOT_FOUND / NO_QUESTIONS / DUPLICATE_...
  |-- summary = summarize(result)
  |-- withTransaction:
  |     re-read session; assertPhase again          (phase may change during await)
  |     deleteQuestionsBySession (cascade slots, drafts)
  |     for q in result.questions (ascending number):
  |        insertQuestion(ids.id('q'), state 'open', windowEndsAt null, subCount = slots.length)
  |        for slot: insertSlot(ids.id('slot'), ...)
  |     updateSession(spreadsheetId, sheetTitle, importSummary, phase = nextPhase(phase,'import'))
  |-- broadcaster.publish(sessionId)                (default scope, only on success)
  `-- return { view: projectTeacherView(...), summary }
```

- 所有可能失敗的步驟都在交易前完成，交易內只有寫入，因此任何錯誤都不改變 phase 與既有題目（UT-SVC-IMPORT-04、06）。
- `loadAggregate` 改為讀 `listQuestions`、`listSlotsBySession` 與 `getImportSummary`（填入 `SessionAggregate.importSummary`，見 D7）；`drafts`、`submissions` 仍為 `[]`（003）。
- 回傳的 `view` 為 `projectTeacherView(loadAggregate(sessionId), clock.now())`，與 Socket 推送走同一條路徑。
- 路由：`POST /sessions/:id/import`，zod `{ spreadsheet: z.string() }`；handler 為 async，以 `try/catch` 把錯誤交給 `next(err)`（Express 4 不會自動接住 Promise 錯誤）；成功回 200 `{ view, summary }`。

### D7. Projections

- `questionInfo(q, slots)`：取 `questionId === q.id` 的 slots 依 `subNo` 排序；題組 `subLabels = slots.map(s => s.prefix || \`（${s.subNo}）\`)`，單題 `['']`；回 `{ id, number, isGroup, subCount, subLabels }`。
- `SessionAggregate` 新增選填欄位 `importSummary?: ImportSummary | null`（見「契約擴充（不改名）」）。`SessionService.loadAggregate` 以 `repo.getImportSummary(sessionId)` 讀入。
- `projectTeacherView`：`questions = agg.questions`（依題號）`.map(q => ({ ...questionInfo(q, agg.slots), state: q.state, windowEndsAt: q.windowEndsAt, winnerTeamId: null }))`；`importSummary = agg.importSummary ?? null`（符合 TECH_SPEC §14.1「projections 補上 importSummary」）。`cells`、`score` 維持 001 的空值（003）。
- 因為 broadcaster 本來就以 `load(sessionId) => SessionAggregate` 載入並呼叫 `projectTeacherView`，`importSummary` 會自然出現在 Socket 推送中：`createSocketBroadcaster` 的簽名與 `realtime/socket.ts` 維持 001 的樣子，不修改。REST（`getTeacherView`、`getCurrentSession`、`importSheet`）與 Socket 都走 `projectTeacherView(loadAggregate(id), now)`，內容一致。
- 既有測試以不含 `importSummary` 的 aggregate 呼叫 `projectTeacherView` 時得到 null，與 001 行為相同（UT-PROJ-10、UT-BC-01～03 不受影響）。
- `projectTeamView`：`questions = agg.questions.map(q => questionInfo(q, agg.slots))`；不含 `state`、`windowEndsAt`（FR-10，§4 強制約束）。

### D8. Fixtures 產生流程

```
fixtures/sheets/template-a.xlsx --+
                                  |  npm run fixtures
fixtures/sheets/template-b.xlsx --+--> scripts/xlsx-to-snapshot.mjs (exceljs)
                                  |
                                  +--> fixtures/sheets/fixture-template-a.snapshot.json
                                  +--> fixtures/sheets/fixture-template-b.snapshot.json

fixtures/sheets/template-a.expected.json   <-- hand-written from TECH_SPEC §7.3 / TEST_SPEC §4
fixtures/sheets/template-b.expected.json   <-- hand-written (never produced by our parser)
```

- `scripts/xlsx-to-snapshot.mjs`（純 JS，路徑一律 `path.join`，以 `fileURLToPath(new URL('..', import.meta.url))` 取得 repo 根目錄）：
  1. 對 `template-a`、`template-b`：`new ExcelJS.Workbook().xlsx.readFile(xlsx)`。
  2. 每張工作表（依活頁簿順序）：`sheetId` 為工作表在活頁簿中的索引（第一張為 0，模擬 Google 第一張工作表的 gid）、`title` 為工作表名稱。
  3. `values`：逐格轉成字串，模擬 Google `FORMATTED_VALUE` —— 合併範圍中**非左上角**的儲存格一律 `''`（exceljs 對這些格會回傳左上角的值，必須排除）；數值 → `String(n)`（`1.0` → `'1'`）；字串原樣（不 trim）；rich text 串接各段文字；公式取結果；其他空值 → `''`。每列去掉尾端空格、整體去掉尾端空列；以 A1 為原點（前面補 `''`／`[]`）。
  4. `merges`：讀 `worksheet.model.merges`（如 `'B5:B6'`），轉為 0-based、end 不含的 `GridRange`（`B5:B6` → `{ sheetId, startRowIndex: 4, endRowIndex: 6, startColumnIndex: 1, endColumnIndex: 2 }`），依 (startRowIndex, startColumnIndex) 排序。
  5. `spreadsheetId` 為 `fixture-template-a`／`fixture-template-b`（與檔名、id 一致）。
  6. 以 `JSON.stringify(snapshot, null, 2) + '\n'` 寫出（LF），輸出固定，可重複執行。
- 根目錄 `package.json` 新增 `"fixtures": "node scripts/xlsx-to-snapshot.mjs"`，`exceljs` 列為根目錄 devDependency；產物 commit 進 repo，測試與 E2E 不需要執行腳本。
- `*.expected.json` 依上方 Context 的結構表與 §7.3 手寫：`{ sheetTitle: '學習單', headerRow: 3, numberCol: 1, answerCol: 6, questions: [...], warnings: [] }`。範例 A：第 1 題 slots G5（row 4，prefix／originalValue `（1）`）、G6（row 5，`（2）`），第 2 題 G8（row 7）、G9（row 8），第 3 題 G11（row 10，`''`），第 4 題 G13（row 12，`''`）；範例 B：第 1～6 題單題，row 4、6、8、10、12、14，col 6，prefix 與 originalValue 皆 `''`，subNo 1。
- `server/test/helpers/fixtures.ts`（TEST_SPEC §3）：以 `path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../fixtures/sheets')` 為資料夾；`loadSnapshot(name)` 讀 `fixture-${name}.snapshot.json`（Open Question 1）、`loadExpected(name)` 讀 `${name}.expected.json`，皆回深拷貝；`shiftGrid`、`removeMerges`、`setCell`（A1 → row/col，必要時延長列）、`prependSheet` 皆回新物件、不修改輸入、不寫檔。
- `makeTestService`：預設 `snapshots = { 'fixture-template-a': loadSnapshot('template-a'), 'fixture-template-b': loadSnapshot('template-b') }`（§14.1 補充）。001 既有測試不受影響（它們不讀試算表）。

### D9. 前端

- `api.ts`：新增 `importSheet(token, sessionId, spreadsheet): Promise<{ view: TeacherView; summary: ImportSummary }>`。
- `useTeacher.importSheet(spreadsheet): Promise<ImportSummary>`：`busy` 為 true 時直接 reject（不呼叫 API）；設定 `busy`，成功時 `setView(view)` 並回傳 `summary`；失敗時設定 `error` 並 reject（讓 ImportForm 判斷 HEADER_NOT_FOUND）。
- `ImportForm`（props：`busy`、`onImport(spreadsheet) => Promise<ImportSummary>`、`initialValue`）：內部 `importing` 狀態；`import-submit` disabled 條件為 `input.trim() === '' || busy || importing`，`importing` 時文字為「匯入中…」並在送出開始時同步設為 true（避免連點產生第二次呼叫）；錯誤碼為 `HEADER_NOT_FOUND` 時顯示格式說明卡。
- `ImportSummary`（props：`summary`、`questions: QuestionInfo[]`）：純顯示元件。

## 契約擴充（不改名）

以下只新增選填欄位或新函式，TECH_SPEC 既有的型別欄位、函式簽名、API 路徑、事件、錯誤碼、`data-testid` 一律不改名、不刪除：

| 位置 | 擴充 | 理由 |
| --- | --- | --- |
| `SessionAggregate`（`server/src/domain/projections.ts`，TECH_SPEC §7.8） | 新增選填欄位 `importSummary?: ImportSummary \| null` | 讓 `projectTeacherView` 依 §14.1 字面填入 `TeacherView.importSummary`；選填，既有建立 aggregate 的程式與測試不需修改 |
| `AppDeps`（`server/src/app.ts`，001 design D12 定義） | 新增選填欄位 `devSheets?: FakeSheetsDev`（`getSnapshot`、`reset`） | 只有 fake 模式提供時才掛載 §8.4 的 devRoutes |
| `createFakeGateway(dir)` 回傳值 | `SheetsGateway` 之外另有 `getSnapshot(id)`、`reset(id)` | §7.4 規定 fake gateway 提供 `getSnapshot`；`reset` 供 §8.4 reset 路由 |
| `config.ts` | 新增 `createSheetsGateway(config)` | §14.1「config.ts 依 SHEETS_MODE 組裝 gateway」（D4） |
| `Repo` | 新增 D5 的方法 | repo 方法不屬於 TECH_SPEC 契約 |

`createSocketBroadcaster(io, load, clock)`、`realtime/socket.ts`、`SessionService` 的公開方法簽名皆不變。

## UI

對應 `docs/ui/UI_SPEC.md` §4.2、§4.3、§5.2、§7 與設計稿 E3、T2、E4、S2：

| 畫面／狀態 | 來源 | 本 change 的呈現 |
| --- | --- | --- |
| 準備中（SETUP） | §4.2、E3 | 控制列文字維持 001（「請先匯入 Guided Notes」＋說明）；左欄改為**匯入卡（強調邊框）**＋設定卡；右欄房間碼大卡、組別卡 |
| 匯入中 | §4.3、E3 | `import-input` 與 `import-submit` 停用；按鈕顯示轉圈 SVG＋「匯入中…」；下方小字「正在讀取試算表並辨識題目，請稍候。」 |
| 匯入成功／等待開始（READY） | §4.2、§4.3、§7、T2 | 控制列主標題「已匯入 {n} 題，等待學生加入」；匯入卡下方 `import-summary` 成功訊息框，第一行固定「偵測到 {questionCount} 題，其中 {groupCount} 題組（共 {subQuestionCount} 子題）、{singleCount} 單題」，數字包在 `import-question-count`、`import-group-count`；摘要讀自 `view.importSummary`（重新整理後仍顯示） |
| 警告 | §3 警告訊息、E4 B | 依序 `import-warning-{i}`，琥珀底、三角形 SVG，顯示伺服器的警告 message |
| READY 題號清單 | §4.3、T2 | 摘要框最下方每題一張白色小卡：「第 n 題」＋小字「題組 · （1）（2）」（取 `subLabels`）或「單題」 |
| 匯入失敗 | §4.3、E4 A／C | 匯入卡內 `error-banner`（文字依 §11）；`HEADER_NOT_FOUND` 時下方加「學習單需要的格式」說明：3 欄小表格（題號／題目／作答；示意第 1 題合併 2 列＝題組、作答格「（1）」「（2）」，第 2 題單題），再列 3 點規則（同一列要同時有「題號」與「作答」兩個表頭；題號欄填整數，題號格縱向合併多列＝題組；空白列與間隔列會自動略過） |
| 匯入框預填 | — | `import-input` 初始值為 `session.spreadsheetId`（有值時），使用者修改後以使用者輸入為準 |
| 學生等待開始 | §5.2、S2 上方深色卡 | `questions.length > 0` 時顯示深色提示卡：時鐘 SVG＋「等待老師開始」＋「共 n 題，開始後才能作答」；**不顯示** S2 下方的停用題目卡片（屬於 003 AnswerCard） |
| 學生尚無題目 | §5.2、E5 C | 維持 001：「老師尚未匯入題目」「題目匯入後會自動出現，不用重新整理」 |

- 匯入畫面不顯示 fake／google 模式提示（PRD §10、MA-09）。
- 設計稿 E4 B 的題號卡沒有「單題」字樣、與 UI_SPEC §4.3 文字不同；依 UI_SPEC 文字顯示「單題」。

## 測試策略

本 change 必須通過的 TEST_SPEC 測試 ID 與檔案位置（TEST_SPEC §2.1）：

| 測試 ID | 檔案 | 說明 |
| --- | --- | --- |
| UT-A1-01～07 | `server/test/sheets/a1.test.ts` | 純函式 |
| UT-PARSE-01～22 | `server/test/sheets/parser.test.ts` | 一律以 `fixtures.ts` 載入並變形，不在測試內手寫整份 snapshot；01、02 以 `toEqual(loadExpected(...))` 比對 |
| UT-GW-01、UT-GW-03 | `server/test/sheets/googleGateway.test.ts` | 以 mock 物件取代 `sheets_v4.Sheets`（`spreadsheets.get`、`spreadsheets.values.batchGet`），不連網；03 以 `{ response: { status } }` 與 `{ code }` 兩種錯誤形狀驗證 |
| UT-GW-04 | `server/test/sheets/fakeGateway.test.ts` | 以 repo 的 `fixtures/sheets` 為資料夾，與 `loadSnapshot('template-a')` 深度相等 |
| UT-SVC-IMPORT-01～06 | `server/test/services/session.import.test.ts` | `makeTestService()`；02 先以 `repo.db` 原生 SQL 插入一筆舊題目的草稿，再驗證重新匯入後已刪除；03 以 `repo.updateSession` 把 phase 設為 RUNNING（§14.1 補充）；05 以 `vi.spyOn(gateway, 'fetchSnapshot')` 驗證未被呼叫；06 以 `setCell` 改掉表頭的 snapshot 注入。**加做斷言**（只新增、不改動 TEST_SPEC 原有斷言）：01 另驗 `TeacherView.questions` 為第 1～4 題、第 1、2 題 `isGroup` 為 true 且 `subLabels` 為 `['（1）','（2）']`、第 3、4 題為 `['']`，`importSummary` 等於回傳的 summary，且 `broadcaster.calls` 恰新增 1 次、scope 為預設（對應 session-management 與 realtime-sync 的加做 Scenario）；04 另驗 `broadcaster.calls` 沒有新增（失敗不推播） |
| UT-PROJ-01 | `server/test/domain/projections.test.ts` | 三種 subLabels。**加做斷言**（只新增）：同一份 aggregate 呼叫 `projectTeamView`，`questions` 每一項的 key 集合恰為 `id`、`number`、`isGroup`、`subCount`、`subLabels`（不含 `state`、`windowEndsAt`、`winnerTeamId`）（對應 team-membership 的加做 Scenario） |
| UT-UI-IMPORT-01～04 | `client/test/components/ImportForm.test.tsx`（01、03、04）、`client/test/components/ImportSummary.test.tsx`（02） | 04 以未 resolve 的 Promise 模擬匯入中，連點後只呼叫一次，resolve 後恢復 |
| E2E-01、E2E-02 | `e2e/tests/import.spec.ts` | 01 以 `Date.now()` 量測 `import-submit` 點擊到 `import-summary` 可見 < 2000 ms；02 接著重新匯入 B |
| MA-01、MA-02、MA-09 | `docs/manual-test.md` | 人工驗收，附截圖 |

- 無測試 ID 的補充測試：`server/test/integration/import.it.test.ts`（匯入 API 200／422、老師 Socket 收到 READY；devRoutes 的 GET／reset 以 fake gateway 指向 fixtures 資料夾）、`client/test/pages/Play.test.tsx` 加做「共 4 題」斷言。
- 回歸：001 全部測試、`npm run lint`；`server/src/sheets/parser.ts` 覆蓋率 lines ≥ 95%、branches ≥ 90%。
- E2E 前置：依 TEST_SPEC §7 與 001 design Open Question 1 的決定，002 起**所有** E2E spec（含既有 `join.spec.ts` 的 E2E-03、E2E-18，以及新的 `import.spec.ts`）在開始前呼叫 `POST /api/dev/fake-sheets/fixture-template-a/reset`：`e2e/tests/helpers.ts` 新增 `resetFakeSheets(request)`（斷言 204），各 spec 以 `test.beforeEach` 呼叫（task 4.2）。
- E2E-01 以 `ensureSession` 取得活動：已有活動就沿用、沒有才建立（Open Question 9）。

## 跨平台

- 新增 npm script `"fixtures": "node scripts/xlsx-to-snapshot.mjs"`：只用 `node`，不設環境變數、不用 shell 專用指令，Windows PowerShell、macOS、Linux 皆可執行。
- 腳本、`fixtures.ts`、fakeGateway 的路徑一律以 `path.join`／`path.resolve` 與 `fileURLToPath(new URL(..., import.meta.url))` 組合（專案為 ESM，不使用 `__dirname`）。
- fixtures 檔以 UTF-8、LF 寫出（`.gitattributes` 已設定）；fakeGateway 以 `fs.readFileSync(file, 'utf8')` 讀取。
- `SHEETS_MODE`、`FAKE_SHEETS_DIR` 仍由 `.env`（`process.loadEnvFile`）或 Playwright `webServer.env` 提供，不在 npm scripts 中設定。
- 新增套件 `googleapis`、`exceljs` 皆為純 JS，不含原生 `.node` 模組。

## Risks / Trade-offs

- [exceljs 對合併範圍中非左上角的儲存格回傳左上角的值] → 腳本以合併清單判斷並輸出 `''`；`template-a.expected.json` 手寫，若 snapshot 錯誤 UT-PARSE-01 會失敗而不是被掩蓋。
- [Google 回傳省略 0 值欄位、或沒有 `values`] → googleGateway 正規化時全部補預設值，UT-GW-01 以缺欄位的 mock 驗證。
- [匯入的 `await` 期間活動被其他請求改變 phase] → 交易內再次 `assertPhase`。
- [`busy` 為所有老師動作共用，可能在儲存設定時也停用匯入] → 符合 TECH_SPEC §10.4（busy 時停用），但「匯入中…」文字只在 ImportForm 自己的 `importing` 為 true 時顯示。
- [`SessionAggregate` 新增欄位可能影響既有建立 aggregate 的測試] → 欄位為選填，缺少時 `projectTeacherView` 回 null，與 001 行為相同；REST 與 Socket 都經由 `loadAggregate` → `projectTeacherView`，不會不一致。

## Migration Plan

- 不需資料遷移：questions、answer_slots、`sessions.import_summary` 在 001 的 schema 已存在。
- 既有 `.env` 不需修改；`SHEETS_MODE` 預設 `fake`。

## Open Questions

1. **fixture snapshot 檔名（已決定，偏離文件字面）**
   - 出處：TECH_SPEC §7.4（第 502 行）規定 fakeGateway 讀 `${FAKE_SHEETS_DIR}/${id}.snapshot.json`，而範例 id 為 `fixture-template-a`（PRD §10、TEST_SPEC §3 makeTestService、UT-GW-04、§7 E2E、MA-09）；但 TECH_SPEC §2（第 85–86 行）與 TEST_SPEC §4（第 150、152 行）寫的檔名為 `template-a.snapshot.json`。
   - 決定（使用者已確認，A 案）：snapshot 檔為 `fixtures/sheets/fixture-template-a.snapshot.json`、`fixture-template-b.snapshot.json`；fakeGateway 完全依 §7.4，不做前綴轉換；xlsx 與 `*.expected.json` 維持 `template-*` 原名；`loadSnapshot('template-a'|'template-b')` 簽名不變，內部讀 `fixture-template-*.snapshot.json`；makeTestService 預設 key 為 `fixture-template-a`／`fixture-template-b`。
   - 理由：§7.4 是行為規格、id 是對外契約；兩案測試皆可通過，A 案只偏離檔名描述。
   - 後續：於 `docs/test-report.md`「待釐清」記錄（影響 UT-GW-04、E2E-01、E2E-02）。
2. **devRoutes 的權限與「尚未讀過」的 id**（§8.4 未規定）：預設不需 token；GET 尚未讀過的 id 時先從 fixture 載入，檔案不存在回 404 `SHEETS_NOT_FOUND`。
3. **後備規則的前綴**（§7.3 第 5 步只寫全形「（1）」，第 6 步與 PRD §9 接受全形與半形）：預設與第 6 步使用同一個正規式，全形、半形皆可觸發。
4. **警告 message 文字**（§4 只定義 code）：預設依設計稿 E4 B 的句型由伺服器產生（見 D2）；前端直接顯示 message。
5. **`DUPLICATE_QUESTION_NUMBER` 的訊息**：伺服器 message 含重複題號（§7.3 第 9 步）；前端依 TECH_SPEC §10.6 以錯誤碼顯示 §11 文字「題號重複」，與設計稿 E4 B 註記一致。
6. **組裝 gateway 的位置**（§14.1 寫 config.ts、§7.4 寫 index.ts）：依 D4，`config.ts` 提供 `createSheetsGateway`，由 `index.ts` 呼叫。
7. **UT-SVC-IMPORT-02 的草稿**：drafts repo 屬於 003；測試以 `repo.db` 原生 SQL 插入草稿，刪除依賴 schema 的 `ON DELETE CASCADE`。
8. **學生等待提示卡（已確認接受，超出 §14.1 002 列 FE 範圍）**
   - 出處：TECH_SPEC §14.1 第 2 列 [FE] 只列 ImportForm、ImportSummary、`useTeacher.importSheet`、TeacherDashboard READY 畫面，沒有 Play 頁。
   - 保留理由：UI_SPEC §5.2「等待開始」畫面與設計稿 S2 上方的深色提示卡；人工驗收 UI-002-05 要求匯入後學生頁顯示「等待老師開始，共 n 題」。另外 001 的 `/play` 固定顯示「老師尚未匯入題目」，匯入後若不調整會顯示錯誤的訊息。
   - 範圍：只做提示卡（時鐘圖示＋「等待老師開始」＋「共 n 題，開始後才能作答」）；S2 下方的作答卡（停用的輸入框與送出按鈕）屬於 003 的 AnswerCard，本次不做。
9. **E2E-01 使用 `ensureSession`**：系統同一時間只有一個活動，E2E-03 等先執行的 spec 可能已建立活動，因此已有活動就沿用、沒有才建立；驗證的重點（匯入摘要與題號清單）不變。
10. **`import-warning-{i}` 的編號起點（已決定，使用者已確認）**
    - 出處：TECH_SPEC §10.4、UI_SPEC §4.3 只寫 `import-warning-{i}`「依序列出」，未規定 `{i}` 從 0 或 1 開始；TEST_SPEC 沒有任何案例依賴此編號。
    - 決定：從 **0** 開始，即 `ImportSummary.warnings` 的陣列索引（第一個警告為 `import-warning-0`）。
    - 理由：沿用 JavaScript 陣列索引慣例；`{i}` 與其他以 `{index}`（組序）、`{qNumber}`（題號）命名的 testid 不同，並非業務上的編號；沒有測試依賴。
    - 後續：於 `docs/test-report.md`「待釐清」記錄（Q-8）。
