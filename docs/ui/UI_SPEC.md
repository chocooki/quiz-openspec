# UI 規範（UI_SPEC）：Vibe Coding 課堂搶答系統

| 項目 | 內容 |
| --- | --- |
| 版本 | v1.3（2026-11-16） |
| 依據 | `docs/TECH_SPEC.md` §10（路由、元件、`data-testid`、狀態表）、`docs/PRD.md` §5 |
| 設計稿 | `docs/ui/*.png`（檔名對照見 §9） |
| 範圍 | 只規定**外觀與版面**。功能、文字訊息、錯誤碼、`data-testid` 以 TECH_SPEC 為準；本文件與 TECH_SPEC 衝突時，以 TECH_SPEC 為準 |

---

## 1. 設計原則

1. **老師端以桌面為主**（常接投影機）：房間碼要大、狀態一眼可讀。
2. **學生端以手機為主**（寬 390px 起）：單欄、按鈕夠大（高度 ≥ 44px）、一題一張卡片。
3. **狀態優先於裝飾**：顏色只用來表示狀態（階段、得主、判定中、錯誤），不做漸層或裝飾色塊。
4. **不洩漏資訊**：學生端在搶答結束前，畫面上不得出現任何他組資訊、得主、順位或分數（FR-10）。

### 1.1 使用情境（題目從哪裡看）

系統依 PRD FR-02 **只以題號表示題目，不匯入、不顯示題目敘述**（老師端與學生端皆同；照 PRD 字面實作，兩組自然一致）。題目內容在系統以外取得：

| 階段 | 情境 |
| --- | --- |
| 活動前 | 老師發紙本學習單，各組討論並填寫答案 |
| 活動開始 | 老師收回學習單（避免照抄已寫好的答案） |
| 搶答中 | 學生用裝置在系統作答。題目來源二選一：老師另發**只有題目、沒有作答欄**的紙本，或老師投影**原始 Google 試算表**（結束前作答格為空，不會洩漏答案） |
| 判錯 | 老師對照自己的 Google 試算表判斷答案是否正確 |

> **不要投影老師端的系統畫面**：搶答中的即時狀態表會顯示各組答案與得主，投影即等於公開他組資料（違反 FR-10 的精神）。


---

## 2. 設計變數（`client/src/styles/tokens.css`）

### 2.1 顏色

| 變數 | 色碼 | 用途 |
| --- | --- | --- |
| `--color-bg` | `#F6F5F1` | 頁面底色 |
| `--color-surface` | `#FFFFFF` | 卡片、表單 |
| `--color-surface-muted` | `#FAFAF7` | 表頭、次要區塊 |
| `--color-chip` | `#F0EFEA` | 標籤、成員膠囊 |
| `--color-border` | `#E3E1DA` | 卡片邊框 |
| `--color-border-strong` | `#C9C6BC` | 輸入框邊框 |
| `--color-divider` | `#ECEBE6` | 表格分隔線 |
| `--color-text` | `#1A1D21` | 主要文字 |
| `--color-text-muted` | `#5B6068` | 次要文字 |
| `--color-text-subtle` | `#73787F` | 更淡的說明、已撤回 |
| `--color-text-disabled` | `#8A8F96` | 停用按鈕文字、`—` |
| `--color-primary` | `#0E6E66` | 主要按鈕、選取狀態 |
| `--color-primary-strong` | `#0A524C` | 主要色上的深色文字 |
| `--color-primary-soft` | `#E3F1EF` | 成功訊息底、選取底 |
| `--color-online` | `#0E9F6E` | 上線圓點、「搶答中」圓點 |
| `--color-winner` | `#9A5B00` | 「★ 得主」標籤底（白字） |
| `--color-winner-soft` | `#FFF6E5` | 得主格子底色 |
| `--color-pending-bg` | `#FFF1D6` | 「判定中」「尚未儲存」「警告」底 |
| `--color-pending-text` | `#7A4300` | 上述文字 |
| `--color-ready-bg` / `--color-ready-text` | `#E6EEFF` / `#1D4ED8` | 「等待開始」階段標籤 |
| `--color-danger` | `#B42318` | 結束搶答按鈕、判錯、錯誤框線 |
| `--color-danger-soft` | `#FDE8E6` | 錯誤訊息底 |
| `--color-danger-text` | `#8F1D13` | 錯誤訊息文字 |
| `--color-inverse` | `#1A1D21` | 房間碼大卡、分數第一名卡（白字） |
| `--color-disabled-bg` | `#ECEBE6` | 停用按鈕底 |

