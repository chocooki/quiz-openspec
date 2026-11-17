# Design：001-session-and-join

## Context

- repo 目前只有 `docs/`、`fixtures/`、`openspec/`、`AGENTS.md`、`.gitignore`、`.gitattributes`，沒有任何程式碼；本 change 從零建立骨架。動機見 proposal.md「Why」。
- 介面契約（型別、函式簽名、API、事件、錯誤碼、`data-testid`）全部來自 `docs/TECH_SPEC.md`，本文件直接引用、不改名。需求行為見 `specs/` 下四個 capability。
- 限制：Node ≥ 22.13 的 `node:sqlite`（禁止原生 `.node` 模組）、TypeScript strict、所有 npm scripts 必須在 Windows PowerShell、macOS、Linux 都能執行、不得提前實作 002～004。

## Goals / Non-Goals

**Goals:**

- 建立 4 個 workspace 與完整的指令契約（`dev`、`build`、`start`、`test`、`test:coverage`、`test:e2e`、`lint`），讓後續 change 只需加檔案、不需再調整骨架。
- 建立 `shared/` 全部契約與 §5 全部資料表，後續 change 直接沿用。
- 打通「老師登入 → 建立活動 → 學生加入 → 老師即時看到人數」的完整垂直切面（REST + Socket + DB + UI）。

**Non-Goals:**

- 不實作任何題目、草稿、送出、計分、匯入、匯出相關邏輯（見 proposal.md Non-goals）。
- 不實作 ControlBar 三顆按鈕、`devRoutes`、真正的 SheetsGateway。
- 不做 RUNNING／ENDED 階段的專屬畫面；001 中這些階段只會由測試直接改 repo 產生。

## Decisions

### D1. 專案結構與 npm workspaces

```
/
├─ package.json            # workspaces: ["shared","server","client","e2e"]；"type": "module"
├─ tsconfig.base.json      # strict、target ES2022、skipLibCheck
├─ eslint.config.js        # ESLint 9 flat config + typescript-eslint
├─ vitest.workspace.ts     # projects: shared、server、client
├─ vitest.config.ts        # 根目錄 coverage 設定與 §2.3 門檻
├─ .env.example  README.md
├─ scripts/copy-assets.mjs # 以 fs.cpSync 把 server/src/db/schema.sql 複製到 server/dist/db/
├─ shared/  package.json(@quiz/shared)  tsconfig.json  src/{types,errors,constants,validation,index}.ts  test/
├─ server/  package.json(@quiz/server)  tsconfig.json  src/  test/
├─ client/  package.json(@quiz/client)  tsconfig.json  vite.config.ts  index.html  src/  test/
└─ e2e/     package.json(@quiz/e2e)  tsconfig.json  playwright.config.ts  tests/
```

- `@quiz/shared` 以 `tsc` 編譯到 `shared/dist`（ESM + `.d.ts`），`exports` 指向 `dist/index.js`；server、client 以 workspace 相依引用。`shared/test` 直接 import `../src`，覆蓋率計在 `shared/src`。
  - 替代方案：tsconfig paths／Vite alias 直接吃原始碼。放棄原因：tsc 輸出給 Node 執行時仍需另外處理路徑對應，dist 方式在 dev、test、build、start 四種情境都一致。
- server、shared 使用 `module: NodeNext`（import 寫 `.js` 副檔名）；client 使用 `moduleResolution: Bundler`。

### D2. npm scripts（根目錄）

| 指令 | 內容 | 說明 |
| --- | --- | --- |
| `build:shared` | `npm run build -w shared` | `tsc -p shared` |
| `predev`／`pretest`／`pretest:coverage`／`prelint` | `npm run build:shared` | 確保 shared dist 存在 |
| `dev` | `concurrently -n shared,server,client "npm run dev -w shared" "npm run dev -w server" "npm run dev -w client"` | shared `tsc -w`；server `tsx watch src/index.ts`（:3000）；client `vite`（:5173，proxy `/api`、`/socket.io`（`ws: true`）→ 3000） |
| `build` | `npm run build -w shared && npm run build -w server && npm run build -w client` | server：`tsc -p . && node ../scripts/copy-assets.mjs` |
| `start` | `node server/dist/index.js` | server 若找到 `client/dist` 就提供靜態檔與 SPA fallback（非 `/api`、`/socket.io` 的 GET 回 `index.html`） |
| `test` | `vitest run` | 讀 `vitest.workspace.ts`，跑 shared、server、client 全部 UT + IT |
| `test:coverage` | `vitest run --coverage` | 門檻見 D10 |
| `test:e2e` | `playwright test -c e2e/playwright.config.ts` | `npm run test:e2e -- -g "E2E-03"` 會把 `-g "E2E-03"` 接在指令最後，直接交給 Playwright |
| `lint` | `eslint . && tsc --noEmit -p shared && tsc --noEmit -p server && tsc --noEmit -p client && tsc --noEmit -p e2e` | |

