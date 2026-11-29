# Vibe Coding 課堂搶答系統（OpenSpec 組）

Demo 影片：https://youtu.be/VNH7cHzkuSg?si=BfaVH2GFlZqQsaGj

NCU SE6005 2026 軟體工程期末專題。老師匯入 Google Sheets 學習單（Guided Notes）→ 開放搶答 → 各組線上送出 → 伺服器判定得主 → 結束後寫回原學習單。系統只在本機（localhost）執行，以多個瀏覽器分頁模擬多組。

需求與規格：`docs/PRD.md`、`docs/TECH_SPEC.md`、`docs/TEST_SPEC.md`、`docs/ui/UI_SPEC.md`；開發流程依 OpenSpec（`openspec/`）。

## Demo 影片

（待錄製上傳後補上 YouTube 連結）

## 功能清單

目前完成 **001-session-and-join**、**002-guided-notes-import**、**003-live-quiz**、**004-results-export**（TECH_SPEC §14.1 第 1～4 列）。

001 活動與加入：

- [x] 老師登入（`.env` 的管理密碼）與登出（只清除本分頁的 token，不呼叫伺服器）
- [x] 建立活動：6 碼房間碼、預設 6 組、公平模式（視窗 3 秒）；系統同一時間只有一個活動，已有活動時不再顯示「建立活動」
- [x] 活動設定：組數 2–20、判定模式（公平／純速度）、判定視窗 1–10 秒；減少組數時不能移除已有成員的組
- [x] 學生以房間碼（不分大小寫）＋組別＋暱稱加入；暱稱 1–20 個中文字、英文字母或數字，組內不可重複（不分大小寫）；每組人數不設上限
- [x] 學生重新整理或重新開啟 `/join` 時以原 token 回到原組別（不會重複加入）；token 失效時清除並預填原房間碼
- [x] 老師端即時看到各組人數與成員上線狀態（同一成員多分頁時，最後一個分頁關閉才算離線）
- [x] 學生端只收到本組資料（`projectTeamView`），看不到他組成員

002 匯入 Guided Notes：

- [x] 貼上 Google Sheets 網址或試算表 ID 匯入（fake 模式可用範例 ID，見下方「fake 模式範例 ID」）
- [x] 依「題號／作答」表頭自動辨識題號、題組（題號格縱向合併）與作答格位置，不寫死任何儲存格位址；合併資訊遺失時以作答格前綴（1）（2）判斷題組
- [x] 保存每個作答格的位置與原始值（供之後寫回與還原）；系統只保存題號，不保存題目敘述
- [x] 匯入摘要「偵測到 n 題，其中 g 題組（共 s 子題）、k 單題」、題號清單與警告（題號不連續、子題編號與列序不符）
- [x] 等待開始階段可重新匯入（舊題目與草稿一併清除）；匯入失敗時階段與既有題目不變；找不到表頭時顯示格式說明
- [x] 匯入後學生頁顯示「等待老師開始／共 n 題，開始後才能作答」

003 即時搶答：

- [x] 老師控制開始、結束與重設，並依活動階段鎖定操作
- [x] 同組成員共編草稿，草稿只同步給同組
- [x] 學生送出完整答案，伺服器以純速度或公平視窗判定順位與得主
- [x] 學生可在十秒期限內撤回並重新送出
- [x] 老師端即時查看各題各組送出狀態、順位、得主與公平視窗
- [x] 服務重啟與學生重新整理後恢復最新搶答狀態

004 結果與匯出：

- [x] ENDED 後老師查看各題得主、答案、順位與各組分數
- [x] 老師可人工判錯，系統依下一順位遞補得主並同步學生結果
- [x] 將最終得主答案依匯入時動態定位寫回 fake／Google Sheets
- [x] 還原匯入前保存的原始試算表內容
- [x] 下載含 BOM、CRLF 與公式注入防護的 UTF-8 CSV

## Guided Notes 格式（PRD §9）

學習單必須保留「題號」與「作答」表頭結構，系統才能辨識：

1. **同一列**要同時有「題號」與「作答」兩個表頭儲存格（前後空白不影響）；有多張工作表時使用第一張找得到表頭的工作表。
2. 表頭以下，**題號欄填整數**（可寫成 `1`、`1.0`、`01`）；題號欄是其他內容（空白、`1a`、`一`）的列會略過。
3. **題號格縱向合併多列＝題組**，合併範圍內每一列是一個子題；沒有合併就是單題。
4. 作答格可以預先填前綴 `（1）`、`（2）`（全形或半形括號皆可），寫回答案時會保留前綴。
5. 空白列與間隔列（包含橫向合併的分隔列）會自動略過。
6. 題號重複時拒絕匯入；題號不連續（例如缺號）時仍會匯入並顯示警告。

## 使用情境（UI_SPEC §1.1）

系統只以題號表示題目，不顯示題目敘述；題目內容在系統以外取得：

