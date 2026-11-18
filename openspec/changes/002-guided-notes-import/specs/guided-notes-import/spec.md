# Spec Delta：guided-notes-import

## Purpose

讓老師把 Google Sheets 版 Guided Notes（或 fake 模式的範例 fixture）匯入系統：依「題號／作答」表頭自動辨識題號、題組與作答格位置，保存作答格原始值，產生匯入摘要與警告，並讓活動進入等待開始階段。

## ADDED Requirements

### Requirement: 試算表網址或 ID 的解析（PRD FR-01、TECH_SPEC §7.2、§11）
系統 SHALL 接受 Google Sheets 網址或試算表 ID：含 `/spreadsheets/d/{id}` 的網址取出其中的 id；符合 `^[A-Za-z0-9_-]{10,}$` 的字串原樣使用；其他輸入 MUST 回 `INVALID_SPREADSHEET_URL`（HTTP 422），且不讀取任何試算表。

#### Scenario: 從網址取出試算表 ID（UT-A1-05）
- **WHEN** 輸入 `https://docs.google.com/spreadsheets/d/1AbC_d-EfGhIjK/edit#gid=0`
- **THEN** 得到 `1AbC_d-EfGhIjK`

#### Scenario: 合法 ID 原樣使用（UT-A1-06）
- **WHEN** 輸入 `1AbC_d-EfGhIjK` 或 `fixture-template-a`
- **THEN** 原樣回傳

#### Scenario: 無效輸入被拒（UT-A1-07）
- **WHEN** 輸入 `''`、`'hello'` 或 `https://example.com/x`
- **THEN** 回 `INVALID_SPREADSHEET_URL`

### Requirement: 儲存格位址換算（PRD FR-06、TECH_SPEC §7.2）
系統 SHALL 以 0-based 的列、欄計算 A1 位址（欄號 0→A、25→Z、26→AA），並能產生含工作表名稱的範圍字串：工作表名稱一律以單引號包住，名稱內的單引號以兩個單引號表示。

#### Scenario: 欄號轉字母（UT-A1-01）
- **WHEN** 換算欄號 0、6、25、26、701、702
- **THEN** 依序得到 A、G、Z、AA、ZZ、AAA

#### Scenario: 列欄轉 A1（UT-A1-02）
- **WHEN** 換算 (4,6) 與 (0,0)
- **THEN** 得到 G5 與 A1

#### Scenario: 工作表名稱加引號（UT-A1-03）
- **WHEN** 處理名稱 `學習單` 與 `It's`
- **THEN** 得到 `'學習單'` 與 `'It''s'`

#### Scenario: 範圍字串（UT-A1-04）
- **WHEN** 以工作表 `學習單` 與位址 `G5` 組合範圍
- **THEN** 得到 `'學習單'!G5`

### Requirement: 表頭辨識（PRD §9、TECH_SPEC §7.3 步驟 1、§11）
系統 SHALL 依工作表順序，找第一個存在「同一列同時有去除前後空白後等於 `題號` 與 `作答` 的儲存格」的工作表，該列為表頭列，兩者所在欄為題號欄與作答欄（多個符合時取最左邊）。所有工作表都找不到時 MUST 回 `HEADER_NOT_FOUND`（HTTP 422）。

#### Scenario: 略過沒有表頭的工作表（UT-PARSE-06）
- **WHEN** 在範例 A 前面插入一張沒有表頭的工作表「說明」
- **THEN** 解析結果的工作表為 `學習單`，其餘結果與範例 A 相同

#### Scenario: 找不到表頭（UT-PARSE-07）
- **WHEN** 把範例 A 的 B4「題號」改為「編號」
- **THEN** 回 `HEADER_NOT_FOUND`

#### Scenario: 表頭前後有空白（UT-PARSE-18）
- **WHEN** 表頭儲存格為 `' 題號 '` 與 `'作答 '`
- **THEN** 仍正常辨識表頭

### Requirement: 題號辨識（PRD §9、TECH_SPEC §7.3 步驟 2–3、§11）
表頭列以下，題號欄去除前後空白後符合「整數，可帶 `.0` 小數、可前面補零」的列 SHALL 視為一題的起點，題號為其整數值；其他內容（空白、`1a`、`一` 等）的列略過。沒有任何題目時 MUST 回 `NO_QUESTIONS`（HTTP 422）。

