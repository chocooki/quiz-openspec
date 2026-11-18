# Spec Delta：realtime-sync

## MODIFIED Requirements

### Requirement: 推播範圍（PRD FR-10、FR-12、TECH_SPEC §7.11、§9.3）
狀態改變後的推播 SHALL 一次載入活動資料，依範圍對老師 room 發 `teacher:state`、對每個目標組的 room 發 `team:state`。預設範圍為老師與全部組；createSession、updateSettings、import（匯入成功後）使用預設範圍；join 與上線／離線只推播給老師與該成員所屬組；匯入失敗時不推播。

#### Scenario: 預設範圍推播給老師與每一組（UT-BC-01）
- **WHEN** 對有 3 組的活動以預設範圍推播
- **THEN** 老師 room 收到 1 次 `teacher:state`，每個組 room 各收到 1 次 `team:state`

#### Scenario: 指定範圍只推播給指定組（UT-BC-02）
- **WHEN** 以 `{ teacher: false, teamIds: [A] }` 推播
- **THEN** 只有 A 組的 room 收到事件，老師與其他組都沒有收到

#### Scenario: 匯入成功時推播一次、失敗時不推播（無對應測試 ID；於 UT-SVC-IMPORT-01、UT-SVC-IMPORT-04 測試中加做斷言）
- **WHEN** 匯入 `fixture-template-a` 成功；另一次匯入因讀取試算表回 `SHEETS_PERMISSION_DENIED` 而失敗
- **THEN** 成功時系統對該活動恰發出一次預設範圍的推播；失敗時沒有任何推播
