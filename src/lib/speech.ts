import type { IrregularVerb } from "@/data/irregularVerbs";

let activeAudio: HTMLAudioElement | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let speechAudioCtx: AudioContext | null = null;
let speakDelayTimer: ReturnType<typeof setTimeout> | null = null;
// Chrome で発話中に GC（回収）されて無音化するのを防ぐ参照保持
let activeUtterances: SpeechSynthesisUtterance[] = [];
// 競合する非同期再生をキャンセルするための世代カウンタ
let playbackGeneration = 0;

function getSpeechAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!speechAudioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      speechAudioCtx = new AudioContextClass();
    }
  }
  if (speechAudioCtx && speechAudioCtx.state === "suspended") {
    void speechAudioCtx.resume().catch(() => {});
  }
  return speechAudioCtx;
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
 * 再生中の MP3 / Web Audio / 音声合成をすべて停止します。
 */
export function stopSpeech() {
  playbackGeneration += 1;

  if (speakDelayTimer) {
    clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }

  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.ontimeupdate = null;
      activeAudio.pause();
      activeAudio.removeAttribute("src");
      activeAudio.load();
    } catch {
      // ignore
    }
    activeAudio = null;
  }

  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // ignore
    }
    activeBufferSource = null;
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
 * Web Audio API 経由で MP3 をデコード・再生するバックアップ経路
 * （HTMLAudioElement が再生を拒否・失敗した場合でもネイティブ MP3 を鳴らす）
 */
async function playMp3ViaWebAudio(
  url: string,
  gen: number,
  onEnd?: () => void
): Promise<boolean> {
  const ctx = getSpeechAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok || gen !== playbackGeneration) return false;

    const arrayBuf = await res.arrayBuffer();
    if (gen !== playbackGeneration) return false;

    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    if (gen !== playbackGeneration) return false;

    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.connect(ctx.destination);
    activeBufferSource = source;
    source.onended = () => {
      if (activeBufferSource === source) {
        activeBufferSource = null;
      }
      if (gen === playbackGeneration) {
        onEnd?.();
      }
    };
    source.start(0);
    return true;
  } catch {
    return false;
  }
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
  const gen = playbackGeneration;

  const runSpeak = () => {
    if (gen !== playbackGeneration) return;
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
      if (gen === playbackGeneration) options?.onEnd?.();
    };
    utter.onerror = () => {
      activeUtterances = [];
      if (gen === playbackGeneration) options?.onEnd?.();
    };
    try {
      synth.speak(utter);
    } catch {
      activeUtterances = [];
      if (gen === playbackGeneration) options?.onEnd?.();
    }
  };

  // cancel() 完了後に speak() させることで Chrome/Safari の無音化を防止
  speakDelayTimer = setTimeout(runSpeak, 65);
}

/**
 * 英文1文を自然なスピードで英語読み上げします（Web Speech API）。
 */
export function speakEnglishSentence(sentence: string) {
  speakEnglishText(sentence, { rate: 0.94 });
}

/**
 * 指定パスの MP3 音声ファイル（例：/audio/prepositions/01.mp3）を確実に再生します。
 * 1. 新規 HTMLAudioElement で同期再生（Safari の InvalidStateError / 同一URL再設定バグを回避）
 * 2. 失敗時は Web Audio API（AudioContext）経由で MP3 を再生
 * 3. それも不可な場合のみ Web Speech API にフォールバック
 */
export function playAudioUrl(
  url: string,
  options?: { onEnd?: () => void; fallbackText?: string }
) {
  stopSpeech();
  const gen = playbackGeneration;

  // ユーザージェスチャー内で AudioContext も先に起こしておく（Web Audio バックアップ用）
  getSpeechAudioContext();

  const runFallback = () => {
    if (gen !== playbackGeneration) return;
    void playMp3ViaWebAudio(url, gen, options?.onEnd).then((ok) => {
      if (ok || gen !== playbackGeneration) return;
      if (options?.fallbackText) {
        speakEnglishText(options.fallbackText, { onEnd: options?.onEnd });
      } else {
        options?.onEnd?.();
      }
    });
  };

  if (typeof window === "undefined" || typeof Audio === "undefined") {
    runFallback();
    return;
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    if (gen === playbackGeneration) {
      options?.onEnd?.();
    }
  };

  const failToFallback = () => {
    if (settled) return;
    settled = true;
    runFallback();
  };

  try {
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.volume = 1;
    audio.muted = false;
    (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    activeAudio = audio;

    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      finish();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      failToFallback();
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        if (activeAudio === audio) activeAudio = null;
        failToFallback();
      });
    }
  } catch {
    failToFallback();
  }
}

