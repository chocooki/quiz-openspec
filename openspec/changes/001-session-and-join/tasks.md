# Tasks：001-session-and-join

> 每個 task 結尾括號註明要讓哪些 TEST_SPEC 測試 ID 通過；沒有測試 ID 的設定類 task 註明「無測試 ID」並寫出驗證方式。測試與產品程式在同一個 task 內完成，第 4 組只放跨模組的整合與 E2E。

## 1. 專案設定與共用

- [ ] 1.1 建立根目錄 `package.json`（`"type": "module"`、workspaces：shared、server、client、e2e、`engines.node >= 22.13`）與 design D2 的全部 npm scripts（`build:shared`、`predev`／`pretest`／`pretest:coverage`／`prelint`、`dev`、`build`、`start`、`test`、`test:coverage`、`test:e2e`、`lint`），以及 4 個 workspace 的 `package.json`；安裝 design 列出的相依套件（不含原生 `.node` 模組），驗證 `npm install` 成功（無測試 ID）
- [ ] 1.2 建立 `tsconfig.base.json`（strict）與各 workspace 的 `tsconfig.json`（server／shared 用 NodeNext，client 用 Bundler），驗證 `tsc --noEmit -p` 四個專案皆無錯（無測試 ID）
- [ ] 1.3 建立 `eslint.config.js`（ESLint 9 flat config + typescript-eslint，忽略 `dist/`、`coverage/`、`e2e/artifacts/`），驗證 `npm run lint` 可執行且無錯（無測試 ID）
- [ ] 1.4 建立 `vitest.workspace.ts`（shared、server 用 node 環境；client 用 jsdom）與 `vitest.config.ts`（coverage-v8、TEST_SPEC §2.3 四列門檻、design D10 的排除清單），驗證 `npm test` 在沒有測試時正常結束、`npm run test:coverage` 可產生報告（無測試 ID）
- [ ] 1.5 建立 `scripts/copy-assets.mjs`（以 `fs.cpSync` 複製 `server/src/db/schema.sql` 到 `server/dist/db/`），驗證 `npm run build` 後 `server/dist/db/schema.sql` 存在（無測試 ID）
- [ ] 1.6 建立 `.env.example`（內容逐字依 TECH_SPEC §3.4：PORT、TEACHER_PASSWORD、DB_PATH、SHEETS_MODE、GOOGLE_APPLICATION_CREDENTIALS、FAKE_SHEETS_DIR），驗證檔案存在且不含任何實際密碼或金鑰（無測試 ID）
- [ ] 1.7 補充 `.gitignore`：確認已涵蓋 `.env`、`secrets/`、`data/`、`node_modules/`、`dist/`、`coverage/`、`playwright-report/`、`test-results/`、`e2e/artifacts/`，並補上 `*.tsbuildinfo`、`.vite/`；驗證 `git status` 不出現建置與測試產物（無測試 ID）
- [ ] 1.8 實作 `shared/src/constants.ts`（TECH_SPEC §3.3 全部常數）與 `shared/src/types.ts`（§4 全部型別，欄位名稱不得更改）、`shared/src/index.ts` 匯出，驗證 `npm run build:shared` 成功產生 `shared/dist`（無測試 ID）
- [ ] 1.9 實作 `shared/src/errors.ts`（`ErrorCode`、`AppError`、`HTTP_STATUS`、`MESSAGES`，逐字依 §11 表格）並撰寫 `shared/test/errors.test.ts`，驗證測試通過（UT-ERR-01～02）
- [ ] 1.10 實作 `shared/src/validation.ts`（`normalizeNickname`、`nicknameKey`、`normalizeRoomCode`、`validateAnswers`）並撰寫 `shared/test/validation.test.ts`，驗證測試通過（UT-VAL-01～13）

## 2. 後端

