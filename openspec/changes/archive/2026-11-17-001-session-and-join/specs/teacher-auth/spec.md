# Spec Delta：teacher-auth

## Purpose

讓唯一的管理者（老師）以 `.env` 中的管理密碼登入取得 teacher token，並以此 token 存取老師 API；老師可在管理頁登出，回到登入頁後必須重新輸入密碼。

## ADDED Requirements

### Requirement: 老師以管理密碼登入（PRD §4、§5.1 步驟 1、TECH_SPEC §7.10、§8.1）
系統 SHALL 提供 `POST /api/teacher/login`，本文 `{ password }`。密碼與 `TEACHER_PASSWORD` 相符時回 200 `{ token }`，每次登入發出新的 teacher token，已發出的 token 皆維持有效；密碼錯誤（含長度不同）時回 401 `UNAUTHORIZED`。比對 MUST 使用常數時間比較。

#### Scenario: 正確密碼取得可用 token（UT-AUTH-01）
- **WHEN** 以正確密碼登入
- **THEN** 回傳一個 token，且以該 token 驗證老師身分通過

#### Scenario: 錯誤或長度不同的密碼被拒（UT-AUTH-02）
- **WHEN** 以錯誤密碼、或長度與管理密碼不同的密碼登入
- **THEN** 失敗並回 `UNAUTHORIZED`（HTTP 401）

#### Scenario: 缺少或未知的 token 驗證失敗（UT-AUTH-03）
- **WHEN** 以 `undefined` 或從未發出的 token 驗證老師身分
- **THEN** 失敗並回 `UNAUTHORIZED`

#### Scenario: 多次登入的 token 同時有效（UT-AUTH-04）
- **WHEN** 老師登入兩次
- **THEN** 取得兩個不同的 token，且兩者皆可通過驗證

### Requirement: 老師 API 需要 teacher token（TECH_SPEC §8、§8.1、§11）
除 `POST /api/teacher/login` 外，所有 `/api/teacher/*` 請求 MUST 帶 `Authorization: Bearer <teacherToken>`。缺少 token、token 無效、或帶的是 member token 時，系統 SHALL 在比對路由之前回 401，本文為 `{ "error": { "code": "UNAUTHORIZED", "message": "驗證失敗，請重新登入或加入" } }`。

#### Scenario: 不帶 token 呼叫老師 API（IT-AUTH-01）
- **WHEN** 不帶 Authorization 標頭呼叫 `/api/teacher/sessions`
- **THEN** 回 401，本文為 `{ error: { code: 'UNAUTHORIZED', message } }`

#### Scenario: 身分錯置被拒（IT-AUTH-02）
- **WHEN** 以 member token 呼叫老師 API，或以 teacher token 呼叫 `GET /api/play/state`
- **THEN** 兩者皆回 401 `UNAUTHORIZED`

### Requirement: 老師登入頁（PRD §5.1 步驟 1、TECH_SPEC §10.1、§10.2、§10.4）
`/teacher/login` SHALL 顯示 `teacher-password` 與 `teacher-login-submit`。登入成功後把 `{ token }` 存入 sessionStorage 的 `quiz.teacher` 並導向 `/teacher`；失敗時在 `error-banner` 顯示錯誤碼對應的中文訊息，停留在登入頁。

#### Scenario: 登入成功導向管理頁（UT-UI-LOGIN-01）
- **WHEN** 在 `teacher-password` 輸入密碼並按 `teacher-login-submit`，且登入 API 成功
- **THEN** 呼叫登入 API、儲存 teacher token，並導向 `/teacher`

#### Scenario: 登入失敗顯示錯誤（UT-UI-LOGIN-02）
- **WHEN** 登入 API 回 `UNAUTHORIZED`
- **THEN** `error-banner` 顯示「驗證失敗，請重新登入或加入」，且不導頁

### Requirement: 老師登出（PRD §5.1 步驟 1、TECH_SPEC §10.4）
管理頁 SHALL 提供 `teacher-logout`。按下後清除本分頁的 teacher token、中斷 Socket、導向 `/teacher/login`，且不呼叫任何伺服器 API；之後進入 `/teacher` 必須重新登入。

#### Scenario: 登出清除身分且不呼叫伺服器（UT-UI-DASH-03）
- **WHEN** 老師在管理頁按 `teacher-logout`
- **THEN** teacher token 被清除、頁面導向 `/teacher/login`，且登出過程沒有呼叫任何 API

### Requirement: 未登入不得進入管理頁（TECH_SPEC §10.1、§9.1）
進入 `/teacher` 時，若 sessionStorage 沒有 teacher token，系統 SHALL 導向 `/teacher/login`；若伺服器對 teacher token 回 401（例如伺服器重啟後 token 失效）或 Socket 回 `UNAUTHORIZED`，前端 SHALL 清除 teacher token 並導向 `/teacher/login`。

#### Scenario: 無 token 被導回登入頁（無對應測試 ID）
- **WHEN** 登出後再次開啟 `/teacher`
- **THEN** 頁面導向 `/teacher/login`
