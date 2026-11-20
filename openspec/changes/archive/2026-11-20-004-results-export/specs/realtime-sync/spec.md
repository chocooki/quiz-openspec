# Spec Delta

## MODIFIED Requirements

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