- [ ] 2.1 實作 `server/src/ports/{clock,scheduler,ids,sheetsGateway}.ts`（`Clock`／`systemClock`、`Scheduler`／`timerScheduler`、`IdGen`／`cryptoIdGen`（token 32 bytes hex、房間碼取自 `ROOM_CODE_ALPHABET`）、`SheetsGateway` 介面），驗證 `tsc --noEmit -p server` 無錯（無測試 ID）
- [ ] 2.2 建立測試替身 `server/test/helpers/{fakeClock,manualScheduler,seqIdGen,inMemorySheets,recordingBroadcaster,fakeIo}.ts`，介面依 TEST_SPEC §3，驗證後續 2.4～2.9 的測試可直接使用（無測試 ID；由 2.4～2.9 的測試驗證）
- [ ] 2.3 建立 `server/src/db/schema.sql`（逐字依 TECH_SPEC §5 全部資料表與索引）與 `db.ts`（`openDb`、`withTransaction`，非 `:memory:` 時建立資料夾），驗證 `openDb(':memory:')` 可建立全部資料表（UT-REPO-07）
- [ ] 2.4 實作 `server/src/db/repo.ts` 的 sessions、teams、members 方法（design D4；暱稱唯一索引衝突轉 `NICKNAME_TAKEN`），撰寫 `server/test/db/repo.test.ts`，驗證測試通過（UT-REPO-01、UT-REPO-07）
- [ ] 2.5 實作 `server/src/domain/phase.ts`（`Action`、`assertPhase`、`nextPhase`，依 §6 表格），撰寫 `server/test/domain/phase.test.ts`（UT-PHASE-01 以 `it.each` 產生 52 個斷言），驗證測試通過（UT-PHASE-01～03）
- [ ] 2.6 實作 `server/src/domain/projections.ts` 的 `SessionAggregate`、`projectTeacherView`、`projectTeamView`（只投影 session、teams、members 與 online；questions／cells 為 `[]`、drafts／mySubmissions 為 `{}`、results／importSummary 為 null、score 為 0），撰寫 `server/test/domain/projections.test.ts`，驗證測試通過（UT-PROJ-10）
- [ ] 2.7 實作 `server/src/services/authService.ts`（`login` 以 `timingSafeEqual` 比對、`verifyTeacher`、`isTeacher`），撰寫 `server/test/services/auth.test.ts`，驗證測試通過（UT-AUTH-01～04）
- [ ] 2.8 實作 `server/src/realtime/broadcaster.ts`（`PublishScope`、`Broadcaster`、`createSocketBroadcaster`、`nullBroadcaster`），撰寫 `server/test/realtime/broadcaster.test.ts`（以 fakeIo 記錄），驗證測試通過（UT-BC-01～03）
- [ ] 2.9 實作 `SessionService` 的 `createSession`、`getCurrentSession`、`getTeacherView`、`updateSettings`、`loadAggregate`（design D5），建立 `server/test/helpers/makeTestService.ts`（DB `:memory:`、預設 `snapshots = {}`），撰寫 `server/test/services/session.create.test.ts`（CREATE-06 以 repo 把 phase 設為 RUNNING），驗證測試通過（UT-SVC-CREATE-01～07）
- [ ] 2.10 實作 `SessionService` 的 `getPublicInfo`、`join`、`resolveMember`、`getTeamView`、`setOnline`（design D5），撰寫 `server/test/services/session.join.test.ts`（JOIN-07 以 repo 把 phase 設為 RUNNING、ENDED），驗證測試通過（UT-SVC-JOIN-01～10）
- [ ] 2.11 實作 `server/src/http/{auth,errorHandler}.ts`（`requireTeacher`、`requireMember`；AppError／zod／JSON 解析錯誤／其他 → 對應狀態與 `{ error: { code, message } }`），驗證 `tsc --noEmit -p server` 無錯（IT-AUTH-01～02，於 4.2 驗證）
- [ ] 2.12 實作 `server/src/http/{teacherRoutes,publicRoutes,playRoutes}.ts`：`POST /api/teacher/login`、`POST /api/teacher/sessions`、`GET /api/teacher/sessions/current`、`GET /api/teacher/sessions/:id`、`PATCH /api/teacher/sessions/:id/settings`、`GET /api/public/sessions/:roomCode`、`POST /api/public/sessions/:roomCode/join`、`GET /api/play/state`（`requireTeacher` 在 `/login` 之後、其他路由之前掛上；zod 驗證本文），驗證 `tsc --noEmit -p server` 無錯（IT-AUTH-01～02，於 4.2 驗證）
- [ ] 2.13 實作 `server/src/realtime/socket.ts`（`io.use` 驗證 teacher／member token、room 分派、連線後立即 emit 目前狀態、多分頁連線計數與 `setOnline`），驗證 `tsc --noEmit -p server` 無錯（IT-AUTH-03、IT-ONLINE-01，於 4.2、4.3 驗證）
- [ ] 2.14 實作 `server/src/config.ts`（驗證 `TEACHER_PASSWORD` 非空、`SHEETS_MODE=google` 時金鑰檔存在，失敗以清楚訊息結束）、`server/src/app.ts`（`createApp(deps)` → `{ app, httpServer, io, service }`；有 `client/dist` 時提供靜態檔與 SPA fallback）、`server/src/index.ts`（`process.loadEnvFile` 容錯、注入 design Open Question 4 的 stub gateway），驗證 `npm run dev` 後 `POST http://localhost:3000/api/teacher/login` 以 `.env` 密碼回 200（無測試 ID）

