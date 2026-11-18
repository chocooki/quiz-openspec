import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ensureSession, joinStudent, loginTeacher, resetFakeSheets, runSuffix, screenshotById } from './helpers.js';

// E2E-03、E2E-18：beforeAll 完成老師建立活動與 4 位學生加入（第 1 組 2 人、第 2、3 組各 1 人），
// 兩個案例只做操作與斷言，因此 -g "E2E-03" 或 -g "E2E-18" 單獨執行都能成功（design D3）。
test.describe.configure({ mode: 'serial' });

test.describe('學生加入', () => {
  let teacherContext: BrowserContext;
  let teacher: Page;
  const students: { context: BrowserContext; page: Page; nickname: string; team: number }[] = [];
  let shotPage: Page | null = null;

  test.beforeAll(async ({ browser }) => {
    teacherContext = await browser.newContext();
    teacher = await teacherContext.newPage();
    await loginTeacher(teacher);
    const roomCode = await ensureSession(teacher);
    expect(roomCode).toMatch(/^[A-Z2-9]{6}$/);

    const suffix = runSuffix();
    const plan: [number, string][] = [
      [1, `Amy${suffix}`],
      [1, `Ben${suffix}`],
      [2, `Cat${suffix}`],
      [3, `Dan${suffix}`],
    ];
    // 老師停留在管理頁時學生陸續加入（老師端應即時更新）
    for (const [team, nickname] of plan) {
      const { context, page } = await joinStudent(browser, roomCode, team, nickname);
      students.push({ context, page, nickname, team });
    }
  });

  test.beforeEach(async ({ request }) => {
    await resetFakeSheets(request);
  });

  // Playwright 要求第一個參數使用解構寫法；這裡不需要任何 fixture
  // eslint-disable-next-line no-empty-pattern
  test.afterEach(async ({}, testInfo) => {
    if (shotPage) await screenshotById(shotPage, testInfo.title);
    shotPage = null;
  });

  test.afterAll(async () => {
    for (const s of students) await s.context.close();
    await teacherContext?.close();
  });

  test('E2E-03 4 個學生分組加入後，老師端各組人數即時更新', async () => {
    shotPage = teacher;
    await expect(teacher.getByTestId('team-member-count-1')).toHaveText('2');
    await expect(teacher.getByTestId('team-member-count-2')).toHaveText('1');
    await expect(teacher.getByTestId('team-member-count-3')).toHaveText('1');
    await expect(teacher.getByTestId('btn-create-session')).toHaveCount(0);
  });

  test('E2E-18 已加入學生在同一 context 開 /join：自動導向 /play，暱稱與人數不變', async () => {
    const first = students[0];
    shotPage = first.page;
    await first.page.goto('/join');
    await expect(first.page).toHaveURL(/\/play$/);
    await expect(first.page.getByTestId('my-nickname')).toHaveText(first.nickname);
    await expect(first.page.getByTestId('team-name')).toHaveText('第 1 組');
    await expect(first.page.getByTestId('join-room')).toHaveCount(0);
    await expect(teacher.getByTestId('team-member-count-1')).toHaveText('2');
  });
});
