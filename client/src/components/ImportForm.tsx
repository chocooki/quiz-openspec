import { useRef, useState } from 'react';
import type { ImportSummary } from '@quiz/shared';
import { toErrorView, type AppErrorView } from '../messages';
import { ErrorBanner } from './ErrorBanner';
import { SpinnerIcon } from './icons';

// TECH_SPEC §10.4、UI_SPEC §4.3（設計稿 E3、E4 A／C）。
// import-submit：輸入空白、busy 或匯入中時停用；匯入中文字為「匯入中…」（UT-UI-IMPORT-04）。
// 不顯示 fake／google 模式提示（PRD §10、MA-09）。

function FormatHelp() {
  return (
    <div className="format-help">
      <h3>學習單需要的格式</h3>
      <table className="format-table">
        <thead>
          <tr>
            <th className="key">題號</th>
            <th>題目</th>
            <th className="key">作答</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1（合併 2 列＝題組）</td>
            <td>…</td>
            <td>（1）</td>
          </tr>
          <tr>
            <td />
            <td>…</td>
            <td>（2）</td>
          </tr>
          <tr>
            <td>2</td>
            <td>…</td>
            <td className="muted">（空白）</td>
          </tr>
        </tbody>
      </table>
      <ul className="format-rules">
        <li>同一列要同時有「題號」與「作答」兩個表頭</li>
        <li>題號欄填整數；題號格縱向合併多列＝題組</li>
        <li>空白列與間隔列會自動略過</li>
      </ul>
    </div>
  );
}

export function ImportForm({
  busy,
  onImport,
  initialValue,
}: {
  busy: boolean;
  onImport: (spreadsheet: string) => Promise<ImportSummary>;
  initialValue?: string | null;
}) {
  const [input, setInput] = useState(initialValue ?? '');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<AppErrorView | null>(null);
  // 同步鎖：在 state 更新前的連點也只送出一次
  const pendingRef = useRef(false);

  const disabled = input.trim() === '' || busy || importing;

  async function submit() {
    if (disabled || pendingRef.current) return;
    pendingRef.current = true;
    setImporting(true);
    setError(null);
    try {
      await onImport(input.trim());
    } catch (err) {
      setError(toErrorView(err));
    } finally {
      pendingRef.current = false;
      setImporting(false);
    }
  }

  return (
    <div className="import-form">
      <p className="card-desc">
        貼上 Google Sheets 網址或試算表 ID。學習單需有「題號」與「作答」表頭，系統會自動辨識題號與題組。
      </p>
      <form
        className="import-row"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          data-testid="import-input"
          className="input"
          type="text"
          aria-label="Google Sheets 網址或試算表 ID"
          placeholder="https://docs.google.com/spreadsheets/d/…"
          value={input}
          disabled={importing}
          onChange={(e) => setInput(e.target.value)}
        />
        <button data-testid="import-submit" type="submit" className="btn btn-outline" disabled={disabled}>
          {importing ? (
            <>
              <SpinnerIcon />
              匯入中…
            </>
          ) : (
            '匯入'
          )}
        </button>
      </form>
      {importing && <p className="hint">正在讀取試算表並辨識題目，請稍候。</p>}
      {error && <ErrorBanner message={error.message} />}
      {error?.code === 'HEADER_NOT_FOUND' && <FormatHelp />}
    </div>
  );
}
