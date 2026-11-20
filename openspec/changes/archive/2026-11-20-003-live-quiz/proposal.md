# Proposal

## Why

001、002 已讓老師建立活動、匯入題目並讓學生加入，但活動尚不能開始，組員也不能共同作答或由伺服器公平判定得主。003 要完成從 READY 到 ENDED 的即時搶答閉環，並維持伺服器為唯一真相來源與 FR-10 資訊隔離。

## What Changes

- [BE] 新增順位、得主與分數的衍生計算，以及公平模式的視窗結算。
- [BE] 擴充資料存取與 SessionService，完成 start、end、reset、草稿、送出、撤回、結算與重啟恢復；新增對應 REST 路由及依 §9.3 的推播範圍。
- [BE] 擴充 TeacherView 與 TeamView 投影；ENDED 時產生並推播 Results 資料，但不處理人工判錯或匯出。
- [FE] 新增 ControlBar、StatusGrid、AnswerCard、伺服器校正時鐘與答案格式化；完成組內草稿同步、送出、撤回與搶答畫面。
- [QA] 新增 seed 與 003 的 unit、integration、E2E 測試；各 E2E 案例自行建立前置狀態，能以 `-g` 單獨執行。

### Non-goals

- 004-results-export 的 `rejectWinner`、ResultsTable、ExportPanel、StudentResults、Sheet 寫回／還原、CSV 匯出均不在本 change。
- AnswerCard 的 `rejected` 狀態與完整 Play ENDED 結果畫面屬 004；但 TECH_SPEC §10.4 對 ENDED 畫面的 `StudentResults` 定義與 §14.1 的 change 拆分存在衝突，實際 UI 行為須先依 design.md 的 Open Questions 裁決，不在本 proposal 自行決定。

## Capabilities

### New Capabilities

- `quiz-phase-control`: 控制活動開始、結束、重新開始與各階段作答鎖定。
- `team-drafts`: 讓同組成員在搶答中共編並同步各題草稿。
- `answer-submission`: 驗證並記錄組別送出，產生純速度順位、唯一得主與教師即時狀態。
- `fair-judging`: 以公平視窗和低分優先規則結算候選送出。
- `withdrawal`: 在限定時間內撤回有效送出並重新作答。
- `session-recovery`: 伺服器重啟後恢復未結算視窗與斷線後的最新狀態。

### Modified Capabilities

- `realtime-sync`: 擴充搶答狀態變更的推播範圍，同時維持組別封包的 FR-10 隔離。
- `team-membership`: TeamView 由固定空草稿／送出投影改為本組草稿、送出與 ENDED Results 的受限視圖。

## Impact

- 後端：新增 `server/src/domain/ranking.ts`、`settlement.ts`、`boot/recover.ts`；修改 repo、projections、SessionService、teacher/play routes、realtime 組裝與 server 啟動。
- 前端：新增 `client/src/format.ts`、`hooks/useServerClock.ts`、ControlBar、StatusGrid、AnswerCard；修改 API、hooks、TeacherDashboard、Play 與 CSS。
- 測試：新增 domain／service／component／integration／E2E 測試與 `server/test/helpers/seed.ts`，擴充測試伺服器 helper。
- API：新增 §8.1 的 start、end、reset，以及 §8.3 的 draft、submission、withdraw 路徑；不加入 004 API。

## Open Questions

- TECH_SPEC §10.4 的 ENDED 狀態要求顯示 `StudentResults`，但 TECH_SPEC §14.1 將完整結果介面列在 004。此衝突須由規格擁有者裁決後，才能確定 003 的 Play ENDED UI。