#### Scenario: 題號格式容許範圍（UT-PARSE-11）
- **WHEN** 題號欄為 `'1.0'`、`' 2 '`，另有 `'1a'`、`'一'`
- **THEN** 前兩者解析為題號 1、2；後兩者的列被略過

#### Scenario: 題號前面補零（UT-PARSE-22）
- **WHEN** 範例 B 的題號改為 `'01'`、`'002'`、`'03.0'`，其餘不變
- **THEN** 解析為 1、2、3，結果與範例 B 的期望值相同

#### Scenario: 沒有任何題號（UT-PARSE-08）
- **WHEN** 清空範例 B 所有題號
- **THEN** 回 `NO_QUESTIONS`

### Requirement: 題組判定（PRD E1、§9、TECH_SPEC §7.3 步驟 4、5、8）
題號格縱向合併 n 列（n>1）時 SHALL 判定為題組，子題為合併範圍內的 n 列；否則為單題。合併資訊遺失時，若單題作答格前綴為（1），系統 SHALL 向下吸收題號欄空白且前綴依序為（2）、（3）…的列，吸收後達 2 列以上即為題組。下一題從題組最後一列的下一列繼續掃描。

#### Scenario: 範例 A 完整解析（UT-PARSE-01）
- **WHEN** 解析範例 A
- **THEN** 結果與 `template-a.expected.json` 深度相等：第 1 題（G5、G6）、第 2 題（G8、G9）為題組，第 3 題（G11）、第 4 題（G13）為單題，`warnings` 為空，結果不含任何題目敘述文字

#### Scenario: 範例 B 完整解析（UT-PARSE-02）
- **WHEN** 解析範例 B
- **THEN** 結果與 `template-b.expected.json` 深度相等：第 1～6 題皆為單題，作答格為 G5、G7、G9、G11、G13、G15

#### Scenario: 合併遺失時以前綴判定題組（UT-PARSE-12）
- **WHEN** 移除範例 A 的所有合併後解析
- **THEN** 第 1、2 題仍判定為題組，結果與範例 A 的期望值相同

#### Scenario: 只橫向合併的題號格（UT-PARSE-20）
- **WHEN** 題號格只有橫向合併、跨列數為 1
- **THEN** 該題判定為單題

### Requirement: 作答格定位與子題編號（PRD E1、FR-06、§8 第 10 點、§9、TECH_SPEC §7.3 步驟 6–7）
每個子題 SHALL 記錄作答格的工作表、列、欄、A1 位址與匯入時的原始值（缺格視為空字串）。作答格開頭符合（n）或 (n)（全形或半形括號）時，前綴為該段文字、子題編號為 n；否則前綴為空字串、子題編號為列序。題組子題編號不是 1..n 遞增時 SHALL 加入 `SUBNO_MISMATCH` 警告並依列序重新編號。單題子題編號固定為 1。

#### Scenario: 半形括號前綴（UT-PARSE-13）
- **WHEN** 範例 A 的 G5、G6 改為 `(1)`、`(2)`
- **THEN** 第 1 題第 1 個子題的前綴為 `(1)`、子題編號為 1

#### Scenario: 作答格沒有前綴的題組（UT-PARSE-14）
- **WHEN** 清空範例 A 的 G5、G6
- **THEN** 第 1 題仍為題組（依合併），子題編號為 1、2，前綴皆為空字串

#### Scenario: 子題編號與列序不符（UT-PARSE-15）
- **WHEN** 範例 A 的 G5、G6 改為「（2）」「（1）」
- **THEN** 結果含 `SUBNO_MISMATCH` 警告，子題編號重編為 1、2

#### Scenario: 保存作答格原始值（UT-PARSE-16）
- **WHEN** 解析範例 A
- **THEN** G5 的原始值為 `'（1）'`，G11 的原始值為 `''`

#### Scenario: 列資料長度不足（UT-PARSE-17）
- **WHEN** 某題所在列的資料長度短於作答欄
- **THEN** 不丟出錯誤，該作答格原始值為 `''`

