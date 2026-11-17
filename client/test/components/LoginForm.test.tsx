import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../src/api';
import { LoginForm } from '../../src/components/LoginForm';
import { loadTeacher } from '../../src/storage';
import { apiError, LocationProbe, renderRoutes } from '../helpers';

vi.mock('../../src/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api')>();
  return { ...actual, login: vi.fn() };
});

function renderLogin() {
  return render(
    renderRoutes('/teacher/login', {
      '/teacher/login': <LoginForm />,
      '/teacher': <LocationProbe label="teacher" />,
    }),
  );
}

describe('LoginForm', () => {
  it('UT-UI-LOGIN-01 送出密碼：呼叫 api.login，成功 saveTeacher 並導向 /teacher', async () => {
    vi.mocked(api.login).mockResolvedValue({ token: 'tok_teacher' });
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByTestId('teacher-password'), 'secret-pass');
    await user.click(screen.getByTestId('teacher-login-submit'));
    expect(await screen.findByTestId('location')).toHaveProperty('textContent', 'teacher:/teacher');
    expect(api.login).toHaveBeenCalledWith('secret-pass');
    expect(loadTeacher()).toEqual({ token: 'tok_teacher' });
  });

  it('UT-UI-LOGIN-02 api 回 UNAUTHORIZED：error-banner 顯示對應訊息且不導頁', async () => {
    vi.mocked(api.login).mockRejectedValue(apiError(401, 'UNAUTHORIZED'));
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByTestId('teacher-password'), 'wrong');
    await user.click(screen.getByTestId('teacher-login-submit'));
    const banner = await screen.findByTestId('error-banner');
    expect(banner.textContent).toBe('驗證失敗，請重新登入或加入');
    expect(screen.queryByTestId('location')).toBeNull();
    expect(loadTeacher()).toBeNull();
    expect((screen.getByTestId('teacher-login-submit') as HTMLButtonElement).disabled).toBe(false);
  });
});
