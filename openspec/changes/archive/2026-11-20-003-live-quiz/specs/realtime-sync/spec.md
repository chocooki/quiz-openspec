# Spec Delta

## MODIFIED Requirements

### Requirement: 推播範圍（PRD FR-10、FR-12、TECH_SPEC §7.11、§9.3）
狀態改變後的推播 SHALL 一次載入活動資料，依範圍對老師 room 發 `teacher:state`、對每個目標組的 room 發 `team:state`。預設範圍為老師與全部組；createSession、updateSettings、import 使用預設範圍；join 與上線／離線只推播老師與所屬組。start、end、reset、settleWindow、submit、withdraw 亦推播老師與全部組；updateDraft 只推播所屬組。

#### Scenario: 預設範圍推播給老師與每一組（UT-BC-01）
- **WHEN** 對有 3 組的活動以預設範圍推播
- **THEN** 老師 room 收到 1 次 `teacher:state`，每個組 room 各收到 1 次 `team:state`

#### Scenario: 指定範圍只推播給指定組（UT-BC-02）
- **WHEN** 以 `{ teacher: false, teamIds: [A] }` 推播
- **THEN** 只有 A 組 room 收到事件，老師與其他組都沒有收到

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
