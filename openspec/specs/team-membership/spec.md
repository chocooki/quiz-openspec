# team-membership Specification

## Purpose

讓學生以房間碼、組別與暱稱加入活動並取得 member token，之後以該 token 回到原組別；定義暱稱、房間碼與答案的共用驗證規則，以及加入頁、學生頁的進入與導向行為。

## Requirements

### Requirement: 暱稱規則（PRD §8 第 8 點、TECH_SPEC §3.3、§11）
暱稱 SHALL 先去除前後空白，長度 1–20 字元，且只能包含中文字（基本平面與擴充 A）、英文字母與數字；不符合時回 `INVALID_NICKNAME`（HTTP 422）。組內比對重複時以「去除前後空白後轉小寫」為鍵。

#### Scenario: 去除前後空白（UT-VAL-01）
- **WHEN** 正規化暱稱 `' 小明 '`
- **THEN** 得到 `'小明'`

#### Scenario: 空白暱稱被拒（UT-VAL-02）
- **WHEN** 正規化 `''` 或 `'   '`
- **THEN** 回 `INVALID_NICKNAME`

#### Scenario: 長度上限 20 字（UT-VAL-03）
- **WHEN** 正規化 20 字與 21 字的暱稱
- **THEN** 20 字通過；21 字回 `INVALID_NICKNAME`

#### Scenario: 重複比對不分大小寫（UT-VAL-04）
- **WHEN** 計算 `'Amy'` 與 `' amy '` 的比對鍵
- **THEN** 兩者相等

#### Scenario: 不允許的字元（UT-VAL-12）
- **WHEN** 正規化 `'小 明'`、`'Amy_01'`、`'小明😀'`、`'ＡＢ'`（全形）、`'𠀀'`（擴充 B）
- **THEN** 全部回 `INVALID_NICKNAME`

#### Scenario: 允許的字元（UT-VAL-13）
- **WHEN** 正規化 `'Amy01'`、`'小明2'`、`'㐀'`（擴充 A）
- **THEN** 全部通過並回傳原字串

### Requirement: 房間碼正規化（PRD §5.2 步驟 1、TECH_SPEC §3.3、§8.2、§11）
房間碼 SHALL 去除前後空白並轉為大寫後比對，因此不分大小寫；長度不是 6 碼或含有字元集以外的字元時，視為找不到活動，回 `SESSION_NOT_FOUND`（HTTP 404）。

#### Scenario: 小寫與空白可正規化（UT-VAL-05）
- **WHEN** 正規化 `' k7q2mx '`
- **THEN** 得到 `'K7Q2MX'`

#### Scenario: 格式錯誤視為找不到（UT-VAL-06）
- **WHEN** 正規化 `'K7Q2M'`（5 碼）或 `'K7Q2M0'`（含 0）
- **THEN** 回 `SESSION_NOT_FOUND`

### Requirement: 答案格式驗證（PRD §8 第 7 點、E1、TECH_SPEC §7.9 submit 步驟 4–5、§11）
共用驗證 SHALL 檢查一組答案：陣列長度必須等於子題數，否則 `INVALID_INPUT`；每格去除前後空白後不得為空（單題 `ANSWER_REQUIRED`、題組 `GROUP_INCOMPLETE`）；每格不得超過 200 字（`ANSWER_TOO_LONG`）；通過時回傳去除空白後的答案。本 change 只提供驗證規則，送出流程屬於後續 change。

#### Scenario: 回傳去除空白的答案（UT-VAL-07）
- **WHEN** 驗證單題答案 `[' CPU ']`
- **THEN** 得到 `['CPU']`

#### Scenario: 答案數量不符（UT-VAL-08）
- **WHEN** 答案陣列長度不等於子題數
- **THEN** 回 `INVALID_INPUT`

#### Scenario: 單題空白（UT-VAL-09）
- **WHEN** 驗證單題答案 `['  ']`
- **THEN** 回 `ANSWER_REQUIRED`

#### Scenario: 題組有子題空白（UT-VAL-10）
- **WHEN** 驗證題組答案 `['CPU', '']`
- **THEN** 回 `GROUP_INCOMPLETE`

#### Scenario: 答案長度上限 200 字（UT-VAL-11）
- **WHEN** 驗證 200 字與 201 字的答案
- **THEN** 200 字通過；201 字回 `ANSWER_TOO_LONG`

### Requirement: 查詢公開活動資訊（PRD §5.2 步驟 1、TECH_SPEC §8.2）
系統 SHALL 提供 `GET /api/public/sessions/:roomCode`（不需登入），回 200 `PublicSessionInfo`：房間碼、階段、各組 id、名稱與目前人數。

#### Scenario: 加入後人數增加（UT-SVC-JOIN-01）
- **WHEN** 一位學生成功加入某組
- **THEN** 回傳 member token，且公開資訊中該組人數為 1

### Requirement: 加入組別（PRD §4、§5.2 步驟 1、§8 第 8 點、TECH_SPEC §7.9、§8.2）
系統 SHALL 提供 `POST /api/public/sessions/:roomCode/join`，本文 `{ teamId, nickname }`，成功回 201 `{ token, memberId, teamId, sessionId }`。任何階段皆可加入，每組人數不設上限；token 為 32 bytes 隨機值。

#### Scenario: 房間碼不分大小寫（UT-SVC-JOIN-02）
- **WHEN** 以小寫房間碼加入
- **THEN** 加入成功