### Requirement: 作答格位置動態定位（PRD FR-06、TECH_SPEC §0 第 5 點、§7.3）
表頭、題號與作答格的位置 SHALL 完全由試算表內容與合併資訊推得，不得依賴任何寫死的儲存格位址；表格整體位移時，結果的題目結構不變，位址隨之位移。

#### Scenario: 表格位移後位址跟著位移（UT-PARSE-05）
- **WHEN** 把範例 A 的內容與合併整體下移 2 列、右移 1 欄
- **THEN** 題目結構與原本相同，作答格依序為 H7、H8、H10、H11、H13、H15

### Requirement: 題號完整性檢查（PRD §9、TECH_SPEC §7.3 步驟 9–10、§11）
題號重複時 SHALL 拒絕匯入並回 `DUPLICATE_QUESTION_NUMBER`（HTTP 422），訊息含重複的題號。題號排序後不是從 1 開始的連續整數（含題號 0 或缺號）時仍匯入，並加入一個 `NON_CONSECUTIVE_NUMBERS` 警告。題目一律依題號升冪排列。

#### Scenario: 題號重複（UT-PARSE-09）
- **WHEN** 範例 B 的 B9 由「3」改為「2」
- **THEN** 回 `DUPLICATE_QUESTION_NUMBER`，訊息含「2」

#### Scenario: 缺號仍匯入並警告（UT-PARSE-10）
- **WHEN** 清空範例 B 的 B11（第 4 題）
- **THEN** 得到 5 題（1、2、3、5、6），並含 1 個 `NON_CONSECUTIVE_NUMBERS` 警告

#### Scenario: 題號 0 仍匯入並警告（UT-PARSE-21）
- **WHEN** 範例 B 的 B5 由「1」改為「0」
- **THEN** 得到 6 題（題號 0、2～6），含 1 個 `NON_CONSECUTIVE_NUMBERS` 警告，第 0 題作答格為 G5

#### Scenario: 依題號升冪排列（UT-PARSE-19）
- **WHEN** 第 2 題在表中位於第 1 題上方
- **THEN** 結果仍依題號升冪排列

### Requirement: 匯入摘要統計（PRD §5.1 步驟 3、TECH_SPEC §4、§7.3）
匯入摘要 SHALL 包含題數、題組數、單題數、題組子題總數（只計題組的子題）與警告清單。

#### Scenario: 範例 A 摘要（UT-PARSE-03）
- **WHEN** 統計範例 A 的解析結果
- **THEN** 題數 4、題組 2、單題 2、題組子題 4、警告為空

#### Scenario: 範例 B 摘要（UT-PARSE-04）
- **WHEN** 統計範例 B 的解析結果
- **THEN** 題數 6、題組 0、單題 6、題組子題 0

### Requirement: fake 模式讀取範例試算表（PRD §10 可攜性、TECH_SPEC §3.4、§7.4）
`SHEETS_MODE=fake` 時，系統 SHALL 以 `${FAKE_SHEETS_DIR}/${id}.snapshot.json` 作為試算表 `id` 的內容，第一次讀取後以記憶體中的副本為準。id 不符合 `^[A-Za-z0-9_-]+$` 或檔案不存在時 MUST 回 `SHEETS_NOT_FOUND`（HTTP 404）。範例 ID 為 `fixture-template-a`、`fixture-template-b`。

#### Scenario: 讀取範例 fixture（UT-GW-04）
- **WHEN** 以 fake 模式讀取 `fixture-template-a`
- **THEN** 內容與範例 A 的 fixture 相同；讀取 `nope` 或 `../x` 則回 `SHEETS_NOT_FOUND`

### Requirement: 開發用 fake 試算表 API（TECH_SPEC §8.4、TEST_SPEC §7）
只有在 `SHEETS_MODE=fake` 時，系統 SHALL 提供 `GET /api/dev/fake-sheets/:spreadsheetId`（回 200 目前記憶體中的試算表內容）與 `POST /api/dev/fake-sheets/:spreadsheetId/reset`（回 204，重新從 fixture 載入）；找不到時回 404 `SHEETS_NOT_FOUND`。`google` 模式下這兩個路徑不存在。

#### Scenario: 重設範例試算表（無對應測試 ID；每個 E2E spec 開始前呼叫）
- **WHEN** fake 模式下呼叫 `POST /api/dev/fake-sheets/fixture-template-a/reset`
- **THEN** 回 204，之後 `GET /api/dev/fake-sheets/fixture-template-a` 回 200 且內容與 fixture 相同