## 3. 前端

- [ ] 3.1 建立 `client/vite.config.ts`（React plugin、proxy `/api` 與 `/socket.io`（ws）→ `http://localhost:3000`）、`client/index.html`（依 UI_SPEC §2.2 載入 Noto Sans TC 400／500／700 與 JetBrains Mono 500／700），驗證 `npm run dev` 後 `http://localhost:5173` 可開啟（無測試 ID）
- [ ] 3.2 建立 `client/src/styles/tokens.css`（UI_SPEC §2.1 全部顏色變數、§2.2 字型變數）與 `client/src/styles/app.css`（§2.3 字級、§2.4 間距圓角、§3 共用元件外觀、§4.1 老師端外框、§5.1 學生端外框、§6 響應式），驗證頁面套用後顏色與字型符合設計稿 E1（無測試 ID）
- [ ] 3.3 實作 `client/src/storage.ts`（TECH_SPEC §10.2，全部讀寫 try/catch），撰寫 `client/test/storage.test.ts`，驗證測試通過（UT-UI-STORE-01～03）
- [ ] 3.4 實作 `client/src/messages.ts`（依錯誤碼回 §11 中文訊息，未知碼回「發生未預期錯誤，請重新整理」）與 `AppErrorView` 型別，撰寫 `client/test/messages.test.ts`，驗證測試通過（UT-UI-MSG-01）
- [ ] 3.5 實作 `client/src/api.ts`（design D8 的函式與 `ApiError`）與 `client/src/socket.ts`（`connectTeacher`、`connectMember`，`connect_error` 為 `UNAUTHORIZED` 時呼叫回呼），驗證 `tsc --noEmit -p client` 無錯（無測試 ID；由 3.10～3.13 的頁面測試以 `vi.mock` 驗證）
- [ ] 3.6 實作 `client/src/main.tsx` 與 `client/src/App.tsx`（TECH_SPEC §10.1 全部 5 條路由與進入條件），驗證 `tsc --noEmit -p client` 無錯（UT-UI-PLAY-01，於 3.13 驗證）
- [ ] 3.7 實作 `PhaseBadge`（四階段文字與 UI_SPEC §3 四色）與 `ErrorBanner`（UI_SPEC §3；`role="alert"`、驚嘆號 SVG），撰寫 `client/test/components/PhaseBadge.test.tsx`，驗證測試通過（UT-UI-PHASE-01）
- [ ] 3.8 實作 Home 頁（UI_SPEC §4.2、§7 文案，設計稿 E1）與 TeacherLogin 頁＋`LoginForm`（UI_SPEC §4.2，設計稿 T1；成功 `saveTeacher` 導向 `/teacher`，失敗顯示 `error-banner`），撰寫 `client/test/components/LoginForm.test.tsx`，驗證測試通過（UT-UI-LOGIN-01～02）
- [ ] 3.9 實作 `SettingsForm`（UI_SPEC §4.4：純速度隱藏秒數、範圍外停用 `settings-save`、未儲存提示、非 SETUP／READY 時停用），撰寫 `client/test/components/SettingsForm.test.tsx`，驗證測試通過（UT-UI-SET-01～02）
- [ ] 3.10 實作 `useTeacher`（`view`、`error`、`busy`、`createSession`、`updateSettings`；Socket 連線與 401 處理）、`RoomCode`（UI_SPEC §4.5）、`TeamList`（UI_SPEC §4.6；`team-member-count-{index}` 只放數字）與 TeacherDashboard 頁（UI_SPEC §4.1、§4.2、§7；設計稿 E2 空狀態、E3 準備中版面但不顯示匯入卡；控制列只有文字；`teacher-logout` 不呼叫 API），撰寫 `client/test/pages/TeacherDashboard.test.tsx`，驗證測試通過（UT-UI-DASH-01～03）
- [ ] 3.11 實作 `JoinForm`（UI_SPEC §5.2、§5.5，設計稿 S1、E5 A／B；錯誤以 ErrorBanner 顯示在出錯欄位下方並加紅框），撰寫 `client/test/components/JoinForm.test.tsx`，驗證測試通過（UT-UI-JOIN-01～04）
- [ ] 3.12 實作 Join 頁（UI_SPEC §5.2；`?room=` 預填；有 member token 時先查 `GET /api/play/state`：200 導向 `/play`，401 `clearMember` 並預填原房間碼），撰寫 `client/test/pages/Join.test.tsx`，驗證測試通過（UT-UI-JOIN-05～06）
- [ ] 3.13 實作 `usePlay`（`view`、`me`、`error`；Socket 連線與 401 處理）、`TeamHeader`（UI_SPEC §5.1）與 Play 頁（UI_SPEC §5.2、§7；設計稿 E5 C：「老師尚未匯入題目」「題目匯入後會自動出現，不用重新整理」），撰寫 `client/test/pages/Play.test.tsx`，驗證測試通過（UT-UI-PLAY-01～02）