- `&&` 在 npm 預設 shell（Windows 為 cmd.exe，macOS／Linux 為 sh）都可用；不使用 `VAR=value cmd`、`rm`、`cp`。
- 環境變數：server 透過 `process.loadEnvFile()`（Node 22 內建，`.env` 不存在時略過）讀取；E2E 透過 `webServer.env` 設定。不需要 `cross-env`；若後續真的需要在 script 設變數，一律用 `cross-env`。

### D3. e2e/playwright.config.ts（[QA]）

```ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// 專案為 ESM（"type": "module"），不得使用 __dirname
const repoRoot = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

export default defineConfig({
  testDir: './tests',
  fullyParallel: false, workers: 1,           // 共用同一個 server 與記憶體 DB
  use: { baseURL: 'http://localhost:3100', channel: 'msedge', testIdAttribute: 'data-testid' },
  projects: [{ name: 'msedge', use: { ...devices['Desktop Edge'], channel: 'msedge' } }],
  webServer: {
    command: 'npm run build && npm start',
    cwd: repoRoot,
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { SHEETS_MODE: 'fake', DB_PATH: ':memory:', TEACHER_PASSWORD: 'e2e-pass', PORT: '3100',
           FAKE_SHEETS_DIR: './fixtures/sheets' },
  },
});
```

- E2E 透過「server 提供建置後的 client」執行，不需要 Vite dev server，也不需要設定 proxy 目標。
- `e2e/tests/helpers.ts`：`loginTeacher(page)`、`ensureSession(page)`（登入後若有 `btn-create-session` 才按，因為系統只有一個活動、各 spec 共用記憶體 DB）、`joinStudent(browser, roomCode, teamIndex, nickname)`（每位學生一個 `browser.newContext()`）、`afterEach` 依測試名稱中的 ID 截圖到 `e2e/artifacts/<ID>.png`。
- `e2e/tests/join.spec.ts`：`test.describe` 的 `beforeAll` 完成老師建立活動與 4 位學生加入，`E2E-03`、`E2E-18` 只做操作與斷言；因此 `-g "E2E-03"` 或 `-g "E2E-18"` 單獨執行都能成功。

### D4. 資料庫 schema 與 repo

- `server/src/db/schema.sql`：逐字採用 TECH_SPEC §5（包含 questions、answer_slots、drafts、submissions 與索引），本 change 只有 sessions、teams、members 有讀寫程式。
- `db.ts`：`openDb(path)` 以 `new DatabaseSync(path)` 開啟並執行 schema；`path !== ':memory:'` 時以 `fs.mkdirSync(path.dirname, { recursive: true })` 建立資料夾。schema 檔位置以 `fileURLToPath(new URL('./schema.sql', import.meta.url))` 解析（src 與 dist 皆可）。`withTransaction(db, fn)`：`BEGIN IMMEDIATE` → `fn()` → `COMMIT`；例外時 `ROLLBACK` 後原樣丟出。
- `repo.ts`：`createRepo(db): Repo`，全部使用參數化查詢（`$name`），回傳 §4 實體（snake_case → camelCase，`import_summary` JSON 自動 parse）。

| 方法 | 用途 |
| --- | --- |
| `insertSession(s: Session)`、`getSession(id)`、`getSessionByRoomCode(code)`、`getLatestSession()`、`roomCodeExists(code)` | 活動 |
| `updateSession(id, patch: Partial<Session>)` | 設定與 phase（測試用它把 phase 改成 RUNNING／ENDED） |
| `insertTeam(t: Team)`、`listTeams(sessionId)`、`getTeam(id)`、`deleteTeams(ids)` | 組別 |
| `insertMember(m: Member, nicknameKey)`、`getMemberByToken(token)`、`listMembersBySession(sessionId)`、`countMembers(teamId)` | 成員；違反 `UNIQUE(team_id, nickname_key)` 時轉成 `AppError('NICKNAME_TAKEN')` |

