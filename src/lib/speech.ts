import type { IrregularVerb } from "@/data/irregularVerbs";

/**
 * ブラウザ内蔵の英語読み上げ（Web Speech API: speechSynthesis）
 * 外部API不要・無料で不規則動詞の3変化をリズミカルに再生します。
 */
function pickEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  return (
    voices.find((v) => v.lang === "en-US" && /Samantha|Google US English|Alex|Aaron/i.test(v.name)) ||
    voices.find((v) => v.lang === "en-US") ||
    voices.find((v) => v.lang.startsWith("en")) ||
    null
  );
}

export function stopSpeech() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * 英単語または英文をネイティブ音声で1回読み上げます。
 */
export function speakEnglishText(
  text: string,
  options?: { rate?: number; onEnd?: () => void }
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    options?.onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();
  const voice = pickEnglishVoice();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-US";
  utter.rate = options?.rate ?? 0.94;
  utter.pitch = 1.0;
  if (voice) utter.voice = voice;
  if (options?.onEnd) {
    utter.onend = options.onEnd;
    utter.onerror = options.onEnd;
  }
  window.speechSynthesis.speak(utter);
}

/**
 * 3拍子で「原形 → 過去形 → 過去分詞」を読み上げ、現在の拍(0, 1, 2)をコールバック通知します。
 */
export function speakVerbTriplet(
  verb: Pick<IrregularVerb, "base" | "past" | "pp">,
  onBeat?: (beatIndex: number | null) => void
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onBeat?.(null);
    return;
  }

  window.speechSynthesis.cancel();
  const voice = pickEnglishVoice();

  // "read" の過去形・過去分詞は音声合成に /red/ と読ませるため "red" を渡す
  const spokenWords = [
    verb.base,
    verb.base === "read" ? "red" : verb.past,
    verb.base === "read" ? "red" : verb.pp,
  ];

  spokenWords.forEach((word, idx) => {
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = "en-US";
    utter.rate = 0.96;
    utter.pitch = 1.0;
    if (voice) utter.voice = voice;

    utter.onstart = () => onBeat?.(idx);
    if (idx === spokenWords.length - 1) {
      utter.onend = () => onBeat?.(null);
      utter.onerror = () => onBeat?.(null);
    }
    window.speechSynthesis.speak(utter);
  });
}
