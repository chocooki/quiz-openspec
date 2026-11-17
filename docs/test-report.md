# 測試報告 2026-11-17 254e584（工作目錄含 001-session-and-join 未提交的實作）

範圍：OpenSpec change **001-session-and-join**（TECH_SPEC §14.1 第 1 列）。環境：Windows 11、Node.js 22.14.0、npm 10.9.2、Vitest 2.1.9、Playwright 1.65.1（Microsoft Edge，`channel: 'msedge'`）。

## 摘要

| 層級 | 案例數 | 通過 | 失敗 | 略過 |
|---|---|---|---|---|
| UT | 145 | 145 | 0 | 0 |
| IT | 6 | 6 | 0 | 0 |
| E2E | 2 | 2 | 0 | 0 |
| MA | 0（001 無手動驗收項目） | — | — | — |

- `npm test`：20 個測試檔、151 個測試全部通過（shared 15、server 100〔UT 94＋IT 6〕、client 36）。
- UT 數量說明：UT-PHASE-01 以 `it.each` 產生 52 個案例，另有 1 個檢查組合數為 52 的測試；部分 ID 另有補充測試（名稱同樣以 ID 開頭）。
- `npm run lint`：ESLint 0 錯誤；`tsc --noEmit` shared／server／client／e2e 皆 0 錯誤。
- E2E：`npm run test:e2e -- -g "E2E-03"`、`npm run test:e2e -- -g "E2E-18"`、`npm run test:e2e -- -g "E2E-03|E2E-18"`、`npm run test:e2e` 皆 2／2（或 1／1）通過；截圖 `e2e/artifacts/E2E-03.png`、`e2e/artifacts/E2E-18.png`。
- 全部測試檔中 `skip`／`only`／`fixme`／`todo` 數量為 0。

本 change 必須通過的測試 ID（全部通過）：UT-VAL-01～13、UT-ERR-01～02、UT-PHASE-01～03、UT-REPO-01、UT-REPO-07、UT-AUTH-01～04、UT-SVC-CREATE-01～07、UT-SVC-JOIN-01～10、UT-PROJ-10、UT-BC-01～03、UT-UI-STORE-01～03、UT-UI-MSG-01、UT-UI-PHASE-01、UT-UI-LOGIN-01～02、UT-UI-SET-01～02、UT-UI-JOIN-01～06、UT-UI-DASH-01～03、UT-UI-PLAY-01～02、IT-AUTH-01～03、IT-ONLINE-01、E2E-03、E2E-18。

## 覆蓋率

`npm run test:coverage`（v8），未達門檻即失敗；本次 exit code 0。

