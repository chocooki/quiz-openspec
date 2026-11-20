import fs from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  ensureSession,
  joinStudent,
  loginTeacher,
  resetFakeSheets,
  runSuffix,
  screenshotById,
} from './helpers.js';

async function importFixtureA(page: Page): Promise<void> {
  await page.getByTestId('import-input').fill('fixture-template-a');
  const response = page.waitForResponse((res) =>
    res.request().method() === 'POST' && /\/api\/teacher\/sessions\/[^/]+\/import$/.test(res.url()));
  await page.getByTestId('import-submit').click();
  expect((await response).status()).toBe(200);
  await expect(page.getByTestId('import-summary')).toBeVisible();
}

async function prepareReady(page: Page): Promise<string> {
  await loginTeacher(page);
  const roomCode = await ensureSession(page);
  const phase = page.getByTestId('phase-badge');
  const current = await phase.textContent();
  if (current === '搶答中') {
    await page.getByTestId('btn-end').click();
    await expect(phase).toHaveText('已結束');
  }
  if ((await phase.textContent()) === '已結束') {
    await page.getByTestId('btn-reset').click();
    await expect(phase).toHaveText('等待開始');
  }
  await importFixtureA(page);
  await expect(phase).toHaveText('等待開始');
  return roomCode;
}

async function startRound(page: Page, browser: Parameters<typeof joinStudent>[0], teamCount = 1) {
  const roomCode = await prepareReady(page);
  const students = [];
  for (let index = 1; index <= teamCount; index += 1) {
    students.push(await joinStudent(browser, roomCode, index, `Result${index}${runSuffix()}`));
  }
  await page.getByTestId('btn-start').click();
  await expect(page.getByTestId('phase-badge')).toHaveText('搶答中');
  return { students };
}