### 2.2 字型

| 變數 | 值 | 用途 |
| --- | --- | --- |
| `--font-sans` | `'Noto Sans TC', system-ui, sans-serif` | 全部文字 |
| `--font-mono` | `'JetBrains Mono', 'Noto Sans TC', monospace` | 房間碼、時間、分數數字 |

在 `client/index.html` 以 Google Fonts 載入 Noto Sans TC（400、500、700）與 JetBrains Mono（500、700）；無網路時退回系統字型即可。

### 2.3 字級

| 用途 | 大小／粗細 |
| --- | --- |
| 頁面標題（登入、加入搶答） | 26px／700 |
| 區塊標題（卡片 h2） | 18px／700 |
| 控制列主標題 | 20px／700 |
| 內文、輸入框 | 15–16px／400 |
| 次要說明 | 13–14px／400 |
| 房間碼（大卡） | 60px／700，字距 8px，等寬 |
| 分數數字 | 32px（老師）／40px（學生）／700，等寬 |

### 2.4 間距與圓角

- 間距以 4 的倍數：4、6、8、10、12、14、16、20、24、28、32、40。
- 圓角：卡片 14–16px；按鈕、輸入框 10–12px；標籤 6px；膠囊 999px。
- 卡片：白底、1px `--color-border` 邊框，不加陰影。

---

## 3. 共用元件外觀

| 元件 | 規則 |
| --- | --- |
| 主要按鈕 | `--color-primary` 底、白字、700；高 48–52px（學生端 50–54px） |
| 次要按鈕 | 白底、1px `#D6D3CA` 邊框、主要文字色 |
| 危險按鈕 | `--color-danger` 底、白字（只用在「結束搶答」）；「判錯」用白底、紅字、淡紅邊框 |
| 停用按鈕 | `--color-disabled-bg` 底、`--color-text-disabled` 文字，必須同時設定 `disabled` 屬性 |
| 輸入框 | 高 44–52px、1px `--color-border-strong`；停用時底色 `--color-bg`；錯誤時 2px `--color-danger` 框線 |
| `PhaseBadge` | 膠囊＋左側 8px 圓點。準備中：灰（`#F0EFEA`／`#3F444B`）；等待開始：藍（ready）；搶答中：綠（primary-soft／primary-strong，圓點 online）；已結束：深灰（`#ECEBE6`／`#1A1D21`） |
| `ErrorBanner` | `--color-danger-soft` 底、`--color-danger-text` 文字 700、左側圓形驚嘆號圖示，`role="alert"` |
| 成功訊息 | `--color-primary-soft` 底、`--color-primary-strong` 文字 700、左側打勾圖示 |
| 警告訊息 | `--color-pending-bg` 底、`--color-pending-text` 文字、左側三角形圖示 |
| 圖示 | 一律用線條 SVG（stroke 2px），不使用 emoji |

---

## 4. 老師端版面（桌面）

### 4.1 共用外框

