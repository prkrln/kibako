import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { TimerConfig } from '../../types';
import { playGentleChime } from '../../utils/audio';

interface TimerWidgetProps {
  config: TimerConfig;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimerWidget({ config }: TimerWidgetProps) {
  const defaultSec = Math.max(1, config.defaultMinutes || 25) * 60;
  const [durationSec, setDurationSec] = useState(defaultSec);
  const [remainingSec, setRemainingSec] = useState(defaultSec);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [editingMinutes, setEditingMinutes] = useState(false);
  const [minutesDraft, setMinutesDraft] = useState(String(config.defaultMinutes || 25));

  const endTimestampRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    endTimestampRef.current = Date.now() + remainingSec * 1000;

    const id = window.setInterval(() => {
      if (endTimestampRef.current === null) return;
      const diffSec = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      setRemainingSec(diffSec);
      if (diffSec <= 0) {
        setRunning(false);
        setFinished(true);
        endTimestampRef.current = null;
        playGentleChime();
      }
    }, 250);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const applyMinutes = (mins: number) => {
    const valid = Math.max(1, Math.min(360, Math.round(mins)));
    const secs = valid * 60;
    setRunning(false);
    setFinished(false);
    endTimestampRef.current = null;
    setDurationSec(secs);
    setRemainingSec(secs);
    setMinutesDraft(String(valid));
    setEditingMinutes(false);
  };

  const handleToggleRun = () => {
    if (remainingSec <= 0) {
      setRemainingSec(durationSec);
      setFinished(false);
    }
    setFinished(false);
    setEditingMinutes(false);
    setRunning((r) => !r);
  };

  const handleReset = () => {
    setRunning(false);
    setFinished(false);
    endTimestampRef.current = null;
    setRemainingSec(durationSec);
  };

  const commitMinutesDraft = (e?: FormEvent) => {
    e?.preventDefault();
    const parsed = Number(minutesDraft);
    if (Number.isFinite(parsed) && parsed > 0) {
      applyMinutes(parsed);
    } else {
      setEditingMinutes(false);
    }
  };

  const presets = (config.presets?.length ? config.presets : [15, 25, 45]).slice(0, 3);

  return (
    <div className={`timer-widget ${finished ? 'is-finished' : ''}`}>
      <div className="timer-presets">
        {presets.map((m) => (
          <button
            key={m}
            type="button"
            className={`sub-item timer-preset-btn ${
              !running && durationSec === m * 60 ? 'is-selected' : ''
            }`}
            onClick={() => applyMinutes(m)}
          >
            {m}m
          </button>
        ))}
      </div>

      <div className="timer-display-wrap">
        {editingMinutes && !running ? (
          <form onSubmit={commitMinutesDraft} className="timer-edit-form">
            <input
              type="number"
              min={1}
              max={360}
              autoFocus
              className="timer-minutes-input"
              value={minutesDraft}
              onChange={(e) => setMinutesDraft(e.target.value)}
              onBlur={() => commitMinutesDraft()}
              aria-label="Set timer minutes"
            />
            <span className="timer-edit-unit">min</span>
          </form>
        ) : (
          <button
            type="button"
            className="timer-display-btn"
            onClick={() => {
              if (!running) {
                setMinutesDraft(String(Math.max(1, Math.round(remainingSec / 60))));
                setEditingMinutes(true);
              }
            }}
            title={running ? 'Pause to edit duration' : 'Click to set minutes'}
          >
            {formatClock(remainingSec)}
          </button>
        )}
      </div>

      <div className="timer-controls">
        <button
          type="button"
          className="sub-item timer-ctrl-btn"
          onClick={handleToggleRun}
          aria-label={running ? 'Pause timer' : 'Start timer'}
          title={running ? 'Pause' : 'Start'}
        >
          {running ? <Pause size={13} strokeWidth={1.6} /> : <Play size={13} strokeWidth={1.6} />}
        </button>
        <button
          type="button"
          className="sub-item timer-ctrl-btn"
          onClick={handleReset}
          aria-label="Reset timer"
          title="Reset"
        >
          <RotateCcw size={13} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
