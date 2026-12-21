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
  HelpCircle,
  Layers,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ClearSubmissionPayload, SubmitApiResponse } from "@/app/api/submit/route";
import { CHOICE_LETTERS } from "@/data/pronouns";
import {
  WH_QUESTIONS,
  WH_QUESTIONS_TARGET_STREAK,
  WH_QUESTIONS_UNIT_NAME,
  WH_QUESTIONS_UNIT_SLUG,
  WH_RULE_ROWS,
  type WhQuestion,
} from "@/data/whQuestions";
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

const STORAGE_BEST_KEY = "wh_questions_20streak_best";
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
    uid: `wh-${qIdx}-w${idx}-${text}`,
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

function toLiveSnapshot(q: WhQuestion, displayedChoices: string[]): LiveQuestionSnapshot {
  if (q.kind === "order") {
    return {
      id: q.id,
      category: q.category,
      badgeTone: q.badgeTone,
      before: `${q.ja} → `,
      after: "",
      answer: q.fullSentence,
      ja: q.ja,
      choices: q.words,
      explanation: q.explanation,
    };
  }
  return {
    id: q.id,
    category: q.category,
    badgeTone: q.badgeTone,
    speaker: "A",
    before: q.before,
    after: q.after,
    dialogueAfter: { speaker: "B", text: q.reply },
    answer: q.answer,
    ja: `${q.ja} / ${q.replyJa}`,
    choices: displayedChoices,
    explanation: q.explanation,
  };
}

