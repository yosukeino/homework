import type { IrregularVerb } from "@/data/irregularVerbs";

let sharedAudio: HTMLAudioElement | null = null;
let speakDelayTimer: ReturnType<typeof setTimeout> | null = null;
// Chrome で発話中に GC（回収）されて無音化するのを防ぐ参照保持
let activeUtterances: SpeechSynthesisUtterance[] = [];

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
  }
  return sharedAudio;
}

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  return (
    voices.find(
      (v) => v.lang === "en-US" && /Samantha|Google US English|Alex|Aaron/i.test(v.name)
    ) ||
    voices.find((v) => v.lang === "en-US") ||
    voices.find((v) => v.lang.startsWith("en")) ||
    null
  );
}

/**
 * 再生中の MP3 / 音声合成をすべて停止します。
 */
export function stopSpeech() {
  if (speakDelayTimer) {
    clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }

  if (sharedAudio) {
    try {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.ontimeupdate = null;
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      // ignore
    }
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  activeUtterances = [];
}

/**
 * 英文1文を自然なスピードで英語読み上げします。
 */
export function speakEnglishSentence(sentence: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  stopSpeech();
  const voice = pickEnglishVoice();
  const utter = new SpeechSynthesisUtterance(sentence);
  utter.lang = "en-US";
  utter.rate = 0.94;
  utter.pitch = 1.0;
  if (voice) utter.voice = voice;
  activeUtterances = [utter];
  utter.onend = () => {
    activeUtterances = [];
  };
  utter.onerror = () => {
    activeUtterances = [];
  };
  try {
    window.speechSynthesis.speak(utter);
  } catch {
    activeUtterances = [];
  }
}

/**
 * 指定パスの MP3 音声ファイル（例：/audio/relm-test.mp3）を再生します。
 */
export function playAudioUrl(
  url: string,
  options?: { onEnd?: () => void; fallbackText?: string }
) {
  stopSpeech();

  const audio = getSharedAudio();
  if (!audio) {
    if (options?.fallbackText) {
      speakEnglishText(options.fallbackText, { onEnd: options?.onEnd });
    } else {
      options?.onEnd?.();
    }
    return;
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    options?.onEnd?.();
  };

  audio.onended = finish;
  audio.onerror = () => {
    if (settled) return;
    settled = true;
    if (options?.fallbackText) {
      speakEnglishText(options.fallbackText, { onEnd: options?.onEnd });
    } else {
      options?.onEnd?.();
    }
  };

  audio.src = url;
  audio.currentTime = 0;
  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {
      if (settled) return;
      settled = true;
      if (options?.fallbackText) {
        speakEnglishText(options.fallbackText, { onEnd: options?.onEnd });
      } else {
        options?.onEnd?.();
      }
    });
  }
}

/**
 * 収録済みネイティブ音声 MP3（/audio/<courseSlug>/<word>.mp3）を最優先で再生します。
 * ファイルが存在しない・再生失敗時のみ Web Speech API に自動フォールバックします。
 */
export function playVocabAudio(
  courseSlug: string,
  word: string,
  options?: { onEnd?: () => void }
) {
  const cleanWord = word.trim().toLowerCase();
  const src = `/audio/${encodeURIComponent(courseSlug)}/${encodeURIComponent(cleanWord)}.mp3`;
  playAudioUrl(src, { onEnd: options?.onEnd, fallbackText: word });
}

/**
 * 中1前置詞ドリルの ElevenLabs 収録済み例文 MP3（/audio/prepositions/01.mp3〜50.mp3）を再生します。
 */
export function playPrepositionAudio(
  questionId: number,
  fallbackSentence: string,
  options?: { onEnd?: () => void }
) {
  const padded = String(questionId).padStart(2, "0");
  const src = `/audio/prepositions/${padded}.mp3?v=1`;
  playAudioUrl(src, { onEnd: options?.onEnd, fallbackText: fallbackSentence });
}

/**
 * ブラウザ内蔵の英語読み上げ（Web Speech API）
 * Chrome / Safari の cancel() 直後に speak() が潰れるバグを回避するため短い待機と resume() を挟みます。
 */
