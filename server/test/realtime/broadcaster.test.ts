import { describe, expect, it } from 'vitest';
import { projectTeacherView, projectTeamView } from '../../src/domain/projections.js';
import { createSocketBroadcaster, nullBroadcaster } from '../../src/realtime/broadcaster.js';
import { FakeIo } from '../helpers/fakeIo.js';
import { makeTestService } from '../helpers/makeTestService.js';

function setup() {
  const t = makeTestService();
  const view = t.service.createSession({ teamCount: 3 });
  const sid = view.session.id;
  const [A, B, C] = view.teams.map((x) => x.id);
  t.service.join(view.session.roomCode, { teamId: A, nickname: 'Amy' });
  t.service.join(view.session.roomCode, { teamId: B, nickname: 'SECRETNICKB' });
  const io = new FakeIo();
  const bc = createSocketBroadcaster(io.asServer(), (id) => t.service.loadAggregate(id), t.clock);
  return { t, sid, A, B, C, io, bc };
}

describe('broadcaster', () => {
  it('UT-BC-01 publish(s)（3 組）：老師 1 次 teacher:state，每組各 1 次 team:state', () => {
    const { t, sid, A, B, C, io, bc } = setup();
    bc.publish(sid);
    expect(io.inRoom(`teacher:${sid}`).map((e) => e.event)).toEqual(['teacher:state']);
    for (const id of [A, B, C]) {
      expect(io.inRoom(`team:${id}`).map((e) => e.event)).toEqual(['team:state']);
    }
    expect(io.emitted).toHaveLength(4);
    const teacherPayload = io.inRoom(`teacher:${sid}`)[0].payload;
    expect(teacherPayload).toEqual(projectTeacherView(t.service.loadAggregate(sid), t.clock.now()));
  });

  it('UT-BC-02 publish(s, {teacher:false, teamIds:[A]}) 只有 team:A 收到', () => {
    const { sid, A, io, bc } = setup();
    bc.publish(sid, { teacher: false, teamIds: [A] });
    expect(io.emitted.map((e) => [e.room, e.event])).toEqual([[`team:${A}`, 'team:state']]);
  });

  it('UT-BC-03 送到 team:A 的 payload 等於 projectTeamView(agg, A)，且不含 cells', () => {
    const { t, sid, A, io, bc } = setup();
    bc.publish(sid);
    const payload = io.inRoom(`team:${A}`)[0].payload as Record<string, unknown>;
    expect(payload).toEqual(projectTeamView(t.service.loadAggregate(sid), A, t.clock.now()));
    expect('cells' in payload).toBe(false);
    expect(JSON.stringify(payload)).not.toContain('SECRETNICKB');
  });

  it('UT-BC-01 nullBroadcaster.publish 不做事', () => {
    expect(() => nullBroadcaster.publish('ses_x')).not.toThrow();
  });
});
