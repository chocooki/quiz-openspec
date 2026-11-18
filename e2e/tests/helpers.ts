import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';

// E2E 共用操作（TEST_SPEC §7：選取元素只用 data-testid；每位使用者獨立 browser.newContext()）

export const TEACHER_PASSWORD = 'e2e-pass';
const ARTIFACTS_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', 'artifacts');

/** TEST_SPEC §7：每個 spec 開始前重設範例試算表（fake 模式，回 204） */
export async function resetFakeSheets(request: APIRequestContext): Promise<void> {
  const res = await request.post('/api/dev/fake-sheets/fixture-template-a/reset');
  expect(res.status()).toBe(204);
}

/** 老師登入並進入 /teacher */
export async function loginTeacher(page: Page): Promise<void> {
  await page.goto('/teacher/login');
  await page.getByTestId('teacher-password').fill(TEACHER_PASSWORD);
  await page.getByTestId('teacher-login-submit').click();
  await expect(page).toHaveURL(/\/teacher$/);
}

/** 系統只有一個活動：有 btn-create-session 才建立；回傳房間碼 */
export async function ensureSession(page: Page): Promise<string> {
  const create = page.getByTestId('btn-create-session');
  const roomCode = page.getByTestId('room-code');
  await expect(create.or(roomCode)).toBeVisible();
  if (await create.isVisible()) await create.click();
  await expect(roomCode).toBeVisible();
  return (await roomCode.textContent())?.trim() ?? '';
}

/** 以獨立 context 加入指定組別，完成後停在 /play */
export async function joinStudent(
  browser: Browser,
  roomCode: string,
  teamIndex: number,
  nickname: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/join');
  await page.getByTestId('join-room').fill(roomCode);
  await page.getByTestId('join-room-next').click();
  await page.getByTestId(`join-team-${teamIndex}`).click();
  await page.getByTestId('join-nickname').fill(nickname);
  await page.getByTestId('join-submit').click();
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByTestId('my-nickname')).toHaveText(nickname);
  return { context, page };
}

/** 依測試名稱中的 ID 截圖到 e2e/artifacts/<ID>.png */
export async function screenshotById(page: Page, title: string): Promise<void> {
  const id = /E2E-\d+/.exec(title)?.[0];
  if (!id) return;
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, `${id}.png`), fullPage: true });
}

/** 每次執行產生不重複的暱稱後綴（只含英數字，符合暱稱規則） */
export function runSuffix(): string {
  return Math.random().toString(36).slice(2, 7);
}