- 頂部列（白底、下邊框）：內容寬度上限 1200px 置中。左：方形標誌「答」＋「課堂搶答」＋「老師端」；`PhaseBadge`；右側：房間碼小膠囊（有活動時）、`teacher-logout` 登出按鈕（圖示＋「登出」）。
- 主內容：上限 1200px 置中，左右 24px、上 28px 內距，區塊間距 24px。
- **控制列**（每個階段都在主內容最上方）：左邊兩行文字（小字「第 n 輪 · 公平模式（視窗 3 秒）」或「純速度」＋主標題），右邊 `btn-start`、`btn-end`、`btn-reset` 三顆按鈕**一直顯示**，依階段只有一顆可按（UT-UI-CTRL-01）：

| 階段 | 可按 | 外觀 |
| --- | --- | --- |
| SETUP | 無 | 三顆皆停用 |
| READY | `btn-start` | 主要按鈕 |
| RUNNING | `btn-end` | 危險按鈕 |
| ENDED | `btn-reset` | 次要按鈕；旁邊（控制列左側第三行）顯示警告文字「重新開始一輪會清除本輪紀錄，請先下載 CSV」 |

- 控制列小字顯示的是**伺服器上已儲存**的設定，不是表單目前的值。

### 4.2 畫面清單

| 畫面 | 路由／條件 | 內容（由上而下） | 設計稿 |
| --- | --- | --- | --- |
| 首頁 | `/` | 置中：標誌、「課堂搶答」、副標；兩張大按鈕卡「我是老師」（主要色）、「我是學生」（白底） | `E1_home.png` |
| 老師登入 | `/teacher/login` | 置中卡片（寬上限 420px）：標題「老師登入」、說明、`teacher-password`、`teacher-login-submit`；錯誤時卡片頂部顯示 `error-banner` | `T1_teacher_login.png`、`E4_teacher_states.png` D |
| 尚未建立活動 | `/teacher`，`GET /sessions/current` 404 | 頂部列（無房間碼）；置中卡片：圓形加號圖示、「還沒有活動」、說明、`btn-create-session` | `E2_teacher_no_session.png` |
| 準備中（SETUP） | phase=SETUP | 控制列（主標題「請先匯入 Guided Notes」）；左欄：匯入卡（強調邊框）、設定卡；右欄：房間碼大卡、組別卡 | `E3_teacher_importing.png` |
| 等待開始（READY） | phase=READY | 控制列（「已匯入 n 題，等待學生加入」）；左欄：匯入卡＋`import-summary`、設定卡；右欄：房間碼大卡、`TeamList` | `T2_teacher_setup.png` |
| 搶答中（RUNNING） | phase=RUNNING | 控制列；`status-grid` 卡（標題、圖例、可左右捲動的表格） | `T3_teacher_running.png` |
| 結果（ENDED） | phase=ENDED | 控制列；分數區；`results-table` 卡；匯出卡（`ExportPanel`） | `T4_teacher_results.png` |

**兩欄配置**：左欄 `flex: 999 1 560px`、右欄 `flex: 1 1 340px`，外層 `flex-wrap: wrap`。視窗變窄時右欄自動排到下方。

### 4.3 匯入卡（`ImportForm`／`ImportSummary`）

- 說明文字：「貼上 Google Sheets 網址或試算表 ID。學習單需有「題號」與「作答」表頭，系統會自動辨識題號與題組。」
- 一列：`import-input`（彈性寬）＋`import-submit`（文字「匯入」，白底主要色框線）。
- 匯入中：輸入框與按鈕停用，按鈕顯示轉圈圖示＋「匯入中…」，下方小字「正在讀取試算表並辨識題目，請稍候。」（UT-UI-IMPORT-04）
- 成功：`import-summary` 成功訊息框，第一行文字**固定**為「偵測到 {questionCount} 題，其中 {groupCount} 題組（共 {subQuestionCount} 子題）、{singleCount} 單題」，數字分別包在 `import-question-count`、`import-group-count`；有警告時依序列出 `import-warning-{i}`（警告樣式）；最下方題號清單：每題一張白色小卡「第 n 題」＋「題組 · （1）（2）」或「單題」。
- 失敗：`error-banner`；若為 HEADER_NOT_FOUND，下方加一張「學習單需要的格式」說明（3 欄小表格：題號／題目／作答，示意題組合併與作答前綴；再列 3 點規則）。

