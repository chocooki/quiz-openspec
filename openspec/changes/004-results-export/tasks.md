# Tasks

> 每個 task 結尾括號註明要讓哪些 TEST_SPEC 測試 ID 通過。測試與產品程式在同一個 task 完成；最終群組負責整合回歸、E2E、覆蓋率與文件。

## 1. 後端純函式與 Gateway

- [x] 1.1 實作 `server/src/sheets/exporter.ts` 的 `buildExportWrites` 與 `buildRestoreWrites`，並撰寫 `server/test/sheets/exporter.test.ts` 驗證題組前綴、單題、無得主與還原原始值（UT-EXP-01～UT-EXP-04）
- [x] 1.2 實作 `server/src/export/csv.ts` 的 `buildResultsCsv`，包含 BOM、固定表頭、`\r\n`、Asia/Taipei、RFC 4180 跳脫、公式注入防護與狀態映射，撰寫 CSV 單元測試（UT-CSV-01～UT-CSV-06）
- [x] 1.3 擴充 `server/src/domain/projections.ts` 的 `buildCsvRows`，驗證題組展開、打亂輸入排序、題號／rank／subNo 排序規則並涵蓋 withdrawn（UT-PROJ-09、UT-CSV-07）
- [x] 1.4 完成 `server/src/sheets/googleGateway.ts` 的 `writeCells`，使用 `valueInputOption='RAW'` 與動態 `rangeA1`，撥接 mock Sheets client 並驗證批次更新與錯誤對照（UT-GW-02）
- [x] 1.5 完成 `server/src/sheets/fakeGateway.ts` 的 `writeCells`，更新記憑 snapshot、寫入 `data/fake-sheets/${id}.json`、保留 reset 行為並撰寫測試（UT-GW-05）
- [x] 1.6 執行純函式與 gateway 的 targeted tests，確認 `exporter.ts`、`export/**` 覆蓋率門檻可達且沒有破壞既有 gateway parser 行為（UT-EXP-01～04、UT-CSV-01～07、UT-GW-02、UT-GW-05、UT-PROJ-09）

## 2. 後端 Service 與 HTTP 路由

- [ ] 2.1 實作 `SessionService.rejectWinner`：驗證階段、題目與得主、將原得主設為 rejected、扣／加分並遞補下一個 active 送出，成功後依 §9.3 推播；撰寫服務測試（UT-SVC-REJ-01～UT-SVC-REJ-05）
- [ ] 2.2 補齊判錯後匯出案例：驗證 ENDED 判錯後使用遞補者答案，不用原得主答案（UT-SVC-REJ-06）
- [ ] 2.3 實作 `SessionService.exportToSheet` 與 `restoreSheet`，只依動態 slots 與兩個 gateway 實作建立 `CellWrite[]`，並保持階段與錯誤碼契約（UT-SVC-EXPORT-01～UT-SVC-EXPORT-03、UT-SVC-EXPORT-06）
- [ ] 2.4 實作 `SessionService.exportCsv`，驗證 ENDED/RUNNING 階段、BOM 與送出子題列數（UT-SVC-EXPORT-04～UT-SVC-EXPORT-05）
- [ ] 2.5 在 `server/src/http/teacherRoutes.ts` 新增四條 004 HTTP 路由，成功／錯誤回應與 teacher token 驗證符合 §8.1；撰寫或更新路由整合測試（UT-SVC-REJ-01～06、UT-SVC-EXPORT-01～06）
- [ ] 2.6 確認 `rejectWinner` 成功後推播老師與全部組，`export`／`restore`／`csv` 不推播；維持既有 submit／withdraw 等範圍規則（IT-VIS-02、IT-FLOW-01）

## 3. 前端

