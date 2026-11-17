import { render, screen } from '@testing-library/react';
import type { Phase } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { PhaseBadge } from '../../src/components/PhaseBadge';
import { ErrorBanner } from '../../src/components/ErrorBanner';

describe('PhaseBadge', () => {
  it('UT-UI-PHASE-01 4 個階段的文字依序為準備中／等待開始／搶答中／已結束', () => {
    const phases: Phase[] = ['SETUP', 'READY', 'RUNNING', 'ENDED'];
    const texts = phases.map((phase) => {
      const { unmount } = render(<PhaseBadge phase={phase} />);
      const text = screen.getByTestId('phase-badge').textContent;
      unmount();
      return text;
    });
    expect(texts).toEqual(['準備中', '等待開始', '搶答中', '已結束']);
  });

  it('UT-UI-PHASE-01 ErrorBanner 以 role=alert 顯示訊息', () => {
    render(<ErrorBanner message="找不到此活動，請確認房間碼" />);
    const banner = screen.getByRole('alert');
    expect(banner.getAttribute('data-testid')).toBe('error-banner');
    expect(banner.textContent).toBe('找不到此活動，請確認房間碼');
  });
});
