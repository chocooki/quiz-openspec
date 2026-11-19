# HANDOFF：交接給 003-live-quiz 與 004-results-export 的實作者

> 對象：接手 003、004 的組員（使用 ChatGPT 桌面版 Codex 模式；作業系統可能是 Windows、macOS 或 Linux）。
> 本文件依 2026-11-19 `main`（merge commit `e0b2b15`）的程式碼與文件實際狀況撰寫；無法從程式或文件確認的事項標為「未確認」。
> 規則以 `AGENTS.md` 為準（Codex 會自動讀取）；本文件只是導覽，與 `docs/TECH_SPEC.md` 衝突時以 TECH_SPEC 為準。

---

## 1. 現況

### 1.1 已完成的 change

| change | 封存位置 | 範圍（TECH_SPEC §14.1） | 人工驗收 |
| --- | --- | --- | --- |
| 001-session-and-join | `openspec/changes/archive/2026-11-17-001-session-and-join/` | 第 1 列：骨架、shared、ports、schema、登入、建立活動、設定、加入、Socket、上線狀態 | UI-001-01～20 通過（截圖 `docs/manual-test/001/`） |
| 002-guided-notes-import | `openspec/changes/archive/2026-11-19-002-guided-notes-import/` | 第 2 列：a1、parser、fake／google gateway（讀取）、匯入、devRoutes、匯入 UI | UI-002-01～11 通過（截圖 `docs/manual-test/002/`） |

尚未開始：`003-live-quiz`、`004-results-export`（`openspec/changes/` 底下目前只有 `archive/`）。

### 1.2 主規格 capability（`openspec/specs/`）

| capability | 內容 |
| --- | --- |
| `teacher-auth` | 老師登入、登出、token |
| `session-management` | 建立活動、設定、單一活動、房間碼、匯入後階段 |
| `team-membership` | 加入、暱稱規則、組別人數、重複加入、重連身分、TeamView 題目資訊 |
| `realtime-sync` | Socket 連線驗證、推播範圍、資訊隔離（FR-10）、上線狀態 |
| `guided-notes-import` | 解析、題組、作答格定位、匯入摘要、fake／google gateway |

`openspec/config.yaml` 另預先命名了後續 capability（003／004 建立新 spec 時沿用這些名稱）：`quiz-phase-control`、`team-drafts`、`answer-submission`、`fair-judging`、`withdrawal`、`session-recovery`、`results-and-scoring`、`sheet-writeback`、`csv-export`。

### 1.3 目前的測試結果（2026-11-19 在 Windows 11、Node 22.14.0、npm 10.9.2 實際執行）

| 指令 | 結果 |
| --- | --- |
| `npm test` | **28 個測試檔、213 個測試全部通過**（0 失敗），約 39 秒 |
| `npm run lint` | 通過（ESLint 與四個 workspace 的 `tsc --noEmit` 皆無錯誤） |
| `npm run test:e2e` | **4 個 E2E 全部通過**（E2E-01、E2E-02、E2E-03、E2E-18；Playwright 1.65.1、Microsoft Edge） |
| `npm.cmd run test:e2e -- -g "E2E-01"`（PowerShell） | 只執行 E2E-01，1 passed |
| `npm run test:coverage` | 本次交接**未執行**；最近一次結果見 `docs/test-report.md`「覆蓋率」 |

---

## 2. 如何執行

### 2.1 需求

- Node.js **22.13 以上**（使用內建 `node:sqlite`，不需要原生模組）。
- Microsoft Edge（E2E 使用 `channel: 'msedge'`，不下載 Playwright 自帶的瀏覽器）。macOS／Linux 需先安裝 Edge：<https://www.microsoft.com/edge>。
- Git（Git 操作由組員自己執行；AI 代理不得 commit／push，見 `AGENTS.md` §3）。

### 2.2 安裝

```bash
npm install
```

會一次安裝 `shared`、`server`、`client`、`e2e` 四個 workspace 的套件。

### 2.3 `.env` 設定

從 `.env.example` 複製一份 `.env`（`.env` 已列在 `.gitignore`，不會被 commit）：

| 作業系統 | 指令 |
| --- | --- |
| Windows PowerShell | `Copy-Item .env.example .env` |
| macOS／Linux | `cp .env.example .env` |

| 變數 | `.env.example` 預設值 | 意義 |
| --- | --- | --- |
| `PORT` | `3000` | server 監聽的 port（1–65535 的整數）。`npm run dev` 的 client（:5173）會把 `/api`、`/socket.io` 轉到 3000，改了這個值要同步改 `client/vite.config.ts` 的 proxy |
| `TEACHER_PASSWORD` | `change-me` | 老師登入的管理密碼，**必填**；空白時 server 以錯誤訊息結束。請自行改成自己的密碼，不要寫進任何會 commit 的檔案 |
| `DB_PATH` | `./data/quiz.db` | SQLite 資料庫檔案；可設 `:memory:`（重啟即清空）。資料夾不存在時自動建立；`data/` 已列在 `.gitignore` |
| `SHEETS_MODE` | `fake` | `fake`：讀 `FAKE_SHEETS_DIR` 的 fixture，不需要 Google 設定，並掛載 `/api/dev`；`google`：以服務帳號呼叫 Google Sheets API |
| `GOOGLE_APPLICATION_CREDENTIALS` | `./secrets/service-account.json` | 服務帳號 JSON 金鑰檔路徑；只有 `SHEETS_MODE=google` 時檢查，檔案不存在時 server 以錯誤訊息結束。`secrets/` 已列在 `.gitignore` |
| `FAKE_SHEETS_DIR` | `./fixtures/sheets` | fake 模式讀取 `<id>.snapshot.json` 的資料夾 |

- 相對路徑一律以 **repo 根目錄**為基準（`server/src/config.ts` 的 `loadConfig(env, baseDir)`），不論從哪個資料夾啟動結果相同。
- `.env` 由 `server/src/index.ts` 以 Node 內建的 `process.loadEnvFile()` 讀取；已存在的環境變數不會被覆蓋；沒有 `.env` 時直接使用環境變數。
- Google 模式的設定步驟（建立服務帳號、啟用 Sheets API、共用試算表）見 `README.md`「Google 模式」。

