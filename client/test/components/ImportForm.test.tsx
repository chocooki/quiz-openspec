import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportSummary } from '@quiz/shared';
import { describe, expect, it, vi } from 'vitest';
import { ImportForm } from '../../src/components/ImportForm';
import { apiError } from '../helpers';

const SUMMARY: ImportSummary = { questionCount: 4, groupCount: 2, singleCount: 2, subQuestionCount: 4, warnings: [] };
const submitBtn = () => screen.getByTestId('import-submit') as HTMLButtonElement;
const inputEl = () => screen.getByTestId('import-input') as HTMLInputElement;

describe('ImportForm', () => {
  it('UT-UI-IMPORT-01 空白輸入：import-submit disabled', async () => {
    const user = userEvent.setup();
    render(<ImportForm busy={false} onImport={vi.fn()} />);
    expect(submitBtn().disabled).toBe(true);
    await user.type(inputEl(), '   ');
    expect(submitBtn().disabled).toBe(true);
    await user.type(inputEl(), 'fixture-template-a');
    expect(submitBtn().disabled).toBe(false);
  });

  it('UT-UI-IMPORT-01 補充：busy 為 true 時 disabled；以 initialValue 預填；不顯示模式提示', () => {
    const { rerender } = render(<ImportForm busy initialValue="fixture-template-a" onImport={vi.fn()} />);
    expect(inputEl().value).toBe('fixture-template-a');
    expect(submitBtn().disabled).toBe(true);
    rerender(<ImportForm busy={false} initialValue="fixture-template-a" onImport={vi.fn()} />);
    expect(submitBtn().disabled).toBe(false);
    expect(document.body.textContent).not.toMatch(/fake|google 模式|SHEETS_MODE/i);
  });

  it('UT-UI-IMPORT-03 api 回 HEADER_NOT_FOUND：顯示錯誤訊息與表頭格式說明', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn().mockRejectedValue(apiError(422, 'HEADER_NOT_FOUND'));
    render(<ImportForm busy={false} onImport={onImport} />);
    await user.type(inputEl(), 'fixture-template-a');
    await user.click(submitBtn());
    expect((await screen.findByTestId('error-banner')).textContent).toBe(
      '找不到「題號」與「作答」表頭，請確認 Guided Notes 格式',
    );
    expect(screen.getByText('學習單需要的格式')).toBeTruthy();
    expect(screen.getByText('同一列要同時有「題號」與「作答」兩個表頭')).toBeTruthy();
    expect(onImport).toHaveBeenCalledWith('fixture-template-a');
  });

  it('UT-UI-IMPORT-03 補充：其他錯誤只顯示 error-banner，不顯示格式說明', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn().mockRejectedValue(apiError(403, 'SHEETS_PERMISSION_DENIED'));
    render(<ImportForm busy={false} onImport={onImport} />);
    await user.type(inputEl(), 'fixture-template-a');
    await user.click(submitBtn());
    expect((await screen.findByTestId('error-banner')).textContent).toBe(
      '沒有權限存取試算表，請將試算表共用給服務帳號',
    );
    expect(screen.queryByText('學習單需要的格式')).toBeNull();
  });

  it('UT-UI-IMPORT-04 匯入尚未完成：disabled 且「匯入中…」，再點擊不會再呼叫；完成後恢復', async () => {
    const user = userEvent.setup();
    let resolve!: (s: ImportSummary) => void;
    const onImport = vi.fn(() => new Promise<ImportSummary>((r) => (resolve = r)));
    render(<ImportForm busy={false} onImport={onImport} />);
    await user.type(inputEl(), 'fixture-template-a');
    await user.click(submitBtn());

    expect(submitBtn().disabled).toBe(true);
    expect(submitBtn().textContent).toBe('匯入中…');
    expect(inputEl().disabled).toBe(true);
    expect(screen.getByText('正在讀取試算表並辨識題目，請稍候。')).toBeTruthy();
    await user.click(submitBtn());
    fireEvent.click(submitBtn());
    fireEvent.submit(submitBtn().closest('form')!);
    expect(onImport).toHaveBeenCalledTimes(1);

    await act(async () => resolve(SUMMARY));
    expect(submitBtn().disabled).toBe(false);
    expect(submitBtn().textContent).toBe('匯入');
    expect(inputEl().disabled).toBe(false);
  });
});
