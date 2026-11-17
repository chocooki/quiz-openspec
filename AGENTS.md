# AGENTS.md — 給 AI 代理的專案規則

本專案是 NCU SE6005 2026 軟體工程期末專題「Vibe Coding 課堂搶答系統」的 **OpenSpec 組**實作。
所有開發都透過 OpenSpec 流程（explore → propose → apply → verify → sync → archive）進行。

## 1. 先讀什麼

開始任何工作前，依序閱讀：

1. `openspec/config.yaml`：專案背景、change 對照、capability 命名、文件規則。
2. `docs/TECH_SPEC.md` §0（實作規則）與 §14.1（子功能拆分）。
3. 與目前 change 相關的 `docs/PRD.md`、`docs/TECH_SPEC.md`、`docs/TEST_SPEC.md` 章節。
4. 涉及畫面時：`docs/ui/UI_SPEC.md` 與 `docs/ui/` 的 PNG。
5. 已完成的主規格：`openspec/specs/`；交接後另讀 `HANDOFF.md`。

## 2. 文件優先順序

`docs/TECH_SPEC.md`（介面契約）＞ `docs/PRD.md`（需求）＞ `docs/TEST_SPEC.md`（測試）＞ `docs/ui/UI_SPEC.md`（版面與樣式）。

- 契約（型別、函式簽名、API 路徑、Socket 事件、錯誤碼、`data-testid`）**不得改名**。
- 文件互相矛盾或寫不清楚時：**停下來告訴使用者**，說明出處與你建議的做法，不要自行發明行為。
- UI_SPEC 只決定外觀，不得因此新增或刪減功能。

## 3. 不可以做的事

- 不得修改 `docs/PRD.md`、`docs/TECH_SPEC.md`、`docs/TEST_SPEC.md`、`docs/ui/` 底下任何檔案。
- 不得修改 `.agents/`、`.claude/skills/` 底下 OpenSpec 產生的 skill 檔案。
- 不得執行 `git commit`、`git push`、`git reset`、`git rebase` 等改變 Git 歷史的指令。Git 由使用者操作；你可以執行 `git status`、`git diff` 查看狀態。
- 不得把 `.env`、`secrets/`、`data/`、任何金鑰或密碼寫進會被 commit 的檔案。
- 不得為了讓測試通過而放寬斷言、刪除測試、加 `skip`／`only`／`fixme`。
- 不得寫死試算表儲存格位址（FR-06、TECH_SPEC §0 第 5 點）。
- 不得加入需要原生 `.node` 模組的套件。
- 不得提前實作後面 change 的範圍（以 TECH_SPEC §14.1 為準）。

## 4. 跨平台要求（組員可能使用 Windows、macOS 或 Linux）

- npm scripts 不得使用 `VAR=value 指令` 語法設定環境變數；改用 `cross-env`，或在 `playwright.config.ts` 的 `webServer.env` 設定。
- npm scripts 不得使用 `rm -rf`、`cp`、`mv` 等 Unix 專用指令；需要時用 Node 腳本或跨平台套件。
- 程式中的路徑一律用 `path.join`／`path.resolve` 組合。
- 文字檔一律 UTF-8、換行 LF（`.gitattributes` 已設定）。

## 5. 指令契約（必須維持可用）

| 指令 | 用途 |
| --- | --- |
| `npm install` | 安裝全部 workspaces 的套件 |
| `npm run dev` | 同時啟動 server（:3000）與 client（:5173） |
| `npm test` | 全部 unit 與 integration 測試 |
| `npm run test:coverage` | 同上並檢查覆蓋率門檻（TEST_SPEC §2.3） |
| `npm run test:e2e` | 以 fake 模式啟動 server 並執行 Playwright；必須支援 `npm run test:e2e -- -g "E2E-03"` 只跑指定案例 |
| `npm run lint` | ESLint + `tsc --noEmit` |

## 6. 測試規則（摘要自 TEST_SPEC §0）

- 每個測試案例 ID 必須出現在測試名稱中，例如 `it('UT-PARSE-01 範例 A 完整解析', …)`。
- unit 與 integration 測試不得依賴真實時間、亂數或網路，使用 TEST_SPEC §3 的測試替身。
- E2E 一律 `SHEETS_MODE=fake`。
- 測試失敗時修正產品程式；確定是規格問題時停下來告訴使用者。

## 7. 回報格式

每次完成一段工作（例如 apply 結束），回報：

1. 完成了哪些 task（編號）。
2. `npm test`、`npm run lint` 的**實際執行結果**（通過數、失敗數）。
3. 尚未通過或無法完成的項目與原因。
4. 需要使用者決定或手動確認的事項。

## 8. 語言

回覆、文件、註解使用繁體中文；程式碼識別字、契約名稱維持英文。
