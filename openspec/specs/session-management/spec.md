# session-management Specification

## Purpose

讓老師建立唯一的搶答活動（含 6 碼房間碼與 N 個組別）、調整組數與判定模式，並定義各階段允許的動作與 API 錯誤回應格式，作為匯入、搶答與結果功能的基礎。

## Requirements

### Requirement: 建立活動（PRD §5.1 步驟 2、TECH_SPEC §7.9、§8.1）
系統 SHALL 提供 `POST /api/teacher/sessions`，本文 `{ teamCount?, fairnessMode?, windowSec? }`，成功回 201 `TeacherView`。未提供的欄位使用預設值（6 組、`fair`、3 秒）。新活動 phase 為 `SETUP`、round 為 1，並建立「第 1 組」…「第 N 組」。

#### Scenario: 以預設值建立活動（UT-SVC-CREATE-01）
- **WHEN** 以空物件建立活動
- **THEN** 活動 phase 為 `SETUP`、round 為 1、fairnessMode 為 `'fair'`、windowSec 為 3，且有 6 組，名稱依序為「第 1 組」…「第 6 組」

#### Scenario: 設定值超出範圍被拒（UT-SVC-CREATE-03）
- **WHEN** 以 teamCount 1 或 21、或 windowSec 0 或 11 建立活動
- **THEN** 回 `INVALID_INPUT`（HTTP 422）

#### Scenario: 建立成功後推播（UT-SVC-CREATE-07）
- **WHEN** 建立活動或更新設定成功
- **THEN** 系統對該活動發出一次推播，範圍為預設範圍（老師與全部組別）

