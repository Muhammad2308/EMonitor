/**
 * Shared alert-sound helper built on the Web Audio API.
 *
 * Browsers only allow audio to start after a user gesture, so the audio
 * context is created and resumed from an explicit "enable sound" action.
 * The enabled preference is persisted in localStorage and shared by every
 * alert surface (incident notifier, notification bell, etc.).
 */
const SOUND_ALERTS_KEY = 'electwatch-alert-sound';

let sharedAudioContext: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_ALERTS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function isAudioReady(): boolean {
  return sharedAudioContext?.state === 'running';
}

export async function enableSoundAlerts(): Promise<boolean> {
  try {
    sharedAudioContext ??= new AudioContext();
    if (sharedAudioContext.state !== 'running') {
      await sharedAudioContext.resume();
    }
    localStorage.setItem(SOUND_ALERTS_KEY, 'true');
    return sharedAudioContext.state === 'running';
  } catch {
    return false;
  }
}

export function disableSoundAlerts(): void {
  try {
    localStorage.setItem(SOUND_ALERTS_KEY, 'false');
  } catch {
    // Persisting the preference is best-effort.
  }
}

/** Play a short tone. Returns false when audio is not ready or unsupported. */
export function playAlertTone(frequency = 880, durationSeconds = 0.45, gainLevel = 0.14): boolean {
  if (sharedAudioContext?.state !== 'running') {
    return false;
  }
  try {
    const now = sharedAudioContext.currentTime;
    const oscillator = sharedAudioContext.createOscillator();
    const gain = sharedAudioContext.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSeconds);
    oscillator.connect(gain);
    gain.connect(sharedAudioContext.destination);
    oscillator.start();
    oscillator.stop(now + durationSeconds);
    return true;
  } catch {
    return false;
  }
}
