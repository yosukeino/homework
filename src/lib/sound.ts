let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = "triangle",
  volume = 0.13
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export type SoundEffectKind =
  | "correct"
  | "combo"
  | "wrong"
  | "clear"
  | "crumble"
  | "overtake"
  | "reach"
  | "stadiumClear"
  | "heartbeat"
  | "failTaunt";

function playNoiseHit(startOffset: number, duration: number, freq: number, volume: number) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp((-i / frameCount) * 4.5);
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  filter.Q.setValueAtTime(1.8, ctx.currentTime + startOffset);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  src.start(ctx.currentTime + startOffset);
  src.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playSoundEffect(
  kind: SoundEffectKind,
  enabled: boolean,
  intensity = 6
) {
  if (!enabled) return;
  try {
    if (kind === "correct") {
      playTone(659.25, 0, 0.11, "triangle", 0.13);
      playTone(880.0, 0.075, 0.17, "triangle", 0.14);
    } else if (kind === "combo") {
      // 5問・10問・15問・リーチ時のちょっと華やかな音
      playTone(659.25, 0, 0.1, "triangle", 0.13);
      playTone(880.0, 0.07, 0.11, "triangle", 0.14);
      playTone(1174.66, 0.15, 0.22, "triangle", 0.15);
    } else if (kind === "wrong") {
      playTone(220, 0, 0.16, "sawtooth", 0.065);
      playTone(174.61, 0.13, 0.25, "sawtooth", 0.065);
    } else if (kind === "clear") {
      playTone(523.25, 0.0, 0.13, "triangle", 0.14);
      playTone(659.25, 0.1, 0.13, "triangle", 0.14);
      playTone(783.99, 0.2, 0.13, "triangle", 0.14);
      playTone(1046.5, 0.31, 0.44, "triangle", 0.16);
    } else if (kind === "crumble") {
      // タワー崩壊：ブロックがガラガラと崩れ落ちるパーカッシブ連鎖音
      const hits = Math.min(11, Math.max(4, Math.round(intensity * 0.75)));
      // 初撃のクラッシュ
      playTone(195, 0, 0.16, "sawtooth", 0.09);
      playNoiseHit(0, 0.14, 900, 0.18);
      for (let i = 0; i < hits; i++) {
        const offset = 0.055 + i * 0.062 + ((i % 3) * 0.012);
        const pitch = Math.max(85, 420 - i * 32 + ((i % 2) * 35));
        playTone(pitch, offset, 0.095, "triangle", Math.max(0.045, 0.11 - i * 0.006));
        playNoiseHit(offset, 0.075, Math.max(320, 1200 - i * 85), Math.max(0.05, 0.14 - i * 0.008));
      }
      // 締めの着地ドンッ
      const endOffset = 0.09 + hits * 0.065;
      playTone(78, endOffset, 0.26, "sine", 0.16);
      playNoiseHit(endOffset, 0.18, 260, 0.14);
    } else if (kind === "overtake") {
      // 首位逆転：勢いのある上昇ファンファーレ
      playTone(587.33, 0.0, 0.1, "sawtooth", 0.075);
      playTone(783.99, 0.08, 0.11, "sawtooth", 0.085);
      playTone(1174.66, 0.17, 0.28, "triangle", 0.16);
      playTone(880.0, 0.17, 0.26, "triangle", 0.09);
    } else if (kind === "reach") {
      // リーチ突入：緊張感のある高音ピン＋パルス
      playTone(987.77, 0.0, 0.12, "sine", 0.12);
      playTone(1318.51, 0.11, 0.24, "triangle", 0.13);
      playTone(196.0, 0.0, 0.28, "sine", 0.09);
    } else if (kind === "stadiumClear") {
      // クリア祝福：華やかなスタジアム和音ファンファーレ
      playTone(523.25, 0.0, 0.12, "triangle", 0.14);
      playTone(659.25, 0.09, 0.12, "triangle", 0.14);
      playTone(783.99, 0.18, 0.13, "triangle", 0.15);
      playTone(1046.5, 0.28, 0.52, "triangle", 0.17);
      playTone(1318.51, 0.34, 0.48, "triangle", 0.12);
      playTone(1567.98, 0.4, 0.46, "sine", 0.1);
    } else if (kind === "heartbeat") {
      // 終盤プレッシャー用の心臓鼓動「ドクン…」
      const vol = Math.min(0.18, 0.08 + intensity * 0.025);
      playTone(62, 0.0, 0.11, "sine", vol);
      playTone(48, 0.04, 0.12, "triangle", vol * 0.55);
      playTone(74, 0.16, 0.13, "sine", vol * 1.15);
      playTone(52, 0.19, 0.15, "triangle", vol * 0.6);
    } else if (kind === "failTaunt") {
      // 痛恨ミス時の煽りSE：ブロック崩壊音 ＋ バラエティ風「プァ〜プァ〜プァ〜ァァァ…」
      const hits = Math.min(9, Math.max(4, Math.round(intensity * 0.6)));
      playNoiseHit(0, 0.13, 880, 0.16);
      for (let i = 0; i < hits; i++) {
        const offset = 0.045 + i * 0.052;
        const pitch = Math.max(95, 380 - i * 32);
        playTone(pitch, offset, 0.08, "triangle", 0.075);
        playNoiseHit(offset, 0.06, Math.max(320, 1100 - i * 80), 0.09);
      }
      // サッド・トロンボーン降下（B♭3 → A3 → A♭3 → G3 揺れ）
      const base = 0.18;
      playTone(233.08, base, 0.24, "sawtooth", 0.075);
      playTone(220.0, base + 0.26, 0.24, "sawtooth", 0.075);
      playTone(207.65, base + 0.52, 0.24, "sawtooth", 0.078);
      // ラスト音はピッチが下がるガックリ感
      const ctx = getAudioContext();
      if (ctx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        const t0 = ctx.currentTime + base + 0.78;
        osc.frequency.setValueAtTime(196.0, t0);
        osc.frequency.exponentialRampToValueAtTime(164.81, t0 + 0.58);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(0.085, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.64);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.66);
      }
    }
  } catch {
    // 音声再生不可環境では無視
  }
}
