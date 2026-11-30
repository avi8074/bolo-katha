import type { Language } from './ledger';

interface RecognitionAlternative { transcript: string; confidence?: number }
interface RecognitionResult { isFinal: boolean; length: number; [index: number]: RecognitionAlternative }
interface RecognitionEvent { resultIndex: number; results: { length: number; [index: number]: RecognitionResult } }
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
export function createRecognition(): Recognition | null {
  const browser = window as SpeechWindow;
  const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  return Constructor ? new Constructor() : null;
}
export function recognitionSupported(): boolean {
  const browser = window as SpeechWindow;
  return !!(browser.SpeechRecognition ?? browser.webkitSpeechRecognition) && window.isSecureContext;
}
export function getVoice(language: Language): SpeechSynthesisVoice | undefined {
  return window.speechSynthesis?.getVoices().find(v => v.lang.toLowerCase().startsWith(language.slice(0, 2)));
}
export function say(text: string, language: Language, silent: boolean): boolean {
  if (silent) return true;
  const voice = getVoice(language);
  if (!voice) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = language;
  utterance.rate = 1.08;
  window.speechSynthesis.speak(utterance);
  return true;
}
export function speechError(code: string): string {
  const errors: Record<string, string> = {
    'not-allowed': 'Microphone permission denied. Allow it in browser settings, or use the transcript field.',
    'service-not-allowed': 'The browser speech service is unavailable. Use the transcript field or a labeled sample.',
    'audio-capture': 'No microphone found. Connect one or use the transcript field.',
    'no-speech': 'No clear speech heard. Move closer and try again. Nothing was saved.',
    network: 'Speech recognition needs a connection to the browser provider. Check your network or use text.',
    'language-not-supported': 'Telugu recognition is unavailable in this browser. Try English or external dictation.',
    aborted: 'Listening stopped. Nothing was saved.',
  };
  return errors[code] ?? 'Could not hear that clearly. Please retry or review a typed transcript.';
}
