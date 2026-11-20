# Design

## Context

004 建立在 001、002、003 已歸檔的功能之上。現有核心資料包含 `Session`、`Question`、`AnswerSlot`、`Submission`、排名投影與 `Results`，但沒有最終匯出／判錯的服務實作。契約型別、API 路徑、data-testid、錯誤碼與階段規則以 `docs/TECH_SPEC.md` 為準。

## Goals / Non-Goals

**Goals:**

- 實作人工判錯與依既有順位遞補。
- 實作動態定位的試算表寫回與原始值還原。
- 實作安全且可重現的 CSV 匯出。
- 補齊老師 ENDED、學生 ENDED 與 rejected 作答卡的可觀察 UI。
- 保持 001～003 的既有 API、型別、Socket 隔離與測試通過。

**Non-Goals:**

- 不實作自動批改、計分板、倒數介面、活動回放或對外部署。
- 不提前實作未列於 004 的後續 change。
- 不修改 001～003 已完成的共享契約名稱；新增內容不得改名既有介面。

## Decisions

### 判錯遞補

- `rejectWinner(sessionId, questionId)` 必須先通過 `assertPhase(..., 'rejectWinner')`，再確認題目屬於活動且目前存在得主。
- 以現有排名資料取得得主 submission；將其 `status` 設為 `rejected`，原得主分數在投影中自動扣 1。
- 候選只取該題 `status=active` 的送出，依既有 `orderKey` 排序；排除 withdrawn、已 rejected 與未結算項目。
- 第一位候選成為得主並增加 1 分；若無候選，該題 winner 為 `null`。
- 被判錯組再次送出同題仍受唯一性規則阻擋，回 `ALREADY_SUBMITTED`。
- 成功後只呼叫一次 `broadcaster.publish(sessionId)`，範圍為老師與全部組，讓老師和學生收到最新結果。

### 寫回試算表

- 純函式 `buildExportWrites(slots, questions, winners)` 對每個有得主的題目逐 slot 建立 `CellWrite`：
  - 題組：`slot.prefix + winner.answers[subNo - 1]`
  - 單題且 `prefix=''`：直接使用答案本身
- 無得主題目不產生寫入。
- 最終排序依 `sheetTitle、row、col`，不得依陣列輸入順序或寫死儲存格。
- `buildRestoreWrites(slots)` 對每個 slot 回傳 `{ sheetTitle, a1, value: originalValue }`。

### Google Gateway 與 Fake Gateway

- `googleGateway.writeCells(spreadsheetId, writes)` 呼叫：
  - `spreadsheets.values.batchUpdate`
  - `valueInputOption: 'RAW'`
  - `data` 將每筆轉為 `{ range: rangeA1(sheetTitle, a1), values: [[value]] }`
- Google HTTP 錯誤維持既有對照：
  - 403 → `SHEETS_PERMISSION_DENIED`
  - 404 → `SHEETS_NOT_FOUND`
  - 其他 → `SHEETS_ERROR`
- fake Gateway 的記憑副本是來源真實值；寫入後修改副本並以 `path.join(data/fake-sheets, '${id}.json')` 保存，目錄不存在時建立。
- fake snapshot 檔只從 `FAKE_SHEETS_DIR/<id>.snapshot.json` 初次載入；reset 重載 fixture；id 僅允許 `/^[A-Za-z0-9_-]+$/`。

### CSV

- `buildResultsCsv(rows)` 固定：
  - UTF-8 BOM `﻿`
  - 表頭：`題號,子題,組別,送出者,答案,伺服器時間,順位,狀態,是否得主`
  - 換行與列尾都使用 `\r\n`
- `serverTime` 使用 Asia/Taipei，格式 `YYYY-MM-DDTHH:mm:ss.SSS+08:00`。
- status 映射：`active→有效`、`withdrawn→已撤回`、`rejected→判錯`。
- RFC 4180：
  - 含 `,`、`"`、`\r`、`\n` 時以雙引號包住
  - 雙引號轉成 `""`
- 防公式注入：
  - 欄位開頭為 `=`、`+`、`-`、`@` 時前面加 `'`
