"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Image as ImageIcon,
  Layers,
  Link2,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ClearSubmissionPayload, SubmitApiResponse } from "@/app/api/submit/route";
import { CHOICE_LETTERS } from "@/data/pronouns";
import {
  PREPOSITION_QUESTIONS,
  PREPOSITION_RULE_GROUPS,
  PREPOSITIONS_TARGET_STREAK,
  PREPOSITIONS_UNIT_NAME,
  PREPOSITIONS_UNIT_SLUG,
  type PrepositionQuestion,
} from "@/data/prepositions";
import { playSoundEffect } from "@/lib/sound";
import { speakEnglishSentence, stopSpeech } from "@/lib/speech";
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
import { PrepositionVisualSvg } from "./PrepositionVisualSvg";
import { StreakHud } from "./StreakHud";

type ScreenPhase = "start" | "play" | "clear";

interface AnswerOutcome {
  isCorrect: boolean;
  selectedLabel: string;
  slot1Ok?: boolean;
  slot2Ok?: boolean;
  lostStreak: number;
}

const STORAGE_BEST_KEY = "prepositions_20streak_best";
const STORAGE_SOUND_KEY = "homework_sound_enabled";

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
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
  q: PrepositionQuestion,
  displayedChoices: string[]
): LiveQuestionSnapshot {
  if (q.kind === "double") {
    return {
      id: q.id,
      category: q.category,
      badgeTone: q.badgeTone,
      before: `${q.part1}( ① )${q.part2}`,
      after: `${q.part3}`,
      answer: `${q.answers[0]} / ${q.answers[1]}`,
      ja: q.ja,
      choices: displayedChoices,
      explanation: q.explanation,
    };
  }
  if (q.kind === "common") {
    return {
      id: q.id,
      category: q.category,
      badgeTone: q.badgeTone,
      before: `① ${q.sentenceA.before}`,
      after: `${q.sentenceA.after}  ／  ② ${q.sentenceB.before}(   )${q.sentenceB.after}`,
      answer: q.answer,
      ja: `${q.sentenceA.ja} ／ ${q.sentenceB.ja}`,
      choices: displayedChoices,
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
    dialogueBefore:
      q.kind === "standard" && q.dialogueBefore
        ? {
            speaker: q.dialogueBefore.split(":")[0]?.trim() || "A",
            text: q.dialogueBefore.replace(/^[^:]+:\s*/, ""),
          }
        : undefined,
    speaker: q.kind === "standard" ? q.speaker : undefined,
  };
}

interface PrepositionsDrillAppProps {
  isStorageConfigured: boolean;
}

export function PrepositionsDrillApp({ isStorageConfigured }: PrepositionsDrillAppProps) {
  const targetStreak = PREPOSITIONS_TARGET_STREAK;
  const tracker = useStudyTracker(PREPOSITIONS_UNIT_SLUG);

  const [screen, setScreen] = useState<ScreenPhase>("start");
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [studentName, setStudentName] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintModalOpen, setHintModalOpen] = useState(false);

  // プレイ状態
  const deckRef = useRef<PrepositionQuestion[]>([]);
  const lastQuestionIdRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<PrepositionQuestion | null>(null);
  const [currentChoices, setCurrentChoices] = useState<string[]>([]);
  const [doublePicked, setDoublePicked] = useState<[string | null, string | null]>([null, null]);
  const [answered, setAnswered] = useState(false);
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);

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
    if (saved?.displayName) {
      setNameInput(saved.displayName);
    }
    const unsub = subscribeLocalStudent((session) => {
      if (session?.displayName) setNameInput(session.displayName);
    });
    return () => {
      unsub();
      stopSpeech();
    };
  }, []);

  // 問題切替時のフォーカス残留ハイライトを防止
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
        unitSlug: PREPOSITIONS_UNIT_SLUG,
        unitName: PREPOSITIONS_UNIT_NAME,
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
      }).catch(() => {
        // ignore
      });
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
      else stopSpeech();
      return next;
    });
  }, []);

  const drawNextQuestion = useCallback((): PrepositionQuestion => {
    if (deckRef.current.length === 0) {
      const fresh = shuffleArray(PREPOSITION_QUESTIONS);
      if (
        lastQuestionIdRef.current !== null &&
        fresh.length > 1 &&
        fresh[0].id === lastQuestionIdRef.current
      ) {
        const swapIdx = Math.floor(Math.random() * (fresh.length - 1)) + 1;
        [fresh[0], fresh[swapIdx]] = [fresh[swapIdx], fresh[0]];
      }
      deckRef.current = fresh;
    }
    const q = deckRef.current.shift()!;
    lastQuestionIdRef.current = q.id;
    return q;
  }, []);

  const loadQuestion = useCallback(
    (q: PrepositionQuestion, nextIdx: number, liveCounts: { streak: number; total: number; miss: number }) => {
      stopSpeech();
      const shuffled = shuffleArray(q.choices);
      setCurrentQuestion(q);
      setCurrentChoices(shuffled);
      setDoublePicked([null, null]);
      setAnswered(false);
      setOutcome(null);
      setQuestionIndex(nextIdx);
      tracker.markQuestionStart();

      pushLiveUpdate({
        status: "playing",
        streak: liveCounts.streak,
        totalAnswered: liveCounts.total,
        missCount: liveCounts.miss,
        currentQuestion: toLiveSnapshot(q, shuffled),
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
      lastQuestionIdRef.current = null;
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

      const firstQ = drawNextQuestion();
      setScreen("play");
      window.scrollTo({ top: 0, behavior: "instant" });
      loadQuestion(firstQ, 1, { streak: 0, total: 0, miss: 0 });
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
      q: PrepositionQuestion,
      isCorrect: boolean,
      selectedLabel: string,
      extra?: { slot1Ok?: boolean; slot2Ok?: boolean }
    ) => {
      const nextTotalAnswered = totalAnswered + 1;
      const snapshot = toLiveSnapshot(q, currentChoices);
      const answeredAtIso = new Date().toISOString();

      setAnswered(true);
      setTotalAnswered(nextTotalAnswered);
      tracker.recordAnswer(isCorrect);

      if (isCorrect) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        updateBestStreak(nextStreak);
        if (nextStreak > liveBestStreakRef.current) {
          liveBestStreakRef.current = nextStreak;
        }
        setOutcome({
          isCorrect: true,
          selectedLabel,
          slot1Ok: extra?.slot1Ok,
          slot2Ok: extra?.slot2Ok,
          lostStreak: 0,
        });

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
          status: nextStreak >= targetStreak ? "cleared" : "correct",
          streak: nextStreak,
          totalAnswered: nextTotalAnswered,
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

        if (soundEnabled) {
          setTimeout(() => speakEnglishSentence(q.spokenSentence), 200);
        }
      } else {
        const lost = streak;
        const nextMiss = missCount + 1;
        setStreak(0);
        setMissCount(nextMiss);
        setOutcome({
          isCorrect: false,
          selectedLabel,
          slot1Ok: extra?.slot1Ok,
          slot2Ok: extra?.slot2Ok,
          lostStreak: lost,
        });

        const ev: LiveAnswerEvent = {
          isCorrect: false,
          selectedWord: selectedLabel,
          lostStreak: lost,
          answeredAtIso,
          questionNumber: nextTotalAnswered,
          question: snapshot,
        };
        liveLastEventRef.current = ev;

        const missRec: LiveMissRecord = {
          questionNumber: nextTotalAnswered,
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
          totalAnswered: nextTotalAnswered,
          missCount: nextMiss,
          currentQuestion: snapshot,
          lastEvent: ev,
          missHistory: updatedMisses,
        });

        playSoundEffect("wrong", soundEnabled);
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
    ]
  );

  const handleSelectChoice = useCallback(
    (choiceIdx: number) => {
      if (answered || !currentQuestion) return;
      const word = currentChoices[choiceIdx];
      if (!word) return;

      if (currentQuestion.kind === "double") {
        // すでに選択済みの選択肢は二重に選ばない
        if (doublePicked[0] === word) {
          setDoublePicked([null, null]);
          return;
        }
        if (doublePicked[0] === null) {
          setDoublePicked([word, null]);
          return;
        }
        // 2つ目をタップした瞬間に判定！
        const nextPair: [string, string] = [doublePicked[0], word];
        setDoublePicked(nextPair);
        const slot1Ok = nextPair[0] === currentQuestion.answers[0];
        const slot2Ok = nextPair[1] === currentQuestion.answers[1];
        commitEvaluation(
          currentQuestion,
          slot1Ok && slot2Ok,
          `${nextPair[0]} / ${nextPair[1]}`,
          { slot1Ok, slot2Ok }
        );
        return;
      }

      const isCorrect = word === currentQuestion.answer;
      commitEvaluation(currentQuestion, isCorrect, word);
    },
    [answered, currentQuestion, currentChoices, doublePicked, commitEvaluation]
  );

  const handleNext = useCallback(() => {
    if (!answered) return;
    stopSpeech();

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
        unitSlug: PREPOSITIONS_UNIT_SLUG,
        studentName,
        studentId: tracker.getStudentId(),
        unitName: PREPOSITIONS_UNIT_NAME,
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

  // キーボード操作（1〜4 / A〜D、Backspaceで①解除、Enter/Spaceで次へ）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hintModalOpen) {
        if (e.key === "Escape") setHintModalOpen(false);
        return;
      }
      if (screen !== "play") return;

      if (answered) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleNext();
        }
        return;
      }

      if (e.key === "Backspace" && currentQuestion?.kind === "double" && doublePicked[0]) {
        e.preventDefault();
        setDoublePicked([null, null]);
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
    answered,
    handleNext,
    currentQuestion,
    doublePicked,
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

  const renderFormatBadge = (q: PrepositionQuestion) => {
    switch (q.kind) {
      case "visual":
        return (
          <span className="prep-format-pill is-visual">
            <ImageIcon size={12} />
            <span>図解クイズ</span>
          </span>
        );
      case "double":
        return (
          <span className="prep-format-pill is-double">
            <Layers size={12} />
            <span>ダブル空欄 ①→②</span>
          </span>
        );
      case "common":
        return (
          <span className="prep-format-pill is-common">
            <Link2 size={12} />
            <span>2文共通イメージ</span>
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
            key="prep-start"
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
                <span>中1英語</span>
                <span aria-hidden="true">/</span>
                <span className="font-mono">POOL {PREPOSITION_QUESTIONS.length}Q</span>
              </div>

              <button type="button" className="ghost-toggle" onClick={toggleSound}>
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>効果音 {soundEnabled ? "ON" : "OFF"}</span>
              </button>
            </div>

            <div className="sheet start-sheet">
              <div className="start-header">
                <div>
                  <div className="eyebrow font-en">PREPOSITIONS / 4-FORMAT MIX</div>
                  <h1 className="start-title">中1 前置詞ドリル（4形式ミックス）</h1>
                  <p className="start-lead">
                    時・場所・方向・手段・定番フレーズを、通常穴埋め・図解クイズ・ダブル空欄・2文共通の4形式でテンポよく完全定着させよう。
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
                      「基本穴埋め」「イラスト図解」「ダブル空欄①②」「2文共通イメージ」がテンポよく切り替わります。
                    </p>
                  </div>

                  <div className="rule-cell">
                    <div className="rule-index font-mono">02 / CLEAR</div>
                    <p className="rule-heading">{targetStreak}問連続正解で自動提出</p>
                    <p className="rule-desc">
                      クリアすると記録が自動保存＆ランキング登録されます。解答後の英文読み上げ付き。
                    </p>
                  </div>

                  <div className="rule-cell">
                    <div className="rule-index font-mono">03 / RESET</div>
                    <p className="rule-heading is-warn">1ミスで 0問目へリセット</p>
                    <p className="rule-desc">
                      間違えた直後だけ「前置詞ルール表」で復習できます。
                    </p>
                  </div>
                </div>

                <form className="start-form-box" onSubmit={handleStartSubmit} noValidate>
                  <label htmlFor="prep-student-name" className="field-label">
                    生徒氏名（ランキング・提出確認用）
                  </label>

                  <div className="name-form-row">
                    <input
                      id="prep-student-name"
                      type="text"
                      className="name-input"
                      placeholder="例：山田 太郎"
                      value={nameInput}
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        if (nameError) setNameError("");
                      }}
                      maxLength={40}
                      autoComplete="name"
                    />
                    <button type="submit" className="btn-primary">
                      <span>スタート</span>
                      <ArrowRight size={16} />
                    </button>
                  </div>

                  {nameError && <p className="field-error">{nameError}</p>}

                  <div className="start-footer-bar">
                    <button
                      type="button"
                      className="ghost-toggle"
                      onClick={() => setHintModalOpen(true)}
                    >
                      <BookOpen size={14} />
                      <span>開始前に「前置詞ルール表」を見る</span>
                    </button>

                    {bestStreak > 0 && (
                      <span className="best-record-pill font-mono">
                        自己ベスト {bestStreak}/{targetStreak}
                      </span>
                    )}
                  </div>
                </form>

                <MiniRankingCard unitSlug={PREPOSITIONS_UNIT_SLUG} />
              </div>
            </div>
          </motion.section>
        )}

        {/* ======================== PLAY SCREEN ======================== */}
        {screen === "play" && currentQuestion && (
          <motion.section
            key="prep-play"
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
                setScreen("start");
              }}
            />

            <AnimatePresence mode="wait">
              <motion.div
                key={`prep-q-${questionIndex}`}
                className="sheet question-sheet"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                {/* カテゴリ＆形式ヘッダー */}
                <div className="q-meta-row">
                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                    <span className={`category-tag ${getToneTagClass(currentQuestion.badgeTone)}`}>
                      {currentQuestion.category}
                    </span>
                    {renderFormatBadge(currentQuestion)}
                  </div>
                  <span className="q-num font-mono">Q.{questionIndex}</span>
                </div>

                {/* ---------- 形式 1: 通常穴埋め ---------- */}
                {currentQuestion.kind === "standard" && (
                  <>
                    {currentQuestion.dialogueBefore && (
                      <div className="dialogue-prompt font-en">
                        {currentQuestion.dialogueBefore}
                      </div>
                    )}

                    <div className="sentence-display font-en">
                      {currentQuestion.speaker && (
                        <span className="speaker-tag">{currentQuestion.speaker}</span>
                      )}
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
                        {answered ? currentQuestion.answer : "( ? )"}
                      </span>
                      <span>{currentQuestion.after}</span>
                    </div>

                    <p className="ja-prompt">{currentQuestion.ja}</p>
                  </>
                )}

                {/* ---------- 形式 2: ビジュアル図解クイズ ---------- */}
                {currentQuestion.kind === "visual" && (
                  <>
                    <div className="prep-visual-card">
                      <PrepositionVisualSvg sceneKey={currentQuestion.sceneKey} />
                      <div className="prep-visual-caption">{currentQuestion.sceneCaption}</div>
                    </div>

                    <div className="sentence-display font-en">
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
                        {answered ? currentQuestion.answer : "( ? )"}
                      </span>
                      <span>{currentQuestion.after}</span>
                    </div>

                    <p className="ja-prompt">{currentQuestion.ja}</p>
                  </>
                )}

                {/* ---------- 形式 3: ダブル空欄（2スロット） ---------- */}
                {currentQuestion.kind === "double" && (
                  <>
                    <div className="prep-double-guide">
                      <Sparkles size={13} color="var(--ochre)" />
                      <span>
                        {answered
                          ? "2つの空欄の答え合わせ"
                          : doublePicked[0] === null
                            ? "まず ① に入る前置詞をタップ！"
                            : "つぎに ② に入る前置詞をタップ！（①をタップでやり直し）"}
                      </span>
                    </div>

                    <div className="sentence-display font-en">
                      <span>{currentQuestion.part1}</span>
                      <button
                        type="button"
                        disabled={answered || doublePicked[0] === null}
                        onClick={() => setDoublePicked([null, null])}
                        className={`blank-slot prep-double-slot${
                          !answered && doublePicked[0] === null ? " is-active-slot" : ""
                        }${!answered && doublePicked[0] !== null ? " is-filled-slot" : ""}${
                          answered
                            ? outcome?.slot1Ok
                              ? " is-correct"
                              : " is-wrong"
                            : ""
                        }`}
                      >
                        {answered
                          ? currentQuestion.answers[0]
                          : doublePicked[0] ?? "①"}
                      </button>
                      <span>{currentQuestion.part2}</span>
                      <span
                        className={`blank-slot prep-double-slot${
                          !answered && doublePicked[0] !== null && doublePicked[1] === null
                            ? " is-active-slot"
                            : ""
                        }${
                          answered
                            ? outcome?.slot2Ok
                              ? " is-correct"
                              : " is-wrong"
                            : ""
                        }`}
                      >
                        {answered
                          ? currentQuestion.answers[1]
                          : doublePicked[1] ?? "②"}
                      </span>
                      <span>{currentQuestion.part3}</span>
                    </div>

                    <p className="ja-prompt">{currentQuestion.ja}</p>
                  </>
                )}

                {/* ---------- 形式 4: 2文共通コアイメージ ---------- */}
                {currentQuestion.kind === "common" && (
                  <>
                    <div className="prep-common-guide">
                      <Link2 size={14} color="#5b3ea8" />
                      <span>下の2つの文の (　) に<strong>共通して入る</strong>前置詞を1つ選ぼう！</span>
                    </div>

                    <div className="prep-common-stack">
                      <div className="prep-common-box">
                        <span className="prep-common-num font-mono">A</span>
                        <div>
                          <div className="prep-common-en font-en">
                            <span>{currentQuestion.sentenceA.before}</span>
                            <span
                              className={`blank-slot${
                                answered
                                  ? outcome?.isCorrect
                                    ? " is-correct"
                                    : " is-wrong"
                                  : ""
                              }`}
                            >
                              {answered ? currentQuestion.answer : "( ? )"}
                            </span>
                            <span>{currentQuestion.sentenceA.after}</span>
                          </div>
                          <div className="prep-common-ja">{currentQuestion.sentenceA.ja}</div>
                        </div>
                      </div>

                      <div className="prep-common-box">
                        <span className="prep-common-num font-mono">B</span>
                        <div>
                          <div className="prep-common-en font-en">
                            <span>{currentQuestion.sentenceB.before}</span>
                            <span
                              className={`blank-slot${
                                answered
                                  ? outcome?.isCorrect
                                    ? " is-correct"
                                    : " is-wrong"
                                  : ""
                              }`}
                            >
                              {answered ? currentQuestion.answer : "( ? )"}
                            </span>
                            <span>{currentQuestion.sentenceB.after}</span>
                          </div>
                          <div className="prep-common-ja">{currentQuestion.sentenceB.ja}</div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* 4択ボタン（全形式共通・テンポ重視） */}
                <div className="choices-grid choices-grid-4">
                  {currentChoices.map((choice, idx) => {
                    const isDouble = currentQuestion.kind === "double";
                    const isPickedSlot1 = isDouble && doublePicked[0] === choice;
                    const isPickedSlot2 = isDouble && doublePicked[1] === choice;

                    let stateClass = "";
                    if (answered) {
                      if (isDouble) {
                        const isCorrectAnswer = currentQuestion.answers.includes(choice);
                        const wasPicked = isPickedSlot1 || isPickedSlot2;
                        if (isCorrectAnswer) stateClass = " is-correct";
                        else if (wasPicked) stateClass = " is-wrong";
                        else stateClass = " is-dimmed";
                      } else {
                        const isCorrectAnswer = choice === currentQuestion.answer;
                        const wasSelected = outcome?.selectedLabel === choice;
                        if (isCorrectAnswer) stateClass = " is-correct";
                        else if (wasSelected) stateClass = " is-wrong";
                        else stateClass = " is-dimmed";
                      }
                    } else if (isPickedSlot1) {
                      stateClass = " is-slot-picked";
                    }

                    return (
                      <button
                        key={`prep-q${questionIndex}-c${idx}-${choice}`}
                        type="button"
                        className={`choice-key${stateClass}`}
                        disabled={answered}
                        onClick={() => handleSelectChoice(idx)}
                      >
                        <span className="choice-letter font-mono">
                          {isPickedSlot1 ? "①" : CHOICE_LETTERS[idx]}
                        </span>
                        <span className="choice-word font-en">{choice}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 解答後のフィードバック＆解説 */}
                {answered && outcome && (
                  <motion.div
                    ref={actionsRef}
                    className={`feedback-panel ${outcome.isCorrect ? "is-correct" : "is-wrong"}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                  >
                    <div className="feedback-head">
                      <div className="feedback-verdict">
                        {outcome.isCorrect ? (
                          <>
                            <Check size={17} strokeWidth={3} />
                            <span>
                              {streak >= targetStreak
                                ? `${targetStreak}問連続正解達成！`
                                : `正解！（連続 ${streak} 問）`}
                            </span>
                          </>
                        ) : (
                          <>
                            <X size={17} strokeWidth={3} />
                            <span>
                              {outcome.lostStreak > 0
                                ? `不正解（連続 ${outcome.lostStreak} 問がリセット）`
                                : "不正解"}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        className="ghost-toggle"
                        onClick={() => speakEnglishSentence(currentQuestion.spokenSentence)}
                      >
                        <Volume2 size={14} />
                        <span>発音を聞く</span>
                      </button>
                    </div>

                    {!outcome.isCorrect && (
                      <div className="prep-correct-reveal font-en">
                        正解：
                        <strong>
                          {currentQuestion.kind === "double"
                            ? `① ${currentQuestion.answers[0]}　② ${currentQuestion.answers[1]}`
                            : currentQuestion.answer}
                        </strong>
                        <span className="prep-your-pick">（あなた：{outcome.selectedLabel}）</span>
                      </div>
                    )}

                    <p className="explanation-body">{currentQuestion.explanation}</p>

                    <div className="feedback-actions">
                      {!outcome.isCorrect && (
                        <button
                          type="button"
                          className="ghost-toggle"
                          onClick={() => setHintModalOpen(true)}
                        >
                          <BookOpen size={14} />
                          <span>前置詞ルール表で復習</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn-primary feedback-next-btn"
                        onClick={handleNext}
                      >
                        <span>
                          {streak >= targetStreak ? "クリア画面へ進む" : "次の問題へ"}
                        </span>
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </motion.div>
                )}

                {!answered && currentQuestion.kind === "double" && doublePicked[0] && (
                  <div style={{ marginTop: 10, display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className="ghost-toggle"
                      onClick={() => setDoublePicked([null, null])}
                    >
                      <RotateCcw size={13} />
                      <span>①を選び直す</span>
                    </button>
                  </div>
                )}
              </motion.div>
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

      {/* ======================== PREPOSITION RULE MODAL ======================== */}
      {hintModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="中1 前置詞まとめルール表"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHintModalOpen(false);
          }}
        >
          <div className="modal-card prep-rule-modal">
            <div className="modal-header">
              <div>
                <div className="eyebrow font-en">PREPOSITIONS CHEAT SHEET</div>
                <h2 className="modal-title">中1 前置詞まとめルール表</h2>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="閉じる"
                onClick={() => setHintModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="prep-rule-groups">
              {PREPOSITION_RULE_GROUPS.map((group) => (
                <div key={group.title} className="prep-rule-group">
                  <h3 className="prep-rule-group-title">{group.title}</h3>
                  <div className="prep-rule-table">
                    {group.rows.map((row) => (
                      <div key={`${group.title}-${row.prep}`} className="prep-rule-row">
                        <span className="prep-rule-word font-en">{row.prep}</span>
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
      )}
    </main>
  );
}
