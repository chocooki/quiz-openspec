# Spec Delta

## MODIFIED Requirements

### Requirement: 以 member token 取回本組狀態（PRD E7、TECH_SPEC §7.9、§8.3）
系統 SHALL 提供 `GET /api/play/state`（需 member token），回 200 `TeamView & { me: { id, nickname } }`。token 無效時回 401 `UNAUTHORIZED`。`TeamView.questions` 為已匯入題目的題目資訊（只含 id、題號、是否題組、子題數、子題標籤，不含題目狀態與題目敘述），尚未匯入時為空陣列；TeamView 僅含本組 members、drafts 與每題最新 submission。RUNNING 時 results 為 null 且不得包含他組作答、順位、得主或分數；只有 ENDED 時 results 非 null，並含每題得主與排名、依分數及組序排序的分數。

#### Scenario: 無效 token（UT-SVC-JOIN-06）
- **WHEN** 以 `'bad'` 解析成員身分
- **THEN** 回 `UNAUTHORIZED`

#### Scenario: 以原 token 重連回到同一組（UT-SVC-JOIN-08）
- **WHEN** 加入後再以同一個 token 取得本組視圖
- **THEN** 得到同一組、同一位成員的資料，內容一致

#### Scenario: 本組視圖的題目資訊不含狀態（無對應測試 ID；於 UT-PROJ-01 測試中加做斷言）
- **WHEN** 匯入範例 A 後取得本組視圖
- **THEN** questions 僅有 id、題號、題組資訊及子題標籤，不含題目狀態

#### Scenario: RUNNING 僅取得本組草稿及最新送出（UT-PROJ-04、UT-PROJ-05、UT-SVC-DRAFT-01）
- **WHEN** 組員在搶答中查詢或收到 TeamView
- **THEN** 只取得本組資料，且不含被禁止的結果欄位

#### Scenario: ENDED 取得最終結果（UT-PROJ-06、UT-PROJ-08）
- **WHEN** 活動結束後組員查詢或收到 TeamView
- **THEN** results 含每題有效順位、得主與依分數及組序排序的分數

#### Scenario: ENDED 結果不洩漏時序之前資料（IT-VIS-02）
- **WHEN** 老師 end 後組別 Socket 收到 team:state
- **THEN** results 包含最終得主答案，其他組資料僅出現在 ENDED 結果投影中