- `getLatestSession()` 依 `created_at DESC, rowid DESC` 取第一筆（FakeClock 時間相同時仍有確定順序）。

### D5. SessionService（本次方法）

`constructor(deps: ServiceDeps)`，`ServiceDeps` 依 TECH_SPEC §7.9；另在記憶體保存 `online: Set<string>`（memberId）。

| 方法 | 行為 | 推播 |
| --- | --- | --- |
| `createSession(input)` | 套用預設值；`teamCount ∈ [2,20]`、`windowSec ∈ [1,10]` 且為整數，否則 `INVALID_INPUT`；`ids.roomCode()` 重複時重抽，10 次仍重複丟一般 `Error`（→ 500 INTERNAL）；交易內建 session（SETUP、round 1、`createdAt = clock.now()`）與 N 組 `第 ${i} 組` | `publish(sid)`（不帶 scope） |
| `getCurrentSession()` | `repo.getLatestSession()`；沒有活動回 `null`（路由轉 404 `SESSION_NOT_FOUND`）；有活動時回傳 `projectTeacherView(loadAggregate(id), clock.now())` | — |
| `getTeacherView(id)` | 不存在 → `SESSION_NOT_FOUND`；`projectTeacherView(loadAggregate(id), clock.now())` | — |
| `updateSettings(id, input)` | `assertPhase(phase,'updateSettings')`；部分更新；範圍同上；減少組數時移除 `index > newCount` 的組，任一組有成員 → `TEAM_HAS_MEMBERS`；交易內完成 | `publish(sid)` |
| `getPublicInfo(roomCode)` | `normalizeRoomCode` → 依房間碼查活動，不存在 `SESSION_NOT_FOUND`；回各組 `memberCount` | — |
| `join(roomCode, { teamId, nickname })` | `normalizeRoomCode` → 活動；`assertPhase(phase,'join')`；teamId 不屬於該活動 → `TEAM_NOT_FOUND`；`normalizeNickname`、`nicknameKey`；組內重複 → `NICKNAME_TAKEN`；`ids.id('mem')`、`ids.token()`；`joinedAt = lastSeenAt = now` | `publish(sid, { teacher: true, teamIds: [teamId] })` |
| `resolveMember(token)` | 找不到 → `UNAUTHORIZED`；回 `Member & { sessionId }` | — |
| `getTeamView(token)` | `projectTeamView(loadAggregate(sid), member.teamId, now)` | — |
| `setOnline(memberId, online)` | 更新 `online` Set 與 `lastSeenAt`；狀態沒變時不推播 | `publish(sid, { teacher: true, teamIds: [teamId] })` |
| `loadAggregate(sessionId)`（新增的公開方法，不改契約名稱） | 組出 `SessionAggregate`；questions、slots、drafts、submissions 為 `[]`；`onlineMemberIds` 為 online Set 中屬於本活動的成員 | — |

`cryptoIdGen`：`id(prefix)` = `${prefix}_${randomUUID()}`；`token()` = `randomBytes(32).toString('hex')`；`roomCode()` 以 `randomInt` 從 `ROOM_CODE_ALPHABET` 取 6 碼。

`projections.ts`（本次範圍）：`projectTeacherView` 回 `{ session, questions: [], teams: 每組 + score: 0 + members(id, nickname, online), cells: [], importSummary: null, serverNow: now }`；`projectTeamView` 只取同 teamId 的 members，回 `{ session: { roomCode, phase, round }, team, questions: [], drafts: {}, mySubmissions: {}, results: null, serverNow: now }`。`questionInfo`、`buildResults`、`buildCsvRows` 不在本次範圍，不建立。

### D6. AuthService 與 HTTP 層