- [ ] 3.1 擴充 `client/src/api.ts` 的判錯、寫回、還原與 CSV 下載函式；下載回應沿用附件檔名，錯誤仍交由既有 `ApiError` 與 error banner 處理（UT-UI-EXP-01、IT-CSV-01）
- [ ] 3.2 擴充 `client/src/hooks/useTeacher.ts` 的 `rejectWinner`、`exportToSheet`、`restoreSheet`、`downloadCsv`，保持 busy/error/view 更新模式（UT-UI-RES-02、UT-UI-EXP-01）
- [ ] 3.3 新增 `ResultsTable`，顯示分數、得主、答案、排名、判錯按鈕與正確 data-testid；無得主題目顯示「無」且停用判錯（UT-UI-RES-01～UT-UI-RES-02）
- [ ] 3.4 新增 `ExportPanel`，提供寫回、還原、CSV 按鈕及 `已寫回 n 格`／`已還原 n 格`／下載結果；撰寫元件測試（UT-UI-EXP-01）
- [ ] 3.5 新增 `StudentResults`，顯示本組成績、逐題得主、順位與判錯／未送出文字，並掛上 `student-results`、`student-result-{qNumber}`（UT-UI-PLAY-03）
- [ ] 3.6 補齊 `AnswerCard` 的 rejected 狀態：顯示「老師判定此答案錯誤」、停用輸入與送出、答案刪除線效果（UT-UI-CARD-06）
- [ ] 3.7 修改 `Play` 的 ENDED 分支：隱藏 AnswerCard、顯示 StudentResults；不洩漏其他組資料，保持 ENDED `results` 投影（UT-UI-PLAY-03、IT-VIS-02）
- [ ] 3.8 修改 `TeacherDashboard` 的 ENDED 分支：顯示分數區、ResultsTable 與 ExportPanel，不顯示名次文字，只依 `Results.scores` 排序（UT-UI-RES-01～02、UT-UI-EXP-01、E2E-12）
- [ ] 3.9 執行前端 targeted tests 與 `tsc --noEmit -p client`，確認既有 001～003 UI 測試無回歸（UT-UI-RES-01～02、UT-UI-EXP-01、UT-UI-CARD-06、UT-UI-PLAY-03）

## 4. 整合測試、E2E 與最終驗證

- [ ] 4.1 新增／更新整合測試 `IT-FLOW-01`：登入→建立→匯入 A→加入→送出→結束→查詢→匯出→驗證 fake sheet 與 CSV，並確保所有步驟狀態碼正確（IT-FLOW-01）
- [ ] 4.2 新增 CSV HTTP 整合測試，驗證 `Content-Type`、`Content-Disposition` 的房間碼與 round（IT-CSV-01）
- [ ] 4.3 新增學生資訊隔離整合回歸，驗證老師 end 後其他組收到含答案的 `team:state.results`（IT-VIS-02）
- [ ] 4.4 撰寫 `E2E-12`，每個 spec 自行準備完成一輪所需 session／匯入／加入／送出／結束，驗證學生與老師 ENDED 畫面（E2E-12）
- [ ] 4.5 撰寫 `E2E-13`，獨立準備第 3 題得主與第二名，驗證判錯後遞補及學生結果同步（E2E-13）
- [ ] 4.6 撰寫 `E2E-14`，獨立準備 fixture A 的得主並驗證 fake sheet 前綴、答案與未變儲存格（E2E-14）
- [ ] 4.7 撰寫 `E2E-15`，獨立寫回後按還原並驗證 fake sheet 與 fixture 完全相同（E2E-15）
- [ ] 4.8 撰寫 `E2E-16`，下載 CSV 並驗證 BOM、列數、headers 與結果內容（E2E-16）
- [ ] 4.9 撰寫 `E2E-17`，驗證 ENDED reset 回 READY、學生送出狀態清空且組別保留（E2E-17）
- [ ] 4.10 執行單案例與完整 E2E：至少驗證 `npm run test:e2e -- -g "E2E-12"` 到 `"E2E-17"` 可個別通過，並執行完整 `npm run test:e2e`（E2E-12～E2E-17）
- [ ] 4.11 執行 `npm test`、`npm run test:coverage`、`npm run lint` 並全部通過；確認覆蓋率與既有 001～003 測試無回歸（全部 004 UT、IT 與最終回歸）
- [ ] 4.12 更新 `README.md`「功能清單」加入人工判錯、試算表寫回／還原、CSV 匯出；更新「如何執行」與結果匯出說明（無測試 ID）
- [ ] 4.13 完成人工驗收 MA-03～MA-08 的可用性與文件一致性檢查；有真實 Google 帳號操作項目時記錄於 `docs/manual-test.md`（MA-03～MA-08）

## Workflow follow-up

- 實作完成後執行 `/openspec-verify-change`；通過後可依流程 sync specs，再由使用者決定是否封存。