export function speakEnglishText(
  text: string,
  options?: { rate?: number; onEnd?: () => void }
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    options?.onEnd?.();
    return;
  }

  stopSpeech();

  const runSpeak = () => {
    const synth = window.speechSynthesis;
    try {
      synth.resume();
    } catch {
      // ignore
    }
    const voice = pickEnglishVoice();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = options?.rate ?? 0.94;
    utter.pitch = 1.0;
    if (voice) utter.voice = voice;

    activeUtterances = [utter];
    utter.onend = () => {
      activeUtterances = [];
      options?.onEnd?.();
    };
    utter.onerror = () => {
      activeUtterances = [];
      options?.onEnd?.();
    };
    synth.speak(utter);
  };

  // cancel() 完了後に speak() させることで Chrome/Safari の無音化を防止
  speakDelayTimer = setTimeout(runSpeak, 65);
}

/**
 * 3拍子で「原形 → 過去形 → 過去分詞」を読み上げ、現在の拍(0, 1, 2)をコールバック通知します。
 * 1. ElevenLabs 収録済み MP3（/audio/irregular-verbs/<base>.mp3）を最優先で再生
 * 2. 未生成・再生失敗時は Web Speech API に自動フォールバック
 */
export function speakVerbTriplet(
  verb: Pick<IrregularVerb, "base" | "past" | "pp">,
  onBeat?: (beatIndex: number | null) => void,
  onEnd?: () => void
) {
  if (typeof window === "undefined") {
    onBeat?.(null);
    onEnd?.();
    return;
  }

  stopSpeech();

  const fallbackWebSpeech = () => {
    if (!("speechSynthesis" in window)) {
      onBeat?.(null);
      onEnd?.();
      return;
    }

    speakDelayTimer = setTimeout(() => {
      const synth = window.speechSynthesis;
      try {
        synth.resume();
      } catch {
        // ignore
      }
      const voice = pickEnglishVoice();

      // "read" は原形 /riːd/、過去・過去分詞 /red/ を確実に読み分けさせる
      const spokenLine =
        verb.base === "read"
          ? "reed, red, red"
          : `${verb.base}, ${verb.past}, ${verb.pp}`;
      const utter = new SpeechSynthesisUtterance(spokenLine);
      utter.lang = "en-US";
      utter.rate = 0.85;
      utter.pitch = 1.0;
      if (voice) utter.voice = voice;

      utter.onstart = () => onBeat?.(0);
      utter.onend = () => {
        activeUtterances = [];
        onBeat?.(null);
        onEnd?.();
      };
      utter.onerror = () => {
        activeUtterances = [];
        onBeat?.(null);
        onEnd?.();
      };

      activeUtterances = [utter];
      synth.speak(utter);
    }, 65);
  };

  const audio = getSharedAudio();
  if (!audio) {
    fallbackWebSpeech();
    return;
  }

  const cleanBase = verb.base.trim().toLowerCase();
  const src = `/audio/irregular-verbs/${encodeURIComponent(cleanBase)}.mp3?v=4`;

  let settled = false;
  let lastBeat = -1;

  audio.ontimeupdate = () => {
    if (settled || !audio.duration || Number.isNaN(audio.duration)) return;
    const ratio = audio.currentTime / audio.duration;
    const beat = ratio < 0.34 ? 0 : ratio < 0.67 ? 1 : 2;
    if (beat !== lastBeat) {
      lastBeat = beat;
      onBeat?.(beat);
    }
  };

  audio.onended = () => {
    if (settled) return;
    settled = true;
    audio.ontimeupdate = null;
    onBeat?.(null);
    onEnd?.();
  };

  audio.onerror = () => {
    if (settled) return;
    settled = true;
    audio.ontimeupdate = null;
    fallbackWebSpeech();
  };

  audio.src = src;
  audio.currentTime = 0;
  onBeat?.(0);
  lastBeat = 0;

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {
      if (settled) return;
      settled = true;
      audio.ontimeupdate = null;
      fallbackWebSpeech();
    });
  }
}