- `AuthService(password, ids)`：`login` 以 `crypto.timingSafeEqual` 比對（先比 Buffer 長度，不同直接 `UNAUTHORIZED`），成功產生 `ids.token()` 加入記憶體 `Set`；`verifyTeacher(token)` 不在 Set 中即 `UNAUTHORIZED`。另提供 `isTeacher(token): boolean` 給 Socket 判斷身分（不改契約名稱）。
- `http/auth.ts`：`requireTeacher(auth)` 讀 `Bearer` token 呼叫 `verifyTeacher`；`requireMember(service)` 呼叫 `resolveMember` 並把 member 放進 `res.locals.member`。
- `teacherRoutes`：先註冊 `POST /login`，再 `router.use(requireTeacher)`，之後才是其他路由；因此任何 `/api/teacher/*`（包含不存在的 `GET /sessions`）不帶 token 都先回 401（IT-AUTH-01）。
- 請求本文以 zod 驗證：login `{ password: z.string() }`；sessions／settings `{ teamCount?: int, fairnessMode?: 'speed'|'fair', windowSec?: int }`；join `{ teamId: z.string(), nickname: z.string() }`。
- `errorHandler`：`AppError` → `HTTP_STATUS[code]` 與 `{ error: { code, message } }`；`ZodError` 與 express JSON 解析錯誤 → 422 `INVALID_INPUT`；其他 → 500 `{ error: { code: 'INTERNAL', message } }` 並 `console.error`。
- `app.ts`：`createApp(deps: AppDeps)`，`AppDeps = { repo, clock, scheduler, ids, sheets, teacherPassword, clientDir? }`；內部建立 `httpServer`、`io`、`AuthService`、broadcaster 與 `SessionService`，回傳 `{ app, httpServer, io, service }`（多回傳 `service` 方便 IT，不改既有欄位）。
- `config.ts`：讀 `PORT`（預設 3000）、`TEACHER_PASSWORD`（必填）、`DB_PATH`（預設 `./data/quiz.db`）、`SHEETS_MODE`（`google`｜`fake`，預設 `fake`）、`GOOGLE_APPLICATION_CREDENTIALS`（`google` 時檔案必須存在）、`FAKE_SHEETS_DIR`；驗證失敗以清楚訊息 `process.exit(1)`。
- `index.ts`：`loadEnvFile` → `loadConfig` → `openDb` → `createApp`（`sheets` 為 Open Question 4 的 stub）→ `listen(PORT)`。

### D7. Socket 驗證與推播範圍

- `createSocketBroadcaster(io, load, clock)`：`publish(sid, scope = { teacher: true, teamIds: 'all' })` 只呼叫一次 `load(sid)`；`teacher !== false` 時 `io.to('teacher:'+sid).emit('teacher:state', projectTeacherView(agg, now))`；`teamIds === 'all'` 時取 `agg.teams` 全部 id，對每個 `io.to('team:'+id).emit('team:state', projectTeamView(agg, id, now))`。`nullBroadcaster.publish` 不做事。
- 循環相依的解法：`app.ts` 先建立 `let service`，再 `createSocketBroadcaster(io, (sid) => service.loadAggregate(sid), clock)`，最後 `service = new SessionService({ ..., broadcaster })`。
  - 替代方案：把 online Set 抽成獨立模組共用。放棄原因：多一個未在契約中的模組，且 `setOnline` 本來就是 service 方法。
- `socket.ts`（`registerSocket(io, service, auth)`）：
  - `io.use`：`token = handshake.auth.token`。`auth.isTeacher(token)` → 必須帶 `auth.sessionId` 且 `repo` 中存在，否則 `next(new Error('UNAUTHORIZED'))`；記錄 `socket.data = { role: 'teacher', sessionId }`。否則嘗試 `service.resolveMember(token)` → `socket.data = { role: 'member', memberId, teamId, sessionId, token }`；失敗 `next(new Error('UNAUTHORIZED'))`。
  - `connection`：老師 `join('teacher:'+sid)` 後 `socket.emit('teacher:state', service.getTeacherView(sid))`。成員 `join('team:'+teamId)`，在 `Map<memberId, number>` 計數 +1，計數由 0 變 1 時 `service.setOnline(memberId, true)`；接著 `socket.emit('team:state', service.getTeamView(token))`。
  - `disconnect`：成員計數 −1，歸 0 時刪除並 `service.setOnline(memberId, false)`。
- 推播範圍（TECH_SPEC §9.3 中本次有的觸發）：createSession、updateSettings → 老師＋全部組；join、上線／離線 → 老師＋該成員所屬組。

### D8. 前端路由、狀態與元件

