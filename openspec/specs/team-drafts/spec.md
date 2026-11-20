# team-drafts Specification

## Purpose
讓同組學生在搶答中共同維護各題草稿，並只將草稿變更安全地同步到本組成員。

## Requirements

### Requirement: 組內草稿更新與隔離（PRD FR-08、FR-10；TECH_SPEC §7.9、§8.3、§9.3）
RUNNING 時組員 SHALL 可更新本組尚未有 active 或 rejected 送出的題目草稿。答案數不符 SHALL 回 `INVALID_INPUT`，超過 200 字 SHALL 回 `ANSWER_TOO_LONG`，已送出 SHALL 回 `ALREADY_SUBMITTED`；空字串可作為未完成草稿。草稿更新只推播本組。

#### Scenario: 同組可見、他組不可見（UT-SVC-DRAFT-01、UT-SVC-DRAFT-05、E2E-06）
- **WHEN** 一位組員更新某題草稿
- **THEN** 同組 TeamView 取得草稿且他組封包不含該草稿

#### Scenario: 草稿驗證與送出後清除（UT-SVC-DRAFT-02、UT-SVC-DRAFT-03、UT-SVC-DRAFT-04、UT-SVC-DRAFT-06）
- **WHEN** 在錯誤階段、以錯誤答案、已送出題目更新草稿，或成功送出該題
- **THEN** 系統回指定錯誤，或於送出後移除該題草稿

### Requirement: 前端草稿同步（TECH_SPEC §10.3；UI_SPEC §5.3）
學生端 SHALL 立即顯示本地草稿，並在最後一次輸入後 300ms 送出更新。收到 team 快照時，距最後本地輸入少於一秒的題目 SHALL 保留本地草稿，其餘以伺服器快照取代。

#### Scenario: 輸入採 debounce 同步（UT-UI-CARD-03）
- **WHEN** 使用者連續修改答案
- **THEN** 300ms 內只送出一次草稿更新，且畫面立即反映輸入
