# 測試報告 2026-11-17 5b1d55d（工作目錄含 002-guided-notes-import 未提交的實作）

範圍：OpenSpec change **002-guided-notes-import**（TECH_SPEC §14.1 第 2 列），並回歸 001-session-and-join。環境：Windows 11、Node.js 22.14.0、npm 10.9.2、Vitest 2.1.9、Playwright 1.65.1（Microsoft Edge，`channel: 'msedge'`）。

## 摘要

| 層級 | 案例數 | 通過 | 失敗 | 略過 |
|---|---|---|---|---|
| UT | 203 | 203 | 0 | 0 |
| IT | 10 | 10 | 0 | 0 |
| E2E | 4 | 4 | 0 | 0 |
| MA | 3（MA-01、MA-02、MA-09） | — | — | 待人工驗收 |

- `npm test`：28 個測試檔、213 個測試全部通過（shared 15、server 151〔UT 141＋IT 10〕、client 47）。
- UT 數量說明：UT-PHASE-01 以 `it.each` 產生 52 個案例；部分 ID 另有補充測試（名稱同樣以 ID 開頭）。
- `npm run lint`：ESLint 0 錯誤；`tsc --noEmit` shared／server／client／e2e 皆 0 錯誤。
- E2E：`npm run test:e2e -- -g "E2E-01"`、`-g "E2E-02"`、`-g "E2E-03"`、`-g "E2E-18"` 各自單獨執行皆 1／1 通過；`-g "E2E-01|E2E-02"` 2／2 通過；`npm run test:e2e` 4／4 通過。E2E-01 斷言點擊 `import-submit` 到「匯入 API 回 200、`import-summary` 出現且按鈕恢復為「匯入」」< 2000 ms（verify 時改為等待匯入請求的回應，避免畫面已有舊摘要時提前結束量測；修改後重跑 4／4 通過）。截圖 `e2e/artifacts/E2E-01.png`、`E2E-02.png`、`E2E-03.png`、`E2E-18.png`。
- 002 起所有 E2E spec 以 `beforeEach` 呼叫 `POST /api/dev/fake-sheets/fixture-template-a/reset`（斷言 204）。
- 全部測試檔中 `skip`／`only`／`fixme`／`todo` 數量為 0。

002 必須通過的測試 ID（全部通過）：UT-A1-01～07、UT-PARSE-01～22、UT-GW-01、UT-GW-03、UT-GW-04、UT-SVC-IMPORT-01～06、UT-PROJ-01、UT-UI-IMPORT-01～04、E2E-01、E2E-02。另有無測試 ID 的整合測試 `server/test/integration/import.it.test.ts`（匯入 API 200／422、老師 Socket 收到 READY、devRoutes 200／204／404）。

001 的測試 ID 全部仍通過：UT-VAL-01～13、UT-ERR-01～02、UT-PHASE-01～03、UT-REPO-01、UT-REPO-07、UT-AUTH-01～04、UT-SVC-CREATE-01～07、UT-SVC-JOIN-01～10、UT-PROJ-10、UT-BC-01～03、UT-UI-STORE-01～03、UT-UI-MSG-01、UT-UI-PHASE-01、UT-UI-LOGIN-01～02、UT-UI-SET-01～02、UT-UI-JOIN-01～06、UT-UI-DASH-01～03、UT-UI-PLAY-01～02、IT-AUTH-01～03、IT-ONLINE-01、E2E-03、E2E-18。

## 覆蓋率

`npm run test:coverage`（v8），未達門檻即失敗；本次 exit code 0。