test.describe('結果匯出', () => {
  let capturePage: Page | null = null;

  test.afterEach(async ({ page: _page }, testInfo) => {
    if (capturePage) await screenshotById(capturePage, testInfo.title);
    capturePage = null;
  });

  test('E2E-12 老師結束後學生與老師顯示 ENDED 結果畫面', async ({ browser, page, request }) => {
    await resetFakeSheets(request);
    capturePage = page;
    const { students } = await startRound(page, browser);
    await students[0].page.getByTestId('answer-input-3-1').fill('結果答案');
    await students[0].page.getByTestId('btn-submit-3').click();
    await page.getByTestId('btn-end').click();
    await expect(page.getByTestId('results-table')).toBeVisible();
    await expect(page.getByTestId('score-1')).toBeVisible();
    await expect(students[0].page.getByTestId('student-results')).toBeVisible();
    await expect(students[0].page.getByTestId('student-result-3')).toContainText('結果答案');
    await students[0].context.close();
  });

  test('E2E-13 第三題判錯後第二名遞補且學生結果同步', async ({ browser, page, request }) => {
    await resetFakeSheets(request);
    capturePage = page;
    const { students } = await startRound(page, browser, 2);
    await students[0].page.getByTestId('answer-input-3-1').fill('第一名答案');
    await students[0].page.getByTestId('btn-submit-3').click();
    await students[1].page.getByTestId('answer-input-3-1').fill('第二名答案');
    await students[1].page.getByTestId('btn-submit-3').click();
    await page.getByTestId('btn-end').click();
    await page.getByTestId('btn-reject-3').click();
    await expect(page.getByTestId('result-winner-3')).toContainText('第 2 組');
    await expect(students[1].page.getByTestId('student-result-3')).toContainText('第二名答案');
    await Promise.all(students.map((student) => student.context.close()));
  });

  test('E2E-14 寫回 fake sheet 保留前綴且不修改其他儲存格', async ({ browser, page, request }) => {
    await resetFakeSheets(request);
    const original = await request.get('/api/dev/fake-sheets/fixture-template-a').then((response) => response.json());
    capturePage = page;
    const { students } = await startRound(page, browser);
    await students[0].page.getByTestId('answer-input-1-1').fill('CPU');
    await students[0].page.getByTestId('answer-input-1-2').fill('作業系統');
    await students[0].page.getByTestId('btn-submit-1').click();
    await students[0].page.getByTestId('answer-input-3-1').fill('0');
    await students[0].page.getByTestId('btn-submit-3').click();
    await page.getByTestId('btn-end').click();
    await page.getByTestId('btn-export-sheet').click();
    await expect(page.getByTestId('export-result')).toHaveText('已寫回 3 格');
    const updated = await request.get('/api/dev/fake-sheets/fixture-template-a').then((response) => response.json());
    expect(updated.sheets[0].values[4][6]).toBe('（1）CPU');
    expect(updated.sheets[0].values[5][6]).toBe('（2）作業系統');
    expect(updated.sheets[0].values[10][6]).toBe('0');
    expect(updated.sheets[0].values[7][6]).toBe(original.sheets[0].values[7][6]);
    await students[0].context.close();
  });

  test('E2E-15 寫回後還原 fake sheet 與 fixture 完全相同', async ({ browser, page, request }) => {
    await resetFakeSheets(request);
    const fixture = await request.get('/api/dev/fake-sheets/fixture-template-a').then((response) => response.json());
    capturePage = page;
    const { students } = await startRound(page, browser);
    await students[0].page.getByTestId('answer-input-3-1').fill('待還原');
    await students[0].page.getByTestId('btn-submit-3').click();
    await page.getByTestId('btn-end').click();
    await page.getByTestId('btn-export-sheet').click();
    await expect(page.getByTestId('export-result')).toHaveText('已寫回 1 格');
    await page.getByTestId('btn-restore-sheet').click();
    await expect(page.getByTestId('export-result')).toHaveText('已還原 6 格');
    const restored = await request.get('/api/dev/fake-sheets/fixture-template-a').then((response) => response.json());
    expect(restored).toEqual(fixture);
    await students[0].context.close();
  });

  test('E2E-16 下載 CSV 含 BOM 表頭與結果內容', async ({ browser, page, request }) => {
    await resetFakeSheets(request);
    capturePage = page;
    const { students } = await startRound(page, browser);
    await students[0].page.getByTestId('answer-input-3-1').fill('CSV答案');
    await students[0].page.getByTestId('btn-submit-3').click();
    await page.getByTestId('btn-end').click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-download-csv').click();
    const download = await downloadPromise;
    const filePath = await download.path();
    expect(filePath).not.toBeNull();
    const csv = await fs.readFile(filePath!, 'utf8');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('題號,子題,組別,送出者,答案,伺服器時間,順位,狀態,是否得主');
    expect(csv).toContain('CSV答案');
    expect(csv.split('\r\n').length).toBeGreaterThan(2);
    await students[0].context.close();
  });

  test('E2E-17 reset 回 READY 清空送出狀態但保留組別', async ({ browser, page, request }) => {
    await resetFakeSheets(request);
    capturePage = page;
    const { students } = await startRound(page, browser);
    const nickname = await students[0].page.getByTestId('my-nickname').textContent();
    const memberCount = await page.getByTestId('team-member-count-1').textContent();
    await students[0].page.getByTestId('answer-input-3-1').fill('本輪答案');
    await students[0].page.getByTestId('btn-submit-3').click();
    await page.getByTestId('btn-end').click();
    await page.getByTestId('btn-reset').click();
    await expect(page.getByTestId('phase-badge')).toHaveText('等待開始');
    await expect(page.getByTestId('team-member-count-1')).toHaveText(memberCount!);
    await expect(students[0].page.getByTestId('my-nickname')).toHaveText(nickname!);
    await expect(students[0].page.getByTestId('answer-input-3-1')).toBeDisabled();
    await students[0].context.close();
  });
});