#### Scenario: 房間碼不存在（UT-SVC-JOIN-03）
- **WHEN** 以不存在的房間碼加入
- **THEN** 回 `SESSION_NOT_FOUND`（HTTP 404）

#### Scenario: 組別不屬於該活動（UT-SVC-JOIN-04）
- **WHEN** 以屬於另一個活動的 teamId 加入
- **THEN** 回 `TEAM_NOT_FOUND`（HTTP 404）

#### Scenario: 組內暱稱重複（UT-SVC-JOIN-05）
- **WHEN** 同一組已有 `Amy`，再以 `amy` 加入同一組
- **THEN** 回 `NICKNAME_TAKEN`（HTTP 409）；以 `amy` 加入其他組則成功

#### Scenario: 任何階段都能加入（UT-SVC-JOIN-07）
- **WHEN** 活動 phase 為 `RUNNING` 或 `ENDED` 時加入
- **THEN** 加入成功

#### Scenario: 暱稱不合法時不新增成員（UT-SVC-JOIN-09）
- **WHEN** 以暱稱 `'小明😀'` 加入
- **THEN** 回 `INVALID_NICKNAME`，且該組人數不變

#### Scenario: 組別人數不設上限（UT-SVC-JOIN-10）
- **WHEN** 同一組連續加入 25 位不同暱稱的成員
- **THEN** 全部成功，且公開資訊中該組人數為 25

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

### Requirement: 加入頁（PRD §5.2 步驟 1、TECH_SPEC §10.1、§10.4、§12.2）
`/join` SHALL 提供 `join-room`、`join-room-next`、`join-team-{index}`、`join-nickname`、`join-submit`，支援 `?room=` 預填。按下一步後查詢公開資訊並顯示各組與人數；未選組或暱稱空白時 `join-submit` 停用；成功後把 `{ token, roomCode, memberId }` 存入 localStorage 的 `quiz.member` 並導向 `/play`；失敗時顯示錯誤訊息且不導頁。

#### Scenario: 輸入房間碼後顯示組別（UT-UI-JOIN-01）
- **WHEN** 在 `join-room` 輸入房間碼並按 `join-room-next`
- **THEN** 呼叫公開資訊 API，並顯示各組按鈕與目前人數

#### Scenario: 資料不完整無法加入（UT-UI-JOIN-02）
- **WHEN** 尚未選擇組別，或暱稱為空白
- **THEN** `join-submit` 為 disabled

#### Scenario: 暱稱重複顯示錯誤（UT-UI-JOIN-03）
- **WHEN** 加入 API 回 `NICKNAME_TAKEN`
- **THEN** 顯示「這個暱稱在組內已被使用」，且不導頁

#### Scenario: 加入成功（UT-UI-JOIN-04）
- **WHEN** 加入 API 成功
- **THEN** 儲存 member token 後導向 `/play`

### Requirement: 已加入者不得重複加入（PRD E7、TECH_SPEC §10.1、§12.2）
開啟 `/join` 時若 localStorage 已有 member token，系統 SHALL 先查詢 `GET /api/play/state`：回 200 時直接導向 `/play`（不顯示加入表單）；回 401 時清除 member token，並以原房間碼預填加入表單。

#### Scenario: 有效 token 直接回到學生頁（UT-UI-JOIN-05）
- **WHEN** localStorage 有 member token，且查詢本組狀態回 200
- **THEN** 導向 `/play`，不顯示加入表單

#### Scenario: 失效 token 被清除並預填房間碼（UT-UI-JOIN-06）
- **WHEN** localStorage 有 member token，且查詢本組狀態回 401
- **THEN** 清除 member token，`join-room` 預填原房間碼

#### Scenario: 已加入學生再開加入頁（E2E-18）
- **WHEN** 已加入的學生在同一個瀏覽器開啟 `/join`
- **THEN** 自動導向 `/play`，`my-nickname` 不變，老師端該組 `team-member-count-{index}` 不變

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

### Requirement: 瀏覽器儲存容錯（PRD E7、TECH_SPEC §10.2）
member token 存於 localStorage 的 `quiz.member`，teacher token 存於 sessionStorage 的 `quiz.teacher`。所有讀寫 MUST 容錯：內容不是合法 JSON 時清除並視為沒有資料；儲存 API 丟出例外時視為沒有資料，不得讓頁面出錯。

#### Scenario: 存入後讀回相同（UT-UI-STORE-01）
- **WHEN** 存入 member 或 teacher 資料後讀回
- **THEN** 讀回的資料與存入的相同

#### Scenario: 內容損壞（UT-UI-STORE-02）
- **WHEN** localStorage 中的 `quiz.member` 不是合法 JSON
- **THEN** 讀取回傳 null，且該項目已被清除

#### Scenario: 儲存 API 丟出例外（UT-UI-STORE-03）
- **WHEN** 讀取 localStorage 時丟出例外
- **THEN** 讀取回傳 null，不丟出例外

### Requirement: 多位學生加入後老師看到各組人數（PRD §5.1 步驟 4、TECH_SPEC §10.4）
老師管理頁的組別清單 SHALL 以 `team-row-{index}` 列出每一組，並以 `team-member-count-{index}` 顯示該組人數（元素內容只有數字），隨學生加入即時更新。

#### Scenario: 四位學生分組加入（E2E-03）
- **WHEN** 4 位學生加入：第 1 組 2 人、第 2 組 1 人、第 3 組 1 人
- **THEN** 老師端 `team-member-count-1` 為 2、`team-member-count-2` 為 1、`team-member-count-3` 為 1
