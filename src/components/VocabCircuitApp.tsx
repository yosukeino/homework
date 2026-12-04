"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Delete,
  Flame,
  Headphones,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import type { ClearSubmissionPayload, SubmitApiResponse } from "@/app/api/submit/route";
import { CHOICE_LETTERS } from "@/data/pronouns";
import { playSoundEffect } from "@/lib/sound";
import { playAudioUrl, playVocabAudio, stopSpeech } from "@/lib/speech";
import type {
  LiveAnswerEvent,
  LiveMissRecord,
  LiveQuestionSnapshot,
  LiveSessionPayload,
  LiveSessionStatus,
} from "@/types/live";
import type { VocabCourseDefinition, VocabItem } from "@/types/vocab";
import { ClearRankInfo, ClearScreen, SubmitStatus } from "./ClearScreen";
import { MiniRankingCard } from "./MiniRankingCard";
import { VocabWordListModal } from "./VocabWordListModal";

type ScreenPhase = "start" | "play" | "clear";
type AudioPreference = "on" | "off" | null;

interface LetterTile {
  uid: string;
  char: string;
}

type CircuitStep =
  | {
      kind: "speed-choice";
      stageNum: number;
      stageTitle: string;
      timeLimitSec: number;
      word: VocabItem;
      choices: string[];
    }
  | {
      kind: "pair-match";
      stageNum: number;
      stageTitle: string;
      roundNum: number;
      totalRounds: number;
      words: VocabItem[];
      leftOrder: VocabItem[];
      rightOrder: VocabItem[];
    }
  | {
      kind: "audio-choice";
      stageNum: number;
      stageTitle: string;
      timeLimitSec: number;
      word: VocabItem;
      choices: string[];
    }
  | {
      kind: "cloze-choice";
      stageNum: number;
      stageTitle: string;
      timeLimitSec: number;
      word: VocabItem;
      choices: string[];
    }
  | {
      kind: "tile-spell";
      stageNum: number;
      stageTitle: string;
      timeLimitSec: number;
      word: VocabItem;
      tiles: LetterTile[];
    }
  | {
      kind: "revenge-choice";
      stageNum: number;
      stageTitle: string;
      timeLimitSec: number;
      word: VocabItem;
      choices: string[];
    };

interface StepResult {
  isCorrect: boolean;
  isFast: boolean;
  timedOut: boolean;
  selectedLabel: string;
  correctLabel: string;
}

