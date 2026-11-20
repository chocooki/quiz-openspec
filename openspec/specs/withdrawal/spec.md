# withdrawal Specification

## Purpose
讓學生在不洩漏得主資訊的固定期限內撤回本組送出，並安全恢復可重新送出的狀態。

## Requirements

### Requirement: 限時撤回與重新送出（PRD E4；TECH_SPEC §7.9、§10.4、§12.5）
RUNNING 時送出者所屬組 SHALL 能在 serverTime 後 10 秒內撤回 active submission；逾期回 `WITHDRAW_WINDOW_EXPIRED`，非本組或不存在回 `SUBMISSION_NOT_FOUND`，非 active 回 `INVALID_STATE`。撤回後可重新送出，且以新時間排名。

#### Scenario: 撤回期限與權限驗證（UT-SVC-WD-02、UT-SVC-WD-03、UT-SVC-WD-04、UT-SVC-WD-06）
- **WHEN** 組員在期限邊界、逾期、對別組、對非 active 或 ENDED 送出執行撤回
- **THEN** 系統只接受合法撤回，其他情形回指定錯誤

#### Scenario: 撤回後遞補與重送（UT-SVC-WD-01、UT-SVC-WD-05、E2E-09）
- **WHEN** 組別撤回有效送出後重送，或撤回純速度得主
- **THEN** 原送出為 withdrawn、可重新作答，且下一筆有效順位自動成為得主

#### Scenario: 作答卡顯示撤回狀態（UT-UI-CARD-04、UT-UI-CARD-05）
- **WHEN** 本組 active 送出仍在期限內或已 withdrawn
- **THEN** 卡片顯示倒數撤回按鈕，或帶入原答案並允許重送