- `App.tsx`（React Router 6）：`/` Home、`/teacher/login` TeacherLogin、`/teacher` TeacherDashboard（無 teacher token → `<Navigate to="/teacher/login">`）、`/join` Join、`/play` Play（無 member token → `<Navigate to="/join">`）。
- `storage.ts`：依 TECH_SPEC §10.2；每個讀寫包 try/catch；JSON 壞掉 → 移除並回 `null`。
- `api.ts`：`request(method, path, { body, token })`，非 2xx 時丟 `ApiError { status, code, message }`；網路錯誤 `code = 'NETWORK'`。函式：`login`、`getCurrentSession`、`getSession`、`createSession`、`updateSettings`、`getPublicInfo`、`joinSession`、`getPlayState`。
- `messages.ts`：`MESSAGES` 對照取自 `@quiz/shared`；`messageFor(code)` 未知碼回「發生未預期錯誤，請重新整理」。前端 `AppErrorView = { code: string; message: string }`。
- `socket.ts`：`connectTeacher(token, sessionId, onState, onUnauthorized)`、`connectMember(token, onState, onUnauthorized)`，回傳 `disconnect()`；`connect_error.message === 'UNAUTHORIZED'` 時呼叫 `onUnauthorized`。
- `useTeacher()`：掛載時 `getCurrentSession`；404 → `view = null`；200 → 設定 view 並連 Socket；401 → `clearTeacher()` 並導向 `/teacher/login`。`createSession`／`updateSettings` 期間 `busy = true`，失敗設定 `error`。`teacher:state` 直接取代 view。
- `usePlay()`：掛載時 `getPlayState`；200 → `view`、`me`，連 Socket；401 → `clearMember()` 並導向 `/join?room=<roomCode>`。`team:state` 取代 view（`me` 保留 REST 取得的值）。
- 頁面與元件（`data-testid` 依 TECH_SPEC §10.4）：

| 元件／頁面 | testid | 重點 |
| --- | --- | --- |
| Home | — | 兩張連結卡導向 `/teacher/login`、`/join` |
| LoginForm（在 TeacherLogin） | `teacher-password`、`teacher-login-submit`、`error-banner` | 成功 `saveTeacher` → `/teacher` |
| TeacherDashboard | `btn-create-session`、`teacher-logout` | 404 → 空狀態卡；200 → 準備畫面；登出不呼叫 API |
| PhaseBadge | `phase-badge` | 準備中／等待開始／搶答中／已結束 |
| ErrorBanner | `error-banner` | `role="alert"` |
| RoomCode | `room-code` | testid 只放在大字房間碼；加入網址用 `window.location.host` |
| SettingsForm | `settings-team-count`、`settings-mode-fair`、`settings-mode-speed`、`settings-window-sec`、`settings-save` | 範圍外停用 save；純速度隱藏秒數；不在 SETUP／READY 時整張停用；未儲存提示 |
| TeamList | `team-row-{index}`、`team-member-count-{index}` | count 元素只放數字；0 人時元素內容為 `0` 並以 visually-hidden 隱藏，旁邊顯示「尚無組員」 |
| JoinForm（在 Join） | `join-room`、`join-room-next`、`join-team-{index}`、`join-nickname`、`join-submit` | 錯誤以 ErrorBanner 顯示在出錯欄位下方，欄位加紅框；暱稱格式交給伺服器判斷 |
| TeamHeader（在 Play） | `team-name`、`my-nickname`、`team-members` | 成員膠囊顯示上線綠點 |

- Join 頁：先讀 `loadMember()`，有 token 時先 `getPlayState`（200 → `<Navigate to="/play">`；401 → `clearMember()` 並以原 roomCode 預填）；`?room=` 只預填，不自動查詢。

### D9. UI（對應 docs/ui/UI_SPEC.md）

- 樣式：`client/src/styles/tokens.css` 逐一定義 UI_SPEC §2.1 的所有顏色變數與 §2.2 字型變數；`client/src/styles/app.css` 實作 §2.3 字級、§2.4 間距圓角、§3 共用元件（主要／次要／危險／停用按鈕、輸入框、PhaseBadge 四色、ErrorBanner、成功與警告訊息），以及 §4、§5 的版面；`client/index.html` 載入 Noto Sans TC（400／500／700）與 JetBrains Mono（500／700）。圖示一律用 inline 線條 SVG（stroke 2px）。不使用 UI 框架或 Tailwind。