/**
 * 収録済みネイティブ音声 MP3（/audio/<courseSlug>/<word>.mp3）を最優先で再生します。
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
  const src = `/audio/prepositions/${padded}.mp3?v=2`;
  playAudioUrl(src, { onEnd: options?.onEnd, fallbackText: fallbackSentence });
}

/**
 * 曜日・月スペル特訓の単体音声またはリズムチャント音声（/audio/days-months/<slug>.mp3）を再生します。
 */
export function playDaysMonthsAudio(
  slug: string,
  fallbackText: string,
  options?: { onEnd?: () => void }
) {
  const clean = slug.trim().toLowerCase();
  const src = `/audio/days-months/${encodeURIComponent(clean)}.mp3?v=2`;
  playAudioUrl(src, { onEnd: options?.onEnd, fallbackText });
}

/**
 * 中2 不定詞＆動名詞ドリルの例文 MP3（/audio/infinitive-gerund/01.mp3〜50.mp3）を再生します。
 */
export function playInfinitiveGerundAudio(
  questionId: number,
  fallbackSentence: string,
  options?: { onEnd?: () => void }
) {
  const padded = String(questionId).padStart(2, "0");
  const src = `/audio/infinitive-gerund/${padded}.mp3?v=2`;
  playAudioUrl(src, { onEnd: options?.onEnd, fallbackText: fallbackSentence });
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
  const gen = playbackGeneration;

  const fallbackWebSpeech = () => {
    if (gen !== playbackGeneration) return;
    if (!("speechSynthesis" in window)) {
      onBeat?.(null);
      onEnd?.();
      return;
    }

    speakDelayTimer = setTimeout(() => {
      if (gen !== playbackGeneration) return;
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

      utter.onstart = () => {
        if (gen === playbackGeneration) onBeat?.(0);
      };
      utter.onend = () => {
        activeUtterances = [];
        if (gen === playbackGeneration) {
          onBeat?.(null);
          onEnd?.();
        }
      };
      utter.onerror = () => {
        activeUtterances = [];
        if (gen === playbackGeneration) {
          onBeat?.(null);
          onEnd?.();
        }
      };

      activeUtterances = [utter];
      synth.speak(utter);
    }, 65);
  };

  if (typeof Audio === "undefined") {
    fallbackWebSpeech();
    return;
  }

  const cleanBase = verb.base.trim().toLowerCase();
  const src = `/audio/irregular-verbs/${encodeURIComponent(cleanBase)}.mp3?v=4`;

  let settled = false;
  let lastBeat = -1;

  try {
    const audio = new Audio(src);
    audio.preload = "auto";
    audio.volume = 1;
    audio.muted = false;
    (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    activeAudio = audio;

    audio.ontimeupdate = () => {
      if (settled || gen !== playbackGeneration || !audio.duration || Number.isNaN(audio.duration)) {
        return;
      }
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
      if (activeAudio === audio) activeAudio = null;
      if (gen === playbackGeneration) {
        onBeat?.(null);
        onEnd?.();
      }
    };

    audio.onerror = () => {
      if (settled) return;
      settled = true;
      if (activeAudio === audio) activeAudio = null;
      fallbackWebSpeech();
    };

    onBeat?.(0);
    lastBeat = 0;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        if (settled) return;
        settled = true;
        if (activeAudio === audio) activeAudio = null;
        fallbackWebSpeech();
      });
    }
  } catch {
    fallbackWebSpeech();
  }
}
