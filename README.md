# Vibe Coding 課堂搶答系統（OpenSpec 組）

NCU SE6005 2026 軟體工程期末專題。老師匯入 Google Sheets 學習單（Guided Notes）→ 開放搶答 → 各組線上送出 → 伺服器判定得主 → 結束後寫回原學習單。系統只在本機（localhost）執行，以多個瀏覽器分頁模擬多組。

需求與規格：`docs/PRD.md`、`docs/TECH_SPEC.md`、`docs/TEST_SPEC.md`、`docs/ui/UI_SPEC.md`；開發流程依 OpenSpec（`openspec/`）。

## 功能清單

目前完成 **001-session-and-join**（TECH_SPEC §14.1 第 1 列）：

- [x] 老師登入（`.env` 的管理密碼）與登出（只清除本分頁的 token，不呼叫伺服器）
- [x] 建立活動：6 碼房間碼、預設 6 組、公平模式（視窗 3 秒）；系統同一時間只有一個活動，已有活動時不再顯示「建立活動」
- [x] 活動設定：組數 2–20、判定模式（公平／純速度）、判定視窗 1–10 秒；減少組數時不能移除已有成員的組
- [x] 學生以房間碼（不分大小寫）＋組別＋暱稱加入；暱稱 1–20 個中文字、英文字母或數字，組內不可重複（不分大小寫）；每組人數不設上限
- [x] 學生重新整理或重新開啟 `/join` 時以原 token 回到原組別（不會重複加入）；token 失效時清除並預填原房間碼
- [x] 老師端即時看到各組人數與成員上線狀態（同一成員多分頁時，最後一個分頁關閉才算離線）
- [x] 學生端只收到本組資料（`projectTeamView`），看不到他組成員

尚未完成（後續 change）：匯入 Guided Notes（002）、搶答／公平判定／撤回（003）、結果／判錯／寫回／CSV（004）。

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

- 老師：首頁「我是老師」→ 輸入 `.env` 的 `TEACHER_PASSWORD` → 建立活動
- 學生：首頁「我是學生」→ 輸入房間碼 → 選組 → 填暱稱 → 加入（每位學生請用不同的瀏覽器設定檔或無痕視窗，因為 token 存在 localStorage）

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
| `npm run lint` | ESLint ＋ 四個 workspace 的 `tsc --noEmit` |

```bash
npm test
npm run test:coverage
npm run test:e2e
npm run test:e2e -- -g "E2E-03"
npm run lint
```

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

## 專案結構

```
shared/   共用型別、常數、錯誤碼、驗證（@quiz/shared，編譯到 shared/dist）
server/   Express + Socket.IO + node:sqlite
client/   React 18 + Vite 5 + React Router 6
e2e/      Playwright（Microsoft Edge）
openspec/ OpenSpec 規格與 change
docs/     PRD、TECH_SPEC、TEST_SPEC、UI_SPEC、設計稿
```
