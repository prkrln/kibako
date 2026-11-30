/**
 * Plays a soft, warm harmonic bell chime via the Web Audio API.
 * Fails silently if the browser blocks audio without prior gesture.
 */
export function playGentleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Warm C5 -> E5 -> G5 soft harmonic triad with gentle exponential decay
    const notes = [
      { freq: 523.25, delay: 0, gain: 0.12, duration: 1.4 },
      { freq: 659.25, delay: 0.22, gain: 0.1, duration: 1.5 },
      { freq: 783.99, delay: 0.44, gain: 0.09, duration: 1.8 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.delay);

      gainNode.gain.setValueAtTime(0.0001, now + note.delay);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, now + note.delay + 0.03);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.duration + 0.05);
    }

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2600);
  } catch {
    // Ignore audio context errors gracefully
  }
}