### Requirement: 房間碼唯一（PRD §5.1 步驟 2、TECH_SPEC §3.3、§7.9）
房間碼 SHALL 為 6 碼，字元取自 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`。產生的房間碼與既有活動重複時 MUST 重新產生，最多 10 次。

#### Scenario: 重複的房間碼會重抽（UT-SVC-CREATE-02）
- **WHEN** 房間碼產生器依序回傳 `AAAAA2`、`AAAAA2`、`AAAAA3`，並連續建立兩個活動
- **THEN** 第二個活動的房間碼為 `AAAAA3`

### Requirement: 更新活動設定（PRD §5.1 步驟 2、TECH_SPEC §7.9、§8.1）
系統 SHALL 提供 `PATCH /api/teacher/sessions/:id/settings`，只在 `SETUP`、`READY` 階段允許，可部分更新組數、判定模式與視窗秒數，成功回 200 `TeacherView`。增加組數時新增組別；減少組數時移除編號最大的組，被移除的組若已有成員則拒絕。

#### Scenario: 增加組數（UT-SVC-CREATE-04）
- **WHEN** 把組數從 6 改為 8
- **THEN** 新增「第 7 組」與「第 8 組」

#### Scenario: 減少組數時被移除的組有成員（UT-SVC-CREATE-05）
- **WHEN** 把組數從 6 改為 4，且第 5 組已有成員
- **THEN** 回 `TEAM_HAS_MEMBERS`（HTTP 409）；若第 5、6 組皆無成員則成功並只剩 4 組

#### Scenario: 搶答中不能改設定（UT-SVC-CREATE-06）
- **WHEN** 活動 phase 為 `RUNNING` 時更新設定
- **THEN** 回 `INVALID_PHASE`（HTTP 409）

### Requirement: 查詢目前活動（PRD §5.1 步驟 2、TECH_SPEC §7.9、§8.1、§12.1）
系統 SHALL 提供 `GET /api/teacher/sessions/current`（回傳最新建立的活動的 `TeacherView`；沒有活動時回 404 `SESSION_NOT_FOUND`）與 `GET /api/teacher/sessions/:id`。`TeacherView.questions` 為已匯入題目的題目資訊（依題號升冪，`state` 為 `'open'`、`windowEndsAt` 與 `winnerTeamId` 為 null），`importSummary` 為最近一次匯入的摘要（尚未匯入時為 null）；`cells` 為空陣列、各組 `score` 為 0。

#### Scenario: 沒有活動時回 404（無對應測試 ID）
- **WHEN** 尚未建立任何活動時呼叫 `GET /api/teacher/sessions/current`
- **THEN** 回 404，錯誤碼為 `SESSION_NOT_FOUND`

#### Scenario: 有活動時回傳最新建立的活動（無對應測試 ID）
- **WHEN** 已建立活動後呼叫 `GET /api/teacher/sessions/current`
- **THEN** 回 200，內容為最新建立的活動的 `TeacherView`

#### Scenario: 匯入後的老師視圖包含題目與摘要（無對應測試 ID；於 UT-SVC-IMPORT-01 測試中加做斷言）
- **WHEN** 匯入 `fixture-template-a` 後取得老師視圖
- **THEN** `questions` 依序為第 1～4 題（第 1、2 題 `isGroup` 為 true、子題標籤 `['（1）','（2）']`），`importSummary` 為題數 4、題組 2、單題 2、題組子題 4

### Requirement: 活動資料持久化與交易（TECH_SPEC §5、§13）
活動、組別與成員資料 SHALL 存在資料庫中，讀回時欄位值與寫入時相同；需要多個步驟的寫入 MUST 在同一個交易中完成，任一步驟失敗時全部回復。

#### Scenario: 活動資料可正確存取（UT-REPO-01）
- **WHEN** 建立一個活動並從資料庫讀回
- **THEN** 讀回的各欄位值與寫入時相同

#### Scenario: 多步驟寫入失敗時全部回復（UT-REPO-07）
- **WHEN** 在同一個交易中寫入資料後丟出例外
- **THEN** 交易內所有寫入都被回復，且原例外被原樣丟出

### Requirement: 管理頁只在沒有活動時提供建立（PRD §5.1 步驟 2、TECH_SPEC §10.4、§12.1）
`/teacher` 掛載時 SHALL 查詢目前活動：回 404 時顯示 `btn-create-session`；回 200 時不顯示 `btn-create-session`，改顯示該活動的準備畫面（`room-code`、設定表單、組別清單、`phase-badge`）。

#### Scenario: 沒有活動時顯示建立按鈕（UT-UI-DASH-01）
- **WHEN** 查詢目前活動回 404
- **THEN** 頁面顯示 `btn-create-session`

#### Scenario: 已有活動時不顯示建立按鈕（UT-UI-DASH-02）
- **WHEN** 查詢目前活動回 200
- **THEN** 頁面不存在 `btn-create-session`

### Requirement: 設定表單（PRD §5.1 步驟 2、E3、TECH_SPEC §10.4）
SettingsForm SHALL 提供 `settings-team-count`、`settings-mode-fair`、`settings-mode-speed`、`settings-window-sec`、`settings-save`。選擇純速度時隱藏 `settings-window-sec`；組數不在 2–20 或視窗秒數不在 1–10 時 `settings-save` 停用。

#### Scenario: 純速度模式隱藏視窗秒數（UT-UI-SET-01）
- **WHEN** 選擇 `settings-mode-speed`
- **THEN** `settings-window-sec` 不顯示

#### Scenario: 組數超出範圍無法儲存（UT-UI-SET-02）
- **WHEN** 在 `settings-team-count` 輸入 25
- **THEN** `settings-save` 為 disabled

### Requirement: 階段允許表（PRD FR-03、FR-07、TECH_SPEC §6）
系統 SHALL 依 TECH_SPEC §6 的表格判斷每個動作在各階段是否允許，不允許時回 `INVALID_PHASE`（HTTP 409）。階段轉移只允許 SETUP→READY（import）、READY→READY（import）、READY→RUNNING（start）、RUNNING→ENDED（end）、ENDED→READY（reset）。

#### Scenario: 13 個動作 × 4 個階段（UT-PHASE-01）
- **WHEN** 對每個動作在每個階段檢查是否允許
- **THEN** 表內允許的組合通過，其餘全部回 `INVALID_PHASE`（共 52 個組合）

#### Scenario: 合法的階段轉移（UT-PHASE-02）
- **WHEN** 計算 SETUP+import、READY+import、READY+start、RUNNING+end、ENDED+reset 的下一階段
- **THEN** 依序得到 READY、READY、RUNNING、ENDED、READY

#### Scenario: 非法的階段轉移（UT-PHASE-03）
- **WHEN** 計算 SETUP+start 等非法組合的下一階段
- **THEN** 回 `INVALID_PHASE`

### Requirement: 階段標籤（PRD FR-12、TECH_SPEC §10.4）
老師端與學生端 SHALL 以 `phase-badge` 顯示目前階段，文字對照為 SETUP「準備中」、READY「等待開始」、RUNNING「搶答中」、ENDED「已結束」。

#### Scenario: 四個階段的顯示文字（UT-UI-PHASE-01）
- **WHEN** 依序以 4 個階段顯示 `phase-badge`
- **THEN** 文字依序為「準備中」「等待開始」「搶答中」「已結束」

### Requirement: 錯誤回應格式與訊息（TECH_SPEC §8、§10.6、§11）
所有 API 錯誤 SHALL 回 `{ "error": { "code", "message" } }`，HTTP 狀態與中文訊息依 TECH_SPEC §11 表格；請求本文驗證失敗回 422 `INVALID_INPUT`；未預期錯誤回 500 `INTERNAL`。前端 SHALL 依錯誤碼顯示 §11 的中文訊息，未知錯誤碼顯示「發生未預期錯誤，請重新整理」。

#### Scenario: 每個錯誤碼都有狀態與訊息（UT-ERR-01）
- **WHEN** 列舉所有錯誤碼
- **THEN** 每個都有 HTTP 狀態與非空的中文訊息，且與 TECH_SPEC §11 一致

#### Scenario: 錯誤物件帶有代碼與預設訊息（UT-ERR-02）
- **WHEN** 建立代碼為 `NO_WINNER` 的應用錯誤
- **THEN** 它是 Error 的實例，代碼為 `NO_WINNER`，訊息為「此題目前沒有得主」

#### Scenario: 前端訊息對照（UT-UI-MSG-01）
- **WHEN** 以每個錯誤碼與一個未知代碼查詢前端訊息
- **THEN** 每個錯誤碼都得到中文訊息，未知代碼得到「發生未預期錯誤，請重新整理」