### 2.4 指令

| 指令 | 用途 |
| --- | --- |
| `npm run dev` | 先建置 shared，再以 concurrently 同時執行 shared（`tsc -w`）、server（`tsx watch`，:3000）、client（Vite，:5173）。瀏覽器開 <http://localhost:5173>。**長時間執行，請在自己的終端機執行**，不要讓 AI 代理在對話中執行 |
| `npm test` | 全部 unit 與 integration 測試（Vitest workspace：shared、server、client） |
| `npm run test:coverage` | 同上並檢查覆蓋率門檻（TEST_SPEC §2.3，設定在 `vitest.config.ts`） |
| `npm run lint` | `eslint .` ＋ `tsc --noEmit`（shared、server、client、e2e） |
| `npm run test:e2e` | Playwright 自動執行 `npm run build && npm start`（`SHEETS_MODE=fake`、`DB_PATH=:memory:`、`PORT=3100`、`TEACHER_PASSWORD=e2e-pass`，設定在 `e2e/playwright.config.ts` 的 `webServer.env`）後跑 `e2e/tests/*.spec.ts`；截圖存 `e2e/artifacts/<ID>.png` |
| `npm run test:e2e -- -g "<測試 ID>"` | 只跑名稱含該 ID 的 E2E，例如 `npm run test:e2e -- -g "E2E-03"` |
| `npm run fixtures` | 由 `fixtures/sheets/template-{a,b}.xlsx` 重新產生 `fixture-template-{a,b}.snapshot.json`（exceljs，輸出固定，可重複執行）。產物已 commit，平常不需要執行 |
| `npm run build`／`npm start` | 建置後只用一個 port（:3000）執行，server 同時提供 client 靜態檔 |

`predev`、`pretest`、`pretest:coverage`、`prelint` 會自動先執行 `npm run build:shared`（因為 server、client 引用的是 `shared/dist`）。

### 2.5 Windows、macOS、Linux 的差異

