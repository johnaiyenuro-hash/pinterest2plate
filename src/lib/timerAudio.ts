// Reliable cross-device kitchen timer audio engine (Web Audio API + in-memory WAV fallback)
// Unlocks audio synchronously during user tap/click so timers ring reliably on iOS, Android, and desktop.

let sharedAudioCtx: AudioContext | null = null;
let fallbackAudioEl: HTMLAudioElement | null = null;
let fallbackWavUrl: string | null = null;
let alarmIntervalId: ReturnType<typeof setInterval> | null = null;
let alarmCyclesRemaining = 0;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

/**
 * Generates a crisp 3-note kitchen chime WAV blob URL in memory as a fallback
 * for mobile browsers where Web Audio may be suspended when a timer finishes.
 */
function buildChimeWavUrl(): string | null {
  if (typeof window === 'undefined' || typeof Blob === 'undefined') return null;
  if (fallbackWavUrl) return fallbackWavUrl;

  try {
    const sampleRate = 22050;
    const durationSec = 0.95;
    const numSamples = Math.floor(sampleRate * durationSec);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeString = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    const notes = [
      { freq: 880, start: 0.0, len: 0.24 },
      { freq: 1174.66, start: 0.24, len: 0.24 },
      { freq: 1567.98, start: 0.48, len: 0.42 },
    ];

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const n of notes) {
        if (t >= n.start && t <= n.start + n.len) {
          const localT = t - n.start;
          const attack = Math.min(1, localT / 0.012);
          const decay = Math.exp(-localT * 6.5);
          const env = attack * decay;
          const fundamental = Math.sin(2 * Math.PI * n.freq * localT);
          const overtone = 0.35 * Math.sin(2 * Math.PI * n.freq * 2 * localT);
          sample += (fundamental + overtone) * env * 0.65;
        }
      }
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    const blob = new Blob([buffer], { type: 'audio/wav' });
    fallbackWavUrl = URL.createObjectURL(blob);
    return fallbackWavUrl;
  } catch {
    return null;
  }
}

/**
 * Call synchronously inside a user click/tap handler (e.g., Start Timer, Resume, Test Sound)
 * to unlock Web Audio + HTML5 Audio on iOS Safari and Android Chrome.
 */
export function unlockTimerAudio(): void {
  if (typeof window === 'undefined') return;

  try {
    const AudioCtx = getAudioContextConstructor();
    if (AudioCtx) {
      if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume();
      }
      // Play 1-sample silent buffer to satisfy iOS Safari audio unlock
      const silentBuffer = sharedAudioCtx.createBuffer(1, 1, 22050);
      const source = sharedAudioCtx.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(sharedAudioCtx.destination);
      source.start(0);
    }
  } catch {
    // Ignore if blocked
  }

  try {
    if (!fallbackAudioEl) {
      const url = buildChimeWavUrl();
      if (url) {
        fallbackAudioEl = new Audio(url);
        fallbackAudioEl.preload = 'auto';
        fallbackAudioEl.volume = 0.9;
      }
    }
    if (fallbackAudioEl) {
      // Briefly load/prime muted on user gesture so later playback is allowed
      const prevVol = fallbackAudioEl.volume;
      fallbackAudioEl.muted = true;
      const playPromise = fallbackAudioEl.play();
      if (playPromise) {
        playPromise
          .then(() => {
            if (!fallbackAudioEl) return;
            fallbackAudioEl.pause();
            fallbackAudioEl.currentTime = 0;
            fallbackAudioEl.muted = false;
            fallbackAudioEl.volume = prevVol;
          })
          .catch(() => {
            if (!fallbackAudioEl) return;
            fallbackAudioEl.muted = false;
            fallbackAudioEl.volume = prevVol;
          });
      }
    }
  } catch {
    // Ignore fallback prime errors
  }
}

/**
 * Plays one unmistakable, bright 3-tone kitchen timer chime + triggers vibration on mobile.
 */
export function playTimerChimeOnce(): void {
  if (typeof window === 'undefined') return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 100, 220, 100, 320]);
    }
  } catch {
    // Vibration not supported
  }

  let playedWithWebAudio = false;

  try {
    const AudioCtx = getAudioContextConstructor();
    if (AudioCtx) {
      if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume();
      }

      if (sharedAudioCtx.state === 'running') {
        const ctx = sharedAudioCtx;
        const now = ctx.currentTime + 0.02;
        const notes = [
          { freq: 880, offset: 0.0, duration: 0.24 }, // A5
          { freq: 1174.66, offset: 0.22, duration: 0.24 }, // D6
          { freq: 1567.98, offset: 0.44, duration: 0.45 }, // G6
        ];

        for (const note of notes) {
          const startAt = now + note.offset;
          const stopAt = startAt + note.duration;

          // Warm fundamental (triangle cuts through kitchen noise better than pure sine)
          const osc1 = ctx.createOscillator();
          const gain1 = ctx.createGain();
          osc1.type = 'triangle';
          osc1.frequency.setValueAtTime(note.freq, startAt);
          gain1.gain.setValueAtTime(0.0001, startAt);
          gain1.gain.linearRampToValueAtTime(0.32, startAt + 0.015);
          gain1.gain.exponentialRampToValueAtTime(0.0008, stopAt);
          osc1.connect(gain1);
          gain1.connect(ctx.destination);
          osc1.start(startAt);
          osc1.stop(stopAt + 0.02);

          // Crisp bell overtone
          const osc2 = ctx.createOscillator();
          const gain2 = ctx.createGain();
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(note.freq * 2, startAt);
          gain2.gain.setValueAtTime(0.0001, startAt);
          gain2.gain.linearRampToValueAtTime(0.11, startAt + 0.01);
          gain2.gain.exponentialRampToValueAtTime(0.0008, stopAt);
          osc2.connect(gain2);
          gain2.connect(ctx.destination);
          osc2.start(startAt);
          osc2.stop(stopAt + 0.02);
        }

        playedWithWebAudio = true;
      }
    }
  } catch {
    playedWithWebAudio = false;
  }

  if (!playedWithWebAudio) {
    try {
      if (!fallbackAudioEl) {
        const url = buildChimeWavUrl();
        if (url) fallbackAudioEl = new Audio(url);
      }
      if (fallbackAudioEl) {
        fallbackAudioEl.muted = false;
        fallbackAudioEl.volume = 0.95;
        fallbackAudioEl.currentTime = 0;
        void fallbackAudioEl.play().catch(() => {});
      }
    } catch {
      // Audio playback restricted
    }
  }
}

/**
 * Starts a repeating kitchen alarm (rings every ~2.2s until stopped, max ~44s).
 */
export function startRepeatingTimerAlarm(): void {
  if (alarmIntervalId !== null) return;
  alarmCyclesRemaining = 20;
  playTimerChimeOnce();
  alarmCyclesRemaining -= 1;

  alarmIntervalId = setInterval(() => {
    if (alarmCyclesRemaining <= 0) {
      stopRepeatingTimerAlarm();
      return;
    }
    playTimerChimeOnce();
    alarmCyclesRemaining -= 1;
  }, 2200);
}

export function stopRepeatingTimerAlarm(): void {
  if (alarmIntervalId !== null) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  alarmCyclesRemaining = 0;
  try {
    if (fallbackAudioEl && !fallbackAudioEl.paused) {
      fallbackAudioEl.pause();
      fallbackAudioEl.currentTime = 0;
    }
  } catch {
    // ignore
  }
}
