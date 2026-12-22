let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function syncSoundEnabled(enabled: boolean): void {
  soundEnabled = Boolean(enabled);
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !soundEnabled) {
    return null;
  }

  const Ctx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) {
    return null;
  }

  try {
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function triggerHaptic(pattern: number | number[]): void {
  if (!soundEnabled || typeof navigator === 'undefined') {
    return;
  }
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore haptic errors on desktop or restricted frames
  }
}

function playTone(opts: {
  freqStart: number;
  freqEnd?: number;
  durationSec: number;
  delaySec?: number;
  gainPeak: number;
  type?: OscillatorType;
}): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    const startTime = ctx.currentTime + (opts.delaySec ?? 0);
    const endTime = startTime + opts.durationSec;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, startTime);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), endTime);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(opts.gainPeak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(endTime + 0.02);
  } catch {
    // Ignore audio errors when context is blocked
  }
}

export function playTapSound(): void {
  triggerHaptic(6);
  playTone({
    freqStart: 540,
    freqEnd: 280,
    durationSec: 0.024,
    gainPeak: 0.04,
    type: 'triangle',
  });
}

export function playSelectSound(): void {
  triggerHaptic(10);
  playTone({
    freqStart: 620,
    freqEnd: 820,
    durationSec: 0.045,
    gainPeak: 0.055,
    type: 'sine',
  });
}

export function playCorrectSound(): void {
  triggerHaptic([12, 24, 18]);
  playTone({freqStart: 659.25, durationSec: 0.11, delaySec: 0, gainPeak: 0.085, type: 'sine'});
  playTone({freqStart: 830.61, durationSec: 0.13, delaySec: 0.055, gainPeak: 0.09, type: 'sine'});
  playTone({freqStart: 987.77, durationSec: 0.22, delaySec: 0.11, gainPeak: 0.095, type: 'triangle'});
}

export function playWrongSound(): void {
  triggerHaptic([28, 24, 28]);
  playTone({
    freqStart: 240,
    freqEnd: 196,
    durationSec: 0.12,
    delaySec: 0,
    gainPeak: 0.08,
    type: 'sine',
  });
  playTone({
    freqStart: 196,
    freqEnd: 164.81,
    durationSec: 0.18,
    delaySec: 0.095,
    gainPeak: 0.075,
    type: 'triangle',
  });
}

export function playCompleteSound(): void {
  triggerHaptic([14, 28, 14, 28, 24]);
  playTone({freqStart: 523.25, durationSec: 0.11, delaySec: 0, gainPeak: 0.08, type: 'sine'});
  playTone({freqStart: 659.25, durationSec: 0.11, delaySec: 0.07, gainPeak: 0.085, type: 'sine'});
  playTone({freqStart: 783.99, durationSec: 0.13, delaySec: 0.14, gainPeak: 0.09, type: 'sine'});
  playTone({freqStart: 1046.5, durationSec: 0.28, delaySec: 0.21, gainPeak: 0.1, type: 'triangle'});
}

export function playUnlockSound(): void {
  triggerHaptic([15, 25, 25]);
  playTone({freqStart: 587.33, durationSec: 0.1, delaySec: 0, gainPeak: 0.08, type: 'sine'});
  playTone({freqStart: 739.99, durationSec: 0.11, delaySec: 0.06, gainPeak: 0.085, type: 'sine'});
  playTone({freqStart: 880, durationSec: 0.13, delaySec: 0.12, gainPeak: 0.09, type: 'sine'});
  playTone({freqStart: 1174.66, durationSec: 0.26, delaySec: 0.18, gainPeak: 0.095, type: 'triangle'});
}
