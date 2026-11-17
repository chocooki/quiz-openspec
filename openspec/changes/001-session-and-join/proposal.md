# Proposal：001-session-and-join

## Why

專案目前只有文件與 fixtures，沒有任何程式碼。後續的匯入（002）、搶答（003）、結果匯出（004）都需要共用骨架、共用型別、資料庫、老師身分、活動、組別、學生加入與即時推播通道，因此必須先完成 TECH_SPEC §14.1 第 1 列「001-session-and-join」，讓老師能登入並建立活動、學生能以房間碼加入組別，雙方畫面透過 Socket 即時同步。

## What Changes

以下逐項對應 TECH_SPEC §14.1 第 1 列，不多也不少。

**後端範圍 [BE]**

- 專案骨架（TECH_SPEC §2、§3）：npm workspaces（shared、server、client、e2e）、`tsconfig.base.json`、ESLint、Vitest 與覆蓋率門檻（TEST_SPEC §2.3）、`.env.example`、`.gitignore`。
- `shared/` 全部：`constants.ts`（§3.3）、`types.ts`（§4）、`errors.ts`（§11）、`validation.ts`（§11）。
- `server/src/ports/*`（§7.1）：`Clock`／`systemClock`、`Scheduler`／`timerScheduler`、`IdGen`／`cryptoIdGen`、`SheetsGateway` 介面。
- `db/schema.sql`（§5 全部資料表）、`db/db.ts`（`openDb`、`withTransaction`）、`repo.ts`（只做 sessions、teams、members）。
- `domain/phase.ts`（§6 全部：`assertPhase`、`nextPhase`）。
- `domain/projections.ts`（只投影 session、teams、members；questions、cells 為空陣列，drafts、mySubmissions 為空物件，results、importSummary 為 null）。
- `services/authService.ts`（§7.10）。
- `services/sessionService.ts` 的 `createSession`、`getCurrentSession`、`getTeacherView`、`updateSettings`、`getPublicInfo`、`join`、`resolveMember`、`getTeamView`、`setOnline`。
- `http/auth.ts`、`http/errorHandler.ts`。
- 路由：`POST /api/teacher/login`、`POST /api/teacher/sessions`、`GET /api/teacher/sessions/current`、`GET /api/teacher/sessions/:id`、`PATCH /api/teacher/sessions/:id/settings`、§8.2 全部（`GET /api/public/sessions/:roomCode`、`POST /api/public/sessions/:roomCode/join`）、`GET /api/play/state`。
- `realtime/broadcaster.ts`、`realtime/socket.ts`（§7.11、§9）。
- `app.ts`、`index.ts`、`config.ts`。
- 測試替身：`fakeClock`、`manualScheduler`、`seqIdGen`、`recordingBroadcaster`、`fakeIo`、`inMemorySheets`、`makeTestService`（預設 `snapshots` 為空物件）。
- [QA] `e2e/playwright.config.ts`（`channel: 'msedge'`，以 `SHEETS_MODE=fake` 自動啟動 server）。

**前端範圍 [FE]**

- `main.tsx`、`App.tsx`（§10.1 全部路由）、`api.ts`、`socket.ts`、`storage.ts`（§10.2）、`messages.ts`（§10.6）。
- `useTeacher` 的 `view`、`error`、`busy`、`createSession`、`updateSettings`；`usePlay` 的 `view`、`me`、`error`。
- 頁面：Home、TeacherLogin、Join、TeacherDashboard（建立活動，只在沒有活動時顯示；登出；RoomCode、SettingsForm、TeamList、PhaseBadge、ErrorBanner）、Play（TeamHeader 與等待畫面）。
- 元件：LoginForm、SettingsForm、RoomCode、TeamList、PhaseBadge、ErrorBanner、JoinForm、TeamHeader。
- 樣式：依 `docs/ui/UI_SPEC.md` §2 建立 `client/src/styles/tokens.css`，元件外觀依 §3～§5。

