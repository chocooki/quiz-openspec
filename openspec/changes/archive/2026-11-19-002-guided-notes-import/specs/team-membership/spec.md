# Spec Delta：team-membership

## MODIFIED Requirements

### Requirement: 以 member token 取回本組狀態（PRD E7、TECH_SPEC §7.9、§8.3）
系統 SHALL 提供 `GET /api/play/state`（需 member token），回 200 `TeamView & { me: { id, nickname } }`。token 無效時回 401 `UNAUTHORIZED`。`TeamView.questions` 為已匯入題目的題目資訊（只含 id、題號、是否題組、子題數、子題標籤，不含題目狀態與題目敘述），尚未匯入時為空陣列；`drafts` 與 `mySubmissions` 為空物件、`results` 為 null。

#### Scenario: 無效 token（UT-SVC-JOIN-06）
- **WHEN** 以 `'bad'` 解析成員身分
- **THEN** 回 `UNAUTHORIZED`

#### Scenario: 以原 token 重連回到同一組（UT-SVC-JOIN-08）
- **WHEN** 加入後再以同一個 token 取得本組視圖
- **THEN** 得到同一組、同一位成員的資料，內容一致

#### Scenario: 本組視圖的題目資訊不含狀態（無對應測試 ID；於 UT-PROJ-01 測試中加做斷言）
- **WHEN** 匯入範例 A 後取得本組視圖
- **THEN** `questions` 每一項只有 `id`、`number`、`isGroup`、`subCount`、`subLabels`，第 1 題子題標籤為 `['（1）','（2）']`、第 3 題為 `['']`

### Requirement: 學生頁進入條件與本組資訊（PRD §5.2、E7、TECH_SPEC §10.1、§10.4、§12.2）
`/play` SHALL 在沒有 member token 時導向 `/join`；查詢本組狀態回 401 時清除 member token 並導向 `/join?room=<原房間碼>`。成功時顯示 `team-name`、`my-nickname`、`team-members` 與 `phase-badge`；沒有題目時顯示「老師尚未匯入題目」；有題目時顯示「等待老師開始」與「共 n 題，開始後才能作答」（n 為題數），隨老師匯入或重新匯入即時更新。

#### Scenario: 沒有 token（UT-UI-PLAY-01）
- **WHEN** 沒有 member token 時開啟 `/play`
- **THEN** 導向 `/join`

#### Scenario: token 失效（UT-UI-PLAY-02）
- **WHEN** 查詢本組狀態回 401
- **THEN** 清除 member token 並導向 `/join?room=<roomCode>`

#### Scenario: 匯入後學生等待畫面顯示題數（無對應測試 ID；於 Play 頁面測試加做斷言）
- **WHEN** 本組視圖的 `questions` 有 4 題且 phase 為 READY
- **THEN** 頁面顯示「等待老師開始」與「共 4 題，開始後才能作答」，不顯示「老師尚未匯入題目」