| 範圍 | Lines | Branches | 門檻 | 結果 |
|---|---|---|---|---|
| `server/src/domain/**` | 100% | 100% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/sheets/parser.ts`、`exporter.ts`、`server/src/export/**` | — | — | ≥ 95% ／ ≥ 90% | 尚無檔案（002、004 範圍） |
| `server/src/services/**` | 100% | 98.8% | ≥ 90% ／ ≥ 85% | 通過 |
| `shared/src/**` | 94.64% | 89.65% | ≥ 90% ／ ≥ 85% | 通過 |
| 全專案 | 86.26% | 87.42% | ≥ 80% ／ ≥ 75% | 通過 |

覆蓋率排除清單（`vitest.config.ts` 的 `coverage.exclude`，README 同步列出）：

- `server/src/index.ts`
- `client/src/main.tsx`
- `**/test/**`
- `**/*.d.ts`

## 追溯矩陣結果（§10，本 change 涵蓋的列）

| 需求 | 本 change 的 UT | IT／E2E | 結果 |
|---|---|---|---|
| FR-03 開始／結束（階段允許表） | UT-PHASE-01～03 | —（IT-SYNC-01 屬 003） | 通過 |
| FR-04 老師即時狀態（上線狀態、推播） | UT-PROJ-10、UT-BC-01 | IT-ONLINE-01、E2E-03 | 通過 |
| FR-10 結束前看不到他組 | UT-BC-03 | IT-ONLINE-01（加做本組快照斷言） | 通過 |
| FR-12 階段同步 | UT-BC-01、UT-UI-PHASE-01 | —（屬 003） | 通過 |
| E7 斷線重連 | UT-SVC-JOIN-08、UT-UI-STORE-01～03、UT-UI-PLAY-01～02、UT-UI-JOIN-05～06 | IT-ONLINE-01、E2E-18 | 通過 |
| 身分（房間碼＋組別＋暱稱） | UT-VAL-01～06、12～13、UT-SVC-JOIN-01～07、09～10、UT-AUTH-01～04、UT-UI-JOIN-01～04 | IT-AUTH-01～03、E2E-03 | 通過 |
| 老師管理頁（登出、單一活動） | UT-UI-DASH-01～03 | — | 通過 |
| 錯誤處理 | UT-ERR-01～02、UT-UI-MSG-01 | —（IT-VAL-01 屬 003） | 通過 |
| E1 題組（答案驗證） | UT-VAL-10 | —（屬 002／003） | 通過 |
| E3 公平機制（設定表單） | UT-UI-SET-01 | —（屬 003） | 通過 |

## 缺陷（DEF-*）

無。

## 待釐清（Q-*）

以下為 design.md Open Questions，皆已由使用者確認：

### Q-1 E2E 前置的 fake-sheets reset 需要 002 才有的路由
- 相關條文：TEST_SPEC §7、TECH_SPEC §8.4、§14.1
- 採用的假設：001 的 E2E 不呼叫 `POST /api/dev/fake-sheets/fixture-template-a/reset`；002 實作 devRoutes 時加入共用 `beforeEach`。
- 影響的測試：E2E-03、E2E-18

### Q-2 IT-AUTH-01 呼叫的 `GET /api/teacher/sessions` 不存在
- 相關條文：TEST_SPEC §6 IT-AUTH-01、TECH_SPEC §8.1
- 採用的假設：`requireTeacher` 掛在 `/login` 之後、其他路由之前，未帶 token 時 GET 與 POST 都先回 401。
- 影響的測試：IT-AUTH-01

### Q-3 控制列在 001 不放三顆按鈕
- 相關條文：UI_SPEC §4.1、TECH_SPEC §14.1（ControlBar 屬 003）
- 採用的假設：001 只顯示控制列文字，不產生 `btn-start`／`btn-end`／`btn-reset`。
- 影響的測試：UT-UI-DASH-02（斷言 `btn-start` 不存在）

### Q-4 001 沒有 SheetsGateway 實作
- 相關條文：TECH_SPEC §7.9、§14.1
- 採用的假設：`index.ts` 注入 stub（一律 `SHEETS_ERROR`）；測試使用 `InMemorySheetsGateway`。
- 影響的測試：無

### Q-5 Windows PowerShell 吞掉 `npm run test:e2e -- -g` 的 `--`（實作時發現）
- 相關條文：AGENTS.md §5 指令契約、TEST_SPEC §7
- 現象：Windows PowerShell 5.1 透過 `npm.ps1` 執行時會移除 `--`，`-g` 被 npm 當成 global 參數，webServer 的 `npm run build` 失敗（`Workspaces not supported for global packages`）。cmd.exe、Git Bash、macOS／Linux 正常。
- 採用的做法：npm scripts 不變；README 註明 PowerShell 改用 `npm.cmd run test:e2e -- -g "E2E-03"` 或 `npm run test:e2e '--' -g "E2E-03"`（兩者皆已實測可用）。
- 影響的測試：E2E-03、E2E-18 的單獨執行方式

### Q-6 Vitest 2 無法載入 `node:sqlite`（design Risks 第 1 點）
- 現象：vite-node 會去掉 `node:` 前綴後當成一般套件解析而失敗。
- 採用的做法：只在 `vitest.workspace.ts` 的 server 專案加一個 resolve 外掛，把 `node:sqlite` 導向 `server/test/helpers/nodeSqliteShim.ts`（以 `createRequire` 由 Node 原生載入）；產品程式不變。

## 驗收結論：通過（001 範圍）

001 範圍內 §8.1 可適用的條件皆滿足：本 change 列出的 UT／IT／E2E 全部實作且通過、無 skip、覆蓋率達門檻、`npm run lint` 無錯誤。§8.2 手動驗收（MA-*）與其他 change 的測試不在本次範圍。
