# realtime-sync Specification

## Purpose

以 Socket.IO 把伺服器上的活動狀態以完整快照即時推送給老師與各組學生：驗證連線身分、依身分分派接收範圍、維護成員上線狀態，並確保學生只收到經過伺服器過濾的本組視圖（FR-10）。

## Requirements

### Requirement: Socket 連線身分驗證（PRD FR-10、TECH_SPEC §7.11、§9.1）
Socket 連線 SHALL 以 `auth.token` 驗證身分：teacher token 必須同時帶存在的 `auth.sessionId`，加入該活動的老師 room；member token 加入該成員所屬組的 room。token 缺少或無效、或老師未帶有效 sessionId 時，連線 MUST 被拒絕，`connect_error.message` 為 `'UNAUTHORIZED'`。

#### Scenario: 錯誤 token 連線被拒（IT-AUTH-03）
- **WHEN** 以錯誤的 token 建立 Socket 連線
- **THEN** 收到 `connect_error`，且 `message === 'UNAUTHORIZED'`

### Requirement: 連線成功後立即推送目前狀態（PRD E7、TECH_SPEC §7.11、§9.2）
連線成功後，伺服器 SHALL 立即對該連線推送一次目前狀態：老師收到 `teacher:state`（`TeacherView`），學生收到 `team:state`（本組 `TeamView`）。客戶端以收到的快照直接取代本地狀態。

#### Scenario: 學生連線後收到本組快照（無對應測試 ID；於 IT-ONLINE-01 測試中加做斷言）
- **WHEN** 學生以有效 member token 連線
- **THEN** 該連線立即收到一次 `team:state`

### Requirement: 推播範圍（PRD FR-10、FR-12、TECH_SPEC §7.11、§9.3）
狀態改變後的推播 SHALL 一次載入活動資料，依範圍對老師 room 發 `teacher:state`、對每個目標組的 room 發 `team:state`。預設範圍為老師與全部組；createSession、updateSettings、import 使用預設範圍；join 與上線／離線只推播老師與所屬組。start、end、reset、settleWindow、submit、withdraw、rejectWinner 亦推播老師與全部組；updateDraft 只推播所屬組。export、restore、csv SHALL 不推播。

#### Scenario: 預設範圍推播給老師與每一組（UT-BC-01）
- **WHEN** 對有 3 組的活動以預設範圍推播
- **THEN** 老師 room 收到 1 次 `teacher:state`，每個組 room 各收到 1 次 `team:state`

#### Scenario: 指定範圍只推播給指定組（UT-BC-02）
- **WHEN** 以 `{ teacher: false, teamIds: [A] }` 推播
- **THEN** 只有 A 組 room 收到事件，老師與其他組都沒有收到

#### Scenario: 判錯推播最終結果（UT-SVC-REJ-01、UT-SVC-REJ-02）
- **WHEN** 老師判錯成功
- **THEN** 老師收到遞補後的 `TeacherView`，全部組收到包含最新結果的 `TeamView`

#### Scenario: 匯出與還原不推播（UT-SVC-EXPORT-01、UT-SVC-EXPORT-03）
- **WHEN** 匯出或還原試算表成功
- **THEN** 系統不發出 `teacher:state` 或 `team:state`

#### Scenario: 結束後學生取得結果（IT-VIS-02）
- **WHEN** 老師 end 並觸發預設範圍推播
- **THEN** 每個組收到的 `team:state.results` 包含最終得主答案與分數

#### Scenario: 匯入成功時推播一次、失敗時不推播（無對應測試 ID；於 UT-SVC-IMPORT-01、UT-SVC-IMPORT-04 測試中加做斷言）
- **WHEN** 匯入成功，或因讀取試算表失敗
- **THEN** 成功時系統發出一次預設範圍推播；失敗時不推播

#### Scenario: 搶答動作推播到正確的接收者（IT-SYNC-01、IT-RT-01）
- **WHEN** 搶答狀態改變或組員連線狀態改變
- **THEN** 老師與規定組別在一秒內收到各自完整快照

### Requirement: 學生只收到本組視圖（PRD FR-10、TECH_SPEC §0 第 6 點、§4、§7.8）
送到組別 room 的資料 SHALL 一律是該組專屬的 `TeamView`，只含本組成員與本組資料，絕不包含 `TeacherView` 欄位（例如 `cells`）或他組成員資訊。RUNNING 時 TeamView MUST 不含他組送出、成員識別、草稿、rank、isWinner、score、題目 state、windowEndsAt 或 Results。

#### Scenario: 組別收到的內容就是本組投影（UT-BC-03）
- **WHEN** 推播後檢查送到 `team:A` 的資料
- **THEN** 內容與 A 組本組視圖深度相等，且不含 `cells` 欄位

#### Scenario: 搶答中封包不洩漏他組資料（UT-PROJ-04、UT-PROJ-05、IT-VIS-01、E2E-07）
- **WHEN** A 組建立草稿或送出並將快照推播給 B 組
- **THEN** B 組 payload 不含 A 組答案、暱稱、member id 或 submission id，教師 payload 可見教師端資訊

#### Scenario: 多連線連續送出維持推播延遲（IT-PERF-01）
- **WHEN** 40 位學生與老師連線並連續送出
- **THEN** 教師收到更新快照的 p95 小於 500ms

### Requirement: 成員上線狀態（PRD E7、TECH_SPEC §7.11、§7.12、§9.3）
成員有任一 Socket 連線時 SHALL 視為上線；同一成員開多個分頁時，最後一個連線中斷才改為離線。上線狀態只存在記憶體，狀態改變時推播給老師與該成員所屬組。老師視圖與本組視圖的成員清單 SHALL 帶 `online` 欄位。

#### Scenario: 只有上線成員標示為上線（UT-PROJ-10）
- **WHEN** 上線成員只有 A 組的第 1 位
- **THEN** 老師視圖中該成員 `online` 為 true，其他成員皆為 false

#### Scenario: 多分頁時最後一個關閉才離線（IT-ONLINE-01）
- **WHEN** 同一成員開 2 個 Socket，先關閉其中 1 個，再關閉另 1 個
- **THEN** 關閉 1 個後仍為上線；兩個都關閉後變為離線

### Requirement: 老師畫面即時反映學生加入（PRD §5.1 步驟 4、TECH_SPEC §9.3、§12.1）
老師管理頁 SHALL 在取得目前活動後以 `{ token, sessionId }` 連線 Socket，並以收到的 `teacher:state` 更新組別清單，不需重新整理即可看到新加入的學生與上線狀態。

#### Scenario: 學生加入後老師端人數即時更新（E2E-03）
- **WHEN** 老師停留在管理頁時，學生陸續加入第 1、2、3 組
- **THEN** 老師端各組 `team-member-count-{index}` 不需重新整理即更新為正確人數