### 4.4 設定卡（`SettingsForm`）

- 一列排開：組數 `settings-team-count`（數字輸入框，2–20；超出範圍時 `settings-save` 停用或顯示錯誤，UT-UI-SET-02）、判定模式（分段選擇：`settings-mode-fair`「公平模式」、`settings-mode-speed`「純速度」）、判定視窗 `settings-window-sec`（數字＋「秒（1–10）」；選純速度時隱藏，UT-UI-SET-01）、`settings-save`。
- 表單值與伺服器值不同時：`settings-save` 改為主要按鈕，旁邊顯示警告膠囊「尚未儲存（目前生效：{伺服器值}）」，被改動的欄位加 2px 琥珀色框線（`#B45309`）。
- 卡片下方說明：「公平模式：某題第一筆送出後等待視窗秒數，視窗內送出的組別以「目前得分少者」優先，同分再比送出時間。」

### 4.5 房間碼大卡（`RoomCode`）

- `--color-inverse` 底、白字。小字「請學生輸入房間碼加入」；房間碼 60px 等寬；小字「加入網址 localhost:5173/join?room={roomCode}」。
- 不加 QR code（系統只在本機執行，手機掃碼連不到）。

### 4.6 組別卡（`TeamList`）

- 標題「組別」＋右側「已加入 n 人」。
- 每組一列 `team-row-{index}`：組名（700）＋右側 `team-member-count-{index}`（「n 人」）；下一行成員膠囊：上線＝灰底＋綠圓點＋暱稱；離線＝白底虛線框＋空心圓＋「暱稱 · 離線」。
- 沒有成員：右側顯示「尚無組員」。

### 4.7 即時狀態表（`StatusGrid`）

- 卡片標題「即時作答狀況」，右側圖例：`— 未送出`、`#2 順位`、`★ 得主`、`判定中`、`已撤回`、`✗ 判錯`。
- 表格放在 `overflow-x: auto` 容器內，表格 `min-width: 880px`。
- 欄：第一欄「組別」（組名＋小字「n 分 · m 人在線」），其餘每題一欄。欄標題：「第 n 題」＋（題組時）小字「題組」＋ `question-state-{qNumber}` 標籤：
  - open：「開放作答」（主要色淡底）
  - window：「判定中 x.x s」（琥珀底、等寬字，以 useServerClock 倒數）
  - settled：「已判定」（灰底）
- 列：只列出有成員的組；表格下方小字說明「第 x、y 組尚無組員，未列出。時間為伺服器收到送出的時間。」
- 格子 `status-cell-{qNumber}-{teamIndex}`（TECH_SPEC §10.4 StatusCell）：

| 狀態 | 外觀 |
| --- | --- |
| 無送出 | 灰色 `—`（18px） |
| active、尚未結算 | 答案（題組以「（1）A／（2）B」）；小字等寬「暱稱 · HH:mm:ss.SSS」；琥珀標籤「判定中」 |
| active、非得主 | 同上，標籤改為灰底「#n」 |
| active、得主 | 格子底色 `--color-winner-soft`；答案 700；標籤「★ 得主」（得主色白字）＋「#n」 |
| withdrawn | 灰字「已撤回」＋小字暱稱與時間 |
| rejected | 答案加刪除線；標籤「✗ 判錯」（淡紅底紅字）＋「#n」 |

- **判錯按鈕不放在即時狀態表**（決策紀錄 §8 第 1 點）：TECH_SPEC §10.4 只在結果表定義 `btn-reject-{qNumber}`。後端仍依 §6 允許搶答中判錯，所以即時表要能顯示「✗ 判錯」格子狀態。

### 4.8 結果（`ResultsTable`、分數、`ExportPanel`）