### Requirement: Google 模式讀取試算表（PRD FR-01、TECH_SPEC §7.4、§11）
`SHEETS_MODE=google` 時，系統 SHALL 以服務帳號讀取每張工作表的名稱、合併範圍與顯示值，並把值補齊成以 A1 為原點（回傳範圍不從 A1 開始時，前面的列與欄補空字串）。Google 回應 HTTP 403 時 MUST 回 `SHEETS_PERMISSION_DENIED`（403）、404 時回 `SHEETS_NOT_FOUND`（404），其他錯誤回 `SHEETS_ERROR`（502）。

#### Scenario: 值補齊為以 A1 為原點（UT-GW-01）
- **WHEN** Google 回傳的範圍為 `'學習單'!B2:H16`
- **THEN** 取得的值以 A1 為原點，第 0 列與第 0 欄皆為空

#### Scenario: Google 錯誤對照（UT-GW-03）
- **WHEN** Google API 丟出 403、404、500
- **THEN** 分別回 `SHEETS_PERMISSION_DENIED`、`SHEETS_NOT_FOUND`、`SHEETS_ERROR`

#### Scenario: Google 模式可啟動（MA-01）
- **WHEN** 依 README 建立服務帳號、啟用 Sheets API、共用試算表並設定 `SHEETS_MODE=google`
- **THEN** 伺服器可正常啟動

#### Scenario: 真實試算表匯入（MA-02）
- **WHEN** 把範例 A、B 上傳為 Google Sheets 後以網址匯入
- **THEN** 題數與題組數分別與 E2E-01、E2E-02 相同

### Requirement: 匯入流程（PRD FR-01、§5.1 步驟 3、TECH_SPEC §6、§7.9、§8.1、§11）
系統 SHALL 提供 `POST /api/teacher/sessions/:id/import`，本文 `{ spreadsheet: string }`，只在 SETUP、READY 允許（否則 `INVALID_PHASE`，409）。成功時以新題目與作答格取代舊的（舊草稿一併刪除），保存試算表 ID、工作表名稱與匯入摘要，phase 變為 READY，回 200 `{ view, summary }`。任何失敗時 phase 與既有題目 MUST 保持不變。

#### Scenario: 首次匯入範例 A（UT-SVC-IMPORT-01）
- **WHEN** 在 SETUP 匯入 `fixture-template-a`
- **THEN** phase 為 READY，有 4 題、6 個作答格，摘要為題數 4、題組 2、單題 2、題組子題 4，且已保存試算表 ID

#### Scenario: 等待開始時重新匯入（UT-SVC-IMPORT-02）
- **WHEN** 在 READY 再匯入 `fixture-template-b`
- **THEN** 變為 6 題，舊題目、作答格與草稿全部刪除

#### Scenario: 搶答中不能匯入（UT-SVC-IMPORT-03）
- **WHEN** 在 RUNNING 匯入
- **THEN** 回 `INVALID_PHASE`

#### Scenario: 讀取試算表失敗（UT-SVC-IMPORT-04）
- **WHEN** 讀取試算表時發生 `SHEETS_PERMISSION_DENIED`
- **THEN** 回該錯誤，phase 與題目不變

#### Scenario: 無效的網址不讀取試算表（UT-SVC-IMPORT-05）
- **WHEN** 輸入 `'hello'`
- **THEN** 回 `INVALID_SPREADSHEET_URL`，且沒有讀取任何試算表

#### Scenario: 沒有表頭的試算表（UT-SVC-IMPORT-06）
- **WHEN** 匯入沒有「題號／作答」表頭的試算表
- **THEN** 回 `HEADER_NOT_FOUND`，phase 仍為 SETUP

#### Scenario: 匯入 API 的回應（無對應測試 ID；於匯入整合測試驗證）
- **WHEN** 老師以 teacher token 呼叫匯入 API，本文為 `{ spreadsheet: 'fixture-template-a' }`；另一次本文缺少 `spreadsheet`
- **THEN** 前者回 200 `{ view, summary }` 且老師 Socket 收到 phase 為 READY 的 `teacher:state`；後者回 422 `INVALID_INPUT`