| 畫面 | UI_SPEC | 設計稿 | 本次狀態 |
| --- | --- | --- | --- |
| 首頁 `/` | §4.2、§7 | E1 | 完整 |
| 老師登入 | §4.2、§3 ErrorBanner | T1（錯誤狀態 E4 D） | 完整；頂部列只有標誌與「回首頁」 |
| 尚未建立活動 | §4.2、§7 | E2 | 完整；頂部列無房間碼、有登出 |
| 準備中（SETUP） | §4.1、§4.2、§4.4、§4.5、§4.6、§7 | E3 | **不顯示匯入卡**；左欄只有設定卡；右欄房間碼大卡與組別卡；控制列只有文字（見 Open Question 3） |
| 其他階段的老師畫面 | — | — | 001 不另做，沿用準備中版面，只有 `phase-badge` 不同 |
| 學生加入 | §5.2、§5.5、§7 暱稱規則 | S1、E5 A／B | 完整 |
| 學生尚無題目 | §5.1、§5.2 | E5 C | 001 的 `/play` 一律顯示此畫面：「老師尚未匯入題目」「題目匯入後會自動出現，不用重新整理」 |

- 響應式依 §6：老師端兩欄（左 `flex: 999 1 560px`、右 `flex: 1 1 340px`，`flex-wrap`）；學生端上限 560px 置中。

### D10. 測試策略

測試替身（`server/test/helpers`，依 TEST_SPEC §3）：`fakeClock.ts`、`manualScheduler.ts`、`seqIdGen.ts`、`inMemorySheets.ts`、`recordingBroadcaster.ts`、`fakeIo.ts`（記錄 `to(room).emit(event, payload)`）、`makeTestService.ts`（DB `:memory:`、預設 `snapshots = {}`、回傳 `{ service, repo, clock, scheduler, ids, gateway, broadcaster }`）。IT 另有 `server/test/integration/helpers.ts`：以 `createApp` 啟動隨機 port，提供 supertest agent 與 socket.io-client 連線工具。

| 測試 ID | 檔案 |
| --- | --- |
| UT-VAL-01～13 | `shared/test/validation.test.ts` |
| UT-ERR-01～02 | `shared/test/errors.test.ts` |
| UT-PHASE-01～03 | `server/test/domain/phase.test.ts` |
| UT-PROJ-10 | `server/test/domain/projections.test.ts` |
| UT-REPO-01、UT-REPO-07 | `server/test/db/repo.test.ts` |
| UT-AUTH-01～04 | `server/test/services/auth.test.ts` |
| UT-SVC-CREATE-01～07 | `server/test/services/session.create.test.ts`（CREATE-06 以 `repo.updateSession` 設 RUNNING） |
| UT-SVC-JOIN-01～10 | `server/test/services/session.join.test.ts`（JOIN-07 以 `repo.updateSession` 設 RUNNING、ENDED） |
| UT-BC-01～03 | `server/test/realtime/broadcaster.test.ts` |
| IT-AUTH-01～03 | `server/test/integration/auth.it.test.ts` |
| IT-ONLINE-01 | `server/test/integration/online.it.test.ts` |
| UT-UI-STORE-01～03 | `client/test/storage.test.ts` |
| UT-UI-MSG-01 | `client/test/messages.test.ts` |
| UT-UI-PHASE-01 | `client/test/components/PhaseBadge.test.tsx` |
| UT-UI-LOGIN-01～02 | `client/test/components/LoginForm.test.tsx` |
| UT-UI-SET-01～02 | `client/test/components/SettingsForm.test.tsx` |
| UT-UI-JOIN-01～04 | `client/test/components/JoinForm.test.tsx` |
| UT-UI-JOIN-05～06 | `client/test/pages/Join.test.tsx` |
| UT-UI-DASH-01～03 | `client/test/pages/TeacherDashboard.test.tsx` |
| UT-UI-PLAY-01～02 | `client/test/pages/Play.test.tsx` |
| E2E-03、E2E-18 | `e2e/tests/join.spec.ts` |

- 每個測試名稱以 ID 開頭，例如 `it('UT-VAL-01 去除暱稱前後空白', …)`；UT-PHASE-01 用 `it.each` 產生 52 個案例，名稱皆含 `UT-PHASE-01`。
- server 測試環境 `node`；client 測試環境 `jsdom`，`api.ts`、`socket.ts` 以 `vi.mock` 取代，頁面以 `MemoryRouter` 包住。
- 覆蓋率（`vitest.config.ts` `coverage.thresholds`）：逐字設定 TEST_SPEC §2.3 四列門檻（glob 門檻＋全專案 80／75）；排除 `server/src/index.ts`、`**/test/**`、`**/*.d.ts`、`client/src/main.tsx`，並在 README 列出排除清單。尚不存在的檔案（parser、exporter、export）glob 沒有對象時不影響結果。

### D11. 跨平台

