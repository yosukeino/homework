"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Delete,
  GitCompare,
  Layers,
  RotateCcw,
  Sparkles,
  Tag,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ClearSubmissionPayload, SubmitApiResponse } from "@/app/api/submit/route";
import { CHOICE_LETTERS } from "@/data/pronouns";
import {
  INFINITIVE_GERUND_QUESTIONS,
  INFINITIVE_GERUND_RULE_GROUPS,
  INFINITIVE_GERUND_TARGET_STREAK,
  INFINITIVE_GERUND_UNIT_NAME,
  INFINITIVE_GERUND_UNIT_SLUG,
  INFINITIVE_USAGE_CHOICES,
  type InfinitiveGerundQuestion,
  type VerbSortSide,
} from "@/data/infinitiveGerund";
import { playSoundEffect } from "@/lib/sound";
import { playInfinitiveGerundAudio, stopSpeech } from "@/lib/speech";
import { loadLocalStudent, subscribeLocalStudent } from "@/lib/studentClient";
import { useStudyTracker } from "@/lib/useStudyTracker";
import type { BadgeTone } from "@/types/drill";
import type {
  LiveAnswerEvent,
  LiveMissRecord,
  LiveQuestionSnapshot,
  LiveSessionPayload,
  LiveSessionStatus,
} from "@/types/live";
import { ClearRankInfo, ClearScreen, SubmitStatus } from "./ClearScreen";
import { MiniRankingCard } from "./MiniRankingCard";
import { StreakHud } from "./StreakHud";

type ScreenPhase = "start" | "play" | "clear";

interface OrderToken {
  uid: string;
  text: string;
}

interface AnswerOutcome {
  isCorrect: boolean;
  selectedLabel: string;
  correctLabel: string;
  lostStreak: number;
}

