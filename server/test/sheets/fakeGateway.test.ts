import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createFakeGateway } from '../../src/sheets/fakeGateway.js';
import { loadSnapshot } from '../helpers/fixtures.js';

const FIXTURE_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../fixtures/sheets');

describe('fakeGateway', () => {
  it("UT-GW-04 fetchSnapshot('fixture-template-a') 與 fixture 相同；'nope'、'../x' → SHEETS_NOT_FOUND", async () => {
    const gw = createFakeGateway(FIXTURE_DIR);
    expect(await gw.fetchSnapshot('fixture-template-a')).toEqual(loadSnapshot('template-a'));
    for (const id of ['nope', '../x']) {
      await expect(gw.fetchSnapshot(id)).rejects.toEqual(expect.objectContaining({ code: 'SHEETS_NOT_FOUND' }));
    }
  });

  it('UT-GW-04 補充：回傳深拷貝；getSnapshot、reset 讀同一份記憶體副本', async () => {
    const gw = createFakeGateway(FIXTURE_DIR);
    const first = await gw.fetchSnapshot('fixture-template-b');
    first.sheets[0].values[4][1] = '改掉';
    expect(await gw.getSnapshot('fixture-template-b')).toEqual(loadSnapshot('template-b'));
    await gw.reset('fixture-template-b');
    expect(await gw.fetchSnapshot('fixture-template-b')).toEqual(loadSnapshot('template-b'));
    await expect(gw.reset('nope')).rejects.toEqual(expect.objectContaining({ code: 'SHEETS_NOT_FOUND' }));
    await gw.writeCells('fixture-template-b', [{ sheetTitle: first.sheets[0].title, a1: 'A1', value: '寫入' }]);
    expect((await gw.getSnapshot('fixture-template-b')).sheets[0].values[0][0]).toBe('寫入');
    await gw.reset('fixture-template-b');
    expect((await gw.getSnapshot('fixture-template-b')).sheets[0].values[0][0]).toBe(
      loadSnapshot('template-b').sheets[0].values[0][0],
    );
  });

  it('UT-GW-05 writeCells 寫入記憶 snapshot 並保存可觀察檔案', async () => {
    const gw = createFakeGateway(FIXTURE_DIR);
    await gw.writeCells('fixture-template-a', [{ sheetTitle: '學習單', a1: 'G5', value: '新答案' }]);
    expect((await gw.getSnapshot('fixture-template-a')).sheets[0].values[4][6]).toBe('新答案');
    expect(fs.existsSync(path.resolve(process.cwd(), 'data', 'fake-sheets', 'fixture-template-a.json'))).toBe(true);
  });

  it('UT-GW-04 補充：JSON 損毀 → SHEETS_ERROR', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-sheets-'));
    try {
      fs.writeFileSync(path.join(dir, 'broken.snapshot.json'), '{ not json', 'utf8');
      const gw = createFakeGateway(dir);
      await expect(gw.fetchSnapshot('broken')).rejects.toEqual(expect.objectContaining({ code: 'SHEETS_ERROR' }));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