- **分數區**：區塊標題「分數」；依 TECH_SPEC §4 `Results.scores` 的順序（分數降冪、同分組序升冪）排列，**不顯示「第 n 名」等名次字樣**（決策紀錄 §8 第 2 點）。分數最高的組（可能不只一組）用 `--color-inverse` 底並加小字「最高分」；其他有分數的組各一張白卡（組名、分數）；0 分的組合併成一張卡，標題「0 分」，以膠囊列出「第 x 組 · 0」。每組都要有 `score-{teamIndex}`。
- **各題結果**：表格（可左右捲動，`min-width: 860px`）欄位：題號、得主（`result-winner-{qNumber}`，得主色標籤「★ 第 n 組」；無得主顯示「無」）、得主答案（＋小字「送出者 暱稱」，遞補時加「 · 遞補」）、各組順位（「1. 第 2 組　2. 第 4 組」；判錯者組名刪除線並加紅字「✗ 判錯」）、操作（`btn-reject-{qNumber}`；無得主時停用）。表格下方說明：「判錯後，原得主扣 1 分，由下一順位遞補並加 1 分；學生端結果同步更新。」
- **匯出卡**：標題「匯出結果」、說明「把每題得主的答案寫回原本的 Guided Notes 作答格；作答格原有的「（1）」等前綴會保留，沒有得主的題目不會寫入。」；按鈕 `btn-export-sheet`（主要「寫回 Google Sheets」）、`btn-restore-sheet`（次要「還原原始內容」）、`btn-download-csv`（次要，下載圖示＋「下載 CSV」）；完成後 `export-result` 成功訊息「已寫回 n 格」／「已還原 n 格」。

---

## 5. 學生端版面（手機為主）

### 5.1 共用外框

- 頁面寬度：手機全寬；在電腦上內容置中，**寬度上限 560px**，不另做桌面版。
- 頂部列（白底、下邊框，內距 16px 20px）：第一行 `team-name`（20px／700）＋右側 `PhaseBadge`；第二行「我是 `my-nickname`」＋分隔線＋`team-members`（成員膠囊，上線綠點）。
- 主內容內距 16–20px，卡片間距 14px。

### 5.2 畫面清單

| 畫面 | 路由／條件 | 內容 | 設計稿 |
| --- | --- | --- | --- |
| 加入 | `/join` | 標誌、「加入搶答」；房間碼（`join-room` 22px 等寬大寫＋`join-room-next`「下一步」）；選擇組別（2 欄格狀按鈕 `join-team-{index}`：「第 n 組」＋「目前 m 人」，選取時主要色 2px 框線＋淡底）；暱稱 `join-nickname`＋規則說明；底部 `join-submit`「加入」（未選組或暱稱空白時停用） | `S1_student_join.png` |
| 等待開始 | `/play`，phase ≠ RUNNING 且非 ENDED | 深色提示卡（時鐘圖示＋「等待老師開始」＋「共 n 題，開始後才能作答」）；每題一張卡，輸入框停用、placeholder「等待老師開始」，送出按鈕顯示但停用 | `S2_student_waiting.png` |
| 尚無題目 | `/play`，題目數 0 | 頂部列＋卡片：文件圖示、「老師尚未匯入題目」、「題目匯入後會自動出現，不用重新整理」 | `E5_student_states.png` C |
| 搶答中 | `/play`，phase=RUNNING | 說明小字「同組成員共同編輯同一份答案，任何人按下送出就代表全組送出。」；每題一張 `AnswerCard` | `S3_student_play.png` |
| 結果 | `/play`，phase=ENDED | `student-results`：深色本組成績卡（「本組成績」、組名、分數；下方依 `Results.scores` 順序列出各組分數，不顯示名次字樣）；每題一張 `student-result-{qNumber}` | `S4_student_results.png` |

