import { useState } from 'react';

export function ExportPanel({ busy, onExport, onRestore, onDownload }: {
  busy?: boolean;
  onExport: () => Promise<number>;
  onRestore: () => Promise<number>;
  onDownload: () => Promise<void>;
}) {
  const [result, setResult] = useState('');
  async function exportSheet() {
    setResult(`已寫回 ${await onExport()} 格`);
  }
  async function restoreSheet() {
    setResult(`已還原 ${await onRestore()} 格`);
  }
  async function downloadCsv() {
    await onDownload();
    setResult('已下載 CSV');
  }
  return <section className="card export-card">
    <h2>匯出結果</h2>
    <p className="card-desc">把每題得主的答案寫回原本的 Guided Notes 作答格；作答格原有的「（1）」等前綴會保留，沒有得主的題目不會寫入。</p>
    <div className="export-actions">
      <button data-testid="btn-export-sheet" className="btn btn-primary" disabled={busy} onClick={() => void exportSheet()}>寫回 Google Sheets</button>
      <button data-testid="btn-restore-sheet" className="btn btn-secondary" disabled={busy} onClick={() => void restoreSheet()}>還原原始內容</button>
      <button data-testid="btn-download-csv" className="btn btn-secondary" disabled={busy} onClick={() => void downloadCsv()}>下載 CSV</button>
    </div>
    {result && <p data-testid="export-result" className="success-message">{result}</p>}
  </section>;
}
