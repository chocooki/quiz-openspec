import { describe, expect, it } from 'vitest';
import { buildResultsCsv, type CsvRow } from '../../src/export/csv.js';
import { buildCsvRows, type SessionAggregate } from '../../src/domain/projections.js';

const row = (over: Partial<CsvRow> = {}): CsvRow => ({
  questionNumber: 1, subNo: 1, teamName: '第 1 組', submittedBy: 'A1', answer: 'CPU',
  serverTime: 0, rank: 1, status: 'active', isWinner: true, ...over,
});

describe('csv export', () => {
  it('UT-CSV-01 空資料只有 BOM、固定表頭與 CRLF', () => {
    expect(buildResultsCsv([])).toBe('\uFEFF題號,子題,組別,送出者,答案,伺服器時間,順位,狀態,是否得主\r\n');
  });

  it('UT-CSV-02 每列包含 CRLF 結尾', () => {
    expect(buildResultsCsv([row(), row({ subNo: 2 })]).split('\r\n')).toHaveLength(4);
  });

  it('UT-CSV-03 RFC 4180 跳脫逗號、雙引號與換行', () => {
    expect(buildResultsCsv([row({ answer: 'a,"b"\nc' })])).toContain('"a,""b""\nc"');
  });

  it('UT-CSV-04 防止公式注入', () => {
    expect(buildResultsCsv([row({ answer: '=SUM(A1)', teamName: '+team', submittedBy: '-name', status: 'active' })]))
      .toContain("'+team");
    expect(buildResultsCsv([row({ answer: '@formula' })])).toContain("'@formula");
  });

  it('UT-CSV-05 伺服器時間使用 Asia/Taipei 格式', () => {
    expect(buildResultsCsv([row()])).toContain('1970-01-01T08:00:00.000+08:00');
  });

  it('UT-CSV-06 狀態、得主與空排名正確映射', () => {
    const csv = buildResultsCsv([
      row({ status: 'active' }), row({ status: 'withdrawn', rank: null, isWinner: false }),
      row({ status: 'rejected', rank: 2, isWinner: false }),
    ]);
    expect(csv).toContain('有效,是');
    expect(csv).toContain(',已撤回,否');
    expect(csv).toContain('判錯,否');
  });

  it('UT-CSV-07 buildCsvRows 依題號、順位、時間與子題排序', () => {
    const agg = {
      session: {} as SessionAggregate['session'],
      questions: [
        { id: 'q2', number: 2, isGroup: false, subCount: 1 },
        { id: 'q1', number: 1, isGroup: false, subCount: 1 },
      ].map((q) => ({ ...q, sessionId: 's', state: 'settled' as const, windowEndsAt: null })),
      slots: [], teams: [{ id: 't', sessionId: 's', index: 1, name: '一組' }],
      members: [{ id: 'm', teamId: 't', nickname: '甲', token: 'x', joinedAt: 0, lastSeenAt: 0 }],
      drafts: [], onlineMemberIds: new Set<string>(),
      submissions: [
        { id: 'late', sessionId: 's', questionId: 'q2', teamId: 't', memberId: 'm', answers: ['2'], serverTime: 20, seq: 2, status: 'active' as const, orderKey: 1, withdrawnAt: null },
        { id: 'withdrawn', sessionId: 's', questionId: 'q1', teamId: 't', memberId: 'm', answers: ['withdrawn'], serverTime: 30, seq: 3, status: 'withdrawn' as const, orderKey: null, withdrawnAt: 30 },
        { id: 'early', sessionId: 's', questionId: 'q1', teamId: 't', memberId: 'm', answers: ['1'], serverTime: 10, seq: 1, status: 'active' as const, orderKey: 1, withdrawnAt: null },
      ],
    } satisfies SessionAggregate;
    expect(buildCsvRows(agg).map((item) => item.answer)).toEqual(['1', 'withdrawn', '2']);
  });
});