| 階段 | 情境 |
| --- | --- |
| 活動前 | 老師發紙本學習單，各組討論並填寫答案 |
| 活動開始 | 老師收回學習單（避免照抄已寫好的答案） |
| 搶答中 | 學生用裝置在系統作答。題目來源二選一：老師另發只有題目、沒有作答欄的紙本，或老師投影原始 Google 試算表（結束前作答格為空，不會洩漏答案） |
| 判錯 | 老師對照自己的 Google 試算表判斷答案是否正確 |

> **不要投影老師端的系統畫面**：搶答中的即時狀態表會顯示各組答案與得主，投影即等於公開他組資料。

## 如何執行

### 需求

- Node.js **22.13 以上**（使用內建的 `node:sqlite`，不需要任何原生模組；啟動時出現 `ExperimentalWarning: SQLite is an experimental feature` 屬正常現象）
- Microsoft Edge（E2E 使用系統已安裝的 Edge，`channel: 'msedge'`，不另外下載 Playwright 瀏覽器）。macOS／Linux 組員請先安裝 Edge：<https://www.microsoft.com/edge>

### 安裝與設定

```bash
npm install
```

建立 `.env`（內容參考 `.env.example`，至少要修改 `TEACHER_PASSWORD`）：

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

macOS／Linux：

```bash
cp .env.example .env
```

`.env` 不會被 commit（已列在 `.gitignore`）。相對路徑（`DB_PATH`、`FAKE_SHEETS_DIR`、`GOOGLE_APPLICATION_CREDENTIALS`）一律以 repo 根目錄為基準。

### 開發

```bash
npm run dev
```

同時啟動 shared（`tsc -w`）、server（http://localhost:3000）與 client（http://localhost:5173，`/api`、`/socket.io` 轉給 3000）。瀏覽器開 <http://localhost:5173>：

- 老師：首頁「我是老師」→ 輸入 `.env` 的 `TEACHER_PASSWORD` → 建立活動 → 在「匯入 Guided Notes」輸入試算表網址或範例 ID → 匯入
- 學生：首頁「我是學生」→ 輸入房間碼 → 選組 → 填暱稱 → 加入（每位學生請用不同的瀏覽器設定檔或無痕視窗，因為 token 存在 localStorage）
- 活動結束後，老師可在結果頁判錯、寫回／還原試算表，或下載 CSV；fake 模式可用開發 API 查看目前試算表內容。

### fake 模式範例 ID（`SHEETS_MODE=fake`，預設）

不需要任何 Google 設定，在匯入框直接輸入以下 ID 即可匯入：

| 範例 ID | 內容 |
| --- | --- |
| `fixture-template-a` | 4 題：第 1、2 題為題組（各 2 子題），第 3、4 題單題 |
| `fixture-template-b` | 6 題單題，題目之間有橫向合併的間隔列 |

fake 模式讀取 `FAKE_SHEETS_DIR`（預設 `./fixtures/sheets`）中的 `<ID>.snapshot.json`。開發用 API（只在 fake 模式存在）：`GET /api/dev/fake-sheets/<ID>` 查看目前內容、`POST /api/dev/fake-sheets/<ID>/reset` 重新從檔案載入。

### Google 模式（`SHEETS_MODE=google`）

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立（或選擇）一個專案。
2. 在「API 和服務」啟用 **Google Sheets API**。
3. 在「IAM 與管理 → 服務帳號」建立服務帳號，於該帳號的「金鑰」分頁新增 JSON 金鑰並下載。
4. 把金鑰檔存成 repo 根目錄的 `secrets/service-account.json`（`secrets/` 已列在 `.gitignore`，**不要 commit**）。
5. 開啟要匯入的 Google 試算表 → 「共用」→ 加入服務帳號的 email（金鑰 JSON 中的 `client_email`），權限設為「編輯者」（之後寫回需要）。
6. `.env` 設定：

   ```dotenv
   SHEETS_MODE=google
   GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json
   ```

7. 重新啟動 `npm run dev`，在匯入框貼上試算表網址（`https://docs.google.com/spreadsheets/d/<ID>/edit…`）或 ID。

金鑰檔不存在時伺服器會以清楚的訊息結束；沒有共用給服務帳號時匯入會顯示「沒有權限存取試算表，請將試算表共用給服務帳號」。

### 重新產生 fixtures（`npm run fixtures`）

`fixtures/sheets/fixture-template-a.snapshot.json`、`fixture-template-b.snapshot.json` 由 `fixtures/sheets/template-a.xlsx`、`template-b.xlsx` 以 `scripts/xlsx-to-snapshot.mjs`（exceljs）產生，模擬 Google Sheets API 回傳的顯示值與合併範圍。修改 xlsx 後執行：

```bash
npm run fixtures
```

產物已 commit，平常執行測試或 E2E 不需要先跑這個指令。`template-*.expected.json` 是依規格手寫的期望解析結果，**不是**由程式產生。