const STORAGE_AUDIO_KEY = "homework_vocab_audio_mode";
const DECOY_LETTERS = ["a", "e", "i", "o", "u", "r", "n", "t", "s", "l", "c", "m", "d", "p"];
const STAGE1_COUNT = 6;
const STAGE2_ROUNDS = 2; // 4ペア × 2 = 8語
const STAGE3_COUNT = 6; // 音声3 + 例文3
const STAGE4_COUNT = 3; // 文字タイル3語
const FAST_ANSWER_MS = 2500;

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatDateTimeJP(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatElapsed(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}分${rem}秒` : `${rem}秒`;
}

function generateSubmissionId(): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `CLR-${ts}-${rand}`;
}

function generateLiveSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `LIVE-${ts}-${rand}`;
}

function pickJaChoices(target: VocabItem, pool: VocabItem[]): string[] {
  const samePos = shuffleArray(pool.filter((w) => w.id !== target.id && w.pos === target.pos));
  const others = shuffleArray(pool.filter((w) => w.id !== target.id && w.pos !== target.pos));
  const distractors: string[] = [];

  for (const w of [...samePos, ...others]) {
    if (distractors.length >= 3) break;
    if (w.ja !== target.ja && !distractors.includes(w.ja)) {
      distractors.push(w.ja);
    }
  }
  return shuffleArray([target.ja, ...distractors]);
}

function pickClozeWordChoices(target: VocabItem, pool: VocabItem[]): string[] {
  const requiresConsonant = /\ba\s+$/.test(target.clozeBefore);
  const targetWord = target.clozeAnswer ?? target.word;
  const samePos = shuffleArray(
    pool.filter((w) => {
      if (w.id === target.id || w.pos !== target.pos) return false;
      if (requiresConsonant && /^[aeiou]/i.test(w.word)) return false;
      return true;
    })
  );
  const fallback = shuffleArray(pool.filter((w) => w.id !== target.id && w.pos === target.pos));
  const distractors: string[] = [];

  for (const w of [...samePos, ...fallback]) {
    if (distractors.length >= 3) break;
    if (w.word !== targetWord && !distractors.includes(w.word)) {
      distractors.push(w.word);
    }
  }
  return shuffleArray([targetWord, ...distractors]);
}

function buildTilesForVocab(word: string, seed: string): LetterTile[] {
  const letters = word.toLowerCase().split("");
  const decoyCount = word.length <= 5 ? 3 : 2;
  const decoys = shuffleArray(DECOY_LETTERS).slice(0, decoyCount);
  const chars = shuffleArray([...letters, ...decoys]);
  return chars.map((char, idx) => ({
    uid: `${seed}-${idx}-${char}`,
    char,
  }));
}

function buildCircuitQueue(pool: VocabItem[], includeAudioStage: boolean): CircuitStep[] {
  const shuffled = shuffleArray(pool);
  let cursor = 0;
  const take = (n: number): VocabItem[] => {
    const slice = shuffled.slice(cursor, cursor + n);
    cursor += n;
    return slice;
  };

  const steps: CircuitStep[] = [];

  // STAGE 1: スピード4択（6問）
  for (const w of take(STAGE1_COUNT)) {
    steps.push({
      kind: "speed-choice",
      stageNum: 1,
      stageTitle: "スピード4択",
      timeLimitSec: 6,
      word: w,
      choices: pickJaChoices(w, pool),
    });
  }

  // STAGE 2: ペアマッチ早消し（4組 × 2ラウンド = 8語）
  for (let r = 1; r <= STAGE2_ROUNDS; r++) {
    const group = take(4);
    steps.push({
      kind: "pair-match",
      stageNum: 2,
      stageTitle: "ペアマッチ早消し",
      roundNum: r,
      totalRounds: STAGE2_ROUNDS,
      words: group,
      leftOrder: shuffleArray(group),
      rightOrder: shuffleArray(group),
    });
  }

  // STAGE 3: 耳＆文脈チャレンジ（音声ONのときのみ有効）
  if (includeAudioStage) {
    const s3Words = take(STAGE3_COUNT);
    s3Words.forEach((w, idx) => {
      if (idx % 2 === 0) {
        steps.push({
          kind: "audio-choice",
          stageNum: 3,
          stageTitle: "耳＆文脈チャレンジ",
          timeLimitSec: 10,
          word: w,
          choices: pickJaChoices(w, pool),
        });
      } else {
        steps.push({
          kind: "cloze-choice",
          stageNum: 3,
          stageTitle: "耳＆文脈チャレンジ",
          timeLimitSec: 10,
          word: w,
          choices: pickClozeWordChoices(w, pool),
        });
      }
    });
  }

  // STAGE 4 (音なし時はSTAGE 3): 文字タイル仕上げ（4〜8文字を優先）
  const remainingPool = shuffled.slice(cursor);
  const tileFriendly = remainingPool.filter((w) => w.word.length >= 4 && w.word.length <= 8);
  const tileWords = (tileFriendly.length >= STAGE4_COUNT ? tileFriendly : remainingPool).slice(
    0,
    STAGE4_COUNT
  );

  const tileStageNum = includeAudioStage ? 4 : 3;
  tileWords.forEach((w, idx) => {
    steps.push({
      kind: "tile-spell",
      stageNum: tileStageNum,
      stageTitle: "文字タイル仕上げ",
      timeLimitSec: 15,
      word: w,
      tiles: buildTilesForVocab(w.word, `tile-${w.id}-${idx}-${Date.now()}`),
    });
  });

  return steps;
}

function getWordCountOfSteps(steps: CircuitStep[]): number {
  return steps.reduce((sum, s) => sum + (s.kind === "pair-match" ? s.words.length : 1), 0);
}

function makeLiveSnapshot(
  word: VocabItem,
  modeLabel: string,
  choices: string[],
  kind: CircuitStep["kind"]
): LiveQuestionSnapshot {
  const fullExample = `${word.clozeBefore}${word.clozeAnswer ?? word.word}${word.clozeAfter}`;
  if (kind === "cloze-choice") {
    return {
      id: word.id,
      category: modeLabel,
      badgeTone: "emerald",
      before: word.clozeBefore,
      after: word.clozeAfter,
      answer: word.clozeAnswer ?? word.word,
      ja: `${word.word}（${word.posLabel}）＝ ${word.ja} ／ ${word.exampleJa}`,
      choices,
      explanation: `例文：${fullExample}（${word.exampleJa}）`,
    };
  }
  if (kind === "tile-spell") {
    return {
      id: word.id,
      category: modeLabel,
      badgeTone: "ochre",
      before: `「${word.ja}」（${word.posLabel}）を英語で：`,
      after: "",
      answer: word.word,
      ja: `${word.word} ＝ ${word.ja}`,
      choices: [word.word],
      explanation: `例文：${fullExample}（${word.exampleJa}）`,
    };
  }
  return {
    id: word.id,
    category: modeLabel,
    badgeTone: kind === "audio-choice" ? "violet" : "blue",
    before:
      kind === "audio-choice"
        ? `🔊 音声リスニング「${word.word}」の意味は？ `
        : `「${word.word}」（${word.posLabel}）の意味は？ `,
    after: "",
    answer: word.ja,
    ja: `${word.word} ＝ ${word.ja}`,
    choices,
    explanation: `例文：${fullExample}（${word.exampleJa}）`,
  };
}

interface VocabCircuitAppProps {
  course: VocabCourseDefinition;
  isGasConfigured: boolean;
}

export function VocabCircuitApp({ course, isGasConfigured }: VocabCircuitAppProps) {
  const [screen, setScreen] = useState<ScreenPhase>("start");
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [studentName, setStudentName] = useState("");

  // 音設定（初回未選択時は null で確認カードを表示）
  const [audioPref, setAudioPref] = useState<AudioPreference>(null);
  const [audioError, setAudioError] = useState("");
  const [audioTestState, setAudioTestState] = useState<"idle" | "playing" | "done">("idle");
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [bestTimeSec, setBestTimeSec] = useState<number | null>(null);
  const [wordModalOpen, setWordModalOpen] = useState(false);

  const audioEnabled = audioPref === "on";

  // プレイ進行状態
  const [queue, setQueue] = useState<CircuitStep[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [isRevengePhase, setIsRevengePhase] = useState(false);
  const [revengeQueue, setRevengeQueue] = useState<VocabItem[]>([]);
  const [revengeStep, setRevengeStep] = useState<CircuitStep | null>(null);

  const [clearedWords, setClearedWords] = useState(0);
  const [plannedTotalWords, setPlannedTotalWords] = useState(23);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [missCount, setMissCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [fastCount, setFastCount] = useState(0);

  // 単一問題ステップ用
  const [stepAnswered, setStepAnswered] = useState(false);
  const [stepResult, setStepResult] = useState<StepResult | null>(null);
  const [timeLeftRatio, setTimeLeftRatio] = useState(1);
  const [timeLeftSec, setTimeLeftSec] = useState(0);

  // ペアマッチ用
  const [selectedLeftId, setSelectedLeftId] = useState<number | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<number | null>(null);
  const [matchedIds, setMatchedIds] = useState<number[]>([]);
  const [wrongPairIds, setWrongPairIds] = useState<{ left: number; right: number } | null>(null);

  // 文字タイル用
  const [pickedTiles, setPickedTiles] = useState<LetterTile[]>([]);

  // クリア画面状態
  const [clearRecord, setClearRecord] = useState<ClearSubmissionPayload | null>(null);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("sending");
  const [submitError, setSubmitError] = useState("");
  const [rankInfo, setRankInfo] = useState<ClearRankInfo | null>(null);
  const [wasPracticeRun, setWasPracticeRun] = useState(false);

  // Refs
  const startedAtRef = useRef<number>(0);
  const stepStartedAtRef = useRef<number>(0);
  const isSendingRef = useRef(false);
  const revengeMapRef = useRef<Map<number, VocabItem>>(new Map());
  const actionsRef = useRef<HTMLDivElement | null>(null);

  // 先生用 /live 同期 Refs
  const liveSessionIdRef = useRef("");
  const liveStartedIsoRef = useRef("");
  const liveStudentNameRef = useRef("");
  const liveBestStreakRef = useRef(0);
  const liveMissHistoryRef = useRef<LiveMissRecord[]>([]);
  const liveLastEventRef = useRef<LiveAnswerEvent | null>(null);

  const currentStep: CircuitStep | null = isRevengePhase
    ? revengeStep
    : queue[stepIdx] ?? null;

  useEffect(() => {
    try {
      const savedAudio = localStorage.getItem(STORAGE_AUDIO_KEY);
      if (savedAudio === "on" || savedAudio === "off") {
        setAudioPref(savedAudio);
      }
      const savedBest = parseInt(localStorage.getItem(course.storageKey) || "", 10);
      if (!Number.isNaN(savedBest) && savedBest > 0) {
        setBestTimeSec(savedBest);
      }
    } catch {
      // ignore
    }
  }, [course.storageKey]);

  const setAudioMode = useCallback(
    (mode: "on" | "off", playTestVoice = false) => {
      setAudioPref(mode);
      setAudioError("");
      try {
        localStorage.setItem(STORAGE_AUDIO_KEY, mode);
      } catch {
        // ignore
      }
      if (mode === "off") {
        setAudioTestState("idle");
        stopSpeech();
      } else if (playTestVoice) {
        setAudioTestState("playing");
        playAudioUrl("/audio/relm-test.mp3", {
          fallbackText: "Hi! I'm Relm, your English voice partner!",
          onEnd: () => setAudioTestState("done"),
        });
      } else {
        playSoundEffect("correct", true);
      }
    },
    []
  );

  const pushLiveUpdate = useCallback(
    (params: {
      status: LiveSessionStatus;
      streak: number;
      targetStreak: number;
      totalAnswered: number;
      missCount: number;
      currentQuestion: LiveQuestionSnapshot | null;
      lastEvent: LiveAnswerEvent | null;
      missHistory: LiveMissRecord[];
    }) => {
      const sessionId = liveSessionIdRef.current;
      const name = liveStudentNameRef.current;
      if (!sessionId || !name) return;

      if (params.streak > liveBestStreakRef.current) {
        liveBestStreakRef.current = params.streak;
      }

      const payload: LiveSessionPayload = {
        sessionId,
        unitSlug: course.slug,
        unitName: course.unitName,
        studentName: name,
        status: params.status,
        streak: params.streak,
        bestStreak: liveBestStreakRef.current,
        targetStreak: params.targetStreak,
        totalAnswered: params.totalAnswered,
        missCount: params.missCount,
        startedAtIso: liveStartedIsoRef.current,
        currentQuestion: params.currentQuestion,
        lastEvent: params.lastEvent,
        missHistory: params.missHistory,
      };

      void fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {
        // 実況送信失敗でも生徒の演習を止めない
      });
    },
    [course.slug, course.unitName]
  );

  const submitClearRecord = useCallback(async (record: ClearSubmissionPayload) => {
    if (isSendingRef.current) return;
    isSendingRef.current = true;
    setSubmitStatus("sending");
    setSubmitError("");

    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      });
      const data = (await res.json()) as SubmitApiResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `送信エラー (HTTP ${res.status})`);
      }
      if (typeof data.rank === "number" && typeof data.totalPlayers === "number") {
        setRankInfo({ rank: data.rank, totalPlayers: data.totalPlayers });
      }
      setSubmitStatus(data.demo ? "demo" : "ok");
    } catch (err) {
      setSubmitStatus("error");
      setSubmitError(
        err instanceof Error
          ? `${err.message} — 通信状況を確認して再送信してください。`
          : "送信に失敗しました。"
      );
    } finally {
      isSendingRef.current = false;
    }
  }, []);

  const finishCircuit = useCallback(
    (finalCleared: number, finalTotalAnswered: number, finalMissCount: number) => {
      stopSpeech();
      const finishedAt = new Date();
      const elapsedSeconds = Math.max(
        1,
        Math.round((finishedAt.getTime() - startedAtRef.current) / 1000)
      );

      const record: ClearSubmissionPayload = {
        submissionId: generateSubmissionId(),
        unitSlug: course.slug,
        studentName: liveStudentNameRef.current,
        unitName: course.unitName,
        targetStreak: finalCleared,
        totalAnswered: Math.max(finalCleared, finalTotalAnswered),
        missCount: finalMissCount,
        elapsedSeconds,
        elapsedText: formatElapsed(elapsedSeconds),
        clearedAtIso: finishedAt.toISOString(),
        clearedAtDisplay: formatDateTimeJP(finishedAt),
      };

      setClearRecord(record);
      setScreen("clear");
      window.scrollTo({ top: 0, behavior: "instant" });
      playSoundEffect("clear", audioEnabled);

      pushLiveUpdate({
        status: "cleared",
        streak: finalCleared,
        targetStreak: finalCleared,
        totalAnswered: finalTotalAnswered,
        missCount: finalMissCount,
        currentQuestion: null,
        lastEvent: liveLastEventRef.current,
        missHistory: liveMissHistoryRef.current,
      });

      if (timerEnabled) {
        setWasPracticeRun(false);
        setBestTimeSec((prev) => {
          if (prev !== null && prev <= elapsedSeconds) return prev;
          try {
            localStorage.setItem(course.storageKey, String(elapsedSeconds));
          } catch {
            // ignore
          }
          return elapsedSeconds;
        });
        void submitClearRecord(record);
      } else {
        setWasPracticeRun(true);
        setSubmitStatus("demo");
      }
    },
    [
      audioEnabled,
      course.slug,
      course.storageKey,
      course.unitName,
      pushLiveUpdate,
      submitClearRecord,
      timerEnabled,
    ]
  );

  // ステップ切替時の初期化＆音声自動読み上げ
  const prepareStepState = useCallback(
    (step: CircuitStep) => {
      setStepAnswered(false);
      setStepResult(null);
      setPickedTiles([]);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchedIds([]);
      setWrongPairIds(null);
      stepStartedAtRef.current = Date.now();

      if (step.kind !== "pair-match") {
        setTimeLeftRatio(1);
        setTimeLeftSec(step.timeLimitSec);
      }

      if (audioEnabled) {
        if (step.kind === "speed-choice" || step.kind === "audio-choice" || step.kind === "revenge-choice") {
          playVocabAudio(course.slug, step.word.word);
        }
      }
    },
    [audioEnabled, course.slug]
  );

  // プレイ中に音OFFにした場合、現在または後続のSTAGE 3（耳＆文脈）をスキップ
  const handleToggleAudioInPlay = useCallback(() => {
    const nextMode = audioEnabled ? "off" : "on";
    setAudioMode(nextMode);

    if (
      nextMode === "off" &&
      screen === "play" &&
      !isRevengePhase &&
      currentStep &&
      (currentStep.kind === "audio-choice" || currentStep.kind === "cloze-choice")
    ) {
      // 残りの耳＆文脈ステップを飛ばして次へ
      let nextIdx = stepIdx + 1;
      while (
        nextIdx < queue.length &&
        (queue[nextIdx].kind === "audio-choice" || queue[nextIdx].kind === "cloze-choice")
      ) {
        nextIdx += 1;
      }
      if (nextIdx < queue.length) {
        setStepIdx(nextIdx);
        prepareStepState(queue[nextIdx]);
      } else {
        // すでに最終ステージ終わりならリベンジ判定へ
        const revList = Array.from(revengeMapRef.current.values());
        if (revList.length === 0) {
          finishCircuit(clearedWords, totalAnswered, missCount);
        } else {
          setIsRevengePhase(true);
          setRevengeQueue(revList);
          const firstRev: CircuitStep = {
            kind: "revenge-choice",
            stageNum: 5,
            stageTitle: "リベンジ戦",
            timeLimitSec: 10,
            word: revList[0],
            choices: pickJaChoices(revList[0], course.words),
          };
          setRevengeStep(firstRev);
          prepareStepState(firstRev);
        }
      }
    }
  }, [
    audioEnabled,
    setAudioMode,
    screen,
    isRevengePhase,
    currentStep,
    stepIdx,
    queue,
    prepareStepState,
    finishCircuit,
    clearedWords,
    totalAnswered,
    missCount,
    course.words,
  ]);

  const startCircuit = useCallback(
    (name: string) => {
      const includeAudio = audioPref === "on";
      const freshQueue = buildCircuitQueue(course.words, includeAudio);
      const totalWords = getWordCountOfSteps(freshQueue);

      setStudentName(name);
      setQueue(freshQueue);
      setStepIdx(0);
      setIsRevengePhase(false);
      setRevengeQueue([]);
      setRevengeStep(null);
      setClearedWords(0);
      setPlannedTotalWords(totalWords);
      setTotalAnswered(0);
      setMissCount(0);
      setCombo(0);
      setFastCount(0);
      setClearRecord(null);
      setSubmitError("");
      setRankInfo(null);
      setWordModalOpen(false);
      revengeMapRef.current = new Map();

      startedAtRef.current = Date.now();
      liveSessionIdRef.current = generateLiveSessionId();
      liveStartedIsoRef.current = new Date().toISOString();
      liveStudentNameRef.current = name;
      liveBestStreakRef.current = 0;
      liveMissHistoryRef.current = [];
      liveLastEventRef.current = null;

      setScreen("play");
      window.scrollTo({ top: 0, behavior: "instant" });

      if (freshQueue[0]) {
        prepareStepState(freshQueue[0]);
        const firstSnap =
          freshQueue[0].kind === "pair-match"
            ? null
            : makeLiveSnapshot(
                freshQueue[0].word,
                `STAGE ${freshQueue[0].stageNum}・${freshQueue[0].stageTitle}`,
                freshQueue[0].kind === "tile-spell" ? [freshQueue[0].word.word] : freshQueue[0].choices,
                freshQueue[0].kind
              );
        pushLiveUpdate({
          status: "playing",
          streak: 0,
          targetStreak: totalWords,
          totalAnswered: 0,
          missCount: 0,
          currentQuestion: firstSnap,
          lastEvent: null,
          missHistory: [],
        });
      }
    },
    [audioPref, course.words, prepareStepState, pushLiveUpdate]
  );

  const handleStartSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    let hasErr = false;
    if (audioPref === null) {
      setAudioError("まず「音が出せるか」を選んでください。");
      hasErr = true;
    }
    if (!cleaned) {
      setNameError("提出確認のため、名前を入力してから開始してください。");
      hasErr = true;
    }
    if (hasErr) return;
    setNameError("");
    setAudioError("");
    startCircuit(cleaned);
  };

  // 単一ステップの回答確定処理（選択・タイル・タイムアウト共通）
  const finalizeSingleStep = useCallback(
    (
      step: Exclude<CircuitStep, { kind: "pair-match" }>,
      isCorrect: boolean,
      selectedLabel: string,
      timedOut: boolean
    ) => {
      if (stepAnswered) return;
      const elapsedMs = Date.now() - stepStartedAtRef.current;
      const isFast =
        isCorrect && !timedOut && step.kind !== "tile-spell" && elapsedMs <= FAST_ANSWER_MS;

      const correctLabel =
        step.kind === "cloze-choice"
          ? step.word.clozeAnswer ?? step.word.word
          : step.kind === "tile-spell"
            ? step.word.word
            : step.word.ja;

      setStepAnswered(true);
      setStepResult({
        isCorrect,
        isFast,
        timedOut,
        selectedLabel,
        correctLabel,
      });

      const nextTotalAnswered = totalAnswered + 1;
      setTotalAnswered(nextTotalAnswered);

      const modeLabel = isRevengePhase
        ? "FINAL・リベンジ戦"
        : `STAGE ${step.stageNum}・${step.stageTitle}`;
      const snapshot = makeLiveSnapshot(
        step.word,
        modeLabel,
        step.kind === "tile-spell" ? [step.word.word] : step.choices,
        step.kind
      );
      const answeredAtIso = new Date().toISOString();

      if (isCorrect) {
        const nextCleared = isRevengePhase ? clearedWords : clearedWords + 1;
        const nextCombo = combo + 1;
        if (!isRevengePhase) setClearedWords(nextCleared);
        setCombo(nextCombo);
        if (isFast) setFastCount((f) => f + 1);

        playSoundEffect(nextCombo % 5 === 0 ? "combo" : "correct", audioEnabled);
        if (audioEnabled && (step.kind === "cloze-choice" || step.kind === "tile-spell")) {
          playVocabAudio(course.slug, step.word.word);
        }

        const ev: LiveAnswerEvent = {
          isCorrect: true,
          selectedWord: selectedLabel,
          lostStreak: 0,
          answeredAtIso,
          questionNumber: nextTotalAnswered,
          question: snapshot,
        };
        liveLastEventRef.current = ev;

        pushLiveUpdate({
          status: "correct",
          streak: nextCleared,
          targetStreak: plannedTotalWords,
          totalAnswered: nextTotalAnswered,
          missCount,
          currentQuestion: snapshot,
          lastEvent: ev,
          missHistory: liveMissHistoryRef.current,
        });
      } else {
        const nextMiss = missCount + 1;
        const lost = combo;
        setMissCount(nextMiss);
        setCombo(0);

        if (!isRevengePhase) {
          revengeMapRef.current.set(step.word.id, step.word);
        }

        playSoundEffect("wrong", audioEnabled);
        if (audioEnabled) {
          playVocabAudio(course.slug, step.word.word);
        }

        const displayPicked = timedOut ? "（時間切れ）" : selectedLabel;
        const ev: LiveAnswerEvent = {
          isCorrect: false,
          selectedWord: displayPicked,
          lostStreak: lost,
          answeredAtIso,
          questionNumber: nextTotalAnswered,
          question: snapshot,
        };
        liveLastEventRef.current = ev;

        const missRec: LiveMissRecord = {
          questionNumber: nextTotalAnswered,
          selectedWord: displayPicked,
          lostStreak: lost,
          missedAtIso: answeredAtIso,
          question: snapshot,
        };
        const updatedMisses = [missRec, ...liveMissHistoryRef.current].slice(0, 50);
        liveMissHistoryRef.current = updatedMisses;

        pushLiveUpdate({
          status: "wrong",
          streak: clearedWords,
          targetStreak: plannedTotalWords,
          totalAnswered: nextTotalAnswered,
          missCount: nextMiss,
          currentQuestion: snapshot,
          lastEvent: ev,
          missHistory: updatedMisses,
        });
      }
    },
    [
      stepAnswered,
      totalAnswered,
      isRevengePhase,
      clearedWords,
      combo,
      audioEnabled,
      course.slug,
      plannedTotalWords,
      missCount,
      pushLiveUpdate,
    ]
  );

  // 制限時間タイマー
  useEffect(() => {
    if (
      screen !== "play" ||
      !timerEnabled ||
      stepAnswered ||
      !currentStep ||
      currentStep.kind === "pair-match"
    ) {
      return;
    }

    const limitMs = currentStep.timeLimitSec * 1000;
    const interval = setInterval(() => {
      const elapsed = Date.now() - stepStartedAtRef.current;
      const remainMs = Math.max(0, limitMs - elapsed);
      setTimeLeftRatio(remainMs / limitMs);
      setTimeLeftSec(Math.ceil(remainMs / 1000));

      if (remainMs <= 0) {
        clearInterval(interval);
        finalizeSingleStep(currentStep, false, "（時間切れ）", true);
      }
    }, 60);

    return () => clearInterval(interval);
  }, [screen, timerEnabled, stepAnswered, currentStep, finalizeSingleStep]);

  // 解答後、次へボタンへ軽くスクロール
  useEffect(() => {
    if (stepAnswered && actionsRef.current) {
      const t = setTimeout(() => {
        actionsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 90);
      return () => clearTimeout(t);
    }
  }, [stepAnswered]);

  // 次のステップへ進む
  const advanceStep = useCallback(() => {
    stopSpeech();

    if (isRevengePhase) {
      if (!stepResult) return;
      const remaining = [...revengeQueue];
      const currentWord = remaining.shift();
      if (!stepResult.isCorrect && currentWord) {
        remaining.push(currentWord);
      }

      if (remaining.length === 0) {
        finishCircuit(plannedTotalWords, totalAnswered, missCount);
        return;
      }

      const nextWord = remaining[0];
      const nextRevStep: CircuitStep = {
        kind: "revenge-choice",
        stageNum: 5,
        stageTitle: "リベンジ戦",
        timeLimitSec: 10,
        word: nextWord,
        choices: pickJaChoices(nextWord, course.words),
      };
      setRevengeQueue(remaining);
      setRevengeStep(nextRevStep);
      prepareStepState(nextRevStep);

      pushLiveUpdate({
        status: "playing",
        streak: clearedWords,
        targetStreak: plannedTotalWords,
        totalAnswered,
        missCount,
        currentQuestion: makeLiveSnapshot(
          nextWord,
          "FINAL・リベンジ戦",
          nextRevStep.choices,
          "revenge-choice"
        ),
        lastEvent: liveLastEventRef.current,
        missHistory: liveMissHistoryRef.current,
      });
      return;
    }

    // 通常ステージ進行（音OFFなら耳＆文脈をスキップ）
    let nextIdx = stepIdx + 1;
    if (!audioEnabled) {
      while (
        nextIdx < queue.length &&
        (queue[nextIdx].kind === "audio-choice" || queue[nextIdx].kind === "cloze-choice")
      ) {
        nextIdx += 1;
      }
    }

    if (nextIdx < queue.length) {
      const nextStep = queue[nextIdx];
      setStepIdx(nextIdx);
      prepareStepState(nextStep);

      const snap =
        nextStep.kind === "pair-match"
          ? null
          : makeLiveSnapshot(
              nextStep.word,
              `STAGE ${nextStep.stageNum}・${nextStep.stageTitle}`,
              nextStep.kind === "tile-spell" ? [nextStep.word.word] : nextStep.choices,
              nextStep.kind
            );

      pushLiveUpdate({
        status: "playing",
        streak: clearedWords,
        targetStreak: plannedTotalWords,
        totalAnswered,
        missCount,
        currentQuestion: snap,
        lastEvent: liveLastEventRef.current,
        missHistory: liveMissHistoryRef.current,
      });
      return;
    }

    // メインステージ完了 → リベンジ戦判定
    const revList = Array.from(revengeMapRef.current.values());
    if (revList.length === 0) {
      finishCircuit(clearedWords, totalAnswered, missCount);
      return;
    }

    setIsRevengePhase(true);
    setRevengeQueue(revList);
    const firstRev: CircuitStep = {
      kind: "revenge-choice",
      stageNum: 5,
      stageTitle: "リベンジ戦",
      timeLimitSec: 10,
      word: revList[0],
      choices: pickJaChoices(revList[0], course.words),
    };
    setRevengeStep(firstRev);
    prepareStepState(firstRev);

    pushLiveUpdate({
      status: "playing",
      streak: clearedWords,
      targetStreak: plannedTotalWords,
      totalAnswered,
      missCount,
      currentQuestion: makeLiveSnapshot(
        revList[0],
        "FINAL・リベンジ戦",
        firstRev.choices,
        "revenge-choice"
      ),
      lastEvent: liveLastEventRef.current,
      missHistory: liveMissHistoryRef.current,
    });
  }, [
    isRevengePhase,
    stepResult,
    revengeQueue,
    finishCircuit,
    plannedTotalWords,
    totalAnswered,
    missCount,
    course.words,
    prepareStepState,
    pushLiveUpdate,
    clearedWords,
    stepIdx,
    audioEnabled,
    queue,
  ]);

  // 4択選択ハンドラ
  const handleSelectChoice = useCallback(
    (choiceIdx: number) => {
      if (
        !currentStep ||
        stepAnswered ||
        currentStep.kind === "pair-match" ||
        currentStep.kind === "tile-spell"
      ) {
        return;
      }
      const picked = currentStep.choices[choiceIdx];
      if (!picked) return;

      const expected =
        currentStep.kind === "cloze-choice"
          ? currentStep.word.clozeAnswer ?? currentStep.word.word
          : currentStep.word.ja;
      finalizeSingleStep(currentStep, picked === expected, picked, false);
    },
    [currentStep, stepAnswered, finalizeSingleStep]
  );

  // 文字タイル選択ハンドラ
  const handlePickTile = useCallback(
    (tile: LetterTile) => {
      if (!currentStep || currentStep.kind !== "tile-spell" || stepAnswered) return;
      if (pickedTiles.some((t) => t.uid === tile.uid)) return;

      const nextPicked = [...pickedTiles, tile];
      setPickedTiles(nextPicked);

      const targetWord = currentStep.word.word.toLowerCase();
      if (nextPicked.length >= targetWord.length) {
        const built = nextPicked.map((t) => t.char).join("");
        finalizeSingleStep(currentStep, built === targetWord, built, false);
      }
    },
    [currentStep, stepAnswered, pickedTiles, finalizeSingleStep]
  );

  // ペアマッチのペア判定
  const checkPairSelection = useCallback(
    (leftId: number, rightId: number) => {
      if (!currentStep || currentStep.kind !== "pair-match") return;
      const leftWord = currentStep.words.find((w) => w.id === leftId);
      const rightWord = currentStep.words.find((w) => w.id === rightId);
      if (!leftWord || !rightWord) return;

      const nextTotalAnswered = totalAnswered + 1;
      setTotalAnswered(nextTotalAnswered);

      if (leftId === rightId) {
        const nextMatched = [...matchedIds, leftId];
        const nextCleared = clearedWords + 1;
        const nextCombo = combo + 1;
        setMatchedIds(nextMatched);
        setClearedWords(nextCleared);
        setCombo(nextCombo);
        setSelectedLeftId(null);
        setSelectedRightId(null);
        setWrongPairIds(null);

        playSoundEffect("correct", audioEnabled);
        if (audioEnabled) {
          playVocabAudio(course.slug, leftWord.word);
        }

        pushLiveUpdate({
          status: "correct",
          streak: nextCleared,
          targetStreak: plannedTotalWords,
          totalAnswered: nextTotalAnswered,
          missCount,
          currentQuestion: makeLiveSnapshot(
            leftWord,
            "STAGE 2・ペアマッチ早消し",
            currentStep.words.map((w) => w.ja),
            "speed-choice"
          ),
          lastEvent: liveLastEventRef.current,
          missHistory: liveMissHistoryRef.current,
        });

        if (nextMatched.length >= currentStep.words.length) {
          setTimeout(() => {
            advanceStep();
          }, 520);
        }
      } else {
        const nextMiss = missCount + 1;
        setMissCount(nextMiss);
        setCombo(0);
        setWrongPairIds({ left: leftId, right: rightId });
        revengeMapRef.current.set(leftWord.id, leftWord);

        playSoundEffect("wrong", audioEnabled);

        const snapshot = makeLiveSnapshot(
          leftWord,
          "STAGE 2・ペアマッチ早消し",
          currentStep.words.map((w) => w.ja),
          "speed-choice"
        );
        const nowIso = new Date().toISOString();
        const ev: LiveAnswerEvent = {
          isCorrect: false,
          selectedWord: rightWord.ja,
          lostStreak: combo,
          answeredAtIso: nowIso,
          questionNumber: nextTotalAnswered,
          question: snapshot,
        };
        liveLastEventRef.current = ev;
        const missRec: LiveMissRecord = {
          questionNumber: nextTotalAnswered,
          selectedWord: rightWord.ja,
          lostStreak: combo,
          missedAtIso: nowIso,
          question: snapshot,
        };
        const updatedMisses = [missRec, ...liveMissHistoryRef.current].slice(0, 50);
        liveMissHistoryRef.current = updatedMisses;

        pushLiveUpdate({
          status: "wrong",
          streak: clearedWords,
          targetStreak: plannedTotalWords,
          totalAnswered: nextTotalAnswered,
          missCount: nextMiss,
          currentQuestion: snapshot,
          lastEvent: ev,
          missHistory: updatedMisses,
        });

        setTimeout(() => {
          setSelectedLeftId(null);
          setSelectedRightId(null);
          setWrongPairIds(null);
        }, 420);
      }
    },
    [
      currentStep,
      totalAnswered,
      matchedIds,
      clearedWords,
      combo,
      audioEnabled,
      course.slug,
      plannedTotalWords,
      missCount,
      pushLiveUpdate,
      advanceStep,
    ]
  );

  const handleTapLeft = (wordId: number) => {
    if (matchedIds.includes(wordId) || wrongPairIds) return;
    if (selectedRightId !== null) {
      checkPairSelection(wordId, selectedRightId);
    } else {
      setSelectedLeftId((prev) => (prev === wordId ? null : wordId));
    }
  };

  const handleTapRight = (wordId: number) => {
    if (matchedIds.includes(wordId) || wrongPairIds) return;
    if (selectedLeftId !== null) {
      checkPairSelection(selectedLeftId, wordId);
    } else {
      setSelectedRightId((prev) => (prev === wordId ? null : wordId));
    }
  };

  // キーボード操作（4択: A-D / 1-4、Enterで次へ）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (wordModalOpen || screen !== "play" || !currentStep) return;

      if (stepAnswered && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        advanceStep();
        return;
      }

      if (
        !stepAnswered &&
        (currentStep.kind === "speed-choice" ||
          currentStep.kind === "audio-choice" ||
          currentStep.kind === "cloze-choice" ||
          currentStep.kind === "revenge-choice")
      ) {
        const upper = e.key.toUpperCase();
        const letterIdx = CHOICE_LETTERS.indexOf(upper as (typeof CHOICE_LETTERS)[number]);
        if (letterIdx !== -1 && letterIdx < 4) {
          e.preventDefault();
          handleSelectChoice(letterIdx);
          return;
        }
        if (e.key >= "1" && e.key <= "4") {
          e.preventDefault();
          handleSelectChoice(parseInt(e.key, 10) - 1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [wordModalOpen, screen, currentStep, stepAnswered, advanceStep, handleSelectChoice]);

  const handleRequestExit = () => {
    if (clearedWords > 0) {
      const ok = window.confirm(
        "途中の記録はリセットされますが、スタート画面に戻りますか？"
      );
      if (!ok) return;
    }
    stopSpeech();
    setScreen("start");
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const stagePreviewItems = useMemo(() => {
    const audioOn = audioPref !== "off";
    return [
      { label: "STAGE 1", name: "スピード4択", meta: "6問・6秒", enabled: true },
      { label: "STAGE 2", name: "ペアマッチ早消し", meta: "4組×2回", enabled: true },
      {
        label: "STAGE 3",
        name: "耳＆文脈チャレンジ",
        meta: audioOn ? "音声＋例文 6問" : "音なしのためOFF",
        enabled: audioOn,
      },
      {
        label: audioOn ? "STAGE 4" : "STAGE 3",
        name: "文字タイル仕上げ",
        meta: "3問・タップ組立",
        enabled: true,
      },
      { label: "FINAL", name: "リベンジ戦", meta: "ミス語を全撃破", enabled: true },
    ];
  }, [audioPref]);

  const estimatedTotalWords = audioPref === "off" ? STAGE1_COUNT + STAGE2_ROUNDS * 4 + STAGE4_COUNT : STAGE1_COUNT + STAGE2_ROUNDS * 4 + STAGE3_COUNT + STAGE4_COUNT;

  return (
    <main className="app-shell">
      <AnimatePresence mode="wait">
        {/* ================= START SCREEN ================= */}
        {screen === "start" && (
          <motion.section
            key="vocab-start"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24 }}
          >
            <div className="top-strip">
              <div className="top-strip-left">
                <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
                  <ArrowLeft size={14} />
                  <span>単元一覧</span>
                </Link>
                <span className="unit-dot" aria-hidden="true" />
                <span>{course.grade}</span>
                <span aria-hidden="true">/</span>
                <span className="font-mono">{course.eikenLevel}</span>
              </div>

              {audioPref !== null && (
                <button
                  type="button"
                  className="ghost-toggle"
                  onClick={() => setAudioMode(audioEnabled ? "off" : "on")}
                >
                  {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  <span>{audioEnabled ? "音ON（耳＆文脈あり）" : "音なし（耳＆文脈OFF）"}</span>
                </button>
              )}
            </div>

            <div className="sheet start-sheet">
              <div className="start-header">
                <div>
                  <div className="eyebrow font-en">{course.eyebrow}</div>
                  <h1 className="start-title">{course.title}</h1>
                  <p className="start-lead">{course.lead}</p>
                </div>

                <div className="target-monogram">
                  <span className="target-monogram-num font-mono">{estimatedTotalWords}</span>
                  <span className="target-monogram-label">語サーキット＋リベンジ</span>
                </div>
              </div>

              <div className="start-body">
                {/* 音が出せるかの確認ブロック（初回は目立つカード、設定後はいつでも切替可） */}
                <div className={`vocab-audio-check${audioError ? " is-error" : ""}`}>
                  <div className="vocab-audio-check-head">
                    <Headphones size={16} color="var(--brand)" />
                    <span>今、音を出せる環境ですか？</span>
                    <span className="vocab-audio-hint">
                      （あとから上部のボタンでいつでも切替できます）
                    </span>
                  </div>

                  <div className="vocab-audio-options">
                    <button
                      type="button"
                      className={`vocab-audio-card${audioPref === "on" ? " is-selected" : ""}`}
                      onClick={() => setAudioMode("on", true)}
                    >
                      <Volume2 size={18} />
                      <div>
                        <strong>音を出せる（フルコース）</strong>
                        <span>ネイティブ音声＋「耳＆文脈チャレンジ」あり（全23語）</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`vocab-audio-card${audioPref === "off" ? " is-selected" : ""}`}
                      onClick={() => setAudioMode("off")}
                    >
                      <VolumeX size={18} />
                      <div>
                        <strong>音を出せない（サイレント）</strong>
                        <span>音声オフ・「耳＆文脈チャレンジ」を自動でスキップ（全17語）</span>
                      </div>
                    </button>
                  </div>

                  {audioPref === "on" && (
                    <div className="vocab-audio-test-bar">
                      <span>
                        {audioTestState === "playing"
                          ? "♪ 音声担当 Relm がお話し中… きちんと聞こえていますか？"
                          : audioTestState === "done"
                            ? "♪ Relm の音声テスト完了！聞こえたらそのままスタートしよう"
                            : "音声担当 Relm のネイティブ音声ON（テスト再生できます）"}
                      </span>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        {audioTestState === "playing" ? (
                          <button
                            type="button"
                            className="ghost-toggle"
                            onClick={() => {
                              stopSpeech();
                              setAudioTestState("done");
                            }}
                          >
                            <VolumeX size={13} />
                            <span>停止</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ghost-toggle"
                            onClick={() => setAudioMode("on", true)}
                          >
                            <Volume2 size={13} />
                            <span>Relm の声をテスト再生</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {audioError && (
                    <p className="error-msg" role="alert" style={{ marginTop: 8 }}>
                      {audioError}
                    </p>
                  )}
                </div>

                {/* サーキット構成プレビュー */}
                <div className="vocab-circuit-map">
                  {stagePreviewItems.map((st) => (
                    <div
                      key={st.name}
                      className={`vocab-circuit-node${!st.enabled ? " is-disabled" : ""}`}
                    >
                      <span className="vocab-node-kicker font-mono">{st.label}</span>
                      <strong className="vocab-node-name">{st.name}</strong>
                      <span className="vocab-node-meta">{st.meta}</span>
                    </div>
                  ))}
                </div>

                {/* タイマー設定 */}
                <div className="vocab-timer-row">
                  <span className="vocab-timer-label">
                    <Clock size={14} />
                    <span>制限時間</span>
                  </span>
                  <div className="vocab-timer-pills">
                    <button
                      type="button"
                      className={`vocab-filter-pill${timerEnabled ? " is-active" : ""}`}
                      onClick={() => setTimerEnabled(true)}
                    >
                      あり（通常・ランキング対象）
                    </button>
                    <button
                      type="button"
                      className={`vocab-filter-pill${!timerEnabled ? " is-active" : ""}`}
                      onClick={() => setTimerEnabled(false)}
                    >
                      なし（じっくり練習）
                    </button>
                  </div>
                </div>

                {/* 氏名入力＆開始 */}
                <form className="entry-form" onSubmit={handleStartSubmit} noValidate>
                  <div>
                    <div className="field-head">
                      <label htmlFor="vocab-student-name" className="field-label">
                        氏名
                      </label>
                      <span className="field-note">提出確認・ランキング・先生実況に使います</span>
                    </div>

                    <div className="name-row">
                      <input
                        id="vocab-student-name"
                        type="text"
                        className={`name-input${nameError ? " input-error" : ""}`}
                        maxLength={30}
                        placeholder="例：山田 太郎"
                        autoComplete="name"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (e.target.value.trim()) setNameError("");
                        }}
                      />
                      <button type="submit" className="btn-ink">
                        <span>サーキット開始</span>
                        <ArrowRight size={17} />
                      </button>
                    </div>

                    <p className="error-msg" role="alert">
                      {nameError}
                    </p>
                  </div>
                </form>

                {/* 下部フッター */}
                <div className="start-footer">
                  <button
                    type="button"
                    className="btn-paper-outline"
                    onClick={() => setWordModalOpen(true)}
                  >
                    <BookOpen size={15} />
                    <span>出題100語リストを確認する</span>
                  </button>

                  <div className="record-stat">
                    <span>この端末の最速クリア</span>
                    <strong className="font-mono">
                      {bestTimeSec !== null ? formatElapsed(bestTimeSec) : "--"}
                    </strong>
                  </div>
                </div>

                {!isGasConfigured && (
                  <div className="demo-notice">
                    テストモードで動作中（Supabase / GAS の環境変数未設定）
                  </div>
                )}

                <MiniRankingCard unitSlug={course.slug} />
              </div>
            </div>
          </motion.section>
        )}

        {/* ================= PLAY SCREEN ================= */}
        {screen === "play" && currentStep && (
          <motion.section
            key="vocab-play"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {/* ヘッダー＆進行ゲージ */}
            <header className="play-header">
              <div className="play-topbar">
                <div className="play-topbar-left">
                  <button
                    type="button"
                    className="ghost-toggle"
                    onClick={handleRequestExit}
                    title="スタート画面へ戻る"
                  >
                    <ArrowLeft size={14} />
                    <span>終了</span>
                  </button>
                  <span className="player-tag">{studentName}</span>
                </div>

                <div className="play-topbar-right">
                  <button
                    type="button"
                    className="ghost-toggle"
                    onClick={handleToggleAudioInPlay}
                    title="音声と耳＆文脈チャレンジのON/OFFを切り替えます"
                  >
                    {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                    <span>{audioEnabled ? "音ON" : "音OFF"}</span>
                  </button>

                  <div className={`streak-readout${isRevengePhase ? " is-reach" : ""}`}>
                    <span className="streak-readout-label font-mono">
                      {isRevengePhase ? "REVENGE" : "PROGRESS"}
                    </span>
                    <span className="streak-readout-num font-mono">
                      {isRevengePhase
                        ? `残${revengeQueue.length}`
                        : String(clearedWords).padStart(2, "0")}
                    </span>
                    {!isRevengePhase && (
                      <span className="streak-readout-total font-mono">
                        / {plannedTotalWords}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="streak-track-wrap">
                <div className="vocab-progress-bar">
                  <motion.div
                    className={`vocab-progress-fill${isRevengePhase ? " is-revenge" : ""}`}
                    animate={{
                      width: `${Math.min(
                        100,
                        Math.round((clearedWords / Math.max(1, plannedTotalWords)) * 100)
                      )}%`,
                    }}
                    transition={{ duration: 0.24 }}
                  />
                </div>

                <div className="streak-meta">
                  <span className="streak-meta-status">
                    {isRevengePhase
                      ? `FINAL リベンジ戦 — 残り ${revengeQueue.length} 語を全撃破でクリア`
                      : `STAGE ${currentStep.stageNum}：${currentStep.stageTitle}`}
                  </span>
                  <span className="font-mono">
                    {combo >= 2 && `🔥${combo}連続 / `}
                    ⚡即答 {fastCount} / ミス {missCount}
                  </span>
                </div>
              </div>
            </header>

            {/* メイン問題カード */}
            <AnimatePresence mode="wait">
              <motion.article
                key={`${isRevengePhase ? "rev" : "main"}-${stepIdx}-${
                  currentStep.kind === "pair-match"
                    ? `pair-${currentStep.roundNum}`
                    : currentStep.word.id
                }-${revengeQueue.length}`}
                className={`sheet question-stage${
                  stepAnswered && stepResult
                    ? stepResult.isCorrect
                      ? " state-correct"
                      : " state-wrong"
                    : ""
                }`}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.18 }}
              >
                {/* ステージヘッダー */}
                <div className="stage-head">
                  <span
                    className={`stage-kicker${
                      isRevengePhase ? " is-reach" : currentStep.stageNum >= 3 ? " is-hot" : ""
                    }`}
                  >
                    {isRevengePhase
                      ? `FINAL / リベンジ戦（残り ${revengeQueue.length} 語）`
                      : `STAGE ${currentStep.stageNum} / ${currentStep.stageTitle}`}
                  </span>

                  {currentStep.kind !== "pair-match" && timerEnabled && !stepAnswered && (
                    <span
                      className={`vocab-timer-badge font-mono${
                        timeLeftSec <= 2 ? " is-urgent" : ""
                      }`}
                    >
                      <Clock size={12} />
                      <span>残り {timeLeftSec}秒</span>
                    </span>
                  )}
                </div>

                {/* 制限時間バー */}
                {currentStep.kind !== "pair-match" && timerEnabled && (
                  <div className="vocab-countdown-track" aria-hidden="true">
                    <div
                      className={`vocab-countdown-fill${
                        timeLeftRatio < 0.3 ? " is-urgent" : ""
                      }`}
                      style={{
                        width: `${stepAnswered ? 0 : Math.round(timeLeftRatio * 100)}%`,
                      }}
                    />
                  </div>
                )}

                {/* === MODE A: ペアマッチ早消し === */}
                {currentStep.kind === "pair-match" && (
                  <div className="vocab-pair-stage">
                    <div className="vocab-pair-head">
                      <p className="vocab-pair-instruction">
                        英語と日本語のペアをタップして全部消そう！（ラウンド {currentStep.roundNum} /{" "}
                        {currentStep.totalRounds}）
                      </p>
                    </div>

                    <div className="vocab-pair-grid">
                      <div className="vocab-pair-col">
                        {currentStep.leftOrder.map((item) => {
                          const isMatched = matchedIds.includes(item.id);
                          const isSelected = selectedLeftId === item.id;
                          const isWrong = wrongPairIds?.left === item.id;
                          return (
                            <motion.button
                              key={`L-${item.id}`}
                              type="button"
                              disabled={isMatched}
                              animate={isWrong ? { x: [0, -6, 6, -4, 4, 0] } : {}}
                              transition={{ duration: 0.3 }}
                              className={`vocab-pair-btn is-en${
                                isMatched
                                  ? " is-matched"
                                  : isWrong
                                    ? " is-wrong"
                                    : isSelected
                                      ? " is-selected"
                                      : ""
                              }`}
                              onClick={() => handleTapLeft(item.id)}
                            >
                              <span className="font-en">{item.word}</span>
                              {isMatched && <Check size={15} />}
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="vocab-pair-col">
                        {currentStep.rightOrder.map((item) => {
                          const isMatched = matchedIds.includes(item.id);
                          const isSelected = selectedRightId === item.id;
                          const isWrong = wrongPairIds?.right === item.id;
                          return (
                            <motion.button
                              key={`R-${item.id}`}
                              type="button"
                              disabled={isMatched}
                              animate={isWrong ? { x: [0, -6, 6, -4, 4, 0] } : {}}
                              transition={{ duration: 0.3 }}
                              className={`vocab-pair-btn is-ja${
                                isMatched
                                  ? " is-matched"
                                  : isWrong
                                    ? " is-wrong"
                                    : isSelected
                                      ? " is-selected"
                                      : ""
                              }`}
                              onClick={() => handleTapRight(item.id)}
                            >
                              <span>{item.ja}</span>
                              {isMatched && <Check size={15} />}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* === MODE B: スピード4択 / 音声4択 / 例文穴埋め / リベンジ4択 === */}
                {(currentStep.kind === "speed-choice" ||
                  currentStep.kind === "audio-choice" ||
                  currentStep.kind === "cloze-choice" ||
                  currentStep.kind === "revenge-choice") && (
                  <>
                    <div className="prompt-area">
                      {currentStep.kind === "audio-choice" ? (
                        <div className="vocab-audio-prompt">
                          <button
                            type="button"
                            className="vocab-big-speaker-btn"
                            onClick={() => playVocabAudio(course.slug, currentStep.word.word)}
                          >
                            <Volume2 size={28} />
                            <span>
                              {stepAnswered
                                ? currentStep.word.word
                                : "音声をもういちど聞く"}
                            </span>
                          </button>
                          <p className="vocab-prompt-sub">
                            聞こえた英単語の意味を選んでください（{currentStep.word.posLabel}）
                          </p>
                        </div>
                      ) : currentStep.kind === "cloze-choice" ? (
                        <div>
                          <div className="en-sentence">
                            <span>{currentStep.word.clozeBefore}</span>
                            <span
                              className={`blank-slot${
                                stepAnswered && stepResult
                                  ? stepResult.isCorrect
                                    ? " is-correct"
                                    : " is-wrong"
                                  : ""
                              }`}
                            >
                              {stepAnswered
                                ? currentStep.word.clozeAnswer ?? currentStep.word.word
                                : "\u00A0"}
                            </span>
                            <span>{currentStep.word.clozeAfter}</span>
                          </div>
                          <p className="vocab-prompt-sub">
                            文脈に合う英単語を選んでください（{currentStep.word.posLabel}）
                          </p>
                        </div>
                      ) : (
                        <div className="vocab-word-hero">
                          <div className="vocab-word-hero-row">
                            <span className="vocab-pos-badge">{currentStep.word.posLabel}</span>
                            {audioEnabled && (
                              <button
                                type="button"
                                className="ghost-toggle"
                                onClick={() =>
                                  playVocabAudio(course.slug, currentStep.word.word)
                                }
                              >
                                <Volume2 size={14} />
                                <span>発音を聞く</span>
                              </button>
                            )}
                          </div>
                          <div className="vocab-big-word font-en">{currentStep.word.word}</div>
                        </div>
                      )}
                    </div>

                    <div
                      className="choices-grid choices-grid-wide"
                      role="group"
                      aria-label="選択肢"
                    >
                      {currentStep.choices.map((choice, idx) => {
                        let btnClass = "choice-key";
                        const expected =
                          currentStep.kind === "cloze-choice"
                            ? currentStep.word.clozeAnswer ?? currentStep.word.word
                            : currentStep.word.ja;

                        if (stepAnswered && stepResult) {
                          const isPicked = stepResult.selectedLabel === choice;
                          const isAnswer = choice === expected;
                          if (isPicked && stepResult.isCorrect) {
                            btnClass += " state-correct-picked";
                          } else if (isPicked && !stepResult.isCorrect) {
                            btnClass += " state-wrong-picked";
                          } else if (isAnswer && !stepResult.isCorrect) {
                            btnClass += " state-correct-hint";
                          } else {
                            btnClass += " locked-neutral";
                          }
                        }

                        return (
                          <button
                            key={`${isRevengePhase ? "rev" : "main"}-${stepIdx}-${idx}-${choice}`}
                            type="button"
                            className={btnClass}
                            disabled={stepAnswered}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              handleSelectChoice(idx);
                            }}
                          >
                            <span className="keycap">{CHOICE_LETTERS[idx]}</span>
                            <span className="choice-text">{choice}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* === MODE C: 文字タイル仕上げ === */}
                {currentStep.kind === "tile-spell" && (
                  <div className="vocab-tile-stage">
                    <div className="vocab-tile-prompt">
                      <span className="vocab-pos-badge">{currentStep.word.posLabel}</span>
                      <div className="vocab-tile-ja">{currentStep.word.ja}</div>
                      <p className="vocab-prompt-sub">
                        ヒント：最初の文字{" "}
                        <strong className="font-en">{currentStep.word.word[0]}</strong>{" "}
                        から順にタイルをタップしよう（全 {currentStep.word.word.length} 文字）
                      </p>
                    </div>

                    {/* スロット表示 */}
                    <div className="vocab-slots-row">
                      {Array.from({ length: currentStep.word.word.length }).map((_, idx) => {
                        const tile = pickedTiles[idx];
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={!tile || stepAnswered}
                            className={`vocab-letter-slot font-en${
                              tile ? " is-filled" : idx === 0 ? " is-ghost-hint" : ""
                            }${
                              stepAnswered && stepResult
                                ? stepResult.isCorrect
                                  ? " is-ok"
                                  : " is-ng"
                                : ""
                            }`}
                            onClick={() => {
                              if (!tile || stepAnswered) return;
                              setPickedTiles((prev) => prev.filter((_, i) => i !== idx));
                            }}
                          >
                            {tile
                              ? tile.char
                              : idx === 0
                                ? currentStep.word.word[0]
                                : ""}
                          </button>
                        );
                      })}
                    </div>

                    {/* タイルプール */}
                    {!stepAnswered && (
                      <>
                        <div className="vocab-tile-pool">
                          {currentStep.tiles.map((tile) => {
                            const used = pickedTiles.some((t) => t.uid === tile.uid);
                            return (
                              <button
                                key={tile.uid}
                                type="button"
                                disabled={used}
                                className={`vocab-letter-tile font-en${used ? " is-used" : ""}`}
                                onClick={() => handlePickTile(tile)}
                              >
                                {tile.char}
                              </button>
                            );
                          })}
                        </div>

                        <div className="vocab-tile-tools">
                          <button
                            type="button"
                            className="ghost-toggle"
                            disabled={pickedTiles.length === 0}
                            onClick={() => setPickedTiles((prev) => prev.slice(0, -1))}
                          >
                            <Delete size={14} />
                            <span>1文字戻す</span>
                          </button>
                          <button
                            type="button"
                            className="ghost-toggle"
                            disabled={pickedTiles.length === 0}
                            onClick={() => setPickedTiles([])}
                          >
                            <RotateCcw size={14} />
                            <span>やり直し</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* === 解答後フィードバック＆次へ === */}
                <AnimatePresence>
                  {stepAnswered && stepResult && currentStep.kind !== "pair-match" && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                    >
                      <div
                        className={`feedback-callout ${stepResult.isCorrect ? "is-ok" : "is-ng"}`}
                        aria-live="polite"
                      >
                        <div className="feedback-head">
                          {stepResult.isCorrect ? (
                            <span className="judge-text is-ok">
                              <Check size={17} strokeWidth={3} />
                              <span>
                                {isRevengePhase ? "リベンジ撃破！" : "正解！"}
                              </span>
                            </span>
                          ) : (
                            <>
                              <span className="judge-text is-ng">
                                <X size={17} strokeWidth={3} />
                                <span>{stepResult.timedOut ? "時間切れ" : "不正解"}</span>
                              </span>
                              <span className="correct-answer-pill">
                                {stepResult.correctLabel}
                              </span>
                            </>
                          )}

                          {stepResult.isFast && (
                            <span className="vocab-fast-badge">
                              <Zap size={12} />
                              <span>即答！</span>
                            </span>
                          )}

                          {!stepResult.isCorrect && !isRevengePhase && (
                            <span className="vocab-revenge-badge">
                              <ShieldAlert size={12} />
                              <span>リベンジ戦へ登録</span>
                            </span>
                          )}
                        </div>

                        <p className="feedback-ja">
                          <span className="feedback-ja-label">単語</span>
                          <span>
                            <strong className="font-en">{currentStep.word.word}</strong>（
                            {currentStep.word.posLabel}）＝ {currentStep.word.ja}
                          </span>
                        </p>

                        <p className="explanation-body">
                          <strong>例文：</strong>
                          {currentStep.word.clozeBefore}
                          <strong>{currentStep.word.clozeAnswer ?? currentStep.word.word}</strong>
                          {currentStep.word.clozeAfter}
                          <br />
                          <span style={{ color: "var(--ink-secondary)" }}>
                            {currentStep.word.exampleJa}
                          </span>
                        </p>
                      </div>

                      <div ref={actionsRef} className="stage-actions">
                        <button
                          type="button"
                          className={stepResult.isCorrect ? "btn-brand" : "btn-ink"}
                          onClick={advanceStep}
                        >
                          <span>
                            {isRevengePhase &&
                            stepResult.isCorrect &&
                            revengeQueue.length === 1
                              ? "全リベンジ撃破！クリア画面へ"
                              : "次へ進む"}
                          </span>
                          <ArrowRight size={17} />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {currentStep.kind !== "pair-match" && currentStep.kind !== "tile-spell" && (
                  <div className="kbd-footer">
                    <span>
                      キー操作：<span className="kbd-chip">A</span>–
                      <span className="kbd-chip">D</span> または{" "}
                      <span className="kbd-chip">1</span>–<span className="kbd-chip">4</span> で選択
                    </span>
                    <span>
                      <span className="kbd-chip">Enter</span> で次へ
                    </span>
                  </div>
                )}
              </motion.article>
            </AnimatePresence>
          </motion.section>
        )}

        {/* ================= CLEAR SCREEN ================= */}
        {screen === "clear" && clearRecord && (
          <div key="vocab-clear">
            {wasPracticeRun && (
              <div className="demo-notice" style={{ marginBottom: 14 }}>
                <Sparkles size={14} style={{ display: "inline", marginRight: 6 }} />
                練習モード（制限時間なし）で完走しました！制限時間ありで挑戦するとランキングに登録されます。
              </div>
            )}
            <ClearScreen
              record={clearRecord}
              submitStatus={submitStatus}
              submitError={submitError}
              rankInfo={wasPracticeRun ? null : rankInfo}
              onRetrySubmit={() => void submitClearRecord(clearRecord)}
              onPlayAgain={() => startCircuit(studentName)}
              onReturnToStart={() => {
                setScreen("start");
                window.scrollTo({ top: 0, behavior: "instant" });
              }}
            />
          </div>
        )}
      </AnimatePresence>

      <VocabWordListModal
        open={wordModalOpen}
        courseSlug={course.slug}
        title={course.shortTitle}
        words={course.words}
        audioEnabled={audioPref !== "off"}
        onClose={() => setWordModalOpen(false)}
      />
    </main>
  );
}
