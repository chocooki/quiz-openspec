# Design

## Context

目前 schema 已有 drafts、submissions、`uq_sub_team_q_live` 與題目狀態欄位，但 repo 與 service 尚未使用；`loadAggregate()` 仍固定回傳空 drafts／submissions。Socket broadcaster 已保證每組經 `projectTeamView()` 投影，前端已有 READY 等待提示，但沒有作答卡。需求詳見 proposal 與本 change delta specs。

## Goals / Non-Goals

**Goals:**

- 在既有型別、DB schema、Clock、Scheduler、IdGen 與 Socket 架構內完成可測試的搶答閉環。
- 讓所有衍生結果從 submissions 計算，避免另存得主或分數造成不一致。
- 保持 RUNNING 的組別資料最小化，並讓斷線與重啟可恢復。

**Non-Goals:**

- 不建立 `rejectWinner`、寫回、還原、CSV 或 004 的結果元件。
- 不修改既有 API、Socket event、型別欄位或 data-testid 名稱。

## Decisions

### 1. 資料與 repository

- `Repo` 新增 drafts upsert／list／delete，以及 submissions insert／list／status、orderKey 更新、刪除與 next seq；新增題目 state／windowEndsAt 更新。所有 JSON answers 在 repo 邊界 parse／stringify。
- `loadAggregate()` 改為讀取這些持久化資料，讓 projections、broadcaster 與重連共用同一真相來源。
- reset 刪除全部 drafts／submissions、將題目改 open/null；不刪題目、組別或 members。
- `uq_sub_team_q_live` 的唯一衝突轉成 `ALREADY_SUBMITTED`。它是最後防線，不取代 service 事前檢查。

選擇直接使用既有 schema，而非另設 winner／score table；前者可由原始送出重算，能自然支援撤回與未來判錯遞補。

### 2. submit（TECH_SPEC §7.9）

整段在 `repo.transaction()` 的同步 callback；Scheduler 排程必須等 transaction commit 成功後才建立：

1. 解析 member token、取得 session，`assertPhase(session.phase, 'submit')`。
2. 取得同活動題目；不存在或跨活動回 `QUESTION_NOT_FOUND`。
3. 用既有 `validateAnswers()` 檢查子題數、trim、空值與 200 字上限。
4. 檢查本組該題沒有 active／rejected submission，否則 `ALREADY_SUBMITTED`。
5. 僅以 injected Clock 取得 `now`，在交易內取得下一個全域 seq。
6. 依四種分支處理：
   - speed：`orderKey=nextOrderKey()`，題目設 settled。
   - fair/open：設 window、`windowEndsAt=now+windowSec*1000`，新送出 `orderKey=null`。
   - fair/window：`orderKey=null`，保留既有 `windowEndsAt`；只要送出發生在截止瞬間（`now === windowEndsAt`）以前，就仍列入候選。
   - fair/settled：給下一個 orderKey。
7. 建立 active submission、刪除本組草稿。
8. transaction commit 成功後，只有 fair/open 以 Scheduler 安排 `window:${questionId}`；publish 全部組與老師；回傳 submission id、serverTime、`now + WITHDRAW_LIMIT_MS`。

排程在 commit 後建立，避免交易回滾留下幽靈 timer；若 scheduler 同步觸發，也只會觀察已提交狀態。

### 3. settleWindow（TECH_SPEC §7.9）

1. 由 Scheduler 或 `end()` 觸發時，先依所有到期 window 的 `(windowEndsAt, question.number)` 排序；Scheduler 不得以 callback 建立順序取代此排序。
2. 讀題目；state 非 window 立即 return，確保冪等。
3. 取得該題 `active && orderKey===null` 的候選。
4. 沒候選時將題目回 open/null，publish 後結束。
5. 用所有題目現有 submissions 計算 `teamScores`，取得結算當下分數。
6. `sortFairCandidates` 依 score 升冪、serverTime 升冪、seq 升冪排序。
7. 從 `nextOrderKey(該題全部送出)` 起連續指派 keys，持久化更新。
8. 題目設 settled/null，publish 全部。

`end()` 先將所有 window 題依 `(windowEndsAt, number)` 呼叫此流程，再 cancel 全部排程並設 ENDED；自動到期也必須使用相同排序入口。因此較早結算題會影響同時到期後題的公平分數。測試須覆蓋：同一截止時間不同題號、不同截止時間、截止瞬間送出、結算當下分數，以及重複結算不推播。

### 4. 單一得主保證

- Node 的同步 service transaction 與 SQLite `BEGIN IMMEDIATE` 使同一資料庫寫入序列化。
- serverTime 同值時由全域唯一、交易內產生的 seq 打破平手。
- speed 的第一筆立即取得最低 orderKey；fair 的候選由單一、全序的排序函式一次指派 keys。
- `winnerOf()` 只選排序後第一筆 active 且已結算送出；withdrawn 被排除，rejected 將留給 004 的遞補處理。
- DB partial unique index 避免同組建立兩筆有效送出。

### 5. 投影、Results 與 FR-10 隔離

TeacherView 以 aggregate 產生每題 × 每組 cells、winnerTeamId、score 與題目狀態。TeamView 在 RUNNING 只篩選相同 teamId 的 members、drafts、submissions，`mySubmissions` 每題取最大 seq；絕不加入 rank、isWinner、score、state、windowEndsAt 或 Results。ENDED 時才以 `buildResults()` 建立 Results。

Broadcaster 即使針對全部組 publish，也只載入一次 aggregate，然後逐組呼叫 `projectTeamView(agg, teamId, now)`；HTTP `GET /api/play/state` 同樣先從 member token 取得 teamId。這讓資訊隔離在 service projection、Socket room 與 HTTP 三層成立，而非依賴前端隱藏。