- npm scripts 只用 `&&`、npm 自帶的 `-w`、Node 執行檔與套件 CLI（tsc、tsx、vite、vitest、eslint、playwright、concurrently）；複製檔案用 `scripts/copy-assets.mjs`（`fs.cpSync`）；不使用 `rm -rf`、`cp`、`mv`、`VAR=value`。
- 環境變數：開發時放 `.env`（由 `process.loadEnvFile` 讀取），E2E 寫在 `webServer.env`；README 同時列出 PowerShell（`Copy-Item .env.example .env`）與 macOS／Linux（`cp .env.example .env`）的指令。
- 程式中的路徑一律 `path.join`／`path.resolve`／`fileURLToPath`；DB 資料夾以 `fs.mkdirSync(..., { recursive: true })` 建立。
- 文字檔 UTF-8、LF（已有 `.gitattributes`）。
- Playwright 使用系統的 Microsoft Edge（`channel: 'msedge'`）；macOS／Linux 組員需先安裝 Edge，README 註明。

### D12. 契約擴充（不改名）

以下是本 change 為了組裝與測試而新增的內部輔助，**只新增、不改 TECH_SPEC 任何既有名稱、簽名、欄位、API 路徑、事件、錯誤碼或回應格式**。學生端收到的資料仍一律經過 `projectTeamView()`；`/api` 回應本文的錯誤格式也不變。

| 擴充 | 位置 | 用途 | 與契約的關係 |
| --- | --- | --- | --- |
| `createApp` 額外回傳 `service` | `server/src/app.ts` | IT 直接操作 service（例如把 phase 設為 RUNNING） | §2 契約為 `{ app, httpServer, io }`，三個欄位保留，只多一個欄位 |
| `AppDeps` | `server/src/app.ts` | `createApp(deps)` 參數型別：`{ repo, clock, scheduler, ids, sheets, teacherPassword, clientDir? }` | TECH_SPEC 只寫 `createApp(deps)`，未定義 deps 內容；本型別補上定義 |
| `AuthService.isTeacher(token): boolean` | `server/src/services/authService.ts` | Socket 驗證時判斷 token 是不是 teacher token，不需以例外控制流程 | `login`、`verifyTeacher` 不變 |
| `SessionService.loadAggregate(sessionId)` | `server/src/services/sessionService.ts` | 提供 broadcaster 的 `load` 與本 service 的投影使用（含記憶體中的上線狀態） | §7.9 既有方法不變；`createSocketBroadcaster(io, load, clock)` 簽名不變 |
| `registerSocket(io, service, auth)` | `server/src/realtime/socket.ts` | 註冊 `io.use` 驗證與 connection／disconnect 處理 | §7.11 只規定行為，未規定函式名稱；事件名稱與 room 名稱不變 |
| 前端 `ApiError` 的 `'NETWORK'` code | `client/src/api.ts` | 請求未到達伺服器（網路錯誤）時的代碼 | 不加入 `shared` 的 `ErrorCode`；`messages.ts` 視為未知代碼，顯示「發生未預期錯誤，請重新整理」 |

## Risks / Trade-offs

- [Vite 5／Vitest 2 解析 `node:sqlite` 可能失敗（較新的 Node 內建模組只有 `node:` 前綴形式）] → 骨架階段先寫最小的 repo 測試驗證；必要時在 server 專案的 Vitest 設定把 `node:sqlite` 設為 external（`server.deps.external`／`ssr.external`），不改產品程式。
- [`node:sqlite` 在 Node 22 會印出 ExperimentalWarning] → 只影響 log，不處理；README 說明。
- [shared 以 dist 發佈，開發中改 shared 需重新編譯] → `npm run dev` 同時執行 `tsc -w`；`pretest`／`prelint` 自動重建。
- [全專案覆蓋率 80％ 在 001 可能被前端頁面拉低] → 每個元件都有 UT；若仍未達標，在回報中如實列出，不放寬門檻（AGENTS §3）。
- [macOS／Linux 沒有 Edge 時 E2E 無法執行] → 契約要求 `msedge`，不改；README 列出安裝方式。
- [E2E 共用記憶體 DB，系統只有一個活動] → `ensureSession` helper 與 `workers: 1`；後續 change 的 spec 同樣使用。
- [teacher token 只存在記憶體，伺服器重啟後失效] → 前端收到 401 時清除並導回登入頁（TECH_SPEC §13 的設計取捨）。

## Migration Plan