**Non-goals（屬於後續 change，這次不做）**

- 002-guided-notes-import：`a1.ts`、`parser.ts`、`summarize`、fake／google gateway 實作、questions／answer_slots 的 repo、`importSheet`、`questionInfo` 與 questions／importSummary 投影、import 路由、`devRoutes`、`fixtures.ts`、ImportForm、ImportSummary、匯入卡與 READY 題號清單。
- 003-live-quiz：`ranking.ts`、`settlement.ts`、drafts／submissions／seq 的 repo、start／end／reset／updateDraft／submit／withdraw／settleWindow／recover、`boot/recover.ts`、對應路由、`seed.ts`、`format.ts`、`useServerClock`、ControlBar（`btn-start`／`btn-end`／`btn-reset`）、StatusGrid、AnswerCard、搶答畫面、分數計算、`buildResults`。
- 004-results-export：`exporter.ts`、`writeCells`、`csv.ts`、`buildCsvRows`、rejectWinner、匯出／還原／CSV、ResultsTable、ExportPanel、StudentResults、ENDED 畫面。

## Capabilities

### New Capabilities

- `teacher-auth`：老師以管理密碼登入取得 token、API 與 Socket 的老師身分驗證、登出（前端清除）。
- `session-management`：建立活動、房間碼產生、活動設定（組數、判定模式、視窗秒數）、目前活動查詢、階段允許表（§6）、老師管理頁的單一活動行為。
- `team-membership`：房間碼查詢公開資訊、加入組別、暱稱規則、組內暱稱不重複、member token、以 token 取回本組視圖、已加入者重新開啟 `/join` 的導向。
- `realtime-sync`：Socket 連線驗證、room 分派、連線後立即推送快照、推播範圍、成員上線／離線狀態、學生端資訊隔離（只收本組視圖）。

### Modified Capabilities

（無；`openspec/specs/` 目前沒有任何主規格。）

## Impact

- 新增根目錄檔案：`package.json`、`package-lock.json`、`tsconfig.base.json`、`eslint.config.js`、`vitest.workspace.ts`、`vitest.config.ts`、`scripts/copy-assets.mjs`、`.env.example`、`README.md`；修改 `.gitignore`。
- 新增 `shared/`：`package.json`、`tsconfig.json`、`src/{types,errors,constants,validation,index}.ts`、`test/{validation,errors}.test.ts`。
- 新增 `server/`：`package.json`、`tsconfig.json`、`src/{index,app,config}.ts`、`src/ports/*`、`src/db/{schema.sql,db.ts,repo.ts}`、`src/domain/{phase,projections}.ts`、`src/services/{sessionService,authService}.ts`、`src/http/{teacherRoutes,publicRoutes,playRoutes,auth,errorHandler}.ts`、`src/realtime/{socket,broadcaster}.ts`、`test/helpers/*`、`test/{domain,db,services,realtime,integration}/*`。
- 新增 `client/`：`package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`src/{main,App,api,socket,storage,messages}.ts(x)`、`src/hooks/{useTeacher,usePlay}.ts`、`src/pages/*`、`src/components/*`、`src/styles/{tokens.css,app.css}`、`test/**`。
- 新增 `e2e/`：`package.json`、`tsconfig.json`、`playwright.config.ts`、`tests/join.spec.ts`、`tests/helpers.ts`。
- 新增相依套件：express、socket.io、socket.io-client、zod、react、react-dom、react-router-dom、vite、@vitejs/plugin-react、typescript、tsx、vitest、@vitest/coverage-v8、jsdom、@testing-library/react、@testing-library/user-event、supertest、eslint、typescript-eslint、@playwright/test、concurrently。不得加入需要原生 `.node` 模組的套件。
- 新增 API：§8.1 中的 5 條老師路由、§8.2 全部、§8.3 的 `GET /api/play/state`；Socket 事件 `teacher:state`、`team:state`。
