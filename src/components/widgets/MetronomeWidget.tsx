import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Minus, Pause, Play, Plus } from 'lucide-react';
import type { MetronomeConfig } from '../../types';

interface MetronomeWidgetProps {
  config: MetronomeConfig;
  onChangeConfig: (next: MetronomeConfig) => void;
}

const BEAT_OPTIONS = [4, 3, 2, 6];

export function MetronomeWidget({ config, onChangeConfig }: MetronomeWidgetProps) {
  const bpm = Math.max(30, Math.min(260, config.bpm || 120));
  const beatsPerBar = Math.max(1, Math.min(8, config.beatsPerBar || 4));

  const [running, setRunning] = useState(false);
  const [currentBeat, setCurrentBeat] = useState<number>(-1);
  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState(String(bpm));

  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextNoteTimeRef = useRef(0);
  const beatIndexRef = useRef(0);
  const bpmRef = useRef(bpm);
  const beatsPerBarRef = useRef(beatsPerBar);
  const tapTimesRef = useRef<number[]>([]);
  const visualTimersRef = useRef<number[]>([]);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    beatsPerBarRef.current = beatsPerBar;
  }, [beatsPerBar]);

  useEffect(() => {
    if (!running) {
      setCurrentBeat(-1);
      for (const tid of visualTimersRef.current) window.clearTimeout(tid);
      visualTimersRef.current = [];
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = audioCtxRef.current ?? new AudioCtx();
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    beatIndexRef.current = 0;
    nextNoteTimeRef.current = ctx.currentTime + 0.03;

    const scheduleNote = (beatNum: number, time: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const isAccent = beatNum === 0;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1050 : 740, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(isAccent ? 0.24 : 0.14, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.055);

      const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
      const tid = window.setTimeout(() => {
        setCurrentBeat(beatNum);
      }, delayMs);
      visualTimersRef.current.push(tid);
    };

    const scheduler = () => {
      const scheduleAheadTime = 0.1;
      while (nextNoteTimeRef.current < ctx.currentTime + scheduleAheadTime) {
        const bpb = beatsPerBarRef.current;
        const beat = beatIndexRef.current % bpb;
        scheduleNote(beat, nextNoteTimeRef.current);

        const secondsPerBeat = 60.0 / bpmRef.current;
        nextNoteTimeRef.current += secondsPerBeat;
        beatIndexRef.current = (beatIndexRef.current + 1) % bpb;
      }
    };

    scheduler();
    const intervalId = window.setInterval(scheduler, 25);

    return () => {
      window.clearInterval(intervalId);
      for (const tid of visualTimersRef.current) window.clearTimeout(tid);
      visualTimersRef.current = [];
    };
  }, [running]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const setBpm = (nextVal: number) => {
    const clamped = Math.max(30, Math.min(260, Math.round(nextVal)));
    onChangeConfig({ ...config, bpm: clamped });
  };

  const cycleBeats = () => {
    const idx = BEAT_OPTIONS.indexOf(beatsPerBar);
    const next = BEAT_OPTIONS[(idx + 1) % BEAT_OPTIONS.length];
    onChangeConfig({ ...config, beatsPerBar: next });
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2200);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) sum += recent[i] - recent[i - 1];
      const avgMs = sum / (recent.length - 1);
      if (avgMs > 0) setBpm(60000 / avgMs);
    }
  };

  const commitBpmDraft = (e?: FormEvent) => {
    e?.preventDefault();
    const parsed = Number(bpmDraft);
    if (Number.isFinite(parsed) && parsed >= 30 && parsed <= 260) {
      setBpm(parsed);
    }
    setEditingBpm(false);
  };

  return (
    <div className="metronome-widget">
      <div className="metronome-beats">
        {Array.from({ length: beatsPerBar }).map((_, idx) => (
          <span
            key={idx}
            className={`metronome-dot ${currentBeat === idx ? 'is-lit' : ''} ${
              idx === 0 ? 'is-downbeat' : ''
            }`}
          />
        ))}
      </div>

      <div className="metronome-bpm-row">
        <button
          type="button"
          className="subtle-icon-btn"
          onClick={() => setBpm(bpm - 5)}
          aria-label="Decrease BPM"
          title="-5 BPM"
        >
          <Minus size={12} strokeWidth={1.6} />
        </button>

        {editingBpm ? (
          <form onSubmit={commitBpmDraft} className="metronome-edit-form">
            <input
              type="number"
              min={30}
              max={260}
              autoFocus
              className="timer-minutes-input"
              value={bpmDraft}
              onChange={(e) => setBpmDraft(e.target.value)}
              onBlur={() => commitBpmDraft()}
              aria-label="Set BPM"
            />
          </form>
        ) : (
          <button
            type="button"
            className="metronome-bpm-btn"
            onClick={() => {
              setBpmDraft(String(bpm));
              setEditingBpm(true);
            }}
            title="Click to enter BPM"
          >
            <span className="metronome-bpm-val">{bpm}</span>
            <span className="metronome-bpm-unit">bpm</span>
          </button>
        )}

        <button
          type="button"
          className="subtle-icon-btn"
          onClick={() => setBpm(bpm + 5)}
          aria-label="Increase BPM"
          title="+5 BPM"
        >
          <Plus size={12} strokeWidth={1.6} />
        </button>
      </div>

      <div className="metronome-controls">
        <button
          type="button"
          className="metronome-text-btn"
          onClick={cycleBeats}
          title="Time signature"
        >
          {beatsPerBar}/4
        </button>
        <button
          type="button"
          className="subtle-icon-btn"
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Stop metronome' : 'Start metronome'}
          title={running ? 'Stop' : 'Start'}
        >
          {running ? <Pause size={13} strokeWidth={1.6} /> : <Play size={13} strokeWidth={1.6} />}
        </button>
        <button
          type="button"
          className="metronome-text-btn"
          onClick={handleTapTempo}
          title="Tap tempo"
        >
          Tap
        </button>
      </div>
    </div>
  );
}
