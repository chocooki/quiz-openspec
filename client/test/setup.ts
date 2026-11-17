import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// 每個測試結束後卸載畫面、清空瀏覽器儲存與 mock
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
