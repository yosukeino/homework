"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  Delete,
  Music,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ClearSubmissionPayload, SubmitApiResponse } from "@/app/api/submit/route";
import {
  DAYS_MONTHS_ITEMS,
  DAYS_MONTHS_TARGET_STREAK,
  DAYS_MONTHS_UNIT_NAME,
  DAYS_MONTHS_UNIT_SLUG,
  RHYTHM_CHANT_BLOCKS,
  type DayMonthItem,
} from "@/data/daysMonths";
import { playSoundEffect } from "@/lib/sound";
import { playDaysMonthsAudio, stopSpeech } from "@/lib/speech";
import { loadLocalStudent, subscribeLocalStudent } from "@/lib/studentClient";
import { useStudyTracker } from "@/lib/useStudyTracker";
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

interface LetterTile {
  uid: string;
  char: string;
  isUpper: boolean;
}

interface CheckOutcome {
  isCorrect: boolean;
  userWord: string;
  lostStreak: number;
}

const STORAGE_BEST_KEY = "days_months_10streak_best";
const STORAGE_SOUND_KEY = "homework_sound_enabled";

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 曜日・月の頭文字（大文字）＋小文字＋ダミー2〜3文字をシャッフルしてタイル生成
 */
function buildTilesForItem(item: DayMonthItem, seedPrefix: string): LetterTile[] {
  const wordChars = item.word.split("");
  const decoyCount = item.word.length <= 5 ? 3 : 2;
  const chosenDecoys = item.decoys.slice(0, decoyCount);

  const raw: { char: string; isUpper: boolean }[] = [
    ...wordChars.map((char, idx) => ({ char, isUpper: idx === 0 })),
    ...chosenDecoys.map((char) => ({ char, isUpper: false })),
  ];

  const shuffled = shuffleArray(raw);
  return shuffled.map((entry, idx) => ({
    uid: `${seedPrefix}-${idx}-${entry.char}`,
    char: entry.char,
    isUpper: entry.isUpper,
  }));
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

function toLiveSnapshot(item: DayMonthItem): LiveQuestionSnapshot {
  return {
    id: item.id,
    category: item.kind === "day" ? "曜日スペル" : "月スペル",
    badgeTone: item.kind === "day" ? "blue" : "emerald",
    before: `${item.ja}（${item.orderLabel}）→ `,
    after: "",
    answer: item.word,
    ja: `${item.ja}（省略形: ${item.abbr}）`,
    choices: [item.word],
    explanation: `${item.syllableGuide}：${item.memoryTip}`,
  };
}

export function DaysMonthsDrillApp() {
  const targetStreak = DAYS_MONTHS_TARGET_STREAK;
  const tracker = useStudyTracker(DAYS_MONTHS_UNIT_SLUG);

  const [screen, setScreen] = useState<ScreenPhase>("start");
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [studentName, setStudentName] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintModalOpen, setHintModalOpen] = useState(false);

  // プレイ状態
  const deckRef = useRef<DayMonthItem[]>([]);
  const lastIdRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentItem, setCurrentItem] = useState<DayMonthItem | null>(null);
  const [tiles, setTiles] = useState<LetterTile[]>([]);
  const [pickedUids, setPickedUids] = useState<string[]>([]);
  const [answered, setAnswered] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [playingSlug, setPlayingSlug] = useState<string | null>(null);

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
        unitSlug: DAYS_MONTHS_UNIT_SLUG,
        unitName: DAYS_MONTHS_UNIT_NAME,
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
        setPlayingSlug(null);
      }
      return next;
    });
  }, []);

  const playClip = useCallback((slug: string, fallbackText: string) => {
    setPlayingSlug(slug);
    playDaysMonthsAudio(slug, fallbackText, {
      onEnd: () => setPlayingSlug((cur) => (cur === slug ? null : cur)),
    });
  }, []);

  const drawNextItem = useCallback((): DayMonthItem => {
    if (deckRef.current.length === 0) {
      const fresh = shuffleArray(DAYS_MONTHS_ITEMS);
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
    const item = deckRef.current.shift()!;
    lastIdRef.current = item.id;
    return item;
  }, []);

  const prepareQuestion = useCallback(
    (
      item: DayMonthItem,
      nextIdx: number,
      liveCounts: { streak: number; total: number; miss: number }
    ) => {
      stopSpeech();
      setPlayingSlug(null);
      setCurrentItem(item);
      setTiles(buildTilesForItem(item, `dm-${nextIdx}`));
      setPickedUids([]);
      setAnswered(false);
      setOutcome(null);
      setQuestionIndex(nextIdx);
      tracker.markQuestionStart();

      pushLiveUpdate({
        status: "playing",
        streak: liveCounts.streak,
        totalAnswered: liveCounts.total,
        missCount: liveCounts.miss,
        currentQuestion: toLiveSnapshot(item),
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

      const first = drawNextItem();
      setScreen("play");
      window.scrollTo({ top: 0, behavior: "instant" });
      prepareQuestion(first, 1, { streak: 0, total: 0, miss: 0 });
    },
    [drawNextItem, prepareQuestion, tracker]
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

  const handlePickTile = useCallback(
    (uid: string) => {
      if (answered || !currentItem) return;
      if (pickedUids.includes(uid) || pickedUids.length >= currentItem.word.length) return;
      setPickedUids((prev) => [...prev, uid]);
    },
    [answered, currentItem, pickedUids]
  );

  const handleRemovePickedAt = useCallback(
    (index: number) => {
      if (answered) return;
      setPickedUids((prev) => prev.filter((_, i) => i !== index));
    },
    [answered]
  );

  const handleBackspace = useCallback(() => {
    if (answered || pickedUids.length === 0) return;
    setPickedUids((prev) => prev.slice(0, -1));
  }, [answered, pickedUids.length]);

  const handleClearSlots = useCallback(() => {
    if (answered) return;
    setPickedUids([]);
  }, [answered]);

  const builtWord = currentItem
    ? pickedUids.map((uid) => tiles.find((t) => t.uid === uid)?.char || "").join("")
    : "";

  const isReadyToCheck = Boolean(currentItem && pickedUids.length === currentItem.word.length);

  const handleCheck = useCallback(() => {
    if (answered || !currentItem || !isReadyToCheck) return;

    const isCorrect = builtWord === currentItem.word;
    const nextTotal = totalAnswered + 1;
    const snapshot = toLiveSnapshot(currentItem);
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
      setOutcome({ isCorrect: true, userWord: builtWord, lostStreak: 0 });

      const ev: LiveAnswerEvent = {
        isCorrect: true,
        selectedWord: builtWord,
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
      setOutcome({ isCorrect: false, userWord: builtWord, lostStreak: lost });

      const ev: LiveAnswerEvent = {
        isCorrect: false,
        selectedWord: builtWord,
        lostStreak: lost,
        answeredAtIso,
        questionNumber: nextTotal,
        question: snapshot,
      };
      liveLastEventRef.current = ev;

      const missRec: LiveMissRecord = {
        questionNumber: nextTotal,
        selectedWord: builtWord,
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

    // 正解・不正解どちらでも正しいネイティブ音声を同期再生
    if (soundEnabled) {
      playClip(currentItem.slug, currentItem.word);
    }
  }, [
    answered,
    currentItem,
    isReadyToCheck,
    builtWord,
    totalAnswered,
    tracker,
    streak,
    updateBestStreak,
    pushLiveUpdate,
    targetStreak,
    missCount,
    soundEnabled,
    playClip,
  ]);

  const handleNext = useCallback(() => {
    if (!answered) return;
    stopSpeech();
    setPlayingSlug(null);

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
        unitSlug: DAYS_MONTHS_UNIT_SLUG,
        studentName,
        studentId: tracker.getStudentId(),
        unitName: DAYS_MONTHS_UNIT_NAME,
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
      const next = drawNextItem();
      prepareQuestion(next, questionIndex + 1, {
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
    drawNextItem,
    prepareQuestion,
    questionIndex,
  ]);

  // キーボード入力対応（PC・iPadキーボードでそのままタイピング可能！）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hintModalOpen) {
        if (e.key === "Escape") setHintModalOpen(false);
        return;
      }
      if (screen !== "play" || !currentItem) return;

      if (answered) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleNext();
        }
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === "Enter" && isReadyToCheck) {
        e.preventDefault();
        handleCheck();
        return;
      }

      if (/^[a-zA-Z]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        // 先頭スロットなら大文字タイルを優先マッチ
        const preferUpper = pickedUids.length === 0;
        const match =
          tiles.find(
            (t) =>
              !pickedUids.includes(t.uid) &&
              t.char.toLowerCase() === lower &&
              t.isUpper === preferUpper
          ) ||
          tiles.find(
            (t) => !pickedUids.includes(t.uid) && t.char.toLowerCase() === lower
          );
        if (match) {
          e.preventDefault();
          handlePickTile(match.uid);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    hintModalOpen,
    screen,
    currentItem,
    answered,
    handleNext,
    handleBackspace,
    isReadyToCheck,
    handleCheck,
    pickedUids,
    tiles,
    handlePickTile,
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

  return (
    <main className="app-shell">
      <AnimatePresence mode="wait">
        {/* ======================== START SCREEN ======================== */}
        {screen === "start" && (
          <motion.section
            key="dm-start"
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
                <span className="font-mono">19 WORDS</span>
              </div>

              <button type="button" className="ghost-toggle" onClick={toggleSound}>
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>音声 {soundEnabled ? "ON" : "OFF"}</span>
              </button>
            </div>

            <div className="sheet start-sheet">
              <div className="start-header">
                <div>
                  <div className="eyebrow font-en">DAYS &amp; MONTHS / SPELLING &amp; RHYTHM</div>
                  <h1 className="start-title">曜日と月のスペル特訓</h1>
                  <p className="start-lead">
                    テストで絶対に落とせない曜日7語＋月12語（全19語）を文字タイルで徹底練習。リズム暗記音声つきで耳と手の両方から定着させよう。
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
                {/* リズム暗記ページへの特設バナー */}
                <Link
                  href="/drills/days-months/list"
                  className="dm-rhythm-banner"
                  style={{ textDecoration: "none" }}
                >
                  <div className="dm-rhythm-banner-left">
                    <span className="dm-rhythm-icon" aria-hidden="true">
                      <Music size={18} />
                    </span>
                    <div>
                      <div className="dm-rhythm-banner-title">
                        まずは音で覚える！「3か月リズム暗記＆スペル一覧シート」
                      </div>
                      <div className="dm-rhythm-banner-sub">
                        January・February・March… を一息のリズム音声でリピート再生＆スペル隠し練習
                      </div>
                    </div>
                  </div>
                  <span className="dm-rhythm-banner-cta">
                    <span>練習へ</span>
                    <ArrowRight size={14} />
                  </span>
                </Link>

                <div className="rules-grid">
                  <div className="rule-cell">
                    <div className="rule-index font-mono">01 / TILES</div>
                    <p className="rule-heading">頭文字は必ず大文字スタート</p>
                    <p className="rule-desc">
                      ダミー文字2〜3枚が混ざるタイルから正しいスペルを組み立てます。PCキーボード入力にも対応。
                    </p>
                  </div>

                  <div className="rule-cell">
                    <div className="rule-index font-mono">02 / CLEAR</div>
                    <p className="rule-heading">{targetStreak}問連続正解でクリア</p>
                    <p className="rule-desc">
                      達成した瞬間に記録が自動保存＆ランキング登録されます。解答後にネイティブ音声が流れます。
                    </p>
                  </div>

                  <div className="rule-cell">
                    <div className="rule-index font-mono">03 / RESET</div>
                    <p className="rule-heading is-warn">1ミスで 0問目へリセット</p>
                    <p className="rule-desc">
                      ミス直後には Wed・nes・day などのスペル区切り解説＆リズム暗記表で復習できます。
                    </p>
                  </div>
                </div>

                <form className="entry-form" onSubmit={handleStartSubmit} noValidate>
                  <div>
                    <div className="field-head">
                      <label htmlFor="dm-student-name" className="field-label">
                        氏名
                      </label>
                      <span className="field-note">提出確認・ランキング表示に使います</span>
                    </div>

                    <div className="name-row">
                      <input
                        id="dm-student-name"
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
                    <span>スペル早見表＆リズムを見る</span>
                  </button>

                  <div className="record-stat">
                    <span>この端末の最高連続</span>
                    <strong className="font-mono">
                      {String(bestStreak).padStart(2, "0")} / {targetStreak}
                    </strong>
                  </div>
                </div>

                <MiniRankingCard unitSlug={DAYS_MONTHS_UNIT_SLUG} />
              </div>
            </div>
          </motion.section>
        )}

        {/* ======================== PLAY SCREEN ======================== */}
        {screen === "play" && currentItem && (
          <motion.section
            key="dm-play"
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
                setPlayingSlug(null);
                setScreen("start");
              }}
            />

            <AnimatePresence mode="wait">
              <motion.article
                key={`dm-q-${questionIndex}`}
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

                    <span
                      className={`case-tag ${
                        currentItem.kind === "day" ? "tag-subject" : "tag-possessive"
                      }`}
                    >
                      {currentItem.orderLabel}
                    </span>
                  </div>

                  <span className="stage-qnum font-mono">
                    Q.{String(questionIndex).padStart(2, "0")}
                  </span>
                </div>

                {/* お題（日本語＋発音ヒントボタン） */}
                <div className="dm-prompt-card">
                  <div className="dm-prompt-left">
                    <div className="dm-prompt-kicker">
                      <Calendar size={14} color="var(--brand)" />
                      <span>英語のスペルを組み立てよう（{currentItem.word.length}文字）</span>
                    </div>
                    <div className="dm-prompt-ja">{currentItem.ja}</div>
                  </div>

                  <button
                    type="button"
                    className={`ghost-toggle${playingSlug === currentItem.slug ? " is-active-toggle" : ""}`}
                    onClick={() => playClip(currentItem.slug, currentItem.word)}
                  >
                    <Volume2 size={14} />
                    <span>{playingSlug === currentItem.slug ? "再生中..." : "発音を聞く"}</span>
                  </button>
                </div>

                {/* 組み立てスロット */}
                <div className="dm-slots-wrap" aria-label="組み立て中のスペル">
                  {currentItem.word.split("").map((expectedChar, idx) => {
                    const uid = pickedUids[idx];
                    const tile = uid ? tiles.find((t) => t.uid === uid) : null;
                    const charMatches = answered && tile?.char === expectedChar;
                    const isWrongChar = answered && tile && tile.char !== expectedChar;

                    return (
                      <button
                        key={`slot-${questionIndex}-${idx}`}
                        type="button"
                        disabled={answered || !tile}
                        onClick={() => handleRemovePickedAt(idx)}
                        className={`dm-letter-slot font-en${idx === 0 ? " is-first-cap" : ""}${
                          tile ? " is-filled" : ""
                        }${!answered && idx === pickedUids.length ? " is-cursor" : ""}${
                          charMatches ? " is-ok" : ""
                        }${isWrongChar ? " is-ng" : ""}`}
                      >
                        <span>{tile ? tile.char : ""}</span>
                        {idx === 0 && !tile && (
                          <span className="dm-cap-hint">大</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* 文字タイルバンク */}
                <div className="dm-tile-bank" role="group" aria-label="文字タイル">
                  {tiles.map((tile) => {
                    const used = pickedUids.includes(tile.uid);
                    return (
                      <button
                        key={tile.uid}
                        type="button"
                        disabled={answered || used}
                        className={`dm-tile-btn font-en${tile.isUpper ? " is-upper" : ""}${
                          used ? " is-used" : ""
                        }`}
                        onClick={() => handlePickTile(tile.uid)}
                      >
                        {tile.char}
                      </button>
                    );
                  })}
                </div>

                {/* 操作ボタン（1文字消す・リセット・答え合わせ） */}
                {!answered && (
                  <div className="dm-controls-row">
                    <div className="dm-controls-left">
                      <button
                        type="button"
                        className="ghost-toggle"
                        disabled={pickedUids.length === 0}
                        onClick={handleBackspace}
                      >
                        <Delete size={14} />
                        <span>1文字戻す</span>
                      </button>
                      <button
                        type="button"
                        className="ghost-toggle"
                        disabled={pickedUids.length === 0}
                        onClick={handleClearSlots}
                      >
                        <RotateCcw size={14} />
                        <span>クリア</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn-brand dm-check-btn"
                      disabled={!isReadyToCheck}
                      onClick={handleCheck}
                    >
                      <Check size={16} strokeWidth={3} />
                      <span>答え合わせ</span>
                    </button>
                  </div>
                )}

                {/* 解答後フィードバック */}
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
                                : `正解！（連続 ${streak} 問目）`}
                            </span>
                          </span>
                        ) : (
                          <>
                            <span className="judge-text is-ng">
                              <X size={17} strokeWidth={3} />
                              <span>不正解</span>
                            </span>
                            <span className="correct-answer-pill">{currentItem.word}</span>
                          </>
                        )}

                        <span className="dm-syllable-pill font-en">
                          {currentItem.syllableGuide}
                        </span>
                      </div>

                      {!outcome.isCorrect && (
                        <p className="reset-note">
                          あなたの入力：<strong className="font-en">{outcome.userWord}</strong>
                          {outcome.lostStreak > 0
                            ? `（連続 ${outcome.lostStreak} 問がリセットされました）`
                            : "（スペル区切りを確認してもう一回！）"}
                        </p>
                      )}

                      <p className="explanation-body">{currentItem.memoryTip}</p>
                    </div>

                    <div ref={actionsRef} className="stage-actions">
                      {!outcome.isCorrect && (
                        <button
                          type="button"
                          className="btn-paper-outline"
                          onClick={() => setHintModalOpen(true)}
                        >
                          <BookOpen size={15} />
                          <span>スペル早見表＆リズムで復習</span>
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
                    タップまたはキーボード <span className="kbd-chip">A</span>–
                    <span className="kbd-chip">Z</span> / <span className="kbd-chip">Backspace</span>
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

      {/* ======================== 早見表＆リズム暗記モーダル ======================== */}
      {hintModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="曜日と月のスペル早見表＆リズム暗記"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHintModalOpen(false);
          }}
        >
          <div className="modal-dialog">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">曜日・月 スペル早見表＆リズム暗記</h2>
                <p className="modal-subtitle">
                  ブロックをタップすると一息のリズム音声が流れます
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
              <div className="dm-modal-chants">
                {RHYTHM_CHANT_BLOCKS.map((block) => (
                  <button
                    key={block.id}
                    type="button"
                    className={`dm-chant-chip${playingSlug === block.slug ? " is-playing" : ""}`}
                    onClick={() => playClip(block.slug, block.spokenText)}
                  >
                    <div className="dm-chant-chip-top">
                      <Volume2 size={13} />
                      <strong>{block.title}</strong>
                    </div>
                    <div className="dm-chant-chip-words font-en">
                      {block.words.join(" · ")}
                    </div>
                  </button>
                ))}
              </div>

              <div className="dm-modal-list">
                {DAYS_MONTHS_ITEMS.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    className={`dm-modal-row${playingSlug === item.slug ? " is-playing" : ""}`}
                    onClick={() => playClip(item.slug, item.word)}
                  >
                    <span className="dm-modal-ja">{item.ja}</span>
                    <span className="dm-modal-word font-en">{item.word}</span>
                    <span className="dm-modal-guide font-en">{item.syllableGuide}</span>
                    <Volume2 size={14} color="var(--brand)" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
