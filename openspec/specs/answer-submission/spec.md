# answer-submission Specification

## Purpose
讓組員以伺服器時間送出完整答案，產生穩定順位與每題唯一得主，並在教師端即時呈現作答狀況。

## Requirements

### Requirement: 組別送出與答案驗證（PRD FR-07、FR-08、E1；TECH_SPEC §7.9、§8.3）
RUNNING 時組員 SHALL 以完整子題答案送出。系統 SHALL trim 每格答案、記錄伺服器時間與遞增 seq，且每組每題僅能有一筆 active 或 rejected 送出；題組缺答回 `GROUP_INCOMPLETE`，單題缺答回 `ANSWER_REQUIRED`，重複有效送出回 `ALREADY_SUBMITTED`。

#### Scenario: 送出驗證與題組完整性（UT-SVC-SUB-01、UT-SVC-SUB-05、UT-SVC-SUB-06、UT-SVC-SUB-07、IT-VAL-01、E2E-08）
- **WHEN** 組員在不同階段或以空白、不完整、錯誤題目或格式錯誤的本文送出
- **THEN** 系統回指定錯誤；合法答案以 trim 後內容建立送出

#### Scenario: 每組每題僅一筆有效送出（UT-SVC-SUB-04、UT-REPO-03、UT-REPO-04）
- **WHEN** 同組再次送出，或先撤回後再送出同題
- **THEN** 前者回 `ALREADY_SUBMITTED`，後者可建立新的 active 送出

#### Scenario: 持久化答案與序號可正確讀回（UT-REPO-02、UT-REPO-05、UT-REPO-06）
- **WHEN** 系統寫入含特殊字元答案、刪除活動或連續建立送出
- **THEN** answers JSON 可無損往返、關聯資料連帶刪除，且 seq 嚴格遞增

### Requirement: 純速度順位與唯一得主（PRD FR-11、業務規則 §2～4；TECH_SPEC §7.6、§7.9、§13）
純速度模式 SHALL 以 serverTime、seq 排序並立即結算。每題 SHALL 只有第一筆 active 且已指派 orderKey 的送出為得主；withdrawn 不列順位，rejected 不得為得主。人工判錯後 SHALL 保留剩餘有效排名並將下一個有效送出設為得主；結果匯出 SHALL 使用最終得主。

#### Scenario: 順位與得主由伺服器順序決定（UT-RANK-01、UT-RANK-02、UT-RANK-03、UT-RANK-04、UT-RANK-05、UT-RANK-06、UT-RANK-07、UT-RANK-08、UT-RANK-09）
- **WHEN** 組別以不同或相同時間送出、撤回或出現不合格得主
- **THEN** 順位穩定、得主唯一、分數由有效得主衍生

#### Scenario: 判錯後遞補為唯一得主（UT-SVC-REJ-01、UT-SVC-REJ-02）
- **WHEN** 得主被判錯且存在後續有效送出
- **THEN** 第一個剩餘有效順位成為唯一得主，原得主不得再成為得主

#### Scenario: 判錯後使用遞補者匯出（UT-SVC-REJ-06、UT-SVC-EXPORT-01）
- **WHEN** 得主判錯後呼叫試算表匯出
- **THEN** 寫入內容來自遞補得主且只寫有得主題目

#### Scenario: 順位與得主由伺服器順序決定（UT-RANK-01、UT-RANK-02、UT-RANK-03、UT-RANK-04、UT-RANK-05、UT-RANK-06、UT-RANK-07、UT-RANK-08、UT-RANK-09、UT-SVC-SUB-02、UT-SVC-SUB-03、UT-SVC-SUB-08、UT-SVC-SUB-10）
- **WHEN** 組別以不同或相同時間送出、撤回或出現不合格得主
- **THEN** 順位穩定、得主唯一、分數由有效得主衍生，回應含正確撤回期限

#### Scenario: 同毫秒多組送出仍只有一位得主（UT-SVC-SUB-09、IT-CONC-01）
- **WHEN** 多組並行送出同一題且部分在相同毫秒
- **THEN** 系統以唯一 seq 排出不重複的 1..n 名次且恰有一位得主

### Requirement: 教師即時作答狀態（PRD FR-04；TECH_SPEC §4、§7.8、§10.4；UI_SPEC §4.7）
TeacherView SHALL 對每題每組提供最新送出格、順位、得主、時間與狀態。StatusGrid SHALL 顯示 `status-grid`、`status-cell-{qNumber}-{teamIndex}` 與 `question-state-{qNumber}`，並區分未送出、判定中、順位、得主、撤回及判錯狀態。

#### Scenario: 教師在延遲目標內收到送出（UT-PROJ-02、UT-PROJ-03、IT-RT-01、E2E-07）
- **WHEN** 組別送出或重新送出題目
- **THEN** 教師狀態含最新答案與送出者，且在 500ms 內更新

#### Scenario: 即時表呈現格子與視窗狀態（UT-UI-GRID-01、UT-UI-GRID-02）
- **WHEN** StatusGrid 收到各種送出狀態或 window 題目
- **THEN** 顯示規定符號與伺服器校正後的判定倒數