### 5.3 `AnswerCard`（依 TECH_SPEC §10.4 狀態表）

- 卡片標題「第 n 題」＋（題組時）灰色小標籤「題組」；右上角狀態文字。
- 題組：子題**上下排列**，左側固定寬標籤「（1）」「（2）」，右側輸入框 `answer-input-{qNumber}-{subNo}`。單題：一個輸入框 `answer-input-{qNumber}-1`。

| 狀態 | 外觀 |
| --- | --- |
| phase ≠ RUNNING | 輸入框停用，placeholder「等待老師開始」；`btn-submit-{qNumber}` 顯示但停用（TECH_SPEC §10.4、UT-UI-CARD-01） |
| RUNNING、未送出 | 輸入框可編輯；正在編輯的卡片 2px 主要色框線；組員正在編輯時顯示三個灰點＋「暱稱 正在編輯…」；`btn-submit-{qNumber}`「送出第 n 題」，任一子題空白時停用，題組下方小字「題組要填完所有子題才能送出」 |
| RUNNING、active、未滿 10 秒 | 右上 `submitted-{qNumber}`「已送出」（打勾圖示、主要色）；輸入框停用並顯示答案；下方「暱稱 · HH:mm:ss」＋次要按鈕 `btn-withdraw-{qNumber}`「撤回（`withdraw-countdown-{qNumber}` 秒）」，倒數到 0 隱藏 |
| RUNNING、active、超過 10 秒 | 右上「已送出 HH:mm:ss」；輸入框停用 |
| RUNNING、withdrawn | 右上灰字「已撤回 · 可重新送出」；輸入框可編輯並帶入原答案；送出按鈕可用；下方小字「重新送出以新的時間計算順位」 |
| RUNNING、rejected | 輸入框停用、答案刪除線；淡紅訊息框（叉叉圖示）「老師判定此答案錯誤」；小字「此題不能再送出」 |
| ENDED | 不顯示 AnswerCard，改顯示結果 |

> 搶答中學生端**只**顯示「已送出」，不顯示得主、順位、分數（FR-10）。

### 5.4 學生結果卡（`StudentResults`）

- 每題卡片：標題（＋題組標籤）；本組為得主時右上「★ 本組得分」（得主色標籤）。
- 得主區塊：本組得主時用 `--color-winner-soft` 底，否則 `--color-bg` 底；小字「得主 第 n 組 · 暱稱」、答案 16px／700；無得主顯示「無人得分 · 沒有組別送出」。
- 順位列表（每題的送出順位，TECH_SPEC §4 `rank`）：「順位　組名　答案」；本組組名 700；判錯者組名刪除線＋紅字「✗ 判錯」。
- 本組未送出時，卡片底部小字「本組未送出此題」。

### 5.5 錯誤與例外（`E5_student_states.png`）

- 所有 API 錯誤都用 `ErrorBanner`（`error-banner`）顯示 TECH_SPEC §11 的訊息（TECH_SPEC §10.4、§10.6）；加入頁的錯誤放在出錯欄位下方，並把該欄位改成 2px 紅框。
- 房間碼錯誤：「找不到此活動，請確認房間碼」。
- 暱稱錯誤：「這個暱稱在組內已被使用」或「暱稱需為 1–20 個中文字、英文字母或數字」。
- 送出失敗：頁面上方 `error-banner`，文字依 TECH_SPEC §11（例：「本組已送出此題」）。

---

## 6. 響應式規則

| 寬度 | 老師端 | 學生端 |
| --- | --- | --- |
| ≥ 1024px | 兩欄 | 置中，上限 560px |
| 600–1023px | 右欄排到下方；表格左右捲動 | 置中，上限 560px |
| < 600px | 單欄；控制列按鈕換行；頂部列項目換行 | 全寬 |

用瀏覽器開發者工具的手機模擬（iPhone 12 Pro，390×844）檢查學生端。

---

## 7. 文字（固定文案）

