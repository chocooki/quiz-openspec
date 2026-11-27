# 測試報告 2026-11-27 3a678da

執行範圍：全專案 unit、integration、coverage、lint 與 E2E。環境：Node.js v24.22.0、npm 11.19.1、Vitest 2.1.9；E2E 使用 Playwright 的 Microsoft Edge `msedge` channel。

## 摘要

| 層級 | 案例數 | 通過 | 失敗 | 略過 |
|---|---:|---:|---:|---:|
| UT | 279 | 279 | 0 | 0 |
| IT | 24 | 24 | 0 | 0 |
| E2E | 18 | 18 | 0 | 0 |
| MA | 9 | 3 | 0 | 0 |

MA 的 6 項未執行不計為「略過」：MA-03～MA-08 仍待人工驗收。MA-01、MA-02、MA-09 的通過狀態依 [manual-test.md](./manual-test.md) 既有紀錄；該紀錄註明 MA-01、MA-02、MA-09 的截圖仍待補。

- `npm test`：39 個 test files、303 個 tests 全部通過（UT 279、IT 24）；Vitest 執行時間 1.94 秒。
- `npm run test:coverage`：39 個 test files、303 個 tests 全部通過，所有設定門檻達標；Vitest 執行時間 2.11 秒。
- `npm run lint`：ESLint 與 shared、server、client、e2e 四個 workspace 的 `tsc --noEmit` 全部通過；指令沒有輸出執行時間。
- `npm run test:e2e`：18／18 通過，0 失敗；Playwright 執行時間 51.5 秒。
- 測試檔未找到 `.skip`、`.only`、`.todo` 或 `test.fixme`。

## 覆蓋率

`npm run test:coverage` 使用 v8；以下為本次實際輸出的 Lines／Branches。門檻依 `vitest.config.ts` 的 `coverage.thresholds`。