## 4. 測試

- [ ] 4.1 建立 `server/test/integration/helpers.ts`（以 `createApp` 啟動隨機 port、DB `:memory:`、FakeClock、ManualScheduler、InMemorySheetsGateway；提供 supertest 與 socket.io-client 連線工具），驗證可啟動並關閉 server（無測試 ID；由 4.2、4.3 驗證）
- [ ] 4.2 撰寫 `server/test/integration/auth.it.test.ts`：不帶 token 呼叫 `/api/teacher/sessions`（POST 與 GET）、身分錯置、錯誤 token 連 Socket，驗證測試通過（IT-AUTH-01～03）
- [ ] 4.3 撰寫 `server/test/integration/online.it.test.ts`：同一成員開 2 個 Socket，關 1 個仍上線、兩個都關變離線（以老師端 `teacher:state` 的 `online` 判斷）；另在同一個測試中**額外斷言**學生連線後立即收到 `team:state`（對應 realtime-sync「學生連線後收到本組快照」，TEST_SPEC 沒有獨立 ID），驗證測試通過（IT-ONLINE-01）
- [ ] 4.4 [QA] 建立 `e2e/playwright.config.ts`（design D3：不得使用 `__dirname`，repo 根目錄以 `path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..')` 取得並作為 `webServer.cwd`；`channel: 'msedge'`、`workers: 1`、`webServer.command` 為 `npm run build && npm start`、`webServer.env` 為 `SHEETS_MODE=fake`、`DB_PATH=:memory:`、`TEACHER_PASSWORD=e2e-pass`、`PORT=3100`、`FAKE_SHEETS_DIR=./fixtures/sheets`）與 `e2e/tests/helpers.ts`（`loginTeacher`、`ensureSession`、`joinStudent`、依測試 ID 截圖到 `e2e/artifacts/<ID>.png`；依 design Open Question 1 不呼叫 fake-sheets reset），驗證 `npm run test:e2e -- --list` 可列出測試（無測試 ID）
- [ ] 4.5 撰寫 `e2e/tests/join.spec.ts`：`beforeAll` 完成老師建立活動與 4 位學生加入（第 1 組 2 人、第 2、3 組各 1 人，各自獨立 context），E2E-03 斷言老師端人數，E2E-18 斷言同一 context 開 `/join` 自動導向 `/play` 且人數不變；驗證 `npm run test:e2e -- -g "E2E-03"` 與 `npm run test:e2e -- -g "E2E-18"` 各自單獨通過（E2E-03、E2E-18）