| 範圍 | Lines | Branches | 門檻 | 結果 |
|---|---|---|---|---|
| `server/src/domain/**` | 100% | 100% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/sheets/parser.ts` | 100% | 100% | ≥ 95% ／ ≥ 90% | 通過 |
| `server/src/sheets/exporter.ts`、`server/src/export/**` | — | — | ≥ 95% ／ ≥ 90% | 尚無檔案（004 範圍） |
| `server/src/services/**`（sessionService／authService） | 100% ／ 100% | 100% ／ 91.66% | ≥ 90% ／ ≥ 85% | 通過 |
| `shared/src/**` | 94.64% | 89.65% | ≥ 90% ／ ≥ 85% | 通過 |
| 全專案 | 89.42% | 89.69% | ≥ 80% ／ ≥ 75% | 通過 |

其他 002 檔案：`a1.ts` 100%／100%、`fakeGateway.ts` 100%／93.75%、`googleGateway.ts` 100%／83.67%、`repo.ts` 99.19%／95.16%。`server/src/config.ts` 沒有單元測試（0%，001 起即如此），由啟動與 E2E 間接驗證。

覆蓋率排除清單（`vitest.config.ts` 的 `coverage.exclude`，README 同步列出）：

- `server/src/index.ts`
- `client/src/main.tsx`
- `**/test/**`
- `**/*.d.ts`
- `server/src/config.ts` 中 `createSheetsGateway` 建立 Google client（GoogleAuth）的分支：以 `/* v8 ignore start/stop */` 標註（TEST_SPEC §2.3 允許排除；改由 MA-01、MA-02 人工驗收）

## 追溯矩陣結果（§10，本 change 涵蓋的列）

| 需求 | 002 的 UT | IT／E2E | 結果 |
|---|---|---|---|
| FR-01 匯入、辨識題號 | UT-A1-05～07、UT-PARSE-01～22、UT-SVC-IMPORT-01～06、UT-UI-IMPORT-01～04 | import.it（無 ID）、E2E-01、E2E-02（IT-FLOW-01 屬 003） | 通過（MA-02、MA-09 待人工驗收） |
| FR-02 只以題號表示 | UT-PROJ-01、UT-PARSE-01（結果不含題目文字） | E2E-01 | 通過 |
| FR-06 作答格定位（位置與原始值） | UT-A1-01～04、UT-PARSE-05、16、17 | —（寫回屬 004） | 通過 |
| E1 題組辨識 | UT-PARSE-01、12～15、20 | E2E-01 | 通過 |
| Google 模式讀取 | UT-GW-01、UT-GW-03 | — | 通過（MA-01、MA-02 待人工驗收） |
| fake 模式 | UT-GW-04 | import.it（devRoutes）、E2E-01、E2E-02 | 通過 |

以下為 001 涵蓋的列（回歸仍通過）：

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

### Q-7 fixture snapshot 檔名偏離 TECH_SPEC §2 與 TEST_SPEC §4（002，使用者已確認）
- 相關條文：TECH_SPEC §2（第 85–86 行）、TEST_SPEC §4（第 150、152 行）寫為 `template-a.snapshot.json`；TECH_SPEC §7.4 規定 fakeGateway 讀 `${FAKE_SHEETS_DIR}/${id}.snapshot.json`，而範例 id 為 `fixture-template-a`（PRD §10、TEST_SPEC §3 makeTestService、UT-GW-04、§7 E2E、MA-09）。
- 採用的做法（002 design Open Question 1，A 案）：snapshot 檔為 `fixtures/sheets/fixture-template-a.snapshot.json`、`fixture-template-b.snapshot.json`；fakeGateway 完全依 §7.4，不做前綴轉換；xlsx 與 `*.expected.json` 維持 `template-*` 原名；`loadSnapshot('template-a'|'template-b')` 簽名不變，內部讀 `fixture-template-*.snapshot.json`。
- 理由：§7.4 是行為規格、id 是對外契約；只偏離檔名描述，兩種做法測試皆可通過。
- 影響的測試：UT-GW-04、E2E-01、E2E-02

### Q-8 `import-warning-{i}` 的編號起點（002，使用者已確認）
- 相關條文：TECH_SPEC §10.4、UI_SPEC §4.3 只寫 `import-warning-{i}`「依序列出」，未規定 `{i}` 從 0 或 1 開始。
- 採用的做法（002 design Open Question 10）：從 0 開始，即 `ImportSummary.warnings` 的陣列索引（第一個警告為 `import-warning-0`）。
- 理由：沿用 JavaScript 陣列索引慣例；`{i}` 不是組序或題號這類業務編號。
- 影響的測試：無 TEST_SPEC 案例依賴此編號；補充測試 `UT-UI-IMPORT-02 補充：依序列出警告` 以 `import-warning-0`、`import-warning-1` 斷言。

## 驗收結論：自動化部分通過（002 範圍）；手動驗收待完成

002 範圍內可自動化的條件皆滿足：本 change 列出的 UT／E2E 全部實作且通過、001 回歸通過、無 skip、覆蓋率達門檻、`npm run lint` 無錯誤。尚未完成：§8.2 手動驗收 MA-09（fake 模式依 README 匯入，截圖 `MA-09.png`）、MA-01、MA-02（需使用者以自己的 Google 帳號操作），完成後記錄於 `docs/manual-test.md`。

（001 的驗收結論：通過。Q-1 已於 002 處理——所有 E2E spec 的 `beforeEach` 已呼叫 fake-sheets reset；Q-4 的 stub 已由 `createSheetsGateway` 取代。）