### Requirement: 題目資訊只以題號表示（PRD FR-02、E1、TECH_SPEC §4 QuestionInfo、§7.8）
提供給老師與學生的題目資訊 SHALL 只含題目 id、題號、是否題組、子題數與子題標籤，不含題目敘述。題組的子題標籤取作答格前綴，沒有前綴時為「（子題編號）」；單題的子題標籤為 `['']`。

#### Scenario: 子題標籤（UT-PROJ-01）
- **WHEN** 產生有前綴的題組、沒有前綴的題組、單題的題目資訊
- **THEN** 子題標籤依序為 `['（1）','（2）']`、`['（1）','（2）']`、`['']`

### Requirement: 匯入表單（PRD §5.1 步驟 3、§10 效能、TECH_SPEC §10.4、§12.1、UI_SPEC §4.3）
老師管理頁在 SETUP、READY SHALL 顯示匯入卡：`import-input` 與 `import-submit`。輸入為空白、或有其他請求進行中時，`import-submit` 停用；匯入進行中按鈕停用並顯示「匯入中…」，不可重複送出。失敗時顯示 `error-banner`；錯誤為 `HEADER_NOT_FOUND` 時另顯示「學習單需要的格式」說明。匯入畫面不顯示 fake／google 模式提示。

#### Scenario: 空白輸入不能匯入（UT-UI-IMPORT-01）
- **WHEN** `import-input` 為空白
- **THEN** `import-submit` 為 disabled

#### Scenario: 找不到表頭時顯示格式說明（UT-UI-IMPORT-03）
- **WHEN** 匯入 API 回 `HEADER_NOT_FOUND`
- **THEN** 顯示錯誤訊息與「學習單需要的格式」說明

#### Scenario: 匯入中不可重複送出（UT-UI-IMPORT-04）
- **WHEN** 匯入請求尚未完成時再次點擊 `import-submit`
- **THEN** `import-submit` 為 disabled 且文字為「匯入中…」，API 只被呼叫一次；完成後按鈕恢復可按

### Requirement: 匯入摘要與題號清單（PRD §5.1 步驟 3、§10 效能、TECH_SPEC §10.4、UI_SPEC §4.3）
匯入成功後與 READY 期間（含重新整理後），匯入卡 SHALL 顯示 `import-summary`，文字固定為「偵測到 {questionCount} 題，其中 {groupCount} 題組（共 {subQuestionCount} 子題）、{singleCount} 單題」，`import-question-count`、`import-group-count` 只含數字；有警告時依序以 `import-warning-{i}` 列出；下方列出每題「第 n 題」與「題組 · （1）（2）」或「單題」。fake 模式下按下匯入到摘要出現 MUST 少於 2 秒。

#### Scenario: 摘要文字（UT-UI-IMPORT-02）
- **WHEN** 以範例 A 的摘要顯示匯入結果
- **THEN** `import-question-count` 為 4、`import-group-count` 為 2，`import-summary` 含「偵測到 4 題，其中 2 題組（共 4 子題）、2 單題」

#### Scenario: 老師匯入範例 A（E2E-01）
- **WHEN** 老師登入、建立活動（若尚無活動）並匯入 `fixture-template-a`
- **THEN** `import-question-count` 為 4、`import-group-count` 為 2，且從按下 `import-submit` 到 `import-summary` 出現少於 2 秒

#### Scenario: 重新匯入範例 B（E2E-02）
- **WHEN** 老師在等待開始階段重新匯入 `fixture-template-b`
- **THEN** 顯示 6 題、0 題組

### Requirement: 範例 ID 與範本格式說明（PRD §9、§10 可攜性、TEST_SPEC §8.2）
README SHALL 列出 fake 模式可匯入的範例 ID `fixture-template-a`、`fixture-template-b`，說明 Guided Notes 必須保留「題號」「作答」表頭結構，並說明 Google 模式的設定步驟。

#### Scenario: 依 README 以範例 ID 匯入（MA-09）
- **WHEN** 在 fake 模式下依 README 輸入 `fixture-template-a` 或 `fixture-template-b` 匯入
- **THEN** 匯入成功，且匯入畫面沒有顯示任何模式提示