export function WhQuestionsDrillApp() {
  const targetStreak = WH_QUESTIONS_TARGET_STREAK;
  const tracker = useStudyTracker(WH_QUESTIONS_UNIT_SLUG);

  const [screen, setScreen] = useState<ScreenPhase>("start");
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [studentName, setStudentName] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bestStreak, setBestStreak] = useState(0);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);

  // プレイ状態
  const deckRef = useRef<WhQuestion[]>([]);
  const lastQuestionIdRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<WhQuestion | null>(null);
  const [shuffledChoices, setShuffledChoices] = useState<string[]>([]);

  // 語句整序状態
  const [orderBank, setOrderBank] = useState<OrderToken[]>([]);
  const [orderPlaced, setOrderPlaced] = useState<OrderToken[]>([]);

  const [answered, setAnswered] = useState(false);
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null);

  const [streak, setStreak] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [missCount, setMissCount] = useState(0);

  // クリア・送信状態
  const [clearRecord, setClearRecord] = useState<ClearSubmissionPayload | null>(null);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("sending");
  const [submitError, setSubmitError] = useState("");
  const [rankInfo, setRankInfo] = useState<ClearRankInfo | null>(null);
  const isSendingRef = useRef(false);

  // 実況送信状態
  const liveSessionIdRef = useRef("");
  const liveStudentNameRef = useRef("");
  const liveStartedIsoRef = useRef("");
  const liveBestStreakRef = useRef(0);
  const liveMissHistoryRef = useRef<LiveMissRecord[]>([]);
  const liveLastEventRef = useRef<LiveAnswerEvent | null>(null);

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

      if (params.streak > liveBestStreakRef.current) {
        liveBestStreakRef.current = params.streak;
      }

      const payload: LiveSessionPayload = {
        sessionId,
        unitSlug: WH_QUESTIONS_UNIT_SLUG,
        unitName: WH_QUESTIONS_UNIT_NAME,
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

  const drawNextQuestion = useCallback((): WhQuestion => {
    if (deckRef.current.length === 0) {
      const fresh = shuffleArray(WH_QUESTIONS);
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

  const prepareQuestion = useCallback(
    (q: WhQuestion, nextIdx: number): string[] => {
      stopSpeech();
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setCurrentQuestion(q);
      setQuestionIndex(nextIdx);
      setAnswered(false);
      setOutcome(null);
      tracker.markQuestionStart();

      if (q.kind === "order") {
        setShuffledChoices([]);
        setOrderBank(buildShuffledOrderTokens(q.words, nextIdx));
        setOrderPlaced([]);
        return q.words;
      }

      const choices = shuffleArray(q.choices);
      setShuffledChoices(choices);
      setOrderBank([]);
      setOrderPlaced([]);
      return choices;
    },
    [tracker]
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
      setRuleModalOpen(false);

      const first = drawNextQuestion();
      const firstChoices = prepareQuestion(first, 1);

      liveSessionIdRef.current = generateLiveSessionId();
      liveStudentNameRef.current = name;
      liveStartedIsoRef.current = new Date().toISOString();
      liveBestStreakRef.current = 0;
      liveMissHistoryRef.current = [];
      liveLastEventRef.current = null;

      pushLiveUpdate({
        status: "playing",
        streak: 0,
        totalAnswered: 0,
        missCount: 0,
        currentQuestion: toLiveSnapshot(first, firstChoices),
        lastEvent: null,
        missHistory: [],
      });

      setScreen("play");
      window.scrollTo({ top: 0, behavior: "instant" });
    },
    [drawNextQuestion, prepareQuestion, pushLiveUpdate, tracker]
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

  const finalizeAnswer = useCallback(
    (q: WhQuestion, isCorrect: boolean, selectedLabel: string, correctLabel: string) => {
      const nextTotalAnswered = totalAnswered + 1;
      setAnswered(true);
      setTotalAnswered(nextTotalAnswered);
      tracker.recordAnswer(isCorrect);

      const snapshot = toLiveSnapshot(
        q,
        q.kind === "order" ? q.words : shuffledChoices
      );
      const nowIso = new Date().toISOString();

      if (isCorrect) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        updateBestStreak(nextStreak);
        setOutcome({
          isCorrect: true,
          selectedLabel,
          correctLabel,
          lostStreak: 0,
        });

        const ev: LiveAnswerEvent = {
          isCorrect: true,
          selectedWord: selectedLabel,
          lostStreak: 0,
          answeredAtIso: nowIso,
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
          speakEnglishSentence(q.fullSentence);
        }
      } else {
        const lost = streak;
        const nextMiss = missCount + 1;
        setStreak(0);
        setMissCount(nextMiss);
        setOutcome({
          isCorrect: false,
          selectedLabel,
          correctLabel,
          lostStreak: lost,
        });

        const ev: LiveAnswerEvent = {
          isCorrect: false,
          selectedWord: selectedLabel,
          lostStreak: lost,
          answeredAtIso: nowIso,
          questionNumber: nextTotalAnswered,
          question: snapshot,
        };
        liveLastEventRef.current = ev;

        const missRec: LiveMissRecord = {
          questionNumber: nextTotalAnswered,
          selectedWord: selectedLabel,
          lostStreak: lost,
          missedAtIso: nowIso,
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
        if (soundEnabled) {
          setTimeout(() => speakEnglishSentence(q.fullSentence), 380);
        }
      }
    },
    [
      totalAnswered,
      tracker,
      shuffledChoices,
      streak,
      missCount,
      targetStreak,
      soundEnabled,
      updateBestStreak,
      pushLiveUpdate,
    ]
  );

  // 4択の回答ハンドラ
  const handlePickChoice = useCallback(
    (picked: string) => {
      if (answered || !currentQuestion || currentQuestion.kind !== "choice") return;
      finalizeAnswer(
        currentQuestion,
        picked === currentQuestion.answer,
        picked,
        currentQuestion.answer
      );
    },
    [answered, currentQuestion, finalizeAnswer]
  );

  // 語句整序の操作ハンドラ
  const handleTapBankToken = useCallback(
    (uid: string) => {
      if (answered) return;
      const target = orderBank.find((t) => t.uid === uid);
      if (!target) return;
      setOrderBank((prev) => prev.filter((t) => t.uid !== uid));
      setOrderPlaced((prev) => [...prev, target]);
    },
    [answered, orderBank]
  );

  const handleTapPlacedToken = useCallback(
    (uid: string) => {
      if (answered) return;
      const target = orderPlaced.find((t) => t.uid === uid);
      if (!target) return;
      setOrderPlaced((prev) => prev.filter((t) => t.uid !== uid));
      setOrderBank((prev) => [...prev, target]);
    },
    [answered, orderPlaced]
  );

  const handleOrderUndo = useCallback(() => {
    if (answered || orderPlaced.length === 0) return;
    const last = orderPlaced[orderPlaced.length - 1];
    setOrderPlaced((prev) => prev.slice(0, -1));
    setOrderBank((prev) => [...prev, last]);
  }, [answered, orderPlaced]);

  const handleOrderReset = useCallback(() => {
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
    if (answered || !currentQuestion || currentQuestion.kind !== "order" || !isOrderReady) {
      return;
    }
    const userWords = orderPlaced.map((t) => t.text);
    const isCorrect =
      userWords.length === currentQuestion.words.length &&
      userWords.every((w, i) => w === currentQuestion.words[i]);
    const userSentence = `${userWords.join(" ")}?`;
    finalizeAnswer(currentQuestion, isCorrect, userSentence, currentQuestion.fullSentence);
  }, [answered, currentQuestion, isOrderReady, orderPlaced, finalizeAnswer]);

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
        unitSlug: WH_QUESTIONS_UNIT_SLUG,
        studentName,
        studentId: tracker.getStudentId(),
        unitName: WH_QUESTIONS_UNIT_NAME,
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
      const nextChoices = prepareQuestion(nextQ, questionIndex + 1);
      pushLiveUpdate({
        status: "playing",
        streak,
        totalAnswered,
        missCount,
        currentQuestion: toLiveSnapshot(nextQ, nextChoices),
        lastEvent: liveLastEventRef.current,
        missHistory: liveMissHistoryRef.current,
      });
    }
  }, [
    answered,
    streak,
    targetStreak,
    studentName,
    totalAnswered,
    missCount,
    submitClearRecord,
    drawNextQuestion,
    prepareQuestion,
    pushLiveUpdate,
    questionIndex,
    tracker,
  ]);

  // キーボードショートカット
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (ruleModalOpen) {
        if (e.key === "Escape") setRuleModalOpen(false);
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

      if (currentQuestion.kind === "choice") {
        const idx = ["1", "2", "3", "4"].indexOf(e.key);
        if (idx >= 0 && shuffledChoices[idx]) {
          e.preventDefault();
          handlePickChoice(shuffledChoices[idx]);
        }
      } else if (currentQuestion.kind === "order") {
        if (e.key === "Backspace") {
          e.preventDefault();
          handleOrderUndo();
        } else if (e.key === "Enter" && isOrderReady) {
          e.preventDefault();
          handleCheckOrder();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    ruleModalOpen,
    screen,
    currentQuestion,
    answered,
    shuffledChoices,
    isOrderReady,
    handleNext,
    handlePickChoice,
    handleOrderUndo,
    handleCheckOrder,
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

  const handleRequestExit = () => {
    if (streak > 0) {
      const ok = window.confirm(
        `現在 ${streak} 問連続正解中です。スタート画面に戻ると記録がリセットされますが、よろしいですか？`
      );
      if (!ok) return;
    }
    stopSpeech();
    setRuleModalOpen(false);
    setScreen("start");
  };

  return (
    <main className="app-shell">
      <AnimatePresence mode="wait">
        {/* ================= スタート画面 ================= */}
        {screen === "start" && (
          <motion.section
            key="wh-start"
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
                <span>中1英語</span>
              </div>

              <button type="button" className="ghost-toggle" onClick={toggleSound}>
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>{soundEnabled ? "音ON" : "音OFF"}</span>
              </button>
            </div>

            <div className="sheet cover-sheet">
              <div className="cover-hero">
                <div className="eyebrow font-en">GRADE 1 GRAMMAR ・ 50 QUESTIONS</div>
                <h1 className="cover-title">
                  疑問詞マスター
                  <span className="cover-title-accent">20問連続チャレンジ</span>
                </h1>
                <p className="cover-lead">
                  <code>What time</code>・<code>How many friends</code> などの複合疑問詞まで、
                  <strong>4択30問 ＋ 語句整序20問</strong> で一気に定着。
                </p>

                <div className="cover-rule-pills">
                  <span className="cover-rule-pill">4択 30問</span>
                  <span className="cover-rule-pill">語句整序 20問</span>
                  <span className="cover-rule-pill is-accent">20連続でクリア</span>
                  {bestStreak > 0 && (
                    <span className="cover-rule-pill font-mono">
                      自己ベスト {bestStreak}/{targetStreak}
                    </span>
                  )}
                </div>
              </div>

              <form className="entry-form" onSubmit={handleStartSubmit}>
                <label htmlFor="wh-student-name" className="field-label">
                  なまえ
                </label>
                <div className="name-row">
                  <input
                    id="wh-student-name"
                    type="text"
                    className="name-input"
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      if (nameError) setNameError("");
                    }}
                    placeholder="例：ゆうた / Sakura"
                    maxLength={24}
                    autoComplete="name"
                  />
                  <button type="submit" className="btn-ink">
                    <span>スタート</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
                {nameError && <p className="field-error">{nameError}</p>}

                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="ghost-toggle"
                    onClick={() => setRuleModalOpen(true)}
                  >
                    <BookOpen size={14} />
                    <span>疑問詞まとめ表を見る</span>
                  </button>
                </div>
              </form>

              <MiniRankingCard unitSlug={WH_QUESTIONS_UNIT_SLUG} />
            </div>
          </motion.section>
        )}

        {/* ================= プレイ画面 ================= */}
        {screen === "play" && currentQuestion && (
          <motion.section
            key="wh-play"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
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
              onRequestExit={handleRequestExit}
            />

            <AnimatePresence mode="wait">
              <motion.article
                key={`wh-stage-${questionIndex}`}
                className="sheet question-stage"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                <div className="stage-head">
                  <div className="stage-head-left">
                    <span className="q-num font-mono">
                      Q.{String(questionIndex).padStart(2, "0")}
                    </span>
                    <span className={`case-tag ${getToneTagClass(currentQuestion.badgeTone)}`}>
                      {currentQuestion.category}
                    </span>
                    <span className="ig-format-chip">
                      {currentQuestion.kind === "choice" ? (
                        <>
                          <HelpCircle size={12} />
                          <span>疑問詞4択</span>
                        </>
                      ) : (
                        <>
                          <Layers size={12} />
                          <span>語句整序</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* ============ 形式 1: 疑問詞4択（A/B対話） ============ */}
                {currentQuestion.kind === "choice" && (
                  <>
                    <div className="prompt-area">
                      <div className="wh-dialogue-card">
                        <div className="wh-dialogue-row is-question">
                          <span className="wh-speaker-badge font-mono">A</span>
                          <div className="wh-dialogue-en font-en">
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
                        </div>

                        <div className="wh-dialogue-row is-reply">
                          <span className="wh-speaker-badge is-b font-mono">B</span>
                          <div className="wh-dialogue-reply font-en">
                            {currentQuestion.reply}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="choices-grid choices-grid-wide" role="group" aria-label="選択肢">
                      {shuffledChoices.map((choice, idx) => {
                        let cls = "choice-btn font-en";
                        if (answered) {
                          const isCorrectChoice = choice === currentQuestion.answer;
                          const wasPicked = outcome?.selectedLabel === choice;
                          if (wasPicked && outcome?.isCorrect) cls += " is-picked-ok";
                          else if (wasPicked) cls += " is-picked-ng";
                          else if (isCorrectChoice) cls += " is-hint-ok";
                          else cls += " is-dim";
                        }

                        return (
                          <button
                            key={`wh-q${questionIndex}-c${idx}-${choice}`}
                            type="button"
                            className={cls}
                            disabled={answered}
                            onClick={() => handlePickChoice(choice)}
                          >
                            <span className="keycap">{CHOICE_LETTERS[idx]}</span>
                            <span className="choice-word">{choice}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* ============ 形式 2: 語句整序ブロック ============ */}
                {currentQuestion.kind === "order" && (
                  <>
                    <div className="prompt-area">
                      <div className="prep-double-guide">
                        <Sparkles size={14} color="var(--ochre)" />
                        <span>単語ブロックを正しい順番にタップして疑問文を完成させよう！</span>
                      </div>

                      <p
                        className="ja-translation"
                        style={{
                          marginTop: 10,
                          fontSize: 17,
                          fontWeight: 800,
                          color: "var(--ink)",
                        }}
                      >
                        {currentQuestion.ja}
                      </p>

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
                            ここに疑問文のブロックが並びます...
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
                            <span className="ig-order-punct font-en">?</span>
                          </>
                        )}
                      </div>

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

                      {!answered && (
                        <div className="ig-order-actions">
                          <button
                            type="button"
                            className="ghost-toggle"
                            disabled={orderPlaced.length === 0}
                            onClick={handleOrderUndo}
                          >
                            <Delete size={14} />
                            <span>1語戻す</span>
                          </button>
                          <button
                            type="button"
                            className="ghost-toggle"
                            disabled={orderPlaced.length === 0}
                            onClick={handleOrderReset}
                          >
                            <RotateCcw size={14} />
                            <span>やり直し</span>
                          </button>
                          <button
                            type="button"
                            className="btn-ink"
                            disabled={!isOrderReady}
                            onClick={handleCheckOrder}
                            style={{ marginLeft: "auto" }}
                          >
                            <Check size={15} />
                            <span>判定する</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ============ 解答後の解説＆次へ ============ */}
                {answered && outcome && (
                  <motion.div
                    className={`feedback-callout ${outcome.isCorrect ? "is-ok" : "is-ng"}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                  >
                    <div className="feedback-head">
                      <div className="feedback-verdict">
                        {outcome.isCorrect ? (
                          <>
                            <Check size={17} strokeWidth={3} />
                            <span>正解！</span>
                          </>
                        ) : (
                          <>
                            <X size={17} strokeWidth={3} />
                            <span>
                              不正解（正解：
                              <strong className="font-en"> {outcome.correctLabel}</strong>）
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        className="ghost-toggle"
                        onClick={() => speakEnglishSentence(currentQuestion.fullSentence)}
                      >
                        <Volume2 size={14} />
                        <span>音声</span>
                      </button>
                    </div>

                    <p className="feedback-en font-en" style={{ margin: "6px 0 4px", fontWeight: 700 }}>
                      {currentQuestion.fullSentence}
                    </p>

                    <p className="feedback-ja">
                      <span className="feedback-ja-label">和訳</span>
                      <span>
                        {currentQuestion.kind === "choice"
                          ? `${currentQuestion.ja}（返答：${currentQuestion.replyJa}）`
                          : currentQuestion.ja}
                      </span>
                    </p>

                    <p className="explanation-body">{currentQuestion.explanation}</p>

                    <div className="feedback-actions">
                      {!outcome.isCorrect && (
                        <button
                          type="button"
                          className="ghost-toggle"
                          onClick={() => setRuleModalOpen(true)}
                        >
                          <BookOpen size={14} />
                          <span>疑問詞まとめ表</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn-brand"
                        onClick={handleNext}
                        style={{ marginLeft: "auto" }}
                      >
                        <span>
                          {streak >= targetStreak ? "クリア結果を見る" : "次の問題へ"}
                        </span>
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </motion.article>
            </AnimatePresence>
          </motion.section>
        )}

        {/* ================= クリア画面 ================= */}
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

      {/* ================= 疑問詞まとめ表モーダル ================= */}
      {ruleModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="疑問詞まとめ表"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRuleModalOpen(false);
          }}
        >
          <div className="modal-sheet">
            <div className="modal-head">
              <h2 className="modal-title">中1 疑問詞まとめ表</h2>
              <button
                type="button"
                className="ghost-toggle"
                onClick={() => setRuleModalOpen(false)}
                aria-label="閉じる"
              >
                <X size={16} />
              </button>
            </div>

            <div className="wh-rule-list">
              {WH_RULE_ROWS.map((row) => (
                <div key={row.word} className="wh-rule-card">
                  <div className="wh-rule-top">
                    <strong className="wh-rule-word font-en">{row.word}</strong>
                    <span className="wh-rule-meaning">{row.meaning}</span>
                  </div>
                  <p className="wh-rule-clue">{row.clue}</p>
                  <p className="wh-rule-ex font-en">{row.example}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
