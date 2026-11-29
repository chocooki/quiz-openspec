# 手動驗收紀錄（manual-test.md）

依據：`docs/TEST_SPEC.md` §8.2。每項附截圖，截圖放在 `docs/manual-test/`，檔名以項目 ID 開頭（例如 `MA-03-before.png`）。

| 項目 | 內容 |
| --- | --- |
| 驗收日期 | 2026-11-29 |
| commit | 78459fd |
| 驗收人 | chocooki、kuroman666 |
| 環境 | Windows 11 / macOS、Node.js ≥ 22.13、Microsoft Edge |

## 結果總表

| ID | 項目 | 通過標準（TEST_SPEC §8.2） | 結果 | 截圖 | 驗收人 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| MA-01 | Google 設定 | 依 README 建立服務帳號、啟用 Sheets API、共用試算表後，`SHEETS_MODE=google` 可啟動 | ☑ 通過 ☐ 不通過 | `MA-01.png` | chocooki | 啟動時出現 googleapis 的 `keyFilename` deprecation 警告（非錯誤），伺服器正常以 google 模式啟動。 |
| MA-02 | 真實匯入 | 範例 A、B 上傳為 Google Sheets 後匯入，題數與題組同 E2E-01、E2E-02 | ☑ 通過 ☐ 不通過 | `MA-02-a.png`、`MA-02-b.png` | chocooki | 範例 A、B 匯入摘要與題組結構皆正確。 |
| MA-03 | 真實寫回 | 完成一輪後寫回；作答格為「前綴＋答案」，格式、合併、其他儲存格不變 | ☑ 通過 ☐ 不通過 | `MA/MA-03-before.png`、`MA/MA-03-after.png` | kuroman666 | 真實 Google Sheets 寫回成功，前綴與合併格式皆保留。 |
| MA-04 | 真實還原 | 還原後與匯入前一致 | ☑ 通過 ☐ 不通過 | `MA/MA-04.png` | kuroman666 | 還原後與 `MA-03-before.png` 一致。 |
| MA-05 | 權限錯誤 | 未共用的試算表 → 顯示「沒有權限存取試算表…」 | ☑ 通過 ☐ 不通過 | `MA/MA-05.png` | kuroman666 | 正確顯示權限錯誤訊息。 |
| MA-06 | 多分頁 Demo | 老師＋3 組（含 1 組 2 人）四分割畫面完成一輪，畫面同步 | ☑ 通過 ☐ 不通過 | `MA/MA-06.png` | kuroman666 | 四分割畫面操作同步，並於此輪抓出且修正撤回後輸入框無法清空的 bug。 |
| MA-07 | 秘密資訊 | `git log -p` 搜尋 `private_key`、`TEACHER_PASSWORD=` 實值 → 無結果 | ☑ 通過 ☐ 不通過 | `MA/MA-07.png` | kuroman666 | 三項指令均無輸出，確認無秘密資訊進版控。 |
| MA-08 | 文件一致性 | spec、PlantUML 圖（`diagrams/`，抽自 TECH_SPEC 內嵌圖）、README 功能清單、Demo 影片內容彼此一致（下方逐項打勾） | ☑ 通過 ☐ 不通過 | — | kuroman666 | `diagrams/` 的 6 張 PlantUML 圖已抽出並逐張核對程式碼（僅部分 API 路徑與參數為圖表簡化畫法，實作皆與 TECH_SPEC 一致）；Demo 影片已上傳：<https://youtu.be/VNH7cHzkuSg?si=BfaVH2GFlZqQsaGj> |
| MA-09 | 範例 ID 說明 | README 列出 `fixture-template-a`、`fixture-template-b`；fake 模式依 README 可匯入；匯入畫面不顯示模式提示 | ☑ 通過 ☐ 不通過 | `MA-09.png` | chocooki | fake 模式下 fixture-template-a、fixture-template-b 皆可匯入（見 UI-002-04、UI-002-06）；頁面搜尋「fake」為 0 筆。 |

## MA-08 文件一致性逐項表

| 功能 | openspec/specs 有對應 Requirement | 相關 PlantUML 圖與程式一致 | README 功能清單有列 | Demo 影片有展示（時間點） |
| --- | --- | --- | --- | --- |
| FR-01 匯入、辨識題號 | ☑ | —（無對應圖） | ☑ | ☑ 已於 Demo 影片展示 |
| FR-02 只以題號表示 | ☑ | —（無對應圖） | ☑ | ☑ 已於 Demo 影片展示 |
| FR-03 開始／結束 | ☑ | ☑ `phase.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-04 老師即時狀態 | ☑ | ☑ `speed.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-05 老師看結果 | ☑ | ☑ `export.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-06 寫回原檔 | ☑ | ☑ `export.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-07 開始後才能作答 | ☑ | ☑ `phase.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-08 以組為單位 | ☑ | ☑ `speed.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-09 學生看結果 | ☑ | ☑ `export.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-10 結束前看不到他組 | ☑ | ☑ `architecture.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-11 最快者得分 | ☑ | ☑ `speed.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| FR-12 階段同步 | ☑ | ☑ `architecture.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| E1 題組 | ☑ | —（無對應圖） | ☑ | ☑ 已於 Demo 影片展示 |
| E2 CSV | ☑ | ☑ `export.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| E3 公平機制 | ☑ | ☑ `fair.puml` | ☑ | ☑ 已於 Demo 影片展示 |
| E4 撤回 | ☑ | —（無對應圖） | ☑ | ☑ 已於 Demo 影片展示 |
| E5 人工判錯 | ☑ | —（無對應圖） | ☑ | ☑ 已於 Demo 影片展示 |
| E7 斷線重連 | ☑ | ☑ `join.puml` | ☑ | ☑ 已於 Demo 影片展示 |

## 各 change 的 UI 人工驗證（作業要求「AI 自動驗證外，亦須人工進行驗證」）

| change | 驗證日期 | 驗證人 | 清單（見操作手冊） | 結果 | 截圖資料夾 |
| --- | --- | --- | --- | --- | --- |
| 001-session-and-join | 2026-11-17 | chocooki | UI-001-01～20 | ☑ 通過 | `docs/manual-test/001/` |
| 002-guided-notes-import | 2026-11-19 | chocooki | UI-002-01～11 | ☑ 通過 | `docs/manual-test/002/` |
| 003-live-quiz | 2026-11-28 | kuroman666 | UI-003-01～17 | ☑ 通過 | `docs/manual-test/003/` |
| 004-results-export | 2026-11-28 | kuroman666 | UI-004-01～11 | ☑ 通過 | `docs/manual-test/004/` |

**002 驗收備註**
- UI-002-01 的房間碼（RXNV8M）與其他張（UAJSX8）不同，因中途重建活動；不影響驗收結果。
- UI-002-04「2 秒內」由 E2E-01 自動驗證（< 2000 ms）。
- UI-002-06、UI-002-11 各拆成 a、b 兩張（a：老師端；b：學生端）。
- UI-002-11-b 手機模擬使用 Edge DevTools 的 iPhone 12 Pro（390×844）。