# Spec Delta

## MODIFIED Requirements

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