全新專案，沒有既有資料或部署需要遷移。回復方式：刪除本 change 新增的檔案即可（Git 由使用者操作）。

## Open Questions

以下各點已由使用者於審查時確認，記錄決定與理由。

1. **E2E 前置步驟需要 002 才有的路由（對應 explore 第 1 點）**
   - 出處：TEST_SPEC §7 要求「每個 spec 開始前呼叫 `POST /api/dev/fake-sheets/fixture-template-a/reset`」；但 `devRoutes`（TECH_SPEC §8.4）在 §14.1 屬於 002。
   - 目前預設：001 的 E2E **不呼叫**這個 reset；002 實作 `devRoutes` 時，再把 reset 加進 `e2e/tests/helpers.ts` 的共用 `beforeEach`。
   - 理由：001 沒有匯入，fake sheet 沒有被讀寫，reset 沒有作用；提前實作 devRoutes 會違反「不提前實作後面 change」（AGENTS §3、TECH_SPEC §0 第 1 點）。
   - **決定（已確認）**：001 的 E2E 不呼叫 fake-sheets reset，因為 reset 的開發用 API 屬於 002。002 實作 reset 時，**所有** E2E（包含 E2E-03、E2E-18）都要在開始前呼叫，屆時符合 TEST_SPEC §7。

2. **IT-AUTH-01 呼叫的路由不存在（對應 explore 第 2 點）**
   - 出處：IT-AUTH-01「不帶 token 呼叫 `/api/teacher/sessions`」；TECH_SPEC §8.1 只有 `POST /sessions`，沒有 `GET /sessions`。
   - 目前預設：`requireTeacher` 掛在整個 `/api/teacher` router 上（`POST /login` 除外），在比對路由之前執行，因此不論 GET 或 POST、路由是否存在，不帶 token 都回 401 `UNAUTHORIZED`；IT-AUTH-01 以 `POST /api/teacher/sessions` 撰寫，並另加一個 `GET` 斷言。
   - 理由：符合 TECH_SPEC §8「老師端需 Bearer token」，也不需要為了測試新增路由。
   - **決定（已確認）**：維持現有預設。

3. **控制列在 001 的樣子（對應 explore 第 5 點）**
   - 出處：UI_SPEC §4.1 說控制列的 `btn-start`、`btn-end`、`btn-reset`「一直顯示」；但 ControlBar 在 §14.1 屬於 003。
   - 目前預設：001 只做控制列的文字部分（「第 n 輪 · 公平模式（視窗 3 秒）」或「純速度」、主標題「請先匯入 Guided Notes」、說明「匯入成功後才能開始搶答；學生現在就可以先加入。」），**不放三顆按鈕**，也不產生 `btn-start`／`btn-end`／`btn-reset` testid；003 再把 ControlBar 放進控制列右側。
   - 理由：UI_SPEC 只決定外觀，不得因此提前加入 003 的功能與契約元素；控制列小字顯示伺服器已儲存的設定，001 就能用來確認設定已儲存。
   - **決定（已確認）**：維持現有預設。

4. **001 沒有 SheetsGateway 實作（對應 explore 第 9 點）**
   - 出處：TECH_SPEC §7.9 的 `ServiceDeps.sheets` 為必填；fake／google gateway 與「`config.ts` 依 `SHEETS_MODE` 組裝 gateway」在 §14.1 屬於 002。
   - 目前預設：`index.ts` 注入一個 stub gateway，`fetchSnapshot`、`writeCells` 一律丟 `AppError('SHEETS_ERROR')`（001 沒有任何程式會呼叫它）；`config.ts` 照 TECH_SPEC §3.4 驗證 `SHEETS_MODE` 與金鑰檔（`google` 時檔案必須存在），但不組裝 gateway。測試使用 `InMemorySheetsGateway`。
   - 理由：滿足型別與啟動驗證的要求，又不提前實作 002 的 gateway；002 直接替換 stub 即可。
   - **決定（已確認）**：維持現有預設。

5. **契約擴充（不改名）**
   - 出處：本文件 D12。
   - 內容：`createApp` 額外回傳 `service`、`AppDeps`、`AuthService.isTeacher`、`SessionService.loadAggregate`、`registerSocket`、前端 `ApiError` 的 `'NETWORK'` code。
   - 理由：都是內部輔助，只新增、不改 TECH_SPEC 任何既有名稱或格式，符合 TECH_SPEC §0 第 2 點。
   - **決定（已確認）**：接受。
