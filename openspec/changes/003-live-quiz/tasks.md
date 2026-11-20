# Tasks

## 1. 共用與 repo

- [x] 1.1 擴充 `server/src/db/repo.ts` 的 drafts、submissions、全域 seq、題目 state／windowEndsAt 與 reset CRUD；將 partial unique index 衝突轉為 `ALREADY_SUBMITTED`，並新增 `server/test/db/repo.test.ts` 案例。（UT-REPO-02、UT-REPO-03、UT-REPO-04、UT-REPO-05、UT-REPO-06）
- [x] 1.2 建立 `server/test/helpers/seed.ts` 的 `seedRunning()`，使用既有 fake 依賴建立可設定的 RUNNING 活動，並確認預設 fixture、組數、成員數與 speed mode。（UT-SVC-SUB-01）

## 2. domain（ranking、settlement、projections）

- [x] 2.1 新增 `server/src/domain/ranking.ts`，實作 order、rank、winner、teamScores，並新增對應單元測試。（UT-RANK-01、UT-RANK-02、UT-RANK-03、UT-RANK-04、UT-RANK-05、UT-RANK-06、UT-RANK-07、UT-RANK-08、UT-RANK-09）
- [x] 2.2 新增 `server/src/domain/settlement.ts`，實作公平候選排序、orderKey 指派與下一順位計算，並新增對應單元測試。（UT-SETTLE-01、UT-SETTLE-02、UT-SETTLE-03、UT-SETTLE-04、UT-SETTLE-05、UT-SETTLE-06）
- [x] 2.3 擴充 `projections.ts` 的 TeacherView cells、題目得主／分數與 TeamView 本組 drafts、最新送出、ENDED Results，且維持 FR-10 過濾，更新既有投影測試。（UT-PROJ-02、UT-PROJ-03、UT-PROJ-04、UT-PROJ-05、UT-PROJ-06、UT-PROJ-07、UT-PROJ-08）

## 3. service 與 recover

- [x] 3.1 在 `SessionService` 實作 start、end、reset，包含 end 依 `(windowEndsAt, number)` 結算所有視窗並取消排程，撰寫 service 測試。（UT-SVC-PHASE-01、UT-SVC-PHASE-02、UT-SVC-PHASE-03、UT-SVC-PHASE-04、UT-SVC-PHASE-05）
- [x] 3.2 實作 updateDraft 與 submit 的單一同步交易；transaction commit 成功後才建立 fair/open 排程；完成答案驗證、草稿清除與 speed／fair 四分支行為，並測試截止瞬間送出仍列入候選。（UT-SVC-DRAFT-01、UT-SVC-DRAFT-02、UT-SVC-DRAFT-03、UT-SVC-DRAFT-04、UT-SVC-DRAFT-05、UT-SVC-DRAFT-06、UT-SVC-SUB-01、UT-SVC-SUB-02、UT-SVC-SUB-03、UT-SVC-SUB-04、UT-SVC-SUB-05、UT-SVC-SUB-06、UT-SVC-SUB-07、UT-SVC-SUB-08、UT-SVC-SUB-09、UT-SVC-SUB-10）
- [x] 3.3 實作 settleWindow 與公平模式排程，所有自動到期與 end 結算均依 `(windowEndsAt, question.number)`，使用結算當下分數並保持冪等；撰寫不同截止時間、同截止時間不同題號、截止邊界及重複結算測試。（UT-SVC-FAIR-01、UT-SVC-FAIR-02、UT-SVC-FAIR-03、UT-SVC-FAIR-04、UT-SVC-FAIR-05、UT-SVC-FAIR-06、UT-SVC-FAIR-07、UT-SVC-FAIR-08、UT-SVC-FAIR-09、UT-SVC-FAIR-10）
- [x] 3.4 實作 withdraw 的十秒期限、候選清空回 open、遞補與重送，撰寫 service 測試。（UT-SVC-WD-01、UT-SVC-WD-02、UT-SVC-WD-03、UT-SVC-WD-04、UT-SVC-WD-05、UT-SVC-WD-06）
- [x] 3.5 新增 `boot/recover.ts` 薄包裝，在 `index.ts` 啟動前呼叫，並於 `SessionService.recover()` 恢復／結算 window、清空 online，撰寫 service 測試。（UT-SVC-RECOVER-01、UT-SVC-RECOVER-02、UT-SVC-RECOVER-03）

## 4. HTTP 與 realtime

- [ ] 4.1 在 `teacherRoutes.ts` 新增 start、end、reset，在 `playRoutes.ts` 新增 draft、submission、withdraw；使用既有 zod、auth、errorHandler，撰寫 HTTP phase／本文 integration 測試。（IT-PHASE-01、IT-VAL-01）
- [ ] 4.2 依 §9.3 讓 service 使用正確 publish scope，維持 broadcaster 每次只讀一次 aggregate 與 TeamView 過濾；撰寫 visibility、同步與延遲測試。（IT-VIS-01、IT-SYNC-01、IT-RT-01）
- [ ] 4.3 擴充 integration helper，支援真實 clock／timer 的並行與效能測試、以跨平台暫存 DB 重建 app 的 restart 測試，以及 member 重連快照測試。（IT-CONC-01、IT-RECON-01、IT-RECON-02、IT-RESTART-01、IT-PERF-01）