固定文案以 TECH_SPEC 為準（階段名稱、`import-summary` 格式、StatusCell 符號、錯誤訊息 §11）。本文件新增、但不影響功能的說明文字如下，實作時照抄：

| 位置 | 文字 |
| --- | --- |
| 首頁副標 | Guided Notes 線上搶答 |
| 首頁老師卡說明 | 建立活動、匯入學習單、主持搶答 |
| 首頁學生卡說明 | 輸入房間碼，和組員一起作答 |
| 登入說明 | 輸入管理密碼後，即可建立活動、匯入學習單並主持搶答。 |
| 尚未建立活動說明 | 建立活動後會產生 6 碼房間碼，預設 6 組、公平模式（視窗 3 秒），之後都可以修改。系統同一時間只會有一個活動，下一堂課可用「重新開始一輪」沿用。 |
| 準備中控制列 | 請先匯入 Guided Notes／匯入成功後才能開始搶答；學生現在就可以先加入。 |
| 等待開始控制列 | 已匯入 {n} 題，等待學生加入 |
| 搶答中控制列 | 搶答進行中 · 已收到 {n} 份送出／學生端看不到其他組的作答與順位，直到你按下結束。 |
| 結束控制列 | 本輪已結束，學生端已顯示結果 |
| 重新開始提醒 | 重新開始一輪會清除本輪紀錄，請先下載 CSV |
| 暱稱規則 | 1–20 字，只能用中文、英文字母或數字；同組內不能重複。 |

---

## 8. 決策紀錄（依一致性規則決定，不需另外確認）

規則：md 有寫的照字面做（TECH_SPEC ＞ PRD ＞ TEST_SPEC）；md 互相矛盾時選契約與測試能通過的一邊；md 沒寫且影響功能的不做；md 沒寫且只影響外觀或說明文字的依本文件決定。

| # | 項目 | 決定 | 依據 |
| --- | --- | --- | --- |
| 1 | 搶答中能否判錯 | 後端允許；畫面只在結果表提供判錯按鈕，即時表只顯示「✗ 判錯」狀態 | TECH_SPEC §6、§10.4；E2E-13 |
| 2 | 分數名次 | 只依 `Results.scores` 順序排列，不顯示「第 n 名」 | TECH_SPEC §4（只規定排序，未定義名次） |
| 3 | 兩個提示文字 | 保留「重新開始一輪會清除本輪紀錄，請先下載 CSV」與設定「尚未儲存」 | 只影響說明文字，不改功能 |
| 4 | 已有活動時再建立 | 後端不擋；已有活動時前端不顯示建立按鈕 | TECH_SPEC §7.9、UT-SVC-CREATE-02、UT-UI-DASH-02 |
| 5 | 題目顯示 | 只顯示題號（§1.1） | PRD FR-02 |

---

## 9. 設計稿檔名對照

| 檔名 | 畫面 |
| --- | --- |
| `T1_teacher_login.png` | 老師登入 |
| `T2_teacher_setup.png` | 老師：設定與匯入（等待開始） |
| `T3_teacher_running.png` | 老師：搶答中 |
| `T4_teacher_results.png` | 老師：結果與匯出 |
| `S1_student_join.png` | 學生：加入 |
| `S2_student_waiting.png` | 學生：等待開始 |
| `S3_student_play.png` | 學生：搶答中 |
| `S4_student_results.png` | 學生：結果 |
| `E1_home.png` | 首頁 |
| `E2_teacher_no_session.png` | 老師：尚未建立活動 |
| `E3_teacher_importing.png` | 老師：準備中（匯入中） |
| `E4_teacher_states.png` | 老師端例外狀態（匯入失敗、警告、權限、登入失敗） |
| `E5_student_states.png` | 學生端例外狀態（房間碼、暱稱、尚無題目、撤回、判錯、送出失敗） |

設計稿中的人名、答案與時間都是示意資料。
