import type { sheets_v4 } from 'googleapis';
import { describe, expect, it, vi } from 'vitest';
import { createGoogleGateway, rangeOrigin } from '../../src/sheets/googleGateway.js';

// 以 mock 物件取代 sheets_v4.Sheets（不連網）

function mockClient(opts: {
  get?: () => Promise<unknown>;
  batchGet?: () => Promise<unknown>;
  batchUpdate?: () => Promise<unknown>;
}): { client: sheets_v4.Sheets; get: ReturnType<typeof vi.fn>; batchGet: ReturnType<typeof vi.fn> } {
  const get = vi.fn(opts.get ?? (() => Promise.resolve({ data: {} })));
  const batchGet = vi.fn(opts.batchGet ?? (() => Promise.resolve({ data: {} })));
  const batchUpdate = vi.fn(opts.batchUpdate ?? (() => Promise.resolve({ data: {} })));
  const client = { spreadsheets: { get, values: { batchGet, batchUpdate } } } as unknown as sheets_v4.Sheets;
  return { client, get, batchGet };
}

describe('googleGateway', () => {
  it("UT-GW-01 batchGet 回傳 range \"'學習單'!B2:H16\" → values 補齊為以 A1 為原點", async () => {
    const { client, get, batchGet } = mockClient({
      get: () =>
        Promise.resolve({
          data: {
            sheets: [
              {
                // Google 省略 0 值欄位：sheetId 0、startColumnIndex 0 等不會出現
                properties: { title: '學習單' },
                merges: [{ startRowIndex: 4, endRowIndex: 6, startColumnIndex: 1, endColumnIndex: 2 }],
              },
              { properties: { sheetId: 7, title: "It's" } },
            ],
          },
        }),
      batchGet: () =>
        Promise.resolve({
          data: {
            valueRanges: [
              { range: "'學習單'!B2:H16", values: [['標題'], [], ['題號', '題目', '', '', '', '作答'], ['1', 3]] },
              { range: "'It''s'!A1:Z1000" },
            ],
          },
        }),
    });
    const snap = await createGoogleGateway(client).fetchSnapshot('sheet-id-123');

    expect(get).toHaveBeenCalledWith({
      spreadsheetId: 'sheet-id-123',
      fields: 'sheets(properties(sheetId,title),merges)',
    });
    expect(batchGet).toHaveBeenCalledWith({
      spreadsheetId: 'sheet-id-123',
      ranges: ["'學習單'", "'It''s'"],
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const sheet = snap.sheets[0];
    expect(snap.spreadsheetId).toBe('sheet-id-123');
    expect(sheet.sheetId).toBe(0);
    expect(sheet.title).toBe('學習單');
    expect(sheet.values[0]).toEqual([]);
    expect(sheet.values.every((row) => (row[0] ?? '') === '')).toBe(true);
    expect(sheet.values).toEqual([
      [],
      ['', '標題'],
      [],
      ['', '題號', '題目', '', '', '', '作答'],
      ['', '1', '3'],
    ]);
    expect(sheet.merges).toEqual([
      { sheetId: 0, startRowIndex: 4, endRowIndex: 6, startColumnIndex: 1, endColumnIndex: 2 },
    ]);
    expect(snap.sheets[1]).toEqual({ sheetId: 7, title: "It's", values: [], merges: [] });
  });

  it('UT-GW-01 補充：range 起始格的解析', () => {
    expect(rangeOrigin("'學習單'!B2:H16")).toEqual({ r0: 1, c0: 1 });
    expect(rangeOrigin('Sheet1!$C$5')).toEqual({ r0: 4, c0: 2 });
    expect(rangeOrigin('Sheet1!A:Z')).toEqual({ r0: 0, c0: 0 });
    expect(rangeOrigin(undefined)).toEqual({ r0: 0, c0: 0 });
    expect(rangeOrigin('Sheet1!??')).toEqual({ r0: 0, c0: 0 });
  });

  it('UT-GW-03 API 丟出 403／404／500 → SHEETS_PERMISSION_DENIED／SHEETS_NOT_FOUND／SHEETS_ERROR', async () => {
    const cases: [unknown, string][] = [
      [{ response: { status: 403 } }, 'SHEETS_PERMISSION_DENIED'],
      [{ response: { status: 404 } }, 'SHEETS_NOT_FOUND'],
      [{ response: { status: 500 } }, 'SHEETS_ERROR'],
      [{ code: 403 }, 'SHEETS_PERMISSION_DENIED'],
      [{ code: '404' }, 'SHEETS_NOT_FOUND'],
      [{ code: 500 }, 'SHEETS_ERROR'],
      [{ status: 403 }, 'SHEETS_PERMISSION_DENIED'],
      [Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }), 'SHEETS_ERROR'],
    ];
    for (const [err, code] of cases) {
      const { client } = mockClient({ get: () => Promise.reject(err) });
      await expect(createGoogleGateway(client).fetchSnapshot('x')).rejects.toEqual(
        expect.objectContaining({ code }),
      );
    }
    // batchGet 失敗也同樣對照
    const { client } = mockClient({
      get: () => Promise.resolve({ data: { sheets: [{ properties: { title: 'A' } }] } }),
      batchGet: () => Promise.reject({ response: { status: 403 } }),
    });
    await expect(createGoogleGateway(client).fetchSnapshot('x')).rejects.toEqual(
      expect.objectContaining({ code: 'SHEETS_PERMISSION_DENIED' }),
    );
  });

  it('UT-GW-02 writeCells 使用 RAW 與動態 rangeA1 批次更新', async () => {
    const { client } = mockClient({});
    const batchUpdate = (client.spreadsheets.values.batchUpdate as ReturnType<typeof vi.fn>);
    await createGoogleGateway(client).writeCells('x', [{ sheetTitle: '學習單', a1: 'G5', value: '答案' }]);
    expect(batchUpdate).toHaveBeenCalledWith({
      spreadsheetId: 'x',
      requestBody: {
        valueInputOption: 'RAW',
        data: [{ range: "'學習單'!G5", values: [['答案']] }],
      },
    });
  });

  it('UT-GW-02 writeCells 對照 Google 錯誤', async () => {
    const { client } = mockClient({ batchUpdate: () => Promise.reject({ response: { status: 403 } }) });
    await expect(createGoogleGateway(client).writeCells('x', [])).rejects.toEqual(
      expect.objectContaining({ code: 'SHEETS_PERMISSION_DENIED' }),
    );
    // 沒有任何工作表
    expect(await createGoogleGateway(client).fetchSnapshot('x')).toEqual({ spreadsheetId: 'x', sheets: [] });
  });
});
