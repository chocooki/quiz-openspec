# results-and-scoring Specification

## Purpose
讓老師檢視最終得主、答案、順位與分數，並在人工判錯後依既有順位安全遞補得主，同步更新老師與學生結果。

## Requirements

### Requirement: 老師人工判錯與遞補（PRD FR-05、E5；TECH_SPEC §7.9、§10.4）

系統 SHALL 僅在 `RUNNING` 或 `ENDED` 階段判錯，且該題必須有得主。原得主 submission SHALL 改為 `rejected` 並扣 1 分，依既有順位選下一個有效送出遞補得主並加 1 分；無有效候選時該題得主 SHALL 為 `null`。

#### Scenario: 得主判錯後遞補第二名（UT-SVC-REJ-01）
- **WHEN** A 為得主、B 為第二名且老師判錯
- **THEN** A 的狀態為 `rejected`、分數減 1；B 成為得主、分數加 1

#### Scenario: 再次判錯由第三名遞補（UT-SVC-REJ-02）
- **WHEN** 目前得主再次被判錯且第三名有效
- **THEN** 第三名遞補為得主並取得分數加 1

#### Scenario: 無人可遞補（UT-SVC-REJ-03）
- **WHEN** 得主被判錯且不存在下一個有效送出
- **THEN** 系統回 `NO_WINNER`（HTTP 409），該題結果得主為 `null`

#### Scenario: READY 階段不允許判錯（UT-SVC-REJ-04）
- **WHEN** 活動為 `READY` 且老師呼叫判錯
- **THEN** 系統回 `INVALID_PHASE`（HTTP 409），不得修改得主或分數

#### Scenario: 被判錯的組不可再送該題（UT-SVC-REJ-05）
- **WHEN** 已被判錯的組再次送出同一題
- **THEN** 系統回 `ALREADY_SUBMITTED`（HTTP 409）

#### Scenario: 判錯後匯出使用遞補者答案（UT-SVC-REJ-06）
- **WHEN** 活動為 `ENDED` 且得主判錯後進行試算表匯出
- **THEN** 寫入的答案來自遞補得主，而非原得主

### Requirement: 結果投影包含排名與分數（PRD FR-05、FR-09；TECH_SPEC §7.8）

ENDED 的結果投影 SHALL 包含逐題得主、答案、送出者、有效排名、判錯／撤回狀態，以及依分數降冪、組序升冪排列的分數。

#### Scenario: 判錯後得主與分數投影（UT-PROJ-08）
- **WHEN** 得主被判錯並由遞補者取得得主
- **THEN** 得主為遞補者；ranking 保留已判錯項目、不含 withdrawn；scores 依分數降冪、組序升冪

#### Scenario: 老師與學生結果畫面（UT-UI-RES-01）
- **WHEN** 有得主與無得主的題目同時存在於 ENDED 結果
- **THEN** 老師端每題正確顯示得主與答案，無得主題目顯示「無」

#### Scenario: 結束後學生可取得完整結果（UT-PROJ-06）
- **WHEN** 活動進入 ENDED 且組別查詢本組狀態
- **THEN** `TeamView.results` 非 null，包含逐題得主、排名與所有組分數

#### Scenario: 判錯按鈕呼叫正確題目（UT-UI-RES-02）
- **WHEN** 老師按下 `btn-reject-{qNumber}`
- **THEN** 前端呼叫的題目 id 與該題一致

### Requirement: ENDED 結果畫面與 rejected 作答卡（PRD FR-09、E5；TECH_SPEC §10.4；UI_SPEC §4.8、§5.3、§5.4）

教師端 ENDED SHALL 顯示分數區、`results-table`、`btn-reject-{qNumber}` 與 `ExportPanel`。學生端 ENDED SHALL 隱藏 AnswerCard、顯示 `student-results` 與逐題 `student-result-{qNumber}`；本組送出被判錯時，RUNNING 的 AnswerCard SHALL 顯示「老師判定此答案錯誤」且不可再送出。

#### Scenario: ENDED 顯示學生結果但不顯示作答卡（UT-UI-PLAY-03）
- **WHEN** `TeamView.session.phase` 為 `ENDED`
- **THEN** 畫面顯示 `student-results`，不顯示 AnswerCard

#### Scenario: 被判錯的作答卡狀態（UT-UI-CARD-06）
- **WHEN** 本組 submission 的 status 為 `rejected`
- **THEN** AnswerCard 顯示「老師判定此答案錯誤」、輸入停用且不可送出

#### Scenario: 結束後同步顯示結果（IT-VIS-02）
- **WHEN** 老師結束活動後，其他組的 Socket 收到最新 `team:state`
- **THEN** `team:state.results` 包含得主答案與各組分數

#### Scenario: 老師與學生結束畫面（E2E-12）
- **WHEN** 老師按下 `btn-end`
- **THEN** 學生頁顯示 `student-results`；老師頁顯示 `results-table` 與分數

#### Scenario: 人工判錯同步更新學生結果（E2E-13）
- **WHEN** 老師按下第 3 題的 `btn-reject-3`
- **THEN** 第 3 題得主變為第二名組別，學生結果頁同步更新