- `buildCsvRows(agg)` 展開題組為子題列並包含所有送出；排序為題號升冪、順位升冪（null 最後再依 serverTime）、子題升冪。
- HTTP 回應：
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="results-<roomCode>-r<round>.csv"`

### 前端與介面

- `useTeacher` 新增 `rejectWinner(questionId)`、`exportToSheet()`、`restoreSheet()`、`downloadCsv()`；沿用既有 `busy/error` 與 `setView` 行為。
- `TeacherDashboard` 在 `ENDED` 顯示：
  - 分數區
  - `<ResultsTable view={view}>`
  - `<ExportPanel>`
- `ResultsTable` 使用：
  - `results-table`
  - `result-winner-{qNumber}`
  - `btn-reject-{qNumber}`
  - `score-{teamIndex}`
- 無得主時判錯按鈕停用；分數區不顯示名次文字，依 `Results.scores` 排序。
- `ExportPanel` 使用：
  - `btn-export-sheet`
  - `btn-restore-sheet`
  - `btn-download-csv`
  - `export-result`
- `StudentResults` 使用：
  - `student-results`
  - `student-result-{qNumber}`
- `AnswerCard` 補上 `submission.status==='rejected'`：
  - 顯示「老師判定此答案錯誤」
  - 輸入停用、答案刪除線效果
  - 不可再送出
- `Play` 在 `ENDED` 不渲染 AnswerCard，改渲染 StudentResults。
- UI 對應：
  - UI_SPEC §4.8 結果、分數與匯出卡
  - UI_SPEC §5.3 rejected 狀態
  - UI_SPEC §5.4 學生結果卡
  - UI_SPEC §8 決策：判錯入口只在結果表；分數只依排序不顯示名次

## Risks / Trade-offs

- [判錯後分數變動] → 所有分數以 submission status 與得主投影即時重算，CSV 與 UI 不另存分數。
- [試算表批次寫入部分失敗] → 由 gateway 回傳單一失敗錯誤碼；不建立本地成功狀態，結果仍以伺服器快照為準。
- [CSV 公式注入] → 所有欄位採同一 escape/公式防護邏輯，不只處理答案欄。
- [Fake/Google 實作差異] → 共用 `SheetsGateway.writeCells` 合約與純函式產出的 `CellWrite[]`。
- [既有 266／12 或交接基線差異] → 以實際測試執行結果回報，不預先宣稱不存在的既有通過數。

## Migration Plan

- 不修改資料庫 schema。
- 不改 001～003 已存在的 REST 路徑或型別名稱。
- 新增 004 路由後，既有 teacher auth middleware 仍先驗證。
- 不部署外部相依；fake／google gateway 只依既有設定選擇。

## UI

- 老師 ENDED：分數區、`results-table`、操作、`ExportPanel`。
- 學生 ENDED：`student-results`、逐題 `student-result-{qNumber}`。
- RUNNING rejected：在本組 AnswerCard 顯示判錯訊息，不洩漏其它組資料。
- 固定文案與 `data-testid` 依 `docs/ui/UI_SPEC.md` §4.8、§5.3、§5.4 與 TECH_SPEC §10.4。

## 測試策略

- Unit：
  - `UT-EXP-01`～`04`：`server/test/sheets/exporter.test.ts`
  - `UT-CSV-01`～`07`：`server/test/export/csv.test.ts`
  - `UT-GW-02`、`UT-GW-05`：既有 gateway test
  - `UT-PROJ-09`：`server/test/domain/projections.test.ts`
  - `UT-SVC-REJ-01`～`06`：service test
  - `UT-SVC-EXPORT-01`～`06`：service test
  - `UT-UI-RES-01`～`02`、`UT-UI-EXP-01`：component test
  - `UT-UI-CARD-06`、`UT-UI-PLAY-03`：Play/component test
- Integration：
  - `IT-FLOW-01`
  - `IT-CSV-01`
  - `IT-VIS-02`
- E2E：
  - `E2E-12`～`E2E-17`
- 每個 E2E 必須自行準備前置 session、匯入、加入、送出／結束狀態，不依賴另一案例殘留。
- 回歸：全部既有 unit／integration／E2E；不得刪除、放寬、skip 或 only。
- Coverage：
  - 全專案 Lines ≥80%、Branches ≥75%
  - `server/src/domain/**` Lines ≥95%、Branches ≥90%
  - `server/src/sheets/exporter.ts` Lines ≥95%、Branches ≥90%
  - `server/src/export/**` Lines ≥95%、Branches ≥90%
  - `server/src/services/**` Lines ≥90%、Branches ≥85%
  - `shared/src/**` Lines ≥90%、Branches ≥85%

## 跨平台

- 所有路徑組合使用 `path.join`／`path.resolve`。
- fake sheet 輸出目錄由 Node 程式建立，不使用 shell `rm/cp/mv` 或 Unix 專用環境變數語法。
- E2E 環境固定於 Playwright `webServer.env` 設定 `SHEETS_MODE=fake`、`DB_PATH=:memory:`、`PORT=3100`、`TEACHER_PASSWORD=e2e-pass`。
- Windows 使用既有 `npm.cmd run test:e2e -- -g "E2E-12"` 的參數方式；macOS／Linux 可直接使用 npm script。

## Open Questions

無。Explore 結論與規格已足以決定核心行為。
