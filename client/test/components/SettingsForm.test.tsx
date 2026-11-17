import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SettingsForm } from '../../src/components/SettingsForm';
import { makeSession } from '../helpers';

const saveBtn = () => screen.getByTestId('settings-save') as HTMLButtonElement;

describe('SettingsForm', () => {
  it('UT-UI-SET-01 選純速度：隱藏 settings-window-sec', async () => {
    const user = userEvent.setup();
    render(<SettingsForm session={makeSession()} busy={false} onSave={vi.fn()} />);
    expect(screen.getByTestId('settings-window-sec')).toBeTruthy();
    await user.click(screen.getByTestId('settings-mode-speed'));
    expect(screen.queryByTestId('settings-window-sec')).toBeNull();
    await user.click(screen.getByTestId('settings-mode-fair'));
    expect(screen.getByTestId('settings-window-sec')).toBeTruthy();
  });

  it('UT-UI-SET-02 輸入組數 25：儲存按鈕 disabled', async () => {
    const user = userEvent.setup();
    render(<SettingsForm session={makeSession()} busy={false} onSave={vi.fn()} />);
    const input = screen.getByTestId('settings-team-count');
    await user.clear(input);
    await user.type(input, '25');
    expect(saveBtn().disabled).toBe(true);
    await user.clear(input);
    await user.type(input, '8');
    expect(saveBtn().disabled).toBe(false);
    const sec = screen.getByTestId('settings-window-sec');
    await user.clear(sec);
    await user.type(sec, '11');
    expect(saveBtn().disabled).toBe(true);
  });

  it('UT-UI-SET-02 合法值儲存時呼叫 onSave，並顯示未儲存提示', async () => {
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(<SettingsForm session={makeSession()} busy={false} onSave={onSave} />);
    const sec = screen.getByTestId('settings-window-sec');
    await user.clear(sec);
    await user.type(sec, '5');
    expect(screen.getByText('尚未儲存（目前生效：3 秒）')).toBeTruthy();
    await user.click(saveBtn());
    expect(onSave).toHaveBeenCalledWith({ teamCount: 3, fairnessMode: 'fair', windowSec: 5 });
    await user.click(screen.getByTestId('settings-mode-speed'));
    await user.click(saveBtn());
    expect(onSave).toHaveBeenLastCalledWith({ teamCount: 3, fairnessMode: 'speed' });
  });

  it('UT-UI-SET-02 非 SETUP／READY 時整張停用', () => {
    render(<SettingsForm session={makeSession({ phase: 'RUNNING' })} busy={false} onSave={vi.fn()} />);
    expect(saveBtn().disabled).toBe(true);
    expect((screen.getByTestId('settings-team-count') as HTMLInputElement).closest('fieldset')?.disabled).toBe(true);
  });
});