| 項目 | Windows | macOS／Linux |
| --- | --- | --- |
| 複製 `.env` | `Copy-Item .env.example .env`（PowerShell） | `cp .env.example .env` |
| 帶 `--` 參數的 npm 指令 | **PowerShell 必須改用 `npm.cmd`**，見下方 | 直接 `npm run test:e2e -- -g "E2E-01"` |
| Edge | Windows 11 內建 | 需另外安裝 Microsoft Edge |
| npm scripts 的 shell | cmd.exe（npm 預設） | sh |
| 路徑分隔符 | `\`（Playwright 輸出會顯示 `e2e\tests\...`） | `/` |

**Windows PowerShell 與 `--`**：在 PowerShell 直接打 `npm`，實際執行的是 `npm.ps1`，它會把 `--` 吃掉，`-g` 因此被 npm 當成「global」旗標（錯誤訊息類似 `Workspaces not supported for global packages`）。請改用 `npm.cmd`：

```powershell
npm.cmd run test:e2e -- -g "E2E-01"
```

（另一種寫法 `npm run test:e2e '--' -g "E2E-01"` 依 `docs/test-report.md` Q-5 紀錄也可用；本次交接只實測了 `npm.cmd` 寫法。）cmd.exe、Git Bash、macOS、Linux 不受影響。

專案規則（`AGENTS.md` §4）：npm scripts 不得用 `VAR=value 指令`（需要時用 `cross-env` 或 `webServer.env`）、不得用 `rm -rf`／`cp`／`mv`（改用 Node 腳本，例如 `scripts/copy-assets.mjs`）；程式中的路徑一律 `path.join`／`path.resolve`，ESM 不可用 `__dirname`（改用 `fileURLToPath(new URL(..., import.meta.url))`）。

---

## 3. 目錄結構（對照 TECH_SPEC §2）

```
/
├─ package.json            # npm workspaces: shared, server, client, e2e；根目錄 scripts（§2.4）
├─ tsconfig.base.json      # strict、ES2022
├─ eslint.config.js        # ESLint 9 flat config + typescript-eslint
├─ vitest.config.ts        # 覆蓋率設定與 TEST_SPEC §2.3 門檻、排除清單
├─ vitest.workspace.ts     # 三個測試專案（shared/server: node；client: jsdom）與 node:sqlite shim
├─ .env.example  .gitignore  .gitattributes（LF）
├─ AGENTS.md  CLAUDE.md    # AI 規則（Codex 讀 AGENTS.md；Claude 讀 CLAUDE.md → AGENTS.md）
├─ README.md               # 功能清單、如何執行（每個 change 完成都要更新）
├─ HANDOFF.md              # 本文件
├─ .agents/skills/  .claude/skills/   # OpenSpec 產生的 skill，不得修改
├─ docs/
│   ├─ PRD.md  TECH_SPEC.md  TEST_SPEC.md      # 需求與契約，不得修改
│   ├─ ui/UI_SPEC.md  ui/*.png                  # 畫面規格與設計稿，不得修改
│   ├─ manual-test.md  manual-test/001/ 002/    # 人工驗收紀錄與截圖（003、004 列已預留）
│   └─ test-report.md                           # 測試報告、待釐清 Q-1～Q-8
├─ fixtures/sheets/
│   ├─ template-a.xlsx  template-b.xlsx                          # 範本原檔
│   ├─ fixture-template-a.snapshot.json  fixture-template-b.snapshot.json  # 由 npm run fixtures 產生
│   └─ template-a.expected.json  template-b.expected.json        # 手寫的期望解析結果
├─ scripts/
│   ├─ copy-assets.mjs      # 跨平台把 schema.sql 複製到 server/dist（取代 cp）
│   └─ xlsx-to-snapshot.mjs # npm run fixtures
├─ openspec/
│   ├─ config.yaml          # 專案背景、change 對照、capability 命名、文件規則
│   ├─ specs/               # 主規格（§1.2）
│   └─ changes/archive/     # 001、002 的 proposal、design、specs、tasks
├─ shared/src/              # @quiz/shared（編譯到 shared/dist）
│   ├─ types.ts  errors.ts  constants.ts  validation.ts  index.ts
├─ server/src/
│   ├─ index.ts  app.ts  config.ts
│   ├─ ports/    clock.ts  scheduler.ts  ids.ts  sheetsGateway.ts
│   ├─ sheets/   a1.ts  parser.ts  googleGateway.ts  fakeGateway.ts   # exporter.ts 尚未建立（004）
│   ├─ domain/   phase.ts  projections.ts                             # ranking.ts、settlement.ts 尚未建立（003）
│   ├─ db/       schema.sql  db.ts  repo.ts
│   ├─ services/ sessionService.ts  authService.ts
│   ├─ http/     teacherRoutes.ts  publicRoutes.ts  playRoutes.ts  devRoutes.ts  auth.ts  errorHandler.ts
│   └─ realtime/ socket.ts  broadcaster.ts
│   （export/csv.ts 尚未建立（004）；boot/recover.ts 尚未建立（003））
├─ server/test/             # 與 src 同結構；helpers/ 放測試替身；integration/ 放 *.it.test.ts
├─ client/src/
│   ├─ main.tsx  App.tsx  api.ts  socket.ts  storage.ts  messages.ts   # format.ts 尚未建立（003）
│   ├─ hooks/    useTeacher.ts  usePlay.ts                             # useServerClock.ts 尚未建立（003）
│   ├─ pages/    Home.tsx  TeacherLogin.tsx  TeacherDashboard.tsx  Join.tsx  Play.tsx
│   ├─ components/ （§6.2）
│   └─ styles/   tokens.css  app.css
├─ client/test/             # Vitest + React Testing Library（components/、pages/、helpers.tsx、setup.ts）
└─ e2e/  playwright.config.ts  tests/helpers.ts  tests/join.spec.ts  tests/import.spec.ts
```

TECH_SPEC §2 列出的 `diagrams/`（PlantUML，註明「SpecKit 組必備」）目前**不存在**；OpenSpec 組是否需要「未確認」。

各檔用途重點：

| 檔案 | 用途 |
| --- | --- |
| `server/src/index.ts` | 讀 `.env` → `loadConfig` → `createSheetsGateway` → `openDb` → `createApp` → `listen`（003 需在這裡呼叫 recover，TECH_SPEC §2「啟動、recover」） |
| `server/src/app.ts` | `createApp(deps: AppDeps)` 回傳 `{ app, httpServer, io, service }`；以延遲綁定解決 broadcaster ↔ service 循環相依 |
| `server/src/config.ts` | `loadConfig(env, baseDir)`、`ConfigError`、`createSheetsGateway(config)` |
| `server/src/db/schema.sql` | TECH_SPEC §5 **全部**資料表（含 drafts、submissions 與 `uq_sub_team_q_live` 唯一索引）都已建立，003 不需改 schema |
| `server/src/db/db.ts` | `openDb(path)`、`withTransaction(db, fn)`（`BEGIN IMMEDIATE`／`COMMIT`／`ROLLBACK`） |
| `server/src/http/errorHandler.ts` | `AppError` → `HTTP_STATUS[code]`；ZodError／JSON 解析錯誤 → 422 `INVALID_INPUT`；其他 → 500 `INTERNAL` |
| `server/src/http/auth.ts` | `bearerToken`、`requireTeacher(auth)`、`requireMember(service)`（`res.locals.member`、`res.locals.token`） |

---

## 4. 已實作的介面

### 4.1 `SessionService`（`server/src/services/sessionService.ts`，TECH_SPEC §7.9）

| 方法 | 狀態 | 備註 |
| --- | --- | --- |
| `createSession(input)` | 已實作（001） | |
| `getCurrentSession()` | 已實作（001） | |
| `getTeacherView(sessionId)` | 已實作（001） | |
| `updateSettings(sessionId, input)` | 已實作（001） | |
| `importSheet(sessionId, spreadsheetInput)` | 已實作（002） | 交易內 `deleteQuestionsBySession`（drafts、submissions 由 `ON DELETE CASCADE` 一併刪除） |
| `getPublicInfo(roomCode)` | 已實作（001） | |
| `join(roomCode, input)` | 已實作（001） | |
| `resolveMember(token)` | 已實作（001） | |
| `getTeamView(memberToken)` | 已實作（001） | |
| `setOnline(memberId, online)` | 已實作（001） | 上線狀態只存在記憶體 `Set` |
| `loadAggregate(sessionId)` | 已實作（契約擴充，001 design D12） | **`drafts: []`、`submissions: []` 寫死**，003 必須改為從 repo 讀 |
| `start`、`end`、`reset`、`updateDraft`、`submit`、`withdraw`、`settleWindow`、`recover` | **尚未實作（003）** | 演算法見 TECH_SPEC §7.9、§7.12 |
| `rejectWinner`、`exportToSheet`、`restoreSheet`、`exportCsv` | **尚未實作（004）** | |

`ServiceDeps` 已依契約包含 `scheduler`，但目前沒有任何程式呼叫它。

### 4.2 `AuthService`（`server/src/services/authService.ts`，TECH_SPEC §7.10）

全部已實作：`login(password)`、`verifyTeacher(token)`，以及契約擴充 `isTeacher(token): boolean`（Socket 驗證用）。teacher token 只存在記憶體，server 重啟後失效。

### 4.3 `Repo`（`server/src/db/repo.ts`，非 TECH_SPEC 契約，可自由擴充）

| 類別 | 方法 |
| --- | --- |
| 交易 | `db`（原生 `DatabaseSync`）、`transaction(fn)` |
| sessions | `insertSession`、`getSession`、`getSessionByRoomCode`、`getLatestSession`、`roomCodeExists`、`updateSession(id, patch: SessionPatch)`（`SessionPatch` 另可寫 `importSummary`）、`getImportSummary` |
| questions、answer_slots | `insertQuestion`、`listQuestions`（依題號）、`insertSlot`、`listSlotsBySession`（依題號、subNo）、`deleteQuestionsBySession` |
| teams | `insertTeam`、`listTeams`、`getTeam`、`deleteTeams` |
| members | `insertMember(m, nicknameKey)`（重複 → `NICKNAME_TAKEN`）、`getMemberByToken`、`getMemberById`、`listMembersBySession`、`countMembers`、`updateMemberLastSeen` |
| **drafts、submissions、seq** | **尚未實作（003，§14.1「repo（drafts、submissions、seq）」）**；也沒有更新題目 `state`／`window_ends_at` 的方法 |

### 4.4 Projections（`server/src/domain/projections.ts`，TECH_SPEC §7.8）

| 函式／欄位 | 狀態 |
| --- | --- |
| `SessionAggregate` | 已定義；另有選填欄位 `importSummary?`（002 契約擴充） |
| `questionInfo(q, slots)` | 已實作（002） |
| `projectTeacherView` | 已實作，但以下為空值：`questions[].winnerTeamId = null`、`teams[].score = 0`、`cells = []`。`questions[].state`、`windowEndsAt` 已直接取自題目資料（目前題目永遠是 `open`、`null`） |
| `projectTeamView` | 已實作，但 `drafts = {}`、`mySubmissions = {}`、`results = null`（固定值） |
| `buildResults(agg)` | **尚未建立（003）** |
| `buildCsvRows(agg)` | **尚未建立（004）** |

003 要補：cells、winnerTeamId、score、drafts、mySubmissions、`buildResults`（`results` 只有 `phase === 'ENDED'` 時才呼叫）。004 要補：`buildCsvRows`。

### 4.5 Broadcaster 與 Socket（`server/src/realtime/`，TECH_SPEC §7.11、§9）

- `broadcaster.ts`：`PublishScope`、`Broadcaster`、`createSocketBroadcaster(io, load, clock)`、`nullBroadcaster`，全部已實作；每次 `publish` 只載入一次 aggregate，組別一律經 `projectTeamView`。
- `socket.ts`：`registerSocket(io, service, auth)`（契約擴充），已實作 teacher／member 驗證、room 分派、連線後立即推送、多分頁上線計數。
- 目前呼叫 `publish` 的地方：createSession、updateSettings、importSheet（預設範圍）；join、setOnline（老師＋該組）。003 依 TECH_SPEC §9.3 補上 start、end、reset、settleWindow、submit、withdraw（全部）與 updateDraft（`{ teacher: false, teamIds: [teamId] }`）。

### 4.6 Sheets gateway

| 項目 | 狀態 |
| --- | --- |
| `a1.ts`（全部）、`parser.ts`（`parseGuidedNotes`、`summarize`） | 已實作（002） |
| `fakeGateway`：`fetchSnapshot`、`getSnapshot`、`reset` | 已實作（002） |
| `googleGateway`：`createGoogleGateway`、`fetchSnapshot`、`mapGoogleError`、`rangeOrigin` | 已實作（002） |
| `fakeGateway.writeCells`、`googleGateway.writeCells` | **佔位，一律丟 `AppError('SHEETS_ERROR')`（004）**；fake 版還要寫到 `data/fake-sheets/${id}.json`（TECH_SPEC §7.4） |
| `sheets/exporter.ts`、`export/csv.ts` | **尚未建立（004）** |

### 4.7 HTTP 路由

| 已實作 | 尚未實作 |
| --- | --- |
| `POST /api/teacher/login`、`POST /sessions`、`GET /sessions/current`、`GET /sessions/:id`、`PATCH /sessions/:id/settings`、`POST /sessions/:id/import` | 003：`POST /sessions/:id/start`、`/end`、`/reset`；004：`/questions/:qid/reject-winner`、`/export`、`/restore`、`GET /export.csv` |
| `GET /api/public/sessions/:roomCode`、`POST /api/public/sessions/:roomCode/join` | — |
| `GET /api/play/state` | 003：`PUT /drafts/:questionId`、`POST /submissions`、`POST /submissions/:id/withdraw` |
| `GET /api/dev/fake-sheets/:id`、`POST /api/dev/fake-sheets/:id/reset`（只在 fake 模式掛載，不需 token） | — |

注意：async 路由要用 `try/catch` 把錯誤交給 `next(err)`（Express 4 不會接住 Promise 錯誤），寫法見 `teacherRoutes.ts` 的 import 路由。`/api/teacher` 在 `/login` 之後掛了 `router.use(requireTeacher(auth))`，新路由放在它之後即可。

### 4.8 shared（`shared/src/`）

`types.ts`（TECH_SPEC §4 全部型別，含 `Draft`、`Submission`、`RankedSubmission`、`TeacherCell`、`Results`）、`errors.ts`（§11 全部錯誤碼與 HTTP 對照）、`constants.ts`（§3.3 全部常數，含 `WITHDRAW_LIMIT_MS`、`DRAFT_DEBOUNCE_MS`）、`validation.ts`（`normalizeNickname`、`nicknameKey`、`normalizeRoomCode`、`validateAnswers`）**都已完成**，003／004 直接使用，不需新增型別。

---

## 5. 測試慣例

### 5.1 位置與命名

- 位置依 TEST_SPEC §2.1：`shared/test/`、`server/test/<與 src 同名資料夾>/`、`server/test/integration/*.it.test.ts`、`client/test/{components,pages}/`、`e2e/tests/*.spec.ts`。003 會新增例如 `server/test/domain/ranking.test.ts`、`settlement.test.ts`、`server/test/services/session.{phase,draft,submit,fair,withdraw,recover}.test.ts`、`client/test/format.test.ts`、`useServerClock.test.ts`。
- **測試名稱必須包含 TEST_SPEC 的案例 ID**，例如 `it('UT-SVC-IMPORT-01 匯入 fixture-template-a', …)`、`test('E2E-03 …', …)`。`-g "E2E-xx"` 就是靠名稱篩選。
- 額外補充的測試（沒有 ID）可以寫，但不得放寬或刪除有 ID 的斷言，也不得加 `skip`／`only`／`fixme`。
- unit 與 integration 不得依賴真實時間、亂數或網路（IT-PERF、IT-CONC 例外：TEST_SPEC §6 規定使用真實 clock 與 timer scheduler）。

### 5.2 測試替身（`server/test/helpers/`）

| 檔案 | 用法 |
| --- | --- |
| `fakeClock.ts` | `new FakeClock(start = 1_700_000_000_000)`；`now()`、`set(t)`、`advance(ms)` |
| `manualScheduler.ts` | `new ManualScheduler(clock)`；`schedule(key, at, fn)`（同 key 取代）、`cancel`、`cancelAll`、`pending()`、`advanceTo(t)`（依到期順序把 clock 設為各 `at` 並執行）、`advance(ms)` |
| `seqIdGen.ts` | `new SeqIdGen(roomCodes?)`；`id('sub')` → `sub_1`…、`token()` → `tok_n`、`roomCode()` 預設 `AAAAA2`、`AAAAA3`… |
| `inMemorySheets.ts` | `new InMemorySheetsGateway(snapshots)`；`writes`（每次 `writeCells` 的紀錄）、`failNext(code)`、`current(id)`；`writeCells` 已能修改記憶體副本（004 可直接用） |
| `recordingBroadcaster.ts` | `calls: { sessionId, scope? }[]`，用來斷言推播次數與範圍 |
| `fakeIo.ts` | 記錄 `io.to(room).emit(event, payload)`，`inRoom(room)`；UT-BC 使用 |
| `fixtures.ts` | `loadSnapshot('template-a'｜'template-b')`（讀 `fixture-template-*.snapshot.json`）、`loadExpected(name)`、`shiftGrid`、`removeMerges`、`setCell`、`prependSheet`（皆回新物件、不寫檔） |
| `makeTestService.ts` | `makeTestService(opts?)` → `{ service, repo, clock, scheduler, ids, gateway, broadcaster }`；DB `:memory:`；預設 snapshots 為 `{ 'fixture-template-a', 'fixture-template-b' }` |
| `nodeSqliteShim.ts` | 只給 Vitest 使用（見 §8），不要在產品程式 import |
| **`seed.ts`** | **尚未建立，屬於 003**（§14.1「測試替身 seed.ts」）。簽名見 TEST_SPEC §3：`seedRunning(t, opts?)` → `{ sessionId, teamIds, tokens, q }`，預設 template-a、3 組、每組 2 人、speed，完成後 phase = RUNNING |

範例（service 單元測試）：

```ts
import { describe, expect, it } from 'vitest';
import { makeTestService } from '../helpers/makeTestService.js';

describe('SessionService …', () => {
  it('UT-SVC-XXX-01 …', async () => {
    const t = makeTestService();
    const { session } = t.service.createSession({ fairnessMode: 'fair', windowSec: 3 });
    await t.service.importSheet(session.id, 'fixture-template-a');
    // 需要後續階段時可直接改 repo：t.repo.updateSession(session.id, { phase: 'RUNNING' })
    t.scheduler.advance(3000);              // 觸發到期的視窗
    expect(t.broadcaster.calls.at(-1)).toEqual({ sessionId: session.id });
  });
});
```

TEST_SPEC §3 的答案常數：第 1 題 `['CPU','作業系統']`、第 2 題 `['演算法','堆疊']`、第 3 題 `['0']`、第 4 題 `['IP']`。

### 5.3 Integration test

`server/test/integration/helpers.ts`：`startTestServer(opts?)` 以 `createApp` 在隨機 port 啟動真實 HTTP＋Socket.IO（`:memory:`、FakeClock、ManualScheduler、InMemorySheetsGateway），回傳 `request`（supertest）、`connect(auth)`（socket.io-client，不自動重連）、`loginTeacher()`、`close()`，以及 `service`、`repo`、`clock`、`scheduler`、`gateway`。另有 `waitFor(socket, event)`、`until(cond)`。

IT-CONC-01、IT-PERF-01 需要真實 clock／timer scheduler、IT-RESTART-01 需要暫存檔案 DB 並重建 app：目前 `startTestServer` 不支援這些選項，003 需要擴充（只改 test helper，不是契約）。

### 5.4 Client 測試

- `client/test/setup.ts`：每個測試後 `cleanup()`、清空 localStorage／sessionStorage、還原 mock。
- `client/test/helpers.tsx`：`renderRoutes(path, routes)`（MemoryRouter）、`LocationProbe`（確認導頁）、`apiError(status, code)`、`makeSession`、`makeTeacherView`、`makeTeamView`。
- 頁面測試以 `vi.mock('../../src/api', …)`、`vi.mock('../../src/socket', …)` 取代網路（範例見 `client/test/pages/Play.test.tsx`）。

### 5.5 E2E

- `e2e/tests/helpers.ts`：`resetFakeSheets(request)`（每個 spec 的 `beforeEach` 必須呼叫，TEST_SPEC §7）、`loginTeacher(page)`、`ensureSession(page)`（系統只有一個活動：有 `btn-create-session` 才建立）、`joinStudent(browser, roomCode, teamIndex, nickname)`（每位學生一個 `browser.newContext()`）、`screenshotById(page, title)`、`runSuffix()`（不重複暱稱後綴）。
- `workers: 1`、所有 spec 共用同一個 server 與記憶體 DB。`join.spec.ts` 以 `beforeAll` 準備資料，讓 `-g` 單獨執行任一案例也能成功。
- 選取元素只用 `data-testid`（`testIdAttribute: 'data-testid'`）。

---

## 6. 前端慣例

### 6.1 樣式

- 設計變數：`client/src/styles/tokens.css`（UI_SPEC §2.1 顏色、§2.2 字型，例如 `--color-primary`、`--color-winner`、`--color-pending-bg`、`--font-mono`）。新增樣式一律使用這些變數，不寫死色碼。
- 共用樣式與版面：`client/src/styles/app.css`（按鈕、輸入框、PhaseBadge 四色、ErrorBanner、成功／警告訊息、老師端兩欄、學生端 560px 置中）。
- 一般 CSS，不使用 UI 框架或 Tailwind；圖示用 `client/src/components/icons.tsx` 的 inline SVG（`AlertIcon`、`LogoutIcon`、`PlusIcon`、`MonitorIcon`、`UsersIcon`、`SpinnerIcon`、`CheckIcon`、`WarningIcon`、`ClockIcon`、`DocumentIcon`）。
- UI 依 `docs/ui/UI_SPEC.md` 與 `docs/ui/*.png`；003 主要對照 §4.7 StatusGrid、§5.3 AnswerCard、設計稿 `T3_teacher_running.png`、`S3_student_play.png`；004 對照 §4.8、§5.4、`T4_teacher_results.png`、`S4_student_results.png`、`E5_student_states.png`（判錯）。UI_SPEC 只決定外觀，不得因此增減功能。

### 6.2 共用元件（`client/src/components/`）

| 元件 | testid |
| --- | --- |
| `Brand` | — |
| `ErrorBanner` | `error-banner` |
| `PhaseBadge`（另匯出 `PHASE_LABEL`） | `phase-badge` |
| `LoginForm` | `teacher-password`、`teacher-login-submit` |
| `SettingsForm` | `settings-team-count`、`settings-mode-fair`、`settings-mode-speed`、`settings-window-sec`、`settings-save` |
| `ImportForm` | `import-input`、`import-submit` |
| `ImportSummary` | `import-summary`、`import-question-count`、`import-group-count`、`import-warning-{i}`（i 從 0） |
| `RoomCode` | `room-code` |
| `TeamList` | `team-row-{index}`、`team-member-count-{index}` |
| `JoinForm` | `join-room`、`join-room-next`、`join-team-{index}`、`join-nickname`、`join-submit` |
| `TeamHeader` | `team-name`、`my-nickname`、`team-members` |

尚未建立：003 的 `ControlBar`、`StatusGrid`、`AnswerCard`；004 的 `ResultsTable`、`ExportPanel`、`StudentResults`（testid 見 TECH_SPEC §10.4）。

### 6.3 頁面與路由（`client/src/App.tsx`，TECH_SPEC §10.1 全部已建立）

| 路徑 | 頁面 | 目前內容 |
| --- | --- | --- |
| `/` | `Home` | 老師／學生入口 |
| `/teacher/login` | `TeacherLogin` | `LoginForm` |
| `/teacher` | `TeacherDashboard` | 無活動 → 建立活動；有活動 → 控制列文字（`ControlText`，**還沒有 ControlBar 按鈕**）、匯入卡（只在 SETUP／READY 顯示）、設定卡、房間碼、組別；`teacher-logout` |
| `/join` | `Join` | `JoinForm`；已有有效 token 時導向 `/play` |
| `/play` | `Play` | `TeamHeader`；無題目 →「老師尚未匯入題目」；有題目 →「等待老師開始／共 n 題，開始後才能作答」（**還沒有 AnswerCard**） |

其他路徑導回 `/`。

### 6.4 Hooks 與工具

| 檔案 | 已有 | 尚未實作 |
| --- | --- | --- |
| `hooks/useTeacher.ts` | `view`、`error`、`busy`、`loading`（內部輔助）、`createSession`、`updateSettings`、`importSheet` | 003：`start`、`end`、`reset`；004：`rejectWinner`、`exportToSheet`、`restoreSheet`、`downloadCsv` |
| `hooks/usePlay.ts` | `view`、`me`、`error` | 003：`setDraft`（立即更新本地，300 ms debounce 後 PUT）、`submit`、`withdraw` |
| `hooks/useServerClock.ts` | — | 003 新建 |
| `format.ts` | — | 003 新建 |
| `api.ts` | `ApiError`（另有 `'NETWORK'` code）、`login`、`getCurrentSession`、`getSession`、`createSession`、`updateSettings`、`importSheet`、`getPublicInfo`、`joinSession`、`getPlayState` | 003／004 的 API 函式 |
| `socket.ts` | `connectTeacher`、`connectMember`（收到快照直接取代 view；`UNAUTHORIZED` 時呼叫 callback） | — |
| `storage.ts`、`messages.ts` | TECH_SPEC §10.2、§10.6 全部 | — |

### 6.5 如何新增 `data-testid`

1. 只能使用 TECH_SPEC §10.4 列出的名稱（契約，不得改名）；佔位符依原文：`{index}` 為組序（1 起）、`{qNumber}` 為題號、`{subNo}` 為子題序號。
2. 直接寫在 JSX：`<div data-testid={`status-cell-${q.number}-${team.index}`}>`。
3. 數值類 testid 只包住數字本身（例如 `team-member-count-{index}`、`import-question-count`），方便 `toHaveText('2')`。
4. TECH_SPEC 沒列、但測試或樣式需要的元素，優先用文字或 role 選取；真的要新增 testid 時先在 design.md 的 Open Questions 列出並請使用者確認。

---

## 7. 已做的設計決定與 Open Questions 結論

### 7.1 001（`openspec/changes/archive/2026-11-17-001-session-and-join/design.md`）

| # | 問題 | 結論 |
| --- | --- | --- |
| OQ1 | E2E 前置的 fake-sheets reset 需要 002 的路由 | 001 不呼叫；002 起**所有** E2E spec 在 `beforeEach` 呼叫 `resetFakeSheets`（已完成） |
| OQ2 | IT-AUTH-01 呼叫的 `GET /api/teacher/sessions` 不存在 | `requireTeacher` 掛在整個 `/api/teacher`（`/login` 除外），任何路徑不帶 token 都回 401 |
| OQ3 | 控制列的 `btn-start`／`btn-end`／`btn-reset` | 001、002 只做文字，**三顆按鈕由 003 的 ControlBar 放進控制列右側** |
| OQ4 | 001 沒有 SheetsGateway | 001 用 stub；002 已由 `createSheetsGateway` 取代 |
| OQ5／D12 | 契約擴充（只新增、不改名） | `createApp` 多回傳 `service`、`AppDeps` 型別、`AuthService.isTeacher`、`SessionService.loadAggregate`、`registerSocket`、前端 `ApiError` 的 `'NETWORK'` code |

其他 001 決定：shared 以 `tsc` 編譯到 `dist` 供 server／client 引用（D1）；不使用 `cross-env`，env 由 `process.loadEnvFile` 與 `webServer.env` 提供（D2）；E2E 由「server 提供建置後的 client」執行，不經 Vite（D3）；`getLatestSession` 依 `created_at DESC, rowid DESC`（D4）；roomCode 重抽 10 次仍重複時丟一般 `Error`（→ 500）（D5）。

### 7.2 002（`openspec/changes/archive/2026-11-19-002-guided-notes-import/design.md`）

| # | 問題 | 結論 |
| --- | --- | --- |
| OQ1 | fixture snapshot 檔名（TECH_SPEC §2、TEST_SPEC §4 寫 `template-a.snapshot.json`，§7.4 的 id 為 `fixture-template-a`） | **A 案（使用者確認）：snapshot 檔為 `fixtures/sheets/fixture-template-a.snapshot.json`、`fixture-template-b.snapshot.json`**；fakeGateway 完全依 §7.4 讀 `${id}.snapshot.json`，不做前綴轉換；xlsx 與 `*.expected.json` 維持 `template-*`；`loadSnapshot('template-a')` 內部讀 `fixture-template-a.snapshot.json`；makeTestService 預設 key 為 `fixture-template-a`／`fixture-template-b`。記錄在 `docs/test-report.md` Q-7 |
| OQ2 | devRoutes 權限與尚未讀過的 id | 不需 token；GET 尚未讀過的 id 先從 fixture 載入，檔案不存在 404 `SHEETS_NOT_FOUND` |
| OQ3 | 後備規則的前綴 | 全形、半形括號皆可觸發 |
| OQ4 | 警告 message 文字 | 依設計稿 E4 B 句型由伺服器產生，前端直接顯示 |
| OQ5 | `DUPLICATE_QUESTION_NUMBER` 訊息 | 伺服器 message 含重複題號；前端依錯誤碼顯示「題號重複」 |
| OQ6 | gateway 組裝位置 | `config.ts` 提供 `createSheetsGateway`，`index.ts` 呼叫 |
| OQ7 | UT-SVC-IMPORT-02 的草稿 | 測試以 `repo.db` 原生 SQL 插入草稿（drafts repo 屬於 003），刪除靠 `ON DELETE CASCADE` |
| OQ8 | 學生等待提示卡（超出 002 FE 範圍，使用者已接受） | 只做深色提示卡；S2 下方停用的作答卡屬於 003 的 AnswerCard |
| OQ9 | E2E-01 使用 `ensureSession` | 已有活動就沿用 |
| OQ10 | `import-warning-{i}` 起點 | 從 **0** 開始（陣列索引），記錄在 `docs/test-report.md` Q-8 |
| 契約擴充 | — | `SessionAggregate.importSummary?`、`AppDeps.devSheets?`、`createFakeGateway` 回傳值另有 `getSnapshot`／`reset`、`createSheetsGateway`、Repo 新方法 |

其他 002 決定：`importSheet` 所有可能失敗的步驟都在交易前完成，交易內再 `assertPhase` 一次，失敗時不改 phase、不推播（D6）；設計稿 E4 B 題號卡沒有「單題」字樣，依 UI_SPEC 文字顯示「單題」；匯入畫面不顯示 fake／google 模式提示（PRD §10、MA-09）。

### 7.3 UI_SPEC §8 決策紀錄（文件既有，不需另外確認）

| # | 項目 | 決定 |
| --- | --- | --- |
| 1 | 搶答中能否判錯 | 後端允許（RUNNING、ENDED）；畫面只在結果表提供判錯按鈕，即時表只顯示「✗ 判錯」狀態 |
| 2 | 分數名次 | 只依 `Results.scores` 順序排列，不顯示「第 n 名」 |
| 3 | 兩個提示文字 | 保留「重新開始一輪會清除本輪紀錄，請先下載 CSV」與設定「尚未儲存」 |
| 4 | 已有活動時再建立 | 後端不擋；已有活動時前端不顯示建立按鈕 |
| 5 | 題目顯示 | 只顯示題號（UI_SPEC §1.1、PRD FR-02） |

### 7.4 `docs/test-report.md` 待釐清清單

Q-1～Q-8 都已有採用做法：Q-1～Q-4 同 001 OQ1～OQ4；Q-5 PowerShell 吞掉 `--`；Q-6 Vitest 無法載入 `node:sqlite`（以 shim 解決）；Q-7 fixture 檔名；Q-8 `import-warning-{i}` 起點。

---

## 8. 已知問題與注意事項

1. **`node:sqlite` 的 ExperimentalWarning**：啟動 server、跑測試時會出現 `ExperimentalWarning: SQLite is an experimental feature and might change at any time`，屬正常現象，不影響結果。
2. **Vitest 載入 `node:sqlite`**：Vite 5／vite-node 會把 `node:sqlite` 當成一般套件而解析失敗；`vitest.workspace.ts` 以 plugin 把它導向 `server/test/helpers/nodeSqliteShim.ts`。產品程式照常 `import 'node:sqlite'`，不要改。不得改用 better-sqlite3 等原生模組。
3. **Playwright 使用系統 Edge**（`channel: 'msedge'`）：不要執行 `npx playwright install` 下載瀏覽器；macOS／Linux 必須先裝 Edge。E2E 以 `npm run build && npm start` 啟動 server（port 3100），第一次會花較久時間建置；`reuseExistingServer: !process.env.CI`，若 3100 已有舊 server 在跑會直接沿用，改了程式後請先關掉它。
4. **Windows PowerShell 與 `--`**：帶 `--` 參數的 npm 指令改用 `npm.cmd`（§2.5）。在 PowerShell 跑 Playwright 時另可能出現 `The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set` 警告，不影響結果。
5. **Windows 路徑**：程式一律 `path.join`／`path.resolve`／`fileURLToPath`；不要用字串拼接 `/`，也不要在 npm scripts 用 Unix 指令。Playwright 輸出顯示 `e2e\tests\...` 是正常的。
6. **googleapis 的 `keyFilename` deprecation 警告**：`SHEETS_MODE=google` 啟動時，google-auth-library 因 `new google.auth.GoogleAuth({ keyFile, … })`（`server/src/config.ts`）印出 `The keyFilename option is deprecated…`。只是警告，伺服器正常啟動（`docs/manual-test.md` MA-01 備註）。是否要改寫目前未處理；fake 模式不會出現。
7. **shared 以 dist 發佈**：改了 `shared/src` 後，`npm test`／`npm run lint`／`npm run dev` 會自動重建；若單獨執行其他指令，先 `npm run build:shared`。
8. **系統只有一個活動、E2E 共用記憶體 DB**：E2E spec 依序執行並共用狀態；003 的 E2E-04～11 與 004 的 E2E-12～17 有前後依賴（例如 E2E-11 要先 end、reset 再 start），寫 spec 時要確保 `-g` 單獨執行任一案例也能成功（參考 `join.spec.ts` 的 `beforeAll`）。
9. **teacher token 只存記憶體**：server 重啟（包括 `tsx watch` 因存檔重啟）後老師要重新登入，前端收到 401 會導回登入頁。
10. **上線狀態只存記憶體**：TECH_SPEC §7.12 要求 recover 時全部重設為 offline；目前 online Set 本來就不持久化。
11. **覆蓋率排除**：`server/src/index.ts`、`client/src/main.tsx`、`**/test/**`、`**/*.d.ts`，以及 `config.ts` 建立 Google client 的分支（`/* v8 ignore start/stop */`）。004 實作 `googleGateway.writeCells` 時同樣要以 mock client 測試，而不是排除。

---

## 9. 接手第一步：003 explore 時要特別注意的地方

先讀 `AGENTS.md`、`openspec/config.yaml`、TECH_SPEC §0、§6、§7.6～§7.9、§7.12、§9.3、§10.3～§10.5、§12.3～§12.5、§14.1 第 3 列，以及 TEST_SPEC §3、§5.4、§5.6、§6、§7 中 003 的案例。建議以 `openspec-explore` skill 開始，再 `openspec-propose` 產生 `openspec/changes/003-live-quiz/`（change 名稱固定，不得改名）。

1. **範圍邊界**：003 只做 §14.1 第 3 列。`rejectWinner`、`AnswerCard` 的 rejected 狀態、`ResultsTable`、`StudentResults`、Play 的 ENDED 畫面都屬於 004；但 `buildResults` 與 `TeamView.results`（ENDED 時非 null）屬於 003。ENDED 時學生頁要顯示什麼（AnswerCard 表格寫「隱藏，改顯示 StudentResults」，而 StudentResults 在 004）需要在 design 的 Open Questions 決定。
2. **`loadAggregate` 的 `drafts`／`submissions` 寫死為 `[]`**：新增 repo 方法後要改這裡，否則 projection 永遠看不到送出。
3. **repo 需要新增**：drafts upsert／delete、submissions insert／list／update status 與 orderKey、全域 `seq`（schema 有 `seq INTEGER NOT NULL UNIQUE`）、題目 `state`／`window_ends_at` 更新、reset 用的刪除。`uq_sub_team_q_live` 衝突要轉成 `ALREADY_SUBMITTED`（TECH_SPEC §13）。
4. **submit 與 settleWindow 必須在單一同步交易**內完成（`repo.transaction`），且只透過 `Clock`／`Scheduler`／`IdGen`，不得直接用 `Date.now()`、`setTimeout`、`Math.random()`（TECH_SPEC §0 第 4 點）。scheduler key 為 `` `window:${q.id}` ``。
5. **end 的結算順序**：依 `(windowEndsAt, number)` 對所有 `state=window` 的題目執行 settleWindow，前一題的分數會影響後一題（§7.9 注意事項）；之後 `scheduler.cancel` 全部視窗。
6. **recover 的組裝位置**：§14.1 寫 `sessionService.recover` 與 `boot/recover.ts` 兩者都要；TECH_SPEC §2 寫 `index.ts`「啟動、recover」。兩者的分工（例如 `boot/recover.ts` 只是呼叫 `service.recover()`）「未確認」，建議列為 Open Question。
7. **推播範圍**：依 §9.3；updateDraft 只推本組、不推老師。IT-VIS-01 會以封包檢查他組答案、member id、submission id 是否外洩，`projectTeamView` 只能取本組資料。
8. **ControlBar**：放進 `TeacherDashboard` 控制列右側（001 OQ3），`btn-start`／`btn-end`／`btn-reset` 依 UI_SPEC §4.1「一直顯示」，不允許的階段停用。
9. **`seed.ts`** 依 TEST_SPEC §3 簽名建立（`seedRunning` 是 async，因為需要 `importSheet`），內部應呼叫 003 實作的 `service.start`。
10. **Integration helper 要擴充**：IT-CONC-01、IT-PERF-01 要真實 clock 與 `timerScheduler`；IT-RESTART-01 要暫存檔案 DB（用 `os.tmpdir()` 與 `path.join`，測試後刪除）並以同一 DB 重建 app，期間 clock +5 秒。
11. **前端時間**：`useServerClock` 以 `serverNow - Date.now()` 校正；撤回倒數、判定中倒數都用它。`format.ts` 時間顯示一律 Asia/Taipei（TECH_SPEC §13）。測試用 `vi.useFakeTimers()` 時注意 300 ms 的草稿 debounce（`DRAFT_DEBOUNCE_MS`）。
12. **文件矛盾時停下來問**：不要自行發明行為；列在 design.md 的 Open Questions，並在回覆中提醒使用者（`AGENTS.md` §2）。完成後依 `openspec/config.yaml` 規則更新 `README.md` 的功能清單與如何執行，並在 `docs/manual-test.md` 補 003 的人工驗收列。

004 接手時另外注意：`writeCells` 兩個佔位實作要換掉；fake 版要寫 `data/fake-sheets/${id}.json`（路徑以 `path.join` 組合，資料夾不存在時建立）；寫回位置只能來自 answer_slots，不得寫死儲存格位址（TECH_SPEC §0 第 5 點）；CSV 規則見 §7.5（BOM、`\r\n`、Asia/Taipei、防公式注入）；最後要跑全部測試回歸與 `npm run test:coverage` 門檻。