const STORAGE_BEST_KEY = "infinitive_gerund_20streak_best";
const STORAGE_SOUND_KEY = "homework_sound_enabled";

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildShuffledOrderTokens(words: string[], qIdx: number): OrderToken[] {
  const tokens = words.map((text, idx) => ({
    uid: `ig-${qIdx}-w${idx}-${text}`,
    text,
  }));
  if (tokens.length <= 1) return tokens;
  for (let attempt = 0; attempt < 8; attempt++) {
    const shuffled = shuffleArray(tokens);
    if (!shuffled.every((t, i) => t.text === words[i])) return shuffled;
  }
  const copy = [...tokens];
  [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  return copy;
}

function getToneTagClass(tone: BadgeTone): string {
  switch (tone) {
    case "blue":
      return "tag-subject";
    case "emerald":
      return "tag-possessive";
    case "violet":
      return "tag-object";
    case "ochre":
      return "tag-poss-pronoun";
  }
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

function toLiveSnapshot(
  q: InfinitiveGerundQuestion,
  displayedChoices: string[]
): LiveQuestionSnapshot {
  if (q.kind === "usage") {
    return {
      id: q.id,
      category: q.category,
      badgeTone: q.badgeTone,
      before: q.before,
      after: q.after,
      answer: q.answer,
      ja: q.ja,
      choices: displayedChoices,
      explanation: q.explanation,
    };
  }
  if (q.kind === "verb-sort") {
    return {
      id: q.id,
      category: q.category,
      badgeTone: q.badgeTone,
      before: q.before,
      after: q.after,
      answer: q.answer === "to" ? q.toForm : q.ingForm,
      ja: q.ja,
      choices: [q.toForm, q.ingForm],
      explanation: q.explanation,
    };
  }
  if (q.kind === "order") {
    return {
      id: q.id,
      category: q.category,
      badgeTone: q.badgeTone,
      before: "[語順ブロック] ",
      after: "",
      answer: `${q.words.join(" ")}${q.punctuation}`,
      ja: q.ja,
      choices: q.words,
      explanation: q.explanation,
    };
  }
  return {
    id: q.id,
    category: q.category,
    badgeTone: q.badgeTone,
    before: q.before,
    after: q.after,
    answer: q.answer,
    ja: q.ja,
    choices: displayedChoices,
    explanation: q.explanation,
  };
}

export function InfinitiveGerundApp() {
  const targetStreak = INFINITIVE_GERUND_TARGET_STREAK;
  const tracker = useStudyTracker(INFINITIVE_GERUND_UNIT_SLUG);

  const [screen, setScreen] = useState<ScreenPhase>("start");
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [studentName, setStudentName] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintModalOpen, setHintModalOpen] = useState(false);

  // プレイ状態
  const deckRef = useRef<InfinitiveGerundQuestion[]>([]);
  const lastIdRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<InfinitiveGerundQuestion | null>(null);
  const [currentChoices, setCurrentChoices] = useState<string[]>([]);
  const [orderBank, setOrderBank] = useState<OrderToken[]>([]);
  const [orderPlaced, setOrderPlaced] = useState<OrderToken[]>([]);
  const [answered, setAnswered] = useState(false);
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

  const [streak, setStreak] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [missCount, setMissCount] = useState(0);

  // 先生用リアルタイム実況（/live）
  const liveSessionIdRef = useRef("");
  const liveStartedIsoRef = useRef("");
  const liveStudentNameRef = useRef("");
  const liveBestStreakRef = useRef(0);
  const liveMissHistoryRef = useRef<LiveMissRecord[]>([]);
  const liveLastEventRef = useRef<LiveAnswerEvent | null>(null);

  // クリア・送信状態
  const [clearRecord, setClearRecord] = useState<ClearSubmissionPayload | null>(null);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("sending");
  const [submitError, setSubmitError] = useState("");
  const [rankInfo, setRankInfo] = useState<ClearRankInfo | null>(null);
  const isSendingRef = useRef(false);

  const actionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const savedBest = parseInt(localStorage.getItem(STORAGE_BEST_KEY) || "0", 10);
      if (!Number.isNaN(savedBest)) setBestStreak(savedBest);
      const savedSound = localStorage.getItem(STORAGE_SOUND_KEY);
      if (savedSound === "0") setSoundEnabled(false);
    } catch {
      // ignore
    }
    const saved = loadLocalStudent();
    if (saved?.displayName) setNameInput(saved.displayName);
    const unsub = subscribeLocalStudent((session) => {
      if (session?.displayName) setNameInput(session.displayName);
    });
    return () => {
      unsub();
      stopSpeech();
    };
  }, []);

  // 問題切替時のフォーカス残留ハイライト防止
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [questionIndex]);

  useEffect(() => {
    if (answered && actionsRef.current) {
      const t = setTimeout(() => {
        actionsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 90);
      return () => clearTimeout(t);
    }
  }, [answered]);

  const pushLiveUpdate = useCallback(
    (params: {
      status: LiveSessionStatus;
      streak: number;
      totalAnswered: number;
      missCount: number;
      currentQuestion: LiveQuestionSnapshot | null;
      lastEvent: LiveAnswerEvent | null;
      missHistory: LiveMissRecord[];
    }) => {
      const sessionId = liveSessionIdRef.current;
      const name = liveStudentNameRef.current;
      if (!sessionId || !name) return;

      const payload: LiveSessionPayload = {
        sessionId,
        unitSlug: INFINITIVE_GERUND_UNIT_SLUG,
        unitName: INFINITIVE_GERUND_UNIT_NAME,
        studentName: name,
        status: params.status,
        streak: params.streak,
        bestStreak: liveBestStreakRef.current,
        targetStreak,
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
      }).catch(() => {});
    },
    [targetStreak]
  );

  const updateBestStreak = useCallback((next: number) => {
    setBestStreak((prev) => {
      if (next <= prev) return prev;
      try {
        localStorage.setItem(STORAGE_BEST_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_SOUND_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      if (next) playSoundEffect("correct", true);
      else {
        stopSpeech();
        setIsAudioPlaying(false);
      }
      return next;
    });
  }, []);

  const playQuestionAudio = useCallback((q: InfinitiveGerundQuestion) => {
    setIsAudioPlaying(true);
    playInfinitiveGerundAudio(q.id, q.spokenSentence, {
      onEnd: () => setIsAudioPlaying(false),
    });
  }, []);

  const drawNextQuestion = useCallback((): InfinitiveGerundQuestion => {
    if (deckRef.current.length === 0) {
      const fresh = shuffleArray(INFINITIVE_GERUND_QUESTIONS);
      if (
        lastIdRef.current !== null &&
        fresh.length > 1 &&
        fresh[0].id === lastIdRef.current
      ) {
        const swapIdx = Math.floor(Math.random() * (fresh.length - 1)) + 1;
        [fresh[0], fresh[swapIdx]] = [fresh[swapIdx], fresh[0]];
      }
      deckRef.current = fresh;
    }
    const q = deckRef.current.shift()!;
    lastIdRef.current = q.id;
    return q;
  }, []);

  const loadQuestion = useCallback(
    (
      q: InfinitiveGerundQuestion,
      nextIdx: number,
      liveCounts: { streak: number; total: number; miss: number }
    ) => {
      stopSpeech();
      setIsAudioPlaying(false);
      setCurrentQuestion(q);

      let choices: string[] = [];
      if (q.kind === "choice") {
        choices = shuffleArray(q.choices);
      } else if (q.kind === "usage") {
        choices = [...INFINITIVE_USAGE_CHOICES];
      }

      setCurrentChoices(choices);
      if (q.kind === "order") {
        setOrderBank(buildShuffledOrderTokens(q.words, nextIdx));
        setOrderPlaced([]);
      } else {
        setOrderBank([]);
        setOrderPlaced([]);
      }

      setAnswered(false);
      setOutcome(null);
      setQuestionIndex(nextIdx);
      tracker.markQuestionStart();

      pushLiveUpdate({
        status: "playing",
        streak: liveCounts.streak,
        totalAnswered: liveCounts.total,
        missCount: liveCounts.miss,
        currentQuestion: toLiveSnapshot(q, choices),
        lastEvent: liveLastEventRef.current,
        missHistory: liveMissHistoryRef.current,
      });
    },
    [pushLiveUpdate, tracker]
  );

  const startChallenge = useCallback(
    (name: string) => {
      setStudentName(name);
      tracker.beginSession(name);
      deckRef.current = [];
      lastIdRef.current = null;
      startedAtRef.current = Date.now();
      setStreak(0);
      setTotalAnswered(0);
      setMissCount(0);
      setClearRecord(null);
      setSubmitError("");
      setRankInfo(null);
      setHintModalOpen(false);

      liveSessionIdRef.current = generateLiveSessionId();
      liveStartedIsoRef.current = new Date().toISOString();
      liveStudentNameRef.current = name;
      liveBestStreakRef.current = 0;
      liveMissHistoryRef.current = [];
      liveLastEventRef.current = null;

      const first = drawNextQuestion();
      setScreen("play");
      window.scrollTo({ top: 0, behavior: "instant" });
      loadQuestion(first, 1, { streak: 0, total: 0, miss: 0 });
    },
    [drawNextQuestion, loadQuestion, tracker]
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
        err instanceof Error ? err.message : "送信に失敗しました。通信状況をご確認ください。"
      );
    } finally {
      isSendingRef.current = false;
    }
  }, []);

  const commitEvaluation = useCallback(
    (
      q: InfinitiveGerundQuestion,
      isCorrect: boolean,
      selectedLabel: string,
      correctLabel: string
    ) => {
      const nextTotal = totalAnswered + 1;
      const snapshot = toLiveSnapshot(q, currentChoices);
      const answeredAtIso = new Date().toISOString();

      setAnswered(true);
      setTotalAnswered(nextTotal);
      tracker.recordAnswer(isCorrect);

      if (isCorrect) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        updateBestStreak(nextStreak);
        if (nextStreak > liveBestStreakRef.current) {
          liveBestStreakRef.current = nextStreak;
        }
        setOutcome({ isCorrect: true, selectedLabel, correctLabel, lostStreak: 0 });

        const ev: LiveAnswerEvent = {
          isCorrect: true,
          selectedWord: selectedLabel,
          lostStreak: 0,
          answeredAtIso,
          questionNumber: nextTotal,
          question: snapshot,
        };
        liveLastEventRef.current = ev;

        pushLiveUpdate({
          status: nextStreak >= targetStreak ? "cleared" : "correct",
          streak: nextStreak,
          totalAnswered: nextTotal,
          missCount,
          currentQuestion: snapshot,
          lastEvent: ev,
          missHistory: liveMissHistoryRef.current,
        });

        if (nextStreak >= targetStreak) {
          playSoundEffect("clear", soundEnabled);
        } else if (nextStreak % 5 === 0 || nextStreak === targetStreak - 1) {
          playSoundEffect("combo", soundEnabled);
        } else {
          playSoundEffect("correct", soundEnabled);
        }
      } else {
        const lost = streak;
        const nextMiss = missCount + 1;
        setStreak(0);
        setMissCount(nextMiss);
        setOutcome({ isCorrect: false, selectedLabel, correctLabel, lostStreak: lost });

        const ev: LiveAnswerEvent = {
          isCorrect: false,
          selectedWord: selectedLabel,
          lostStreak: lost,
          answeredAtIso,
          questionNumber: nextTotal,
          question: snapshot,
        };
        liveLastEventRef.current = ev;

        const missRec: LiveMissRecord = {
          questionNumber: nextTotal,
          selectedWord: selectedLabel,
          lostStreak: lost,
          missedAtIso: answeredAtIso,
          question: snapshot,
        };
        const updatedMisses = [missRec, ...liveMissHistoryRef.current].slice(0, 50);
        liveMissHistoryRef.current = updatedMisses;

        pushLiveUpdate({
          status: "wrong",
          streak: 0,
          totalAnswered: nextTotal,
          missCount: nextMiss,
          currentQuestion: snapshot,
          lastEvent: ev,
          missHistory: updatedMisses,
        });

        playSoundEffect("wrong", soundEnabled);
      }

      if (soundEnabled) {
        playQuestionAudio(q);
      }
    },
    [
      totalAnswered,
      currentChoices,
      tracker,
      streak,
      updateBestStreak,
      pushLiveUpdate,
      targetStreak,
      missCount,
      soundEnabled,
      playQuestionAudio,
    ]
  );

  // 4択（基本穴埋め＆用法判別）ハンドラ
  const handleSelectChoice = useCallback(
    (idx: number) => {
      if (answered || !currentQuestion) return;
      if (currentQuestion.kind !== "choice" && currentQuestion.kind !== "usage") return;
      const picked = currentChoices[idx];
      if (!picked) return;
      commitEvaluation(
        currentQuestion,
        picked === currentQuestion.answer,
        picked,
        currentQuestion.answer
      );
    },
    [answered, currentQuestion, currentChoices, commitEvaluation]
  );

  // 2択仕分け（to vs -ing）ハンドラ
  const handlePickSort = useCallback(
    (side: VerbSortSide) => {
      if (answered || !currentQuestion || currentQuestion.kind !== "verb-sort") return;
      const pickedLabel = side === "to" ? currentQuestion.toForm : currentQuestion.ingForm;
      const correctLabel =
        currentQuestion.answer === "to" ? currentQuestion.toForm : currentQuestion.ingForm;
      commitEvaluation(currentQuestion, side === currentQuestion.answer, pickedLabel, correctLabel);
    },
    [answered, currentQuestion, commitEvaluation]
  );

  // 語順ブロック操作
  const handleTapBankToken = useCallback(
    (uid: string) => {
      if (answered) return;
      const hit = orderBank.find((t) => t.uid === uid);
      if (!hit) return;
      setOrderBank((prev) => prev.filter((t) => t.uid !== uid));
      setOrderPlaced((prev) => [...prev, hit]);
    },
    [answered, orderBank]
  );

  const handleTapPlacedToken = useCallback(
    (uid: string) => {
      if (answered) return;
      const hit = orderPlaced.find((t) => t.uid === uid);
      if (!hit) return;
      setOrderPlaced((prev) => prev.filter((t) => t.uid !== uid));
      setOrderBank((prev) => [...prev, hit]);
    },
    [answered, orderPlaced]
  );

  const handleUndoOrder = useCallback(() => {
    if (answered || orderPlaced.length === 0) return;
    const last = orderPlaced[orderPlaced.length - 1];
    setOrderPlaced((prev) => prev.slice(0, -1));
    setOrderBank((prev) => [...prev, last]);
  }, [answered, orderPlaced]);

  const handleClearOrder = useCallback(() => {
    if (answered || orderPlaced.length === 0) return;
    setOrderBank((prev) => [...prev, ...orderPlaced]);
    setOrderPlaced([]);
  }, [answered, orderPlaced]);

  const isOrderReady = Boolean(
    currentQuestion?.kind === "order" &&
      orderBank.length === 0 &&
      orderPlaced.length === currentQuestion.words.length
  );

  const handleCheckOrder = useCallback(() => {
    if (answered || !currentQuestion || currentQuestion.kind !== "order" || !isOrderReady) return;
    const userWords = orderPlaced.map((t) => t.text);
    const accepted = [currentQuestion.words, ...(currentQuestion.altWords || [])];
    const isCorrect = accepted.some(
      (ans) => ans.length === userWords.length && ans.every((w, i) => w === userWords[i])
    );
    const userSentence = `${userWords.join(" ")}${currentQuestion.punctuation}`;
    const correctSentence = `${currentQuestion.words.join(" ")}${currentQuestion.punctuation}`;
    commitEvaluation(currentQuestion, isCorrect, userSentence, correctSentence);
  }, [answered, currentQuestion, isOrderReady, orderPlaced, commitEvaluation]);

  const handleNext = useCallback(() => {
    if (!answered) return;
    stopSpeech();
    setIsAudioPlaying(false);

    if (streak >= targetStreak) {
      const finishedAt = new Date();
      const elapsedSeconds = Math.max(
        1,
        Math.round((finishedAt.getTime() - startedAtRef.current) / 1000)
      );
      const elapsedText = formatElapsed(elapsedSeconds);
      tracker.recordClear({
        missCount,
        elapsedSeconds,
        elapsedText,
      });

      const record: ClearSubmissionPayload = {
        submissionId: generateSubmissionId(),
        unitSlug: INFINITIVE_GERUND_UNIT_SLUG,
        studentName,
        studentId: tracker.getStudentId(),
        unitName: INFINITIVE_GERUND_UNIT_NAME,
        targetStreak,
        totalAnswered,
        missCount,
        elapsedSeconds,
        elapsedText,
        clearedAtIso: finishedAt.toISOString(),
        clearedAtDisplay: formatDateTimeJP(finishedAt),
      };
      setClearRecord(record);
      setScreen("clear");
      window.scrollTo({ top: 0, behavior: "instant" });
      void submitClearRecord(record);
    } else {
      const nextQ = drawNextQuestion();
      loadQuestion(nextQ, questionIndex + 1, {
        streak,
        total: totalAnswered,
        miss: missCount,
      });
    }
  }, [
    answered,
    streak,
    targetStreak,
    tracker,
    missCount,
    studentName,
    totalAnswered,
    submitClearRecord,
    drawNextQuestion,
    loadQuestion,
    questionIndex,
  ]);

  // キーボード操作（1〜4 / A〜D、2択は1/2または左右矢印、並び替えはBackspace/Enter）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hintModalOpen) {
        if (e.key === "Escape") setHintModalOpen(false);
        return;
      }
      if (screen !== "play" || !currentQuestion) return;

      if (answered) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleNext();
        }
        return;
      }

      if (currentQuestion.kind === "order") {
        if (e.key === "Backspace") {
          e.preventDefault();
          handleUndoOrder();
        } else if (e.key === "Enter" && isOrderReady) {
          e.preventDefault();
          handleCheckOrder();
        }
        return;
      }

      if (currentQuestion.kind === "verb-sort") {
        if (e.key === "1" || e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
          e.preventDefault();
          handlePickSort("to");
        } else if (e.key === "2" || e.key === "ArrowRight" || e.key.toLowerCase() === "b") {
          e.preventDefault();
          handlePickSort("ing");
        }
        return;
      }

      const numIdx = ["1", "2", "3", "4"].indexOf(e.key);
      if (numIdx !== -1 && numIdx < currentChoices.length) {
        e.preventDefault();
        handleSelectChoice(numIdx);
        return;
      }
      const alphaIdx = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase());
      if (alphaIdx !== -1 && alphaIdx < currentChoices.length) {
        e.preventDefault();
        handleSelectChoice(alphaIdx);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    hintModalOpen,
    screen,
    currentQuestion,
    answered,
    handleNext,
    handleUndoOrder,
    isOrderReady,
    handleCheckOrder,
    handlePickSort,
    currentChoices.length,
    handleSelectChoice,
  ]);

  const handleStartSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) {
      setNameError("提出確認のため、名前を入力してから開始してください。");
      return;
    }
    setNameError("");
    startChallenge(cleaned);
  };

  const renderFormatBadge = (q: InfinitiveGerundQuestion) => {
    switch (q.kind) {
      case "usage":
        return (
          <span className="prep-format-pill is-common">
            <Tag size={12} />
            <span>用法見分け</span>
          </span>
        );
      case "verb-sort":
        return (
          <span className="prep-format-pill is-visual">
            <GitCompare size={12} />
            <span>to vs -ing 仕分け</span>
          </span>
        );
      case "order":
        return (
          <span className="prep-format-pill is-double">
            <Layers size={12} />
            <span>語順ブロック</span>
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <main className="app-shell">
      <AnimatePresence mode="wait">
        {/* ======================== START SCREEN ======================== */}
        {screen === "start" && (
          <motion.section
            key="ig-start"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <div className="top-strip">
              <div className="top-strip-left">
                <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
                  <ArrowLeft size={14} />
                  <span>単元一覧</span>
                </Link>
                <span className="unit-dot" aria-hidden="true" />
                <span>中2英語</span>
                <span aria-hidden="true">/</span>
                <span className="font-mono">POOL {INFINITIVE_GERUND_QUESTIONS.length}Q</span>
              </div>

              <button type="button" className="ghost-toggle" onClick={toggleSound}>
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>効果音 {soundEnabled ? "ON" : "OFF"}</span>
              </button>
            </div>

            <div className="sheet start-sheet">
              <div className="start-header">
                <div>
                  <div className="eyebrow font-en">GRADE 2 / INFINITIVES &amp; GERUNDS</div>
                  <h1 className="start-title">中2 不定詞＆動名詞（4形式ミックス）</h1>
                  <p className="start-lead">
                    不定詞の3用法・動名詞・前置詞＋-ing・動詞による使い分け（want to vs enjoy -ing）を、4つの問題形式でテンポよく完全攻略しよう。
                  </p>
                </div>

                <motion.div
                  className="target-monogram"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.08, duration: 0.28 }}
                >
                  <span className="target-monogram-num font-mono">{targetStreak}</span>
                  <span className="target-monogram-label">連続正解でクリア</span>
                </motion.div>
              </div>

              <div className="start-body">
                <div className="rules-grid">
                  <div className="rule-cell">
                    <div className="rule-index font-mono">01 / 4 FORMATS</div>
                    <p className="rule-heading">全50問から4形式でランダム出題</p>
                    <p className="rule-desc">
                      「4択穴埋め」「不定詞3用法の見分け」「to vs -ing 瞬発仕分け」「語順ブロック」が飽きずに切り替わります。
                    </p>
                  </div>

                  <div className="rule-cell">
                    <div className="rule-index font-mono">02 / CLEAR</div>
                    <p className="rule-heading">{targetStreak}問連続正解で自動提出</p>
                    <p className="rule-desc">
                      達成した瞬間にクリア記録が保存＆ランキング登録され、解答後に英文読み上げも聴けます。
                    </p>
                  </div>

                  <div className="rule-cell">
                    <div className="rule-index font-mono">03 / RESET</div>
                    <p className="rule-heading is-warn">1ミスで 0問目へリセット</p>
                    <p className="rule-desc">
                      間違えた直後は「不定詞＆動名詞まとめルール表」を開いて復習できます。
                    </p>
                  </div>
                </div>

                <form className="entry-form" onSubmit={handleStartSubmit} noValidate>
                  <div>
                    <div className="field-head">
                      <label htmlFor="ig-student-name" className="field-label">
                        氏名
                      </label>
                      <span className="field-note">提出確認・ランキング表示に使います</span>
                    </div>

                    <div className="name-row">
                      <input
                        id="ig-student-name"
                        type="text"
                        className={`name-input${nameError ? " input-error" : ""}`}
                        placeholder="例：山田 太郎"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (nameError) setNameError("");
                        }}
                        maxLength={40}
                        autoComplete="name"
                      />
                      <button type="submit" className="btn-ink">
                        <span>開始する</span>
                        <ArrowRight size={17} />
                      </button>
                    </div>

                    <p className="error-msg" role="alert">
                      {nameError}
                    </p>
                  </div>
                </form>

                <div className="start-footer">
                  <button
                    type="button"
                    className="btn-paper-outline"
                    onClick={() => setHintModalOpen(true)}
                  >
                    <BookOpen size={15} />
                    <span>不定詞＆動名詞ルール表を確認</span>
                  </button>

                  <div className="record-stat">
                    <span>この端末の最高連続</span>
                    <strong className="font-mono">
                      {String(bestStreak).padStart(2, "0")} / {targetStreak}
                    </strong>
                  </div>
                </div>

                <MiniRankingCard unitSlug={INFINITIVE_GERUND_UNIT_SLUG} />
              </div>
            </div>
          </motion.section>
        )}

        {/* ======================== PLAY SCREEN ======================== */}
        {screen === "play" && currentQuestion && (
          <motion.section
            key="ig-play"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <StreakHud
              studentName={studentName}
              streak={streak}
              targetStreak={targetStreak}
              totalAnswered={totalAnswered}
              missCount={missCount}
              answered={answered}
              soundEnabled={soundEnabled}
              onToggleSound={toggleSound}
              onRequestExit={() => {
                stopSpeech();
                setIsAudioPlaying(false);
                setScreen("start");
              }}
            />

            <AnimatePresence mode="wait">
              <motion.article
                key={`ig-q-${questionIndex}`}
                className={`sheet question-stage${
                  answered
                    ? outcome?.isCorrect
                      ? " state-correct"
                      : " state-wrong"
                    : ""
                }`}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
              >
                {/* ステージ上部 */}
                <div className="stage-head">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span
                      className={`stage-kicker${
                        !answered && streak + 1 === targetStreak
                          ? " is-reach"
                          : !answered && streak + 1 >= Math.ceil(targetStreak * 0.75)
                            ? " is-hot"
                            : ""
                      }`}
                    >
                      {answered
                        ? outcome?.isCorrect
                          ? `STEP ${String(streak).padStart(2, "0")} CLEARED`
                          : "STREAK RESET"
                        : streak + 1 === targetStreak
                          ? `FINAL QUESTION (${streak + 1} / ${targetStreak})`
                          : `STEP ${String(streak + 1).padStart(2, "0")} / ${targetStreak}`}
                    </span>
                    {renderFormatBadge(currentQuestion)}
                  </div>

                  <span className="stage-qnum font-mono">
                    Q.{String(questionIndex).padStart(2, "0")}
                  </span>
                </div>

                {/* ============ 形式 1: 基本4択穴埋め ============ */}
                {currentQuestion.kind === "choice" && (
                  <>
                    <div className="prompt-area">
                      <div className="en-sentence">
                        <span>{currentQuestion.before}</span>
                        <span
                          className={`blank-slot${
                            answered
                              ? outcome?.isCorrect
                                ? " is-correct"
                                : " is-wrong"
                              : ""
                          }`}
                        >
                          {answered ? currentQuestion.answer : "\u00A0"}
                        </span>
                        <span>{currentQuestion.after}</span>
                      </div>
                      <p className="ja-translation">{currentQuestion.ja}</p>
                    </div>

                    <div className="choices-grid choices-grid-wide" role="group" aria-label="選択肢">
                      {currentChoices.map((choice, idx) => {
                        let btnClass = "choice-key";
                        if (answered) {
                          const isAnswer = choice === currentQuestion.answer;
                          const wasPicked = outcome?.selectedLabel === choice;
                          if (wasPicked && outcome?.isCorrect) btnClass += " state-correct-picked";
                          else if (wasPicked) btnClass += " state-wrong-picked";
                          else if (isAnswer) btnClass += " state-correct-hint";
                          else btnClass += " locked-neutral";
                        }
                        return (
                          <button
                            key={`ig-q${questionIndex}-c${idx}-${choice}`}
                            type="button"
                            className={btnClass}
                            disabled={answered}
                            onClick={() => handleSelectChoice(idx)}
                          >
                            <span className="keycap">{CHOICE_LETTERS[idx]}</span>
                            <span className="choice-text">{choice}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ============ 形式 2: 不定詞3用法の見分け ============ */}
                {currentQuestion.kind === "usage" && (
                  <>
                    <div className="prompt-area">
                      <div className="prep-common-guide">
                        <Tag size={14} color="#5b3ea8" />
                        <span>
                          マーカー部分の<strong>不定詞の用法</strong>はどれ？
                        </span>
                      </div>

                      <div className="en-sentence">
                        <span>{currentQuestion.before}</span>
                        <span className="ig-usage-highlight">{currentQuestion.highlight}</span>
                        <span>{currentQuestion.after}</span>
                      </div>
                      <p className="ja-translation">{currentQuestion.ja}</p>
                    </div>

                    <div className="choices-grid choices-grid-wide" role="group" aria-label="用法の選択肢">
                      {currentChoices.map((choice, idx) => {
                        let btnClass = "choice-key ig-usage-choice";
                        if (answered) {
                          const isAnswer = choice === currentQuestion.answer;
                          const wasPicked = outcome?.selectedLabel === choice;
                          if (wasPicked && outcome?.isCorrect) btnClass += " state-correct-picked";
                          else if (wasPicked) btnClass += " state-wrong-picked";
                          else if (isAnswer) btnClass += " state-correct-hint";
                          else btnClass += " locked-neutral";
                        }
                        return (
                          <button
                            key={`ig-q${questionIndex}-u${idx}-${choice}`}
                            type="button"
                            className={btnClass}
                            disabled={answered}
                            onClick={() => handleSelectChoice(idx)}
                          >
                            <span className="keycap">{CHOICE_LETTERS[idx]}</span>
                            <span className="choice-text ig-usage-choice-text">{choice}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ============ 形式 3: to vs -ing 瞬発2択仕分け ============ */}
                {currentQuestion.kind === "verb-sort" && (
                  <>
                    <div className="prompt-area">
                      <div className="ig-sort-cue-card">
                        <span className="ig-sort-cue-kicker">後ろに来るのはどっちのチーム？</span>
                        <div className="ig-sort-cue-word font-en">{currentQuestion.cue}</div>
                        <div className="ig-sort-cue-ja">{currentQuestion.cueJa}</div>
                      </div>

                      <div className="en-sentence">
                        <span>{currentQuestion.before}</span>
                        <span
                          className={`blank-slot${
                            answered
                              ? outcome?.isCorrect
                                ? " is-correct"
                                : " is-wrong"
                              : ""
                          }`}
                        >
                          {answered
                            ? currentQuestion.answer === "to"
                              ? currentQuestion.toForm
                              : currentQuestion.ingForm
                            : `(${currentQuestion.baseVerb})`}
                        </span>
                        <span>{currentQuestion.after}</span>
                      </div>
                      <p className="ja-translation">{currentQuestion.ja}</p>
                    </div>

                    <div className="ig-sort-grid" role="group" aria-label="to または -ing を選択">
                      {(
                        [
                          {
                            side: "to" as const,
                            badge: "to 不定詞チーム",
                            form: currentQuestion.toForm,
                            keyHint: "1 / ←",
                          },
                          {
                            side: "ing" as const,
                            badge: "動名詞 (-ing) チーム",
                            form: currentQuestion.ingForm,
                            keyHint: "2 / →",
                          },
                        ] as const
                      ).map((opt) => {
                        let cls = `ig-sort-btn is-${opt.side}`;
                        if (answered) {
                          const isCorrectSide = currentQuestion.answer === opt.side;
                          const wasPicked = outcome?.selectedLabel === opt.form;
                          if (wasPicked && outcome?.isCorrect) cls += " is-picked-ok";
                          else if (wasPicked) cls += " is-picked-ng";
                          else if (isCorrectSide) cls += " is-hint-ok";
                          else cls += " is-dim";
                        }

                        return (
                          <button
                            key={`ig-q${questionIndex}-sort-${opt.side}`}
                            type="button"
                            className={cls}
                            disabled={answered}
                            onClick={() => handlePickSort(opt.side)}
                          >
                            <span className="ig-sort-btn-badge">{opt.badge}</span>
                            <strong className="ig-sort-btn-word font-en">{opt.form}</strong>
                            <span className="ig-sort-btn-key font-mono">{opt.keyHint}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ============ 形式 4: 語順ブロック並び替え ============ */}
                {currentQuestion.kind === "order" && (
                  <>
                    <div className="prompt-area">
                      <div className="prep-double-guide">
                        <Sparkles size={14} color="var(--ochre)" />
                        <span>下の語順ブロックを正しい順番にタップして英文を完成させよう！</span>
                      </div>

                      <p className="ja-translation" style={{ marginTop: 10, fontSize: 17, fontWeight: 800, color: "var(--ink)" }}>
                        {currentQuestion.ja}
                      </p>

                      {/* 並べたブロックトレイ */}
                      <div
                        className={`ig-order-tray${
                          answered
                            ? outcome?.isCorrect
                              ? " is-ok"
                              : " is-ng"
                            : ""
                        }`}
                      >
                        {orderPlaced.length === 0 ? (
                          <span className="ig-order-placeholder">
                            ここにブロックが並びます...
                          </span>
                        ) : (
                          <>
                            {orderPlaced.map((tok) => (
                              <button
                                key={tok.uid}
                                type="button"
                                disabled={answered}
                                className="ig-order-chip is-placed font-en"
                                onClick={() => handleTapPlacedToken(tok.uid)}
                              >
                                {tok.text}
                              </button>
                            ))}
                            <span className="ig-order-punct font-en">
                              {currentQuestion.punctuation}
                            </span>
                          </>
                        )}
                      </div>

                      {/* 選択肢バンク */}
                      <div className="ig-order-bank">
                        {orderBank.map((tok) => (
                          <button
                            key={tok.uid}
                            type="button"
                            disabled={answered}
                            className="ig-order-chip font-en"
                            onClick={() => handleTapBankToken(tok.uid)}
                          >
                            {tok.text}
                          </button>
                        ))}
                      </div>
                    </div>

                    {!answered && (
                      <div className="dm-controls-row">
                        <div className="dm-controls-left">
                          <button
                            type="button"
                            className="ghost-toggle"
                            disabled={orderPlaced.length === 0}
                            onClick={handleUndoOrder}
                          >
                            <Delete size={14} />
                            <span>1語戻す</span>
                          </button>
                          <button
                            type="button"
                            className="ghost-toggle"
                            disabled={orderPlaced.length === 0}
                            onClick={handleClearOrder}
                          >
                            <RotateCcw size={14} />
                            <span>リセット</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          className="btn-brand dm-check-btn"
                          disabled={!isOrderReady}
                          onClick={handleCheckOrder}
                        >
                          <Check size={16} strokeWidth={3} />
                          <span>答え合わせ</span>
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* ============ 解答後フィードバック＆解説 ============ */}
                {answered && outcome && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div
                      className={`feedback-callout ${outcome.isCorrect ? "is-ok" : "is-ng"}`}
                      aria-live="polite"
                    >
                      <div className="feedback-head">
                        {outcome.isCorrect ? (
                          <span className="judge-text is-ok">
                            <Check size={17} strokeWidth={3} />
                            <span>
                              {streak >= targetStreak
                                ? `${targetStreak}問連続正解を達成！`
                                : `正解（連続 ${streak} 問目）`}
                            </span>
                          </span>
                        ) : (
                          <>
                            <span className="judge-text is-ng">
                              <X size={17} strokeWidth={3} />
                              <span>不正解</span>
                            </span>
                            <span className="correct-answer-pill">{outcome.correctLabel}</span>
                          </>
                        )}

                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
                          <button
                            type="button"
                            className={`ghost-toggle${isAudioPlaying ? " is-active-toggle" : ""}`}
                            onClick={() => playQuestionAudio(currentQuestion)}
                          >
                            <Volume2 size={13} />
                            <span>{isAudioPlaying ? "再生中..." : "発音"}</span>
                          </button>
                          <span className={`case-tag ${getToneTagClass(currentQuestion.badgeTone)}`}>
                            {currentQuestion.category}
                          </span>
                        </div>
                      </div>

                      {!outcome.isCorrect && (
                        <p className="reset-note">
                          {outcome.lostStreak > 0
                            ? `連続 ${outcome.lostStreak} 問でストップ。記録は 0 にリセットされました。`
                            : "記録は 0 のままです。解説とルール表を確認してから再挑戦しましょう。"}
                        </p>
                      )}

                      <p className="explanation-body">{currentQuestion.explanation}</p>
                    </div>

                    <div ref={actionsRef} className="stage-actions">
                      {!outcome.isCorrect && (
                        <button
                          type="button"
                          className="btn-paper-outline"
                          onClick={() => setHintModalOpen(true)}
                        >
                          <BookOpen size={15} />
                          <span>不定詞＆動名詞ルール表で復習</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className={outcome.isCorrect ? "btn-brand" : "btn-retry-solid"}
                        onClick={handleNext}
                      >
                        {outcome.isCorrect ? (
                          streak >= targetStreak ? (
                            <>
                              <span>クリア証明書を表示して提出する</span>
                              <ArrowRight size={17} />
                            </>
                          ) : (
                            <>
                              <span>
                                次の問題へ（{streak + 1} / {targetStreak}）
                              </span>
                              <ArrowRight size={17} />
                            </>
                          )
                        ) : (
                          <>
                            <RotateCcw size={16} />
                            <span>1問目から再挑戦する</span>
                          </>
                        )}
                      </button>
                    </div>
                  </motion.div>
                )}

                <div className="kbd-footer">
                  <span>
                    キー操作：
                    {currentQuestion.kind === "verb-sort" ? (
                      <>
                        <span className="kbd-chip">←</span> / <span className="kbd-chip">→</span>{" "}
                        または <span className="kbd-chip">1</span>・<span className="kbd-chip">2</span>
                      </>
                    ) : currentQuestion.kind === "order" ? (
                      <>
                        <span className="kbd-chip">Backspace</span> で1語戻す
                      </>
                    ) : (
                      <>
                        <span className="kbd-chip">A</span>–<span className="kbd-chip">D</span> または{" "}
                        <span className="kbd-chip">1</span>–<span className="kbd-chip">4</span>
                      </>
                    )}
                  </span>
                  <span>
                    <span className="kbd-chip">Enter</span> で判定・次へ
                  </span>
                </div>
              </motion.article>
            </AnimatePresence>
          </motion.section>
        )}

        {/* ======================== CLEAR SCREEN ======================== */}
        {screen === "clear" && clearRecord && (
          <ClearScreen
            record={clearRecord}
            submitStatus={submitStatus}
            submitError={submitError}
            rankInfo={rankInfo}
            onRetrySubmit={() => void submitClearRecord(clearRecord)}
            onPlayAgain={() => startChallenge(studentName)}
            onReturnToStart={() => setScreen("start")}
          />
        )}
      </AnimatePresence>

      {/* ======================== まとめルール表モーダル ======================== */}
      {hintModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="中2 不定詞＆動名詞 まとめルール表"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHintModalOpen(false);
          }}
        >
          <div className="modal-dialog">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">中2 不定詞＆動名詞 まとめルール表</h2>
                <p className="modal-subtitle">
                  不定詞3用法・動名詞の働き・to vs -ing の動詞チームを整理しよう
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="閉じる"
                onClick={() => setHintModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div className="prep-rule-groups">
                {INFINITIVE_GERUND_RULE_GROUPS.map((group) => (
                  <div key={group.title} className="prep-rule-group">
                    <h3 className="prep-rule-group-title">{group.title}</h3>
                    <div className="prep-rule-table">
                      {group.rows.map((row) => (
                        <div key={`${group.title}-${row.key}`} className="prep-rule-row">
                          <span className="prep-rule-word">{row.key}</span>
                          <span className="prep-rule-meaning">{row.meaning}</span>
                          <span className="prep-rule-example font-en">{row.example}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