### 6. recover 分工

新增 `boot/recover.ts` 作為薄包裝，只呼叫 `service.recover()`。業務邏輯保留在 SessionService：搜尋 RUNNING session 的 window 題目，過期者立刻 settle，未到期者以既有 deadline 重排 Scheduler，online Set 保持空集合。`index.ts` 在 app 組裝完成、listen 前呼叫 boot wrapper。

### 7. 推播範圍（TECH_SPEC §9.3）

| 觸發 | teacher | teamIds |
| --- | --- | --- |
| start、end、reset、settleWindow、submit、withdraw | 是 | all |
| updateDraft | 否 | `[member.teamId]` |
| join、online／offline | 是 | `[member.teamId]` |

createSession、updateSettings、import 的既有預設推播維持不變；export、restore、csv 為 004，不納入本 change。

### 8. HTTP 與 realtime

teacher routes 增加 `POST /sessions/:id/start`、`/end`、`/reset`；play routes 增加 `PUT /drafts/:questionId`、`POST /submissions`、`POST /submissions/:id/withdraw`，以 zod 驗證本文並沿用 auth／error handler。Socket event 保持 `teacher:state`、`team:state`；不新增 client-to-server event。

### 9. 前端草稿與校正時間

`usePlay.setDraft()` 立即更新 local view，保存每題最後輸入時間，300ms debounce 後 PUT；socket 快照到來時，最近一秒仍在編輯的題目保留本地 answers，其餘直接取代。`useServerClock(serverNow)` 儲存 `serverNow - Date.now()` offset，供判定視窗與撤回倒數使用。`format.ts` 固定以 Asia/Taipei 顯示 `HH:mm:ss.SSS`，題組以 `（n）A／（n）B` 顯示。

### 10. UI

- ControlBar：依 UI_SPEC §4.1，三個控制按鈕固定顯示，控制列小字只取已儲存 session 設定。
- StatusGrid：依 §4.7 與 T3，僅列有成員組別，顯示格子送出狀態、伺服器時間、順位、得主與 window 倒數；僅顯示「✗ 判錯」視覺狀態，不提供判錯按鈕。
- AnswerCard：依 §5.3、S2、S3，READY 的輸入與送出停用；RUNNING 支援未送出、active 未滿／超過 10 秒、withdrawn。`rejected` 留給 004。
- ENDED：TeamView 的 Results 仍依 TECH_SPEC §7.8 建立；003 是否直接渲染 `StudentResults` 與 §14.1 的 004 範圍衝突，暫列 Open Questions，不在本設計自行裁決。

### 11. 對既有程式的修改

| 位置 | 變更 |
| --- | --- |
| `server/src/db/repo.ts` | drafts、submissions、seq、題目狀態與 reset 操作 |
| `server/src/domain/projections.ts` | cells、scores、drafts、mySubmissions、buildResults |
| `server/src/services/sessionService.ts` | 003 service 方法、aggregate、recover |
| `server/src/http/{teacherRoutes,playRoutes}.ts` | 003 REST routes |
| `server/src/{app,index}.ts`、`boot/recover.ts` | recovery 組裝與呼叫 |
| `client/src/{api.ts,hooks,use*,pages,components,styles}` | 003 actions、hooks、畫面與樣式 |
| `server/test/helpers`、integration、client test、e2e | seed、可控環境與 003 測試 |

## 測試策略

- Unit：FakeClock、ManualScheduler、SeqIdGen 驗證 ranking、settlement、repo、service、projection；UI 用 fake timers 驗證 debounce／倒數。
- Integration：真實 HTTP/Socket + memory DB 驗證 phase、本文、visibility、sync、concurrency、reconnect；IT-CONC／IT-PERF 使用真實 clock/timer，IT-RESTART 使用 `os.tmpdir()` 下受控暫存 DB。
- E2E：E2E-04 至 E2E-11 各自經 helper 建立 session、匯入、成員與 phase，不依賴其他案例，確保 `-g` 可單獨跑。
- 對應檔案與完整 ID 在 tasks.md；所有舊測試亦須回歸。

## Cross-platform

不新增原生 `.node` 相依。npm scripts 不使用 `VAR=value`、`rm`、`cp` 或 `mv`；E2E 環境維持 `playwright.config.ts` 的 `webServer.env`。暫存 DB 路徑用 `os.tmpdir()` 與 `path.join()`，測試清理以 Node API 完成，因此 Windows、macOS、Linux 可一致執行。

## Risks / Trade-offs

- [transaction 後排程失敗] → recover 會依持久化 deadline 重建排程，且 end 仍會同步結算。
- [socket 快照覆蓋輸入游標] → 一秒本地編輯保護與 300ms debounce，代價是短暫顯示本地未確認值。
- [ENDED UI 契約衝突] → 先保留 Results 資料投影，待規格裁決後再決定 003 是否渲染 `StudentResults`；不得以探索結論取代 TECH_SPEC。
- [並行與效能測試依賴真實時間] → 僅 IT-CONC／IT-PERF 使用真實 timer，其餘維持測試替身。

## Migration Plan

無資料庫 migration：schema 已於 001 建立。部署時先更新程式，再啟動服務；啟動 recover 會處理既有 RUNNING 視窗。若需回滾至 002，停止服務即可；003 新增資料在舊程式中不會被使用，但不應在未結束搶答時回滾。

## Open Questions

- TECH_SPEC §10.4 要求 ENDED 顯示 `StudentResults`，但 §14.1 將完整結果介面列在 004。需由規格擁有者裁決 003 的 Play ENDED UI；在裁決前不得將任一方案寫成已決定行為。