## 5. 文件與最終驗證

- [ ] 5.1 撰寫 `README.md`：功能清單（本 change 完成的老師登入／登出、建立活動與設定、學生加入與重連、即時人數與上線狀態）、使用情境（依 UI_SPEC §1.1：活動前、活動開始、搶答中、判錯四個階段，以及「不要投影老師端系統畫面」提醒）、如何執行（需求：Node ≥ 22.13、Microsoft Edge；`npm install`、建立 `.env`、`npm run dev`、`npm test`、`npm run test:coverage`、`npm run test:e2e`、`npm run test:e2e -- -g "E2E-03"`、`npm run lint`）、Windows PowerShell 與 macOS／Linux 各自的指令（例如 `Copy-Item .env.example .env` 與 `cp .env.example .env`）、覆蓋率排除清單；驗證照 README 指令在乾淨環境可執行（無測試 ID）
- [ ] 5.2 執行 `npm test` 並全部通過，確認本 change 全部測試 ID 皆執行且無 skip／only（UT-VAL-01～13、UT-ERR-01～02、UT-PHASE-01～03、UT-REPO-01、UT-REPO-07、UT-AUTH-01～04、UT-SVC-CREATE-01～07、UT-SVC-JOIN-01～10、UT-PROJ-10、UT-BC-01～03、UT-UI-STORE-01～03、UT-UI-MSG-01、UT-UI-PHASE-01、UT-UI-LOGIN-01～02、UT-UI-SET-01～02、UT-UI-JOIN-01～06、UT-UI-DASH-01～03、UT-UI-PLAY-01～02、IT-AUTH-01～03、IT-ONLINE-01）
- [ ] 5.3 執行 `npm run lint` 並無錯誤；執行 `npm run test:coverage` 並記錄結果（未達門檻時如實回報，不放寬門檻）（無測試 ID）
- [ ] 5.4 執行本 change 的 E2E：`npm run test:e2e -- -g "E2E-03"`、`npm run test:e2e -- -g "E2E-18"`、`npm run test:e2e`，全部通過（E2E-03、E2E-18）
- [ ] 5.5 依 TEST_SPEC §9.3 範本建立 `docs/test-report.md`：記錄 5.2～5.4 的實際結果（UT／IT／E2E 案例數、通過、失敗、略過）、覆蓋率結果與門檻、覆蓋率排除清單（`server/src/index.ts`、`client/src/main.tsx`、`**/test/**`、`**/*.d.ts`）、缺陷與待釐清（design Open Questions），驗證檔案內容與實際執行輸出一致（無測試 ID）

## Workflow follow-up

- 依 AGENTS §7 回報完成的 task、`npm test` 與 `npm run lint` 的實際結果、未通過項目與需要使用者決定的事項。
- 執行 `/openspec-verify-change`，通過後 sync specs 並封存（使用者操作 Git）。
