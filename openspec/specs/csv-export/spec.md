# csv-export Specification

## Purpose
提供 ENDED 結果的可攜匯出，確保 BOM、CRLF、Asia/Taipei 時間、RFC 4180 跳脫與公式注入防護一致且可重現。

## Requirements

### Requirement: CSV 內容格式（PRD E2；TECH_SPEC §7.5）

CSV SHALL 以 UTF-8 BOM 開頭、以固定表頭開始、每一列包含所有送出的每個子題、並以 `\r\n` 結尾。表頭 SHALL 固定為題號、子題、組別、送出者、答案、伺服器時間、順位、狀態、是否得主。

#### Scenario: 空資料只有表頭（UT-CSV-01）
- **WHEN** 建立 CSV 且沒有任何資料列
- **THEN** 開頭為固定表頭，結尾為 `\r\n`

#### Scenario: 每列以 CRLF 結尾（UT-CSV-02）
- **WHEN** CSV 包含兩筆資料列
- **THEN** 每一列都以 `\r\n` 結尾

#### Scenario: CSV RFC 4180 跳脫（UT-CSV-03）
- **WHEN** 答案包含逗號、雙引號或換行
- **THEN** 欄位以雙引號包住，內部雙引號以 `""` 表示

#### Scenario: 防公式注入（UT-CSV-04）
- **WHEN** 欄位答案開頭為 `=`、`+`、`-` 或 `@`
- **THEN** 欄位前面加 `'`

#### Scenario: Asia/Taipei 時間格式（UT-CSV-05）
- **WHEN** `serverTime` 為 0
- **THEN** 時間欄為 `1970-01-01T08:00:00.000+08:00`

#### Scenario: 狀態、得主與空排名（UT-CSV-06）
- **WHEN** CSV 包含三種 submission status、得主旗標與 `rank = null`
- **THEN** 狀態為有效／已撤回／判錯；得主為是／否；rank 為空字串

### Requirement: CSV 列排序與子題展開（PRD E2；TECH_SPEC §7.5、§7.8）

系統 SHALL 將題組送出展開為每個子題一列，排序依題號升冪、順位升冪（null 最後，再依 serverTime）、子題升冪；包含所有送出，包括 withdrawn。

#### Scenario: 題組展開為子題列（UT-PROJ-09）
- **WHEN** 一筆題組送出有兩個子題
- **THEN** `buildCsvRows` 產生每個子題一列

#### Scenario: 打亂輸入順序仍依規則排序（UT-CSV-07）
- **WHEN** `buildCsvRows` 收到打亂順序的送出
- **THEN** 列依題號、順位、子題正確排序

#### Scenario: 送出的子題列數正確（UT-SVC-EXPORT-04）
- **WHEN** 活動為 ENDED 並呼叫 `exportCsv`
- **THEN** CSV 開頭為 BOM，列數等於送出子題總數加一個表頭

#### Scenario: RUNNING 不可匯出 CSV（UT-SVC-EXPORT-05）
- **WHEN** 活動為 RUNNING 呼叫 `exportCsv`
- **THEN** 回 `INVALID_PHASE`（HTTP 409）

### Requirement: CSV HTTP 回應與下載（TECH_SPEC §8.1、§8.3）

CSV 下載 SHALL 使用 `text/csv; charset=utf-8` 與附件檔名 `results-<roomCode>-r<round>.csv`。

#### Scenario: CSV headers（IT-CSV-01）
- **WHEN** 老師在 ENDED 呼叫 `GET export.csv`
- **THEN** 回應 `Content-Type` 正確且 `Content-Disposition` 包含房間碼與 round

#### Scenario: 下載包含 BOM（E2E-16）
- **WHEN** 老師按下 `btn-download-csv`
- **THEN** 下載檔案開頭為 UTF-8 BOM且列數符合送出子題數
