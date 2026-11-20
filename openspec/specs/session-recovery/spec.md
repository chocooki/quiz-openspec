# session-recovery Specification

## Purpose
讓服務重啟或學生連線中斷後，依持久化資料恢復公平視窗與本組最新狀態，而不誤保留記憶體上線狀態。

## Requirements

### Requirement: 啟動恢復未結算視窗（PRD E7、業務規則 §5；TECH_SPEC §7.12）
系統啟動時 SHALL 對 RUNNING 活動的 window 題目檢查截止時間；已到期者立即結算，未到期者重新排程，且所有成員上線狀態重設為離線。

#### Scenario: 到期與未到期視窗恢復（UT-SVC-RECOVER-01、UT-SVC-RECOVER-02、UT-SVC-RECOVER-03、IT-RESTART-01）
- **WHEN** 服務以既有資料庫重建並執行恢復
- **THEN** 到期視窗已結算、未到期視窗保留原截止排程，所有成員顯示離線

### Requirement: 斷線後取得最新本組狀態（PRD E7；TECH_SPEC §7.11、§9.1）
有效 member token 重新連線後 SHALL 立即收到目前 TeamView，包含本組既有草稿與送出；斷線期間改變的狀態 SHALL 以最新快照取代舊狀態。

#### Scenario: 重連取得草稿、送出與最新階段（IT-RECON-01、IT-RECON-02、E2E-10）
- **WHEN** 成員斷線後以相同 token 重新連線或重新整理頁面
- **THEN** 系統立即傳送原組別與最新狀態，不建立新成員

### Requirement: ENDED 的過渡顯示（TECH_SPEC §7.8、§14.1；探索決定 1）
系統 SHALL 在 ENDED TeamView 提供 Results 資料。003 的 Play ENDED UI 需依 TECH_SPEC §10.4 與 §14.1 之間的範圍衝突裁決後實作；在裁決前不得預先決定是否渲染 `StudentResults`。

#### Scenario: ENDED 保留結果資料但不顯示結果元件（UT-PROJ-06、UT-PROJ-07、UT-PROJ-08）
- **WHEN** 活動進入 ENDED
- **THEN** TeamView 有 Results 與正確撤回期限投影；Play 是否顯示 `StudentResults` 依規格裁決結果決定
