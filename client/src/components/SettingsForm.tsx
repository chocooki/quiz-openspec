import { useEffect, useState } from 'react';
import {
  MAX_TEAM_COUNT,
  MAX_WINDOW_SEC,
  MIN_TEAM_COUNT,
  MIN_WINDOW_SEC,
  type FairnessMode,
  type Session,
} from '@quiz/shared';
import type { SettingsInput } from '../api';

// TECH_SPEC §10.4、UI_SPEC §4.4：純速度隱藏秒數、範圍外停用 settings-save、未儲存提示、非 SETUP／READY 時停用

function parseIntInRange(raw: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= min && n <= max ? n : null;
}

const MODE_LABEL: Record<FairnessMode, string> = { fair: '公平模式', speed: '純速度' };

export function SettingsForm({
  session,
  busy,
  onSave,
}: {
  session: Session;
  busy: boolean;
  onSave: (input: SettingsInput) => Promise<void> | void;
}) {
  const [teamCount, setTeamCount] = useState(String(session.teamCount));
  const [mode, setMode] = useState<FairnessMode>(session.fairnessMode);
  const [windowSec, setWindowSec] = useState(String(session.windowSec));

  // 伺服器上的設定改變時（例如儲存成功），表單同步為伺服器值
  useEffect(() => {
    setTeamCount(String(session.teamCount));
    setMode(session.fairnessMode);
    setWindowSec(String(session.windowSec));
  }, [session.teamCount, session.fairnessMode, session.windowSec]);

  const editable = session.phase === 'SETUP' || session.phase === 'READY';
  const teamCountValue = parseIntInRange(teamCount, MIN_TEAM_COUNT, MAX_TEAM_COUNT);
  const windowSecValue = parseIntInRange(windowSec, MIN_WINDOW_SEC, MAX_WINDOW_SEC);
  const valid = teamCountValue !== null && (mode === 'speed' || windowSecValue !== null);

  const teamDirty = teamCount.trim() !== String(session.teamCount);
  const modeDirty = mode !== session.fairnessMode;
  const windowDirty = mode === 'fair' && windowSec.trim() !== String(session.windowSec);
  const dirty = teamDirty || modeDirty || windowDirty;

  const effective: string[] = [];
  if (teamDirty) effective.push(`${session.teamCount} 組`);
  if (modeDirty) effective.push(MODE_LABEL[session.fairnessMode]);
  if (windowDirty) effective.push(`${session.windowSec} 秒`);

  function save() {
    if (!valid || teamCountValue === null) return;
    const input: SettingsInput = { teamCount: teamCountValue, fairnessMode: mode };
    if (mode === 'fair' && windowSecValue !== null) input.windowSec = windowSecValue;
    void onSave(input);
  }

  return (
    <section className="card" aria-labelledby="settings-title">
      <h2 id="settings-title">活動設定</h2>
      <fieldset disabled={!editable || busy}>
        <div className="settings-row">
          <label className="field">
            <span className="field-label">組數</span>
            <span className="settings-num">
              <input
                data-testid="settings-team-count"
                className={`input${teamDirty ? ' is-dirty' : ''}${teamCountValue === null ? ' has-error' : ''}`}
                type="number"
                inputMode="numeric"
                min={MIN_TEAM_COUNT}
                max={MAX_TEAM_COUNT}
                value={teamCount}
                onChange={(e) => setTeamCount(e.target.value)}
              />
              <span className="muted">組（{MIN_TEAM_COUNT}–{MAX_TEAM_COUNT}）</span>
            </span>
          </label>

          <div className="field" role="radiogroup" aria-label="判定模式">
            <span className="field-label">判定模式</span>
            <span className="segmented">
              <label className={mode === 'fair' ? 'selected' : undefined}>
                <input
                  data-testid="settings-mode-fair"
                  type="radio"
                  name="fairness-mode"
                  checked={mode === 'fair'}
                  onChange={() => setMode('fair')}
                />
                公平模式
              </label>
              <label className={mode === 'speed' ? 'selected' : undefined}>
                <input
                  data-testid="settings-mode-speed"
                  type="radio"
                  name="fairness-mode"
                  checked={mode === 'speed'}
                  onChange={() => setMode('speed')}
                />
                純速度
              </label>
            </span>
          </div>

          {mode === 'fair' && (
            <label className="field">
              <span className="field-label">判定視窗</span>
              <span className="settings-num">
                <input
                  data-testid="settings-window-sec"
                  className={`input${windowDirty ? ' is-dirty' : ''}${windowSecValue === null ? ' has-error' : ''}`}
                  type="number"
                  inputMode="numeric"
                  min={MIN_WINDOW_SEC}
                  max={MAX_WINDOW_SEC}
                  value={windowSec}
                  onChange={(e) => setWindowSec(e.target.value)}
                />
                <span className="muted">秒（{MIN_WINDOW_SEC}–{MAX_WINDOW_SEC}）</span>
              </span>
            </label>
          )}
        </div>

        <div className="settings-actions">
          <button
            data-testid="settings-save"
            type="button"
            className={`btn ${dirty ? 'btn-primary' : 'btn-secondary'}`}
            disabled={!valid || !editable || busy}
            onClick={save}
          >
            儲存設定
          </button>
          {dirty && <span className="pill-warning">尚未儲存（目前生效：{effective.join('、')}）</span>}
        </div>
      </fieldset>
      <p className="settings-note">
        公平模式：某題第一筆送出後等待視窗秒數，視窗內送出的組別以「目前得分少者」優先，同分再比送出時間。
      </p>
    </section>
  );
}