| 範圍 | Lines | Branches | 門檻 | 結果 |
|---|---:|---:|---|---|
| 全專案 | 88.56% | 88.81% | ≥ 80% ／ ≥ 75% | 通過 |
| `server/src/domain/**` | 100% | 93.75% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/sheets/parser.ts` | 100% | 100% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/sheets/exporter.ts` | 100% | 90.90% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/export/**`（`csv.ts`） | 100% | 100% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/services/**` | 99.42% | 94.02% | ≥ 90% ／ ≥ 85% | 通過 |
| `shared/src/**` | 94.64% | 89.65% | ≥ 90% ／ ≥ 85% | 通過 |

### 覆蓋率排除清單與原因

`vitest.config.ts` 設定 `include` 為 `shared/src/**`、`server/src/**`、`client/src/**`，`coverage.exclude` 明確排除：

| 排除項目 | 原因 |
|---|---|
| `server/src/index.ts` | 啟動程式，負責讀取設定、組裝依賴與啟動 listener；依 README 不計入覆蓋率。 |
| `client/src/main.tsx` | React 掛載進入點；依 README 不計入覆蓋率。 |
| `**/test/**` | 測試檔與測試替身本身不屬產品程式覆蓋率。 |
| `**/*.d.ts` | TypeScript 宣告檔不含需執行的程式邏輯。 |

另依 README 與 `server/src/config.ts` 中 `/* v8 ignore start/stop */` 標記，`createSheetsGateway` 建立 Google client 的程式區段需真實服務帳號金鑰，故由 v8 忽略標記排除並列入 MA-01、MA-02 人工驗收。**這個區段不是 `coverage.exclude` 的 glob 項目**。README 亦提到 Google gateway 的實際網路呼叫可排除，但目前 `vitest.config.ts` 沒有排除 `googleGateway.ts`；本次該檔仍納入計算，實際為 Lines 100%、Branches 84%。

## 追溯矩陣結果（§10 每列 通過/失敗）

自動化案例均依本次測試輸出判定；MA 狀態依 [manual-test.md](./manual-test.md) 記錄。`—` 表示 TEST_SPEC §10 該欄未列案例。

| 需求 | Unit test | Integration | E2E／手動 | 結果 |
|---|---|---|---|---|
| FR-01 匯入、辨識題號 | UT-A1-05～07、UT-PARSE-01～22、UT-SVC-IMPORT-01～06、UT-UI-IMPORT-01～04 | IT-FLOW-01 | E2E-01、E2E-02、MA-02、MA-09 | 自動化通過；MA-02、MA-09 記錄通過 |
| FR-02 只以題號表示 | UT-PROJ-01、UT-PARSE-01 | IT-FLOW-01 | E2E-01 | 通過 |
| FR-03 開始／結束 | UT-PHASE-01～03、UT-SVC-PHASE-01～05、UT-UI-CTRL-01 | IT-SYNC-01 | E2E-05、E2E-12、E2E-17 | 通過 |
| FR-04 老師即時狀態 | UT-PROJ-02、03、10、UT-UI-GRID-01～02、UT-BC-01 | IT-RT-01、IT-PERF-01 | E2E-07 | 通過 |
| FR-05 老師看結果 | UT-RANK-01～09、UT-PROJ-08、UT-UI-RES-01 | IT-FLOW-01 | E2E-12 | 通過 |
| FR-06 寫回原檔 | UT-EXP-01～04、UT-GW-01～05、UT-SVC-EXPORT-01～03、06、UT-UI-EXP-01 | IT-FLOW-01 | E2E-14、E2E-15、MA-03、MA-04 | 自動化通過；MA-03、MA-04 待驗收 |
| FR-07 開始後才能作答 | UT-PHASE-01、UT-SVC-SUB-01、UT-SVC-DRAFT-02、UT-UI-CARD-01 | IT-PHASE-01 | E2E-04 | 通過 |
| FR-08 以組為單位 | UT-SVC-SUB-04、UT-SVC-DRAFT-01～06、UT-REPO-03～04 | IT-CONC-01 | E2E-06 | 通過 |
| FR-09 學生看結果 | UT-PROJ-06、UT-UI-PLAY-03 | IT-VIS-02 | E2E-12 | 通過 |
| FR-10 結束前看不到他組 | UT-PROJ-04、05、UT-BC-03、UT-SVC-DRAFT-01 | IT-VIS-01 | E2E-06、E2E-07 | 通過 |
| FR-11 最快者得分 | UT-RANK-01～04、UT-SVC-SUB-02、03、08、09 | IT-CONC-01 | E2E-07 | 通過 |
| FR-12 階段同步 | UT-SVC-PHASE-02、UT-BC-01、UT-UI-PHASE-01 | IT-SYNC-01、IT-RECON-02 | E2E-05 | 通過 |
| E1 題組 | UT-PARSE-01、05、12～15、UT-VAL-10、UT-SVC-SUB-06、UT-UI-CARD-02 | IT-FLOW-01 | E2E-08 | 通過 |
| E2 CSV | UT-CSV-01～07、UT-PROJ-09、UT-SVC-EXPORT-04～05 | IT-CSV-01 | E2E-16 | 通過 |
| E3 公平機制 | UT-SETTLE-01～06、UT-SVC-FAIR-01～10、UT-SVC-PHASE-03、UT-UI-SET-01 | IT-RESTART-01 | E2E-11 | 通過 |
| E4 撤回 | UT-SVC-WD-01～06、UT-PROJ-07、UT-RANK-04、UT-UI-CARD-04～05 | IT-FLOW-01 | E2E-09 | 通過 |
| E5 人工判錯 | UT-SVC-REJ-01～06、UT-RANK-05、09、UT-UI-RES-02、UT-UI-CARD-06 | IT-FLOW-01 | E2E-13 | 通過 |
| E7 斷線重連 | UT-SVC-JOIN-08、UT-SVC-RECOVER-01～03、UT-UI-STORE-01～03、UT-UI-PLAY-01～02、UT-UI-JOIN-05～06 | IT-RECON-01～02、IT-ONLINE-01、IT-RESTART-01 | E2E-10、E2E-18 | 通過 |
| 身分（房間碼＋組別＋暱稱） | UT-VAL-01～06、12～13、UT-SVC-JOIN-01～07、09～10、UT-AUTH-01～04、UT-UI-JOIN-01～04 | IT-AUTH-01～03 | E2E-03 | 通過 |
| 老師管理頁（PRD §5.1 步驟 1–2：登出、單一活動） | UT-UI-DASH-01～03 | — | — | UT 通過；未達 §8.1(3) 的 IT/E2E 要求 |
| 錯誤處理 | UT-ERR-01～02、UT-UI-MSG-01 | IT-VAL-01 | MA-05 | 自動化通過；MA-05 待驗收 |

## 缺陷（DEF-*）

本次自動化測試未發現測試失敗；未新增 DEF-* 紀錄。

## 待釐清（Q-*）

### Q-01 §8.1(3) 與 §10「老師管理頁」追溯列的驗收證據不一致

- 相關條文：TEST_SPEC §8.1 第 3 點要求追溯矩陣「每列至少 1 個 UT 與 1 個 IT 或 E2E」；§10「老師管理頁」列只有 UT-UI-DASH-01～03，Integration 與 E2E 均為 `—`。
- 採用的假設：不自行補列或改寫測試規格；依 §8.1(3) 嚴格判定此列尚未符合驗收條件。
- 影響的測試：UT-UI-DASH-01～03；此列目前未列 IT／E2E 案例。

## 驗收結論：通過 / 不通過（列出未滿足的 §8.1 條件）

**結論：不通過（尚未完成全部驗收）。** 自動化執行部分全數成功，但下列 §8.1 條件未滿足或未驗證：

| §8.1 條件 | 核對結果 |
|---|---|
| 1. §5、§6、§7 案例實作並通過，且無 skip | 本次 `npm test` 303／303、`npm run test:e2e` 18／18 通過；未找到 skip／only／todo／fixme，已驗證通過。 |
| 2. 覆蓋率達 §2.3 門檻 | 已驗證通過；全專案、domain、parser、exporter、export/csv、services、shared 均達門檻。 |
| 3. §10 每列至少 1 個 UT 與 1 個 IT 或 E2E，且全部通過 | 未通過：§10「老師管理頁」列的 Integration 與 E2E 為 `—`，與條件要求不符；詳見 Q-01。 |
| 4. 無未解決的 S1、S2 缺陷 | 本次自動化執行未發現失敗或 S1／S2 缺陷；這不代表已完成獨立人工缺陷盤點。 |
| 5. §8.2 手動驗收全部勾選並附截圖 | 未通過：MA-03～MA-08 尚未勾選；MA-01、MA-02、MA-09 紀錄為通過但截圖仍待補。 |
| 6. `npm run lint` 無錯誤 | 已驗證通過：ESLint 與四個 workspace 的 TypeScript 檢查成功。 |
| 7. 乾淨 clone 依 README 執行 `npm install && npm test && npm run test:e2e` 一次成功 | 未驗證：本次非乾淨 clone；未執行 `npm install`。`npm test` 與 `npm run test:e2e` 已各自成功。 |

MA-01～MA-09 逐項狀態（依 [manual-test.md](./manual-test.md)）：

| ID | 項目 | 狀態 |
|---|---|---|
| MA-01 | Google 設定 | ☑ 紀錄通過；截圖待補 |
| MA-02 | 真實匯入 | ☑ 紀錄通過；截圖待補 |
| MA-03 | 真實寫回 | ☐ 待人工驗收 |
| MA-04 | 真實還原 | ☐ 待人工驗收 |
| MA-05 | 權限錯誤 | ☐ 待人工驗收 |
| MA-06 | 多分頁 Demo | ☐ 待人工驗收 |
| MA-07 | 秘密資訊 | ☐ 待人工驗收 |
| MA-08 | 文件一致性 | ☐ 待人工驗收 |
| MA-09 | 範例 ID 說明 | ☑ 紀錄通過；截圖待補 |