## 5. 前端

- [ ] 5.1 新增 `format.ts` 與 `useServerClock.ts`，以 Asia/Taipei 格式化時間並以 serverNow 校正倒數，撰寫單元測試。（UT-UI-FMT-01、UT-UI-FMT-02、UT-UI-CLOCK-01）
- [ ] 5.2 擴充 `api.ts`、`useTeacher.ts` 與 TeacherDashboard，新增 ControlBar、start/end/reset、RUNNING StatusGrid 與 CSS，撰寫元件測試。（UT-UI-CTRL-01、UT-UI-GRID-01、UT-UI-GRID-02）
- [ ] 5.3 擴充 `usePlay.ts` 的本地草稿、300ms debounce、1 秒快照保護、submit、withdraw；新增 AnswerCard 與 READY／RUNNING／ENDED 過渡畫面，撰寫元件測試。（UT-UI-CARD-01、UT-UI-CARD-02、UT-UI-CARD-03、UT-UI-CARD-04、UT-UI-CARD-05）

## 6. 整合與 E2E 測試

- [ ] 6.1 新增搶答 integration specs，確認教師可見即時資訊、學生 RUNNING 封包隔離、並行送出唯一得主與重連取得最新快照。（IT-VIS-01、IT-SYNC-01、IT-RT-01、IT-CONC-01、IT-RECON-01、IT-RECON-02、IT-RESTART-01、IT-PERF-01）
- [ ] 6.2 新增 `e2e/tests/live-quiz.spec.ts`，每個案例透過 helper 自建前置狀態，確保單獨以 `-g` 執行，並依 ID 儲存截圖。（E2E-04、E2E-05、E2E-06、E2E-07、E2E-08、E2E-09、E2E-10、E2E-11）

## 7. 文件與最終驗證

- [ ] 7.1 更新 `README.md` 的功能清單與如何執行，說明開始／結束／重設、共編草稿、送出、公平判定、撤回與 E2E 指令；確認不描述 004 功能。（E2E-04、E2E-05、E2E-06、E2E-07、E2E-08、E2E-09、E2E-10、E2E-11）
- [ ] 7.2 執行 `npm test`、`npm run test:coverage` 與 `npm run lint`，修正產品程式至全數通過；確認 coverage 門檻、所有 003 unit 與 integration ID 均為通過。（UT-RANK-01、UT-RANK-02、UT-RANK-03、UT-RANK-04、UT-RANK-05、UT-RANK-06、UT-RANK-07、UT-RANK-08、UT-RANK-09、UT-SETTLE-01、UT-SETTLE-02、UT-SETTLE-03、UT-SETTLE-04、UT-SETTLE-05、UT-SETTLE-06、UT-PROJ-02、UT-PROJ-03、UT-PROJ-04、UT-PROJ-05、UT-PROJ-06、UT-PROJ-07、UT-PROJ-08、UT-REPO-02、UT-REPO-03、UT-REPO-04、UT-REPO-05、UT-REPO-06、UT-SVC-PHASE-01、UT-SVC-PHASE-02、UT-SVC-PHASE-03、UT-SVC-PHASE-04、UT-SVC-PHASE-05、UT-SVC-DRAFT-01、UT-SVC-DRAFT-02、UT-SVC-DRAFT-03、UT-SVC-DRAFT-04、UT-SVC-DRAFT-05、UT-SVC-DRAFT-06、UT-SVC-SUB-01、UT-SVC-SUB-02、UT-SVC-SUB-03、UT-SVC-SUB-04、UT-SVC-SUB-05、UT-SVC-SUB-06、UT-SVC-SUB-07、UT-SVC-SUB-08、UT-SVC-SUB-09、UT-SVC-SUB-10、UT-SVC-FAIR-01、UT-SVC-FAIR-02、UT-SVC-FAIR-03、UT-SVC-FAIR-04、UT-SVC-FAIR-05、UT-SVC-FAIR-06、UT-SVC-FAIR-07、UT-SVC-FAIR-08、UT-SVC-FAIR-09、UT-SVC-FAIR-10、UT-SVC-WD-01、UT-SVC-WD-02、UT-SVC-WD-03、UT-SVC-WD-04、UT-SVC-WD-05、UT-SVC-WD-06、UT-SVC-RECOVER-01、UT-SVC-RECOVER-02、UT-SVC-RECOVER-03、UT-UI-FMT-01、UT-UI-FMT-02、UT-UI-CLOCK-01、UT-UI-CTRL-01、UT-UI-GRID-01、UT-UI-GRID-02、UT-UI-CARD-01、UT-UI-CARD-02、UT-UI-CARD-03、UT-UI-CARD-04、UT-UI-CARD-05、IT-PHASE-01、IT-VAL-01、IT-VIS-01、IT-SYNC-01、IT-RT-01、IT-CONC-01、IT-RECON-01、IT-RECON-02、IT-RESTART-01、IT-PERF-01）
- [ ] 7.3 執行 `npm run test:e2e -- -g "E2E-0[4-9]|E2E-1[01]"`，確認所有指定案例通過並保留 artifacts 截圖。（E2E-04、E2E-05、E2E-06、E2E-07、E2E-08、E2E-09、E2E-10、E2E-11）
