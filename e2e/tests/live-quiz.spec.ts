import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  ensureSession,
  joinStudent,
  loginTeacher,
  resetFakeSheets,
  runSuffix,
  screenshotById,
} from './helpers.js';

test.describe.configure({ mode: 'serial' });

async function importFixtureA(page: Page): Promise<void> {
  await page.getByTestId('import-input').fill('fixture-template-a');
  const response = page.waitForResponse(
    (res) => res.request().method() === 'POST' && /\/api\/teacher\/sessions\/[^/]+\/import$/.test(res.url()),
  );
  await page.getByTestId('import-submit').click();
  expect((await response).status()).toBe(200);
  await expect(page.getByTestId('import-summary')).toBeVisible();
  await expect(page.getByTestId('import-question-count')).toHaveText('4');
  await expect(page.getByTestId('import-group-count')).toHaveText('2');
}

async function prepareReady(page: Page): Promise<string> {
  await page.goto('/teacher');
  await expect(page.getByTestId('room-code').or(page.getByTestId('btn-create-session'))).toBeVisible();
  await ensureSession(page);
  if ((await page.getByTestId('phase-badge').textContent()) === '搶答中') {
    await page.getByTestId('btn-end').click();
    await expect(page.getByTestId('phase-badge')).toHaveText('已結束');
  }
  if ((await page.getByTestId('phase-badge').textContent()) === '已結束') {
    await page.getByTestId('btn-reset').click();
    await expect(page.getByTestId('phase-badge')).toHaveText('等待開始');
  }
  await importFixtureA(page);
  await expect(page.getByTestId('phase-badge')).toHaveText('等待開始');
  return (await page.getByTestId('room-code').textContent())?.trim() ?? '';
}

async function start(page: Page): Promise<void> {
  await page.getByTestId('btn-start').click();
  await expect(page.getByTestId('phase-badge')).toHaveText('搶答中');
}

async function oneStudent(browser: Parameters<typeof joinStudent>[0], roomCode: string, team: number) {
  return joinStudent(browser, roomCode, team, `Live${team}${runSuffix()}`);
}

test.describe('即時搶答', () => {
  let teacherContext: BrowserContext;
  let teacher: Page;
  let shotPage: Page | null = null;

  test.beforeAll(async ({ browser }) => {
    teacherContext = await browser.newContext();
    teacher = await teacherContext.newPage();
    await loginTeacher(teacher);
  });

  test.beforeEach(async ({ request }) => {
    await resetFakeSheets(request);
  });

  test.afterEach(async ({ page: _page }, testInfo) => {
    if (shotPage) await screenshotById(shotPage, testInfo.title);
    shotPage = null;
  });

  test.afterAll(async () => {
    await teacherContext.close();
  });

  test('E2E-04 READY 時學生輸入與送出按鈕停用', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const student = await oneStudent(browser, roomCode, 1);
    shotPage = teacher;
    await expect(student.page.getByTestId('answer-input-1-1')).toBeDisabled();
    await expect(student.page.getByTestId('btn-submit-1')).toBeDisabled();
    await student.context.close();
  });

  test('E2E-05 老師可開始、結束並重設一輪搶答', async ({ browser }) => {
    await prepareReady(teacher);
    shotPage = teacher;
    await start(teacher);
    await teacher.getByTestId('btn-end').click();
    await expect(teacher.getByTestId('phase-badge')).toHaveText('已結束');
    await teacher.getByTestId('btn-reset').click();
    await expect(teacher.getByTestId('phase-badge')).toHaveText('等待開始');
    void browser;
  });

  test('E2E-06 同組成員共編草稿且他組不可見', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const first = await joinStudent(browser, roomCode, 1, `DraftA${runSuffix()}`);
    const second = await joinStudent(browser, roomCode, 1, `DraftB${runSuffix()}`);
    const other = await oneStudent(browser, roomCode, 2);
    shotPage = teacher;
    await start(teacher);
    await first.page.getByTestId('answer-input-1-1').fill('共同草稿');
    await expect(second.page.getByTestId('answer-input-1-1')).toHaveValue('共同草稿');
    await expect(other.page.getByTestId('answer-input-1-1')).not.toHaveValue('共同草稿');
    await Promise.all([first.context.close(), second.context.close(), other.context.close()]);
  });

  test('E2E-07 教師即時看到學生送出與得主狀態', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const student = await oneStudent(browser, roomCode, 1);
    shotPage = teacher;
    await start(teacher);
    await student.page.getByTestId('answer-input-3-1').fill('即時答案');
    await student.page.getByTestId('btn-submit-3').click();
    await expect(teacher.getByTestId('status-grid')).toContainText('即時答案');
    await expect(teacher.getByTestId('status-grid')).toContainText('得主');
    await student.context.close();
  });

  test('E2E-08 題組缺答時禁止送出', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const student = await oneStudent(browser, roomCode, 1);
    shotPage = teacher;
    await start(teacher);
    await student.page.getByTestId('answer-input-1-1').fill('只有第一格');
    await expect(student.page.getByTestId('btn-submit-1')).toBeDisabled();
    await student.context.close();
  });

  test('E2E-09 撤回後可重新送出', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const student = await oneStudent(browser, roomCode, 1);
    shotPage = teacher;
    await start(teacher);
    await student.page.getByTestId('answer-input-3-1').fill('第一次');
    await student.page.getByTestId('btn-submit-3').click();
    await expect(student.page.getByTestId('btn-withdraw-3')).toBeVisible();
    await student.page.getByTestId('btn-withdraw-3').click();
    await expect(student.page.getByTestId('answer-input-3-1')).toBeEnabled();
    await expect(teacher.getByTestId('status-cell-3-1')).toContainText('已撤回');
    await student.page.getByTestId('answer-input-3-1').fill('');
    await expect(student.page.getByTestId('answer-input-3-1')).toHaveValue('');
    await student.page.getByTestId('answer-input-3-1').fill('修改後');
    await student.page.getByTestId('btn-submit-3').click();
    await expect(teacher.getByTestId('status-cell-3-1')).toContainText('修改後');
    await student.context.close();
  });

  test('E2E-10 重新整理後取得最新本組快照', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const student = await oneStudent(browser, roomCode, 1);
    shotPage = teacher;
    await start(teacher);
    await student.page.getByTestId('answer-input-3-1').fill('重連草稿');
    await student.page.waitForTimeout(400);
    await student.page.reload();
    await expect(student.page.getByTestId('answer-input-3-1')).toHaveValue('重連草稿');
    await student.context.close();
  });

  test('E2E-11 公平視窗結算後依序顯示唯一得主', async ({ browser }) => {
    const roomCode = await prepareReady(teacher);
    const first = await joinStudent(browser, roomCode, 1, `FairA${runSuffix()}`);
    const second = await joinStudent(browser, roomCode, 2, `FairB${runSuffix()}`);
    shotPage = teacher;
    await start(teacher);
    await first.page.getByTestId('answer-input-3-1').fill('公平 A');
    await first.page.getByTestId('btn-submit-3').click();
    await second.page.getByTestId('answer-input-3-1').fill('公平 B');
    await second.page.getByTestId('btn-submit-3').click();
    await expect(teacher.getByTestId('question-state-3')).toContainText('判定中');
    await expect(teacher.getByTestId('status-grid')).toContainText('得主', { timeout: 5000 });
    await first.context.close();
    await second.context.close();
  });
});