也可以建置後只用一個 port 執行：

```bash
npm run build
npm start
```

### 測試與檢查

| 指令 | 用途 |
| --- | --- |
| `npm test` | 全部 unit 與 integration 測試（shared、server、client） |
| `npm run test:coverage` | 同上並檢查覆蓋率門檻（TEST_SPEC §2.3），報告在 `coverage/` |
| `npm run test:e2e` | 以 `SHEETS_MODE=fake`、`DB_PATH=:memory:`、port 3100 自動建置並啟動 server，再執行 Playwright；截圖存在 `e2e/artifacts/<ID>.png` |
| `npm run test:e2e -- -g "E2E-03"` | 只執行指定的 E2E 案例 |
| `npm run test:e2e -- -g "E2E-0[4-9]\|E2E-1[01]"` | 執行 003 即時搶答 E2E-04～E2E-11，並保留對應截圖 |
| `npm run test:e2e -- -g "E2E-1[2-7]"` | 執行 004 結果、判錯、寫回、還原、CSV 與 reset E2E-12～E2E-17 |
| `npm run lint` | ESLint ＋ 四個 workspace 的 `tsc --noEmit` |

> **Windows PowerShell 注意**：PowerShell 透過 `npm.ps1` 執行 npm 時會吞掉 `--`，導致 `-g` 被 npm 當成「global」參數（出現 `Workspaces not supported for global packages`）。在 PowerShell 請改用以下任一寫法（cmd.exe、Git Bash、macOS／Linux 不受影響）：
>
> ```powershell
> npm.cmd run test:e2e -- -g "E2E-03"
> npm run test:e2e '--' -g "E2E-03"
> ```

### 覆蓋率排除清單

以下檔案不計入覆蓋率（`vitest.config.ts` 的 `coverage.exclude`）：

- `server/src/index.ts`（啟動程式：讀設定、組裝依賴、listen）
- `client/src/main.tsx`（React 掛載進入點）
- `**/test/**`（測試與測試替身）
- `**/*.d.ts`
- `server/src/config.ts` 中 `createSheetsGateway` 建立 Google client 的分支（以 `/* v8 ignore start/stop */` 標註；需要真實服務帳號金鑰，改由人工驗收 MA-01、MA-02 確認）

## 專案結構

```
shared/   共用型別、常數、錯誤碼、驗證（@quiz/shared，編譯到 shared/dist）
server/   Express + Socket.IO + node:sqlite
client/   React 18 + Vite 5 + React Router 6
e2e/      Playwright（Microsoft Edge）
openspec/ OpenSpec 規格與 change
docs/     PRD、TECH_SPEC、TEST_SPEC、UI_SPEC、設計稿
```

## 設計圖

以下 PlantUML 原始碼圖依 TECH_SPEC 對應功能整理：

| 圖檔 | 用途 |
| --- | --- |
| `diagrams/architecture.puml` | 系統元件、老師與學生端互動、REST 與 Socket 狀態同步，以及 Sheets gateway |
| `diagrams/phase.puml` | SETUP、READY、RUNNING、ENDED 階段轉移與各操作限制 |
| `diagrams/join.puml` | 學生加入活動、token 身分恢復、無效身分處理與回到活動流程 |
| `diagrams/speed.puml` | 純速度模式送出、順位先後與得主推播 |
| `diagrams/fair.puml` | 公平模式判定視窗、依組別分數排序及順位結算 |
| `diagrams/export.puml` | 活動結束、結果推播、寫回試算表及 CSV 匯出 |

## 開發流程

本專案以 OpenSpec 規格驅動開發，依序探索需求（explore）、提出變更（propose）、實作（apply）、驗證（verify）、同步主規格（sync）並封存（archive）。`openspec/specs/` 保存 14 個已完成能力的主規格；`openspec/changes/archive/` 保存 001～004 四個已封存 change 的提案、設計、任務與變更規格。

`docs/` 內各文件用途如下：

- `PRD.md`：產品需求、範圍、角色與業務規則。
- `TECH_SPEC.md`：系統架構、技術契約與實作拆分；介面契約以此為準。
- `TEST_SPEC.md`：測試案例、覆蓋率門檻、追溯矩陣與驗收條件。
- `ui/UI_SPEC.md`：介面畫面、版面與樣式規範。
- `manual-test.md`、`test-report.md`：手動驗收紀錄與測試結果報告。

## 組員與分工

- **組員 A（chocooki）**：環境與 repo 建立、OpenSpec 初始化、UI 規範、Change 001（活動與加入）、Change 002（學習單匯入）、交接文件 `HANDOFF.md`、手動驗收 MA-01～02。
- **組員 B（kuroman666）**：Change 003（即時搶答）、Change 004（結果與匯出）、覆蓋率門檻與測試報告、README 最終整理、手動驗收 MA-03～05。
- **共同負責**：跨平台回歸、MA-06～09、SpecKit 功能比對、Demo 影片與繳交表單。
