import { expect, test, type Page } from '@playwright/test';
import { ensureSession, loginTeacher, resetFakeSheets, screenshotById } from './helpers.js';

// E2E-01、E2E-02：老師匯入 Guided Notes（fake 模式範例 ID）。
// 每個案例自行登入並以 ensureSession 取得活動，因此 -g "E2E-01" 或 -g "E2E-02" 單獨執行都能成功。

async function importSheet(page: Page, id: string): Promise<number> {
  const input = page.getByTestId('import-input');
  await input.fill(id);
  const start = Date.now();
  await page.getByTestId('import-submit').click();
  // 重新匯入時摘要本來就在畫面上，因此以題數改變後的摘要為準
  await expect(page.getByTestId('import-summary')).toBeVisible();
  await expect(page.getByTestId('import-submit')).toHaveText('匯入');
  return Date.now() - start;
}

test.describe('匯入 Guided Notes', () => {
  let shotPage: Page | null = null;

  test.beforeEach(async ({ request }) => {
    await resetFakeSheets(request);
  });

  // Playwright 要求第一個參數使用解構寫法；這裡不需要任何 fixture
  // eslint-disable-next-line no-empty-pattern
  test.afterEach(async ({}, testInfo) => {
    if (shotPage) await screenshotById(shotPage, testInfo.title);
    shotPage = null;
  });

  test('E2E-01 老師登入、建立活動並匯入 fixture-template-a：4 題、2 題組，2 秒內出現摘要', async ({ page }) => {
    shotPage = page;
    await loginTeacher(page);
    await ensureSession(page);

    await page.getByTestId('import-input').fill('fixture-template-a');
    const start = Date.now();
    await page.getByTestId('import-submit').click();
    await expect(page.getByTestId('import-question-count')).toHaveText('4');
    await expect(page.getByTestId('import-summary')).toBeVisible();
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(2000);
    await expect(page.getByTestId('import-group-count')).toHaveText('2');
    await expect(page.getByTestId('import-summary')).toContainText('偵測到 4 題，其中 2 題組（共 4 子題）、2 單題');
    await expect(page.getByTestId('phase-badge')).toHaveText('等待開始');
  });

  test('E2E-02 重新匯入 fixture-template-b：顯示 6 題、0 題組', async ({ page }) => {
    shotPage = page;
    await loginTeacher(page);
    await ensureSession(page);
    // 單獨執行時先匯入範例 A，確保是「等待開始時重新匯入」
    if ((await page.getByTestId('import-summary').count()) === 0) {
      await importSheet(page, 'fixture-template-a');
      await expect(page.getByTestId('import-question-count')).toHaveText('4');
    }

    await importSheet(page, 'fixture-template-b');
    await expect(page.getByTestId('import-question-count')).toHaveText('6');
    await expect(page.getByTestId('import-group-count')).toHaveText('0');
    await expect(page.getByTestId('import-summary')).toContainText('偵測到 6 題，其中 0 題組（共 0 子題）、6 單題');
    await expect(page.getByTestId('phase-badge')).toHaveText('等待開始');
  });
});
