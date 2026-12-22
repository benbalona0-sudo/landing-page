import {isSoundEnabled} from './sound';

function cleanForSpeech(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopEnglishSpeech(): void {
  if (!isSpeechSupported()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors cleanly
  }
}

export function speakEnglish(
  text: string,
  options: {slow?: boolean; force?: boolean} = {},
): void {
  if (!isSpeechSupported()) {
    return;
  }
  if (!options.force && !isSoundEnabled()) {
    return;
  }

  const spoken = cleanForSpeech(text);
  if (!spoken) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = 'en-US';
    utterance.rate = options.slow ? 0.65 : 0.94;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const englishVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('en-us') && v.localService) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en-')) ??
      null;
    if (englishVoice) {
      utterance.voice = englishVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech errors cleanly in headless or muted browsers
  }
}
