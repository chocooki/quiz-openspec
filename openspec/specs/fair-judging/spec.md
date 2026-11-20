# fair-judging Specification

## Purpose
讓公平模式在第一筆送出後收集限時候選者，依結算當下分數與送出先後決定可重現的得主。

## Requirements

### Requirement: 公平視窗與低分優先結算（PRD E3、業務規則 §1、§2、§6；TECH_SPEC §7.7、§7.9、§12.4）
公平模式第一筆送出 SHALL 開啟設定秒數的視窗；視窗候選的 orderKey 為 null。結算時 SHALL 先依目前分數升冪、再 serverTime 升冪、最後 seq 升冪指派連續 orderKey。已結算題目的後續送出 SHALL 排在既有順位後。

#### Scenario: 排序函式與鍵值指派（UT-SETTLE-01、UT-SETTLE-02、UT-SETTLE-03、UT-SETTLE-04、UT-SETTLE-05、UT-SETTLE-06）
- **WHEN** 候選具有不同分數、時間、seq 或既有順位
- **THEN** 系統依規則得到可預測的候選順序與下一個 orderKey

#### Scenario: 視窗開啟、結算與後續送出（UT-SVC-FAIR-01、UT-SVC-FAIR-02、UT-SVC-FAIR-03、UT-SVC-FAIR-04、UT-SVC-FAIR-05、UT-SVC-FAIR-06）
- **WHEN** 組別在公平視窗前、內、截止瞬間或結算後送出
- **THEN** 題目狀態、截止時間、候選者與得主符合公平規則

#### Scenario: 結算使用當下分數與固定順序（UT-SVC-FAIR-07、UT-SVC-FAIR-08、UT-SVC-FAIR-09、E2E-11）
- **WHEN** 多題視窗相同時間到期或前題結算會改變分數
- **THEN** 系統依 `(windowEndsAt, question number)` 依序結算，重複結算不改資料也不推播

#### Scenario: 視窗唯一候選撤回後重新開放（UT-SVC-FAIR-10）
- **WHEN** 視窗中的唯一 active 候選在期限內撤回
- **THEN** 題目回到 open、排程被取消，下一筆送出可開啟新的公平視窗
