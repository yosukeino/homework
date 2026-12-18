"use client";

import { FormEvent, Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Delete,
  GripVertical,
  Hand,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ClearSubmissionPayload, SubmitApiResponse } from "@/app/api/submit/route";
import {
  GENERAL_VERB_QUESTIONS,
  GENERAL_VERB_TARGET_STREAK,
  GENERAL_VERB_UNIT_NAME,
  GENERAL_VERB_UNIT_SLUG,
  type WordOrderQuestion,
} from "@/data/generalVerbOrder";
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

interface WordToken {
  uid: string;
  text: string;
}

interface DragState {
  token: WordToken;
  source: "bank" | "placed";
  sourceIndex: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  isDragging: boolean;
  overTray: boolean;
  insertIndex: number | null;
}

interface CheckOutcome {
  isCorrect: boolean;
  userSentence: string;
  correctSentence: string;
  lostStreak: number;
}

const STORAGE_BEST_KEY = "general_verb_order_20streak_best";
const STORAGE_SOUND_KEY = "homework_sound_enabled";

const GENERAL_VERB_RULE_ROWS = [
  {
    type: "肯定文（I / you / 複数）",
    order: "主語 ＋ 動詞の原形 ＋ 〜.",
    example: "I play soccer after school.",
  },
  {
    type: "肯定文（三単現：he / she / 単数）",
    order: "主語 ＋ 動詞-s / -es ＋ 〜.",
    example: "Ken plays soccer. / Tom has a bike.",
  },
  {
    type: "否定文（I / you / 複数）",
    order: "主語 ＋ don't ＋ 動詞の原形 ＋ 〜.",
    example: "We don't have classes on Sunday.",
  },
  {
    type: "否定文（三単現）",
    order: "主語 ＋ doesn't ＋ 動詞の原形 ＋ 〜.",
    example: "She doesn't play tennis. / He doesn't have a bike.",
  },
  {
    type: "疑問文（Do / Does）",
    order: "Do / Does ＋ 主語 ＋ 動詞の原形 ＋ 〜?",
    example: "Does Ken like music? / Do you play baseball?",
  },
  {
    type: "疑問詞の疑問文",
    order: "疑問詞 ＋ do / does ＋ 主語 ＋ 動詞の原形?",
    example: "Where does Tom live? / What sport do you like?",
  },
];

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 最初から正解と同じ並びにならないようにシャッフルする
 */
function buildShuffledTokens(words: string[], qIdx: number): WordToken[] {
  const tokens: WordToken[] = words.map((text, idx) => ({
    uid: `q${qIdx}-w${idx}-${text}`,
    text,
  }));
  if (tokens.length <= 1) return tokens;

  for (let attempt = 0; attempt < 8; attempt++) {
    const shuffled = shuffleArray(tokens);
    const sameAsAnswer = shuffled.every((t, i) => t.text === words[i]);
    if (!sameAsAnswer) return shuffled;
  }
  // フォールバック：先頭と末尾を入れ替える
  const copy = [...tokens];
  [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  return copy;
}

function joinSentence(words: string[], punctuation: "." | "?"): string {
  return `${words.join(" ")}${punctuation}`;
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
  const rand = Math.random().toString(36).slice(2, 8);
  return `live-gverb-${Date.now().toString(36)}-${rand}`;
}

function toLiveSnapshot(q: WordOrderQuestion): LiveQuestionSnapshot {
  const answer = joinSentence(q.words, q.punctuation);
  return {
    id: q.id,
    category: q.category,
    badgeTone: q.badgeTone,
    before: `${q.ja} → `,
    after: "",
    answer,
    ja: q.ja,
    choices: q.words,
    explanation: q.explanation,
  };
}

interface GeneralVerbOrderAppProps {
  isStorageConfigured: boolean;
}

export function GeneralVerbOrderApp({ isStorageConfigured }: GeneralVerbOrderAppProps) {
  const targetStreak = GENERAL_VERB_TARGET_STREAK;
  const tracker = useStudyTracker(GENERAL_VERB_UNIT_SLUG);

  const [screen, setScreen] = useState<ScreenPhase>("start");
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [studentName, setStudentName] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintModalOpen, setHintModalOpen] = useState(false);

  // プレイ状態
  const deckRef = useRef<WordOrderQuestion[]>([]);
  const lastQuestionIdRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<WordOrderQuestion | null>(null);
  const [bankTokens, setBankTokens] = useState<WordToken[]>([]);
  const [placedTokens, setPlacedTokens] = useState<WordToken[]>([]);
  const [answered, setAnswered] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);

  const [streak, setStreak] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [missCount, setMissCount] = useState(0);

  // ドラッグ＆ドロップ状態・参照
  const trayRef = useRef<HTMLDivElement | null>(null);
  const placedItemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<DragState | null>(null);
  const [dragView, setDragView] = useState<DragState | null>(null);

  // 最新配列参照（グローバル pointerup ハンドラ用）
  const placedTokensRef = useRef<WordToken[]>([]);
  placedTokensRef.current = placedTokens;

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
        unitSlug: GENERAL_VERB_UNIT_SLUG,
        unitName: GENERAL_VERB_UNIT_NAME,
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

  const drawNextQuestion = useCallback((): WordOrderQuestion => {
    if (deckRef.current.length === 0) {
      const fresh = shuffleArray(GENERAL_VERB_QUESTIONS);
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
    (q: WordOrderQuestion, nextIdx: number) => {
      stopSpeech();
      dragRef.current = null;
      setDragView(null);
      placedItemRefs.current.clear();
      setCurrentQuestion(q);
      setBankTokens(buildShuffledTokens(q.words, nextIdx));
      setPlacedTokens([]);
      setAnswered(false);
      setOutcome(null);
      setQuestionIndex(nextIdx);
      tracker.markQuestionStart();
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
      setHintModalOpen(false);

      const first = drawNextQuestion();
      prepareQuestion(first, 1);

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
        currentQuestion: toLiveSnapshot(first),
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

  // =========================================================================
  // タッチ＆マウス両対応の Pointer Events ドラッグ＆タップ操作
  // =========================================================================
  const computeDropTarget = useCallback(
    (clientX: number, clientY: number, draggingUid: string): { overTray: boolean; insertIndex: number | null } => {
      const trayEl = trayRef.current;
      if (!trayEl) return { overTray: false, insertIndex: null };

      const trayRect = trayEl.getBoundingClientRect();
      const pad = 28;
      const overTray =
        clientX >= trayRect.left - pad &&
        clientX <= trayRect.right + pad &&
        clientY >= trayRect.top - pad &&
        clientY <= trayRect.bottom + pad;

      if (!overTray) return { overTray: false, insertIndex: null };

      const currentPlaced = placedTokensRef.current;
      const others = currentPlaced.filter((t) => t.uid !== draggingUid);
      if (others.length === 0) {
        return { overTray: true, insertIndex: 0 };
      }

      // 複数行折り返しにも対応した挿入位置計算
      for (let i = 0; i < others.length; i++) {
        const el = placedItemRefs.current.get(others[i].uid);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        const rowTolerance = rect.height * 0.65;

        // ポインタがこのブロックの行より上にいる場合はこの手前
        if (clientY < rect.top - 4) {
          return { overTray: true, insertIndex: i };
        }
        // ポインタが同じ行にあり、中心より左ならこの手前
        if (Math.abs(clientY - (rect.top + rect.height / 2)) <= rowTolerance && clientX < midX) {
          return { overTray: true, insertIndex: i };
        }
      }

      return { overTray: true, insertIndex: others.length };
    },
    []
  );

  const startPointerInteraction = useCallback(
    (
      e: React.PointerEvent,
      token: WordToken,
      source: "bank" | "placed",
      sourceIndex: number
    ) => {
      if (answered) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.preventDefault();

      const initial: DragState = {
        token,
        source,
        sourceIndex,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        isDragging: false,
        overTray: source === "placed",
        insertIndex: source === "placed" ? sourceIndex : null,
      };
      dragRef.current = initial;

      const handleMove = (moveEvent: PointerEvent) => {
        const cur = dragRef.current;
        if (!cur) return;

        const dist = Math.hypot(
          moveEvent.clientX - cur.startX,
          moveEvent.clientY - cur.startY
        );
        const nowDragging = cur.isDragging || dist >= 7;

        let overTray = cur.overTray;
        let insertIndex = cur.insertIndex;
        if (nowDragging) {
          const drop = computeDropTarget(
            moveEvent.clientX,
            moveEvent.clientY,
            cur.token.uid
          );
          overTray = drop.overTray;
          insertIndex = drop.insertIndex;
        }

        const next: DragState = {
          ...cur,
          x: moveEvent.clientX,
          y: moveEvent.clientY,
          isDragging: nowDragging,
          overTray,
          insertIndex,
        };
        dragRef.current = next;
        if (nowDragging) {
          setDragView(next);
        }
      };

      const finish = (cancelled: boolean) => {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleCancel);

        const cur = dragRef.current;
        dragRef.current = null;
        setDragView(null);

        if (!cur || cancelled) return;

        // 1. ほとんど動かさなかった → タップとして処理
        if (!cur.isDragging) {
          if (cur.source === "bank") {
            setBankTokens((prev) => prev.filter((t) => t.uid !== cur.token.uid));
            setPlacedTokens((prev) =>
              prev.some((t) => t.uid === cur.token.uid) ? prev : [...prev, cur.token]
            );
          } else {
            setPlacedTokens((prev) => prev.filter((t) => t.uid !== cur.token.uid));
            setBankTokens((prev) =>
              prev.some((t) => t.uid === cur.token.uid) ? prev : [...prev, cur.token]
            );
          }
          return;
        }

        // 2. ドラッグ＆ドロップ確定
        if (cur.source === "bank") {
          if (cur.overTray) {
            setBankTokens((prev) => prev.filter((t) => t.uid !== cur.token.uid));
            setPlacedTokens((prev) => {
              const filtered = prev.filter((t) => t.uid !== cur.token.uid);
              const idx =
                cur.insertIndex === null
                  ? filtered.length
                  : Math.min(Math.max(cur.insertIndex, 0), filtered.length);
              const next = [...filtered];
              next.splice(idx, 0, cur.token);
              return next;
            });
          }
        } else {
          if (cur.overTray) {
            setPlacedTokens((prev) => {
              const filtered = prev.filter((t) => t.uid !== cur.token.uid);
              const idx =
                cur.insertIndex === null
                  ? filtered.length
                  : Math.min(Math.max(cur.insertIndex, 0), filtered.length);
              const next = [...filtered];
              next.splice(idx, 0, cur.token);
              return next;
            });
          } else {
            // 解答トレイの外にドラッグして離したら単語バンクへ戻す
            setPlacedTokens((prev) => prev.filter((t) => t.uid !== cur.token.uid));
            setBankTokens((prev) =>
              prev.some((t) => t.uid === cur.token.uid) ? prev : [...prev, cur.token]
            );
          }
        }
      };

      const handleUp = () => finish(false);
      const handleCancel = () => finish(true);

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleCancel);
    },
    [answered, computeDropTarget]
  );

  const handleUndoLast = useCallback(() => {
    if (answered || placedTokens.length === 0) return;
    const last = placedTokens[placedTokens.length - 1];
    setPlacedTokens((prev) => prev.slice(0, -1));
    setBankTokens((prev) => [...prev, last]);
  }, [answered, placedTokens]);

  const handleClearTray = useCallback(() => {
    if (answered || placedTokens.length === 0) return;
    setBankTokens((prev) => [...prev, ...placedTokens]);
    setPlacedTokens([]);
  }, [answered, placedTokens]);

  const isReadyToCheck = Boolean(
    currentQuestion && bankTokens.length === 0 && placedTokens.length === currentQuestion.words.length
  );

  const handleCheck = useCallback(() => {
    if (answered || !currentQuestion || !isReadyToCheck) return;

    const userWords = placedTokens.map((t) => t.text);
    const acceptedList = [currentQuestion.words, ...(currentQuestion.altWords || [])];
    const isCorrect = acceptedList.some(
      (ans) => ans.length === userWords.length && ans.every((w, i) => w === userWords[i])
    );

    const userSentence = joinSentence(userWords, currentQuestion.punctuation);
    const correctSentence = joinSentence(currentQuestion.words, currentQuestion.punctuation);

    const nextTotalAnswered = totalAnswered + 1;
    setAnswered(true);
    setTotalAnswered(nextTotalAnswered);
    tracker.recordAnswer(isCorrect);

    const snapshot = toLiveSnapshot(currentQuestion);
    const nowIso = new Date().toISOString();

    if (isCorrect) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      updateBestStreak(nextStreak);
      setOutcome({ isCorrect: true, userSentence, correctSentence, lostStreak: 0 });

      const ev: LiveAnswerEvent = {
        isCorrect: true,
        selectedWord: userSentence,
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
        setTimeout(() => speakEnglishSentence(correctSentence), 220);
      }
    } else {
      const lost = streak;
      const nextMiss = missCount + 1;
      setStreak(0);
      setMissCount(nextMiss);
      setOutcome({ isCorrect: false, userSentence, correctSentence, lostStreak: lost });

      const ev: LiveAnswerEvent = {
        isCorrect: false,
        selectedWord: userSentence,
        lostStreak: lost,
        answeredAtIso: nowIso,
        questionNumber: nextTotalAnswered,
        question: snapshot,
      };
      liveLastEventRef.current = ev;
      const missRec: LiveMissRecord = {
        questionNumber: nextTotalAnswered,
        selectedWord: userSentence,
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
        setTimeout(() => speakEnglishSentence(correctSentence), 420);
      }
    }
  }, [
    answered,
    currentQuestion,
    isReadyToCheck,
    placedTokens,
    streak,
    totalAnswered,
    missCount,
    targetStreak,
    soundEnabled,
    updateBestStreak,
    pushLiveUpdate,
    tracker,
  ]);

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
        unitSlug: GENERAL_VERB_UNIT_SLUG,
        studentName,
        studentId: tracker.getStudentId(),
        unitName: GENERAL_VERB_UNIT_NAME,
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
      prepareQuestion(nextQ, questionIndex + 1);
      pushLiveUpdate({
        status: "playing",
        streak,
        totalAnswered,
        missCount,
        currentQuestion: toLiveSnapshot(nextQ),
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

  // キーボード操作（Backspaceで1語戻す / Enterで判定・次へ / Escでモーダル閉じる）
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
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

      if (e.key === "Backspace") {
        e.preventDefault();
        handleUndoLast();
      } else if (e.key === "Enter" && isReadyToCheck) {
        e.preventDefault();
        handleCheck();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hintModalOpen, screen, answered, isReadyToCheck, handleUndoLast, handleCheck, handleNext]);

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
    setHintModalOpen(false);
    setScreen("start");
  };

  const isReach = streak === targetStreak - 1;
  const isHot = streak >= Math.ceil(targetStreak * 0.5) && !isReach;

  // ドラッグ中の挿入ライン計算用（現在ドラッグ中のトークン以外の配置済みリスト）
  const visiblePlacedForInsert = dragView?.isDragging
    ? placedTokens.filter((t) => t.uid !== dragView.token.uid)
    : placedTokens;

  return (
    <main className="app-shell">
      <AnimatePresence mode="wait">
        {screen === "start" && (
          <motion.section
            key="gverb-start"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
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
                <span className="font-mono">WORD BLOCKS 50Q</span>
              </div>
              <button type="button" className="ghost-toggle" onClick={toggleSound}>
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>音声 {soundEnabled ? "ON" : "OFF"}</span>
              </button>
            </div>

            <div className="sheet start-sheet">
              <div className="start-header">
                <div>
                  <div className="eyebrow font-en">GENERAL VERBS — SENTENCE BUILDER</div>
                  <h1 className="start-title">一般動詞・三単現 語順ブロックチャレンジ</h1>
                  <p className="start-lead">
                    平叙文・三単現（-s/-es）・否定文（don&apos;t / doesn&apos;t）・疑問文（Do / Does）を、英単語ブロックの並び替えで完全マスターします。
                  </p>
                </div>
                <div className="target-monogram">
                  <span className="target-monogram-num font-mono">{targetStreak}</span>
                  <span className="target-monogram-label">連続正解でクリア</span>
                </div>
              </div>

              <div className="start-body">
                <div className="rules-grid">
                  <div className="rule-cell">
                    <div className="rule-index font-mono">01 / DRAG &amp; TAP</div>
                    <p className="rule-heading">タップでもドラッグでも操作OK</p>
                    <p className="rule-desc">
                      単語ブロックをポンポンタップ、または指で引っ張って好きな位置へ差し込めます。
                    </p>
                  </div>
                  <div className="rule-cell">
                    <div className="rule-index font-mono">02 / 3 FORMS</div>
                    <p className="rule-heading">肯定・否定・疑問＆三単現50問</p>
                    <p className="rule-desc">
                      語順と三単現の変化を体で覚えます。判定後はネイティブ音声で英文を読み上げ。
                    </p>
                  </div>
                  <div className="rule-cell">
                    <div className="rule-index font-mono">03 / RESET</div>
                    <p className="rule-heading is-warn">1ミスで 0問目へリセット</p>
                    <p className="rule-desc">
                      {targetStreak}問連続で自動提出＆ランキング登録。間違えた直後だけルール表が見られます。
                    </p>
                  </div>
                </div>

                <form className="entry-form" onSubmit={handleStartSubmit} noValidate>
                  <div>
                    <div className="field-head">
                      <label htmlFor="gverb-name-input" className="field-label">
                        氏名
                      </label>
                      <span className="field-note">提出確認・ランキング表示に使います</span>
                    </div>
                    <div className="name-row">
                      <input
                        id="gverb-name-input"
                        type="text"
                        className={`name-input${nameError ? " input-error" : ""}`}
                        maxLength={30}
                        placeholder="例：山田 太郎"
                        autoComplete="name"
                        autoFocus
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (e.target.value.trim()) setNameError("");
                        }}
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
                    <span>挑戦前に「一般動詞・三単現 語順ルール表」を確認</span>
                  </button>
                  <div className="record-stat">
                    <span>この端末の最高連続</span>
                    <strong className="font-mono">
                      {String(bestStreak).padStart(2, "0")} / {targetStreak}
                    </strong>
                  </div>
                </div>

                {!isStorageConfigured && (
                  <div className="demo-notice">
                    テストモードで動作中（Supabase / GAS の環境変数未設定）
                  </div>
                )}

                <MiniRankingCard unitSlug={GENERAL_VERB_UNIT_SLUG} />
              </div>
            </div>
          </motion.section>
        )}

        {screen === "play" && currentQuestion && (
          <motion.section
            key="gverb-play"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22 }}
          >
            {/* HUD */}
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

            {/* 並び替えステージ */}
            <AnimatePresence mode="wait">
              <motion.article
                key={questionIndex}
                className={`sheet question-stage${
                  answered
                    ? outcome?.isCorrect
                      ? " state-correct"
                      : " state-wrong"
                    : ""
                }`}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.2 }}
              >
                <div className="stage-head">
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span className={`stage-kicker${isReach ? " is-reach" : isHot ? " is-hot" : ""}`}>
                      {answered
                        ? outcome?.isCorrect
                          ? `STEP ${String(streak).padStart(2, "0")} CLEARED`
                          : "STREAK RESET"
                        : `STEP ${String(streak + 1).padStart(2, "0")} / ${targetStreak}`}
                    </span>
                    <span className={`case-tag ${getToneTagClass(currentQuestion.badgeTone)}`}>
                      {currentQuestion.category}
                    </span>
                  </div>
                  <span className="stage-qnum font-mono">
                    Q.{String(answered ? totalAnswered : totalAnswered + 1).padStart(2, "0")}
                  </span>
                </div>

                {/* 日本語お題 */}
                <div className="order-prompt-box">
                  <div className="order-prompt-kicker">次の日本語に合うように英単語を並べよう</div>
                  <p className="order-prompt-ja">{currentQuestion.ja}</p>
                </div>

                {/* 解答トレイ（ドロップ先＆並び替えエリア） */}
                <div className="order-tray-section">
                  <div className="order-tray-head">
                    <span className="tile-bank-label">
                      解答エリア（タップで戻す／左右ドラッグで順番入れ替え）
                    </span>
                    {!answered && (
                      <div className="tile-bank-controls">
                        <button
                          type="button"
                          className="ghost-toggle"
                          onClick={handleUndoLast}
                          disabled={placedTokens.length === 0}
                        >
                          <Delete size={13} />
                          <span>1語戻す</span>
                        </button>
                        <button
                          type="button"
                          className="ghost-toggle"
                          onClick={handleClearTray}
                          disabled={placedTokens.length === 0}
                        >
                          <span>リセット</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    ref={trayRef}
                    className={`answer-tray${
                      dragView?.isDragging && dragView.overTray ? " is-drop-active" : ""
                    }${
                      answered
                        ? outcome?.isCorrect
                          ? " is-ok"
                          : " is-ng"
                        : ""
                    }`}
                  >
                    {visiblePlacedForInsert.length === 0 && !dragView?.isDragging ? (
                      <div className="answer-tray-placeholder">
                        <Hand size={15} />
                        <span>下のブロックをタップ、またはここへドラッグして並べよう</span>
                      </div>
                    ) : (
                      <div className="answer-tray-tokens">
                        {visiblePlacedForInsert.map((token, idx) => {
                          const showInsertBefore =
                            dragView?.isDragging &&
                            dragView.overTray &&
                            dragView.insertIndex === idx;

                          return (
                            <Fragment key={token.uid}>
                              {showInsertBefore && (
                                <span className="drop-caret" aria-hidden="true" />
                              )}
                              <motion.div
                                layout
                                transition={{ type: "spring", stiffness: 520, damping: 34 }}
                                ref={(el) => {
                                  if (el) placedItemRefs.current.set(token.uid, el);
                                  else placedItemRefs.current.delete(token.uid);
                                }}
                                onPointerDown={(e) =>
                                  startPointerInteraction(e, token, "placed", idx)
                                }
                                className={`word-block word-block-placed font-en${
                                  answered
                                    ? outcome?.isCorrect
                                      ? " is-ok"
                                      : " is-ng"
                                    : ""
                                }`}
                                role="button"
                                tabIndex={answered ? -1 : 0}
                                aria-label={`配置済み単語 ${token.text}`}
                              >
                                {!answered && (
                                  <GripVertical
                                    size={13}
                                    className="word-block-grip"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{token.text}</span>
                              </motion.div>
                            </Fragment>
                          );
                        })}

                        {dragView?.isDragging &&
                          dragView.overTray &&
                          dragView.insertIndex === visiblePlacedForInsert.length && (
                            <span className="drop-caret" aria-hidden="true" />
                          )}

                        <span className="answer-punctuation font-en" aria-hidden="true">
                          {currentQuestion.punctuation}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 下部の単語ブロックバンク（未回答時） */}
                {!answered && (
                  <div className="word-bank-panel">
                    <div className="word-bank-tokens">
                      {bankTokens.length === 0 ? (
                        <span className="word-bank-done-note">
                          すべてのブロックを並べました！語順を確認して「判定する」を押そう
                        </span>
                      ) : (
                        bankTokens.map((token, idx) => {
                          const isBeingDragged =
                            dragView?.isDragging && dragView.token.uid === token.uid;
                          return (
                            <motion.div
                              key={token.uid}
                              layout
                              transition={{ type: "spring", stiffness: 500, damping: 34 }}
                              onPointerDown={(e) =>
                                startPointerInteraction(e, token, "bank", idx)
                              }
                              className={`word-block word-block-bank font-en${
                                isBeingDragged ? " is-ghost-origin" : ""
                              }`}
                              role="button"
                              tabIndex={0}
                              aria-label={`単語ブロック ${token.text}`}
                            >
                              <GripVertical
                                size={13}
                                className="word-block-grip"
                                aria-hidden="true"
                              />
                              <span>{token.text}</span>
                            </motion.div>
                          );
                        })
                      )}
                    </div>

                    <div style={{ marginTop: "16px" }}>
                      <button
                        type="button"
                        className="btn-brand"
                        disabled={!isReadyToCheck}
                        style={
                          isReadyToCheck
                            ? undefined
                            : { opacity: 0.45, boxShadow: "none", cursor: "not-allowed" }
                        }
                        onClick={handleCheck}
                      >
                        <Check size={17} strokeWidth={3} />
                        <span>
                          {isReadyToCheck
                            ? "この語順で判定する"
                            : `あと ${bankTokens.length} 個のブロックを並べよう`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 回答後フィードバック */}
                <AnimatePresence>
                  {answered && outcome && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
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
                                  ? `${targetStreak}問連続クリア達成！`
                                  : `正解！（連続 ${streak} 問目）`}
                              </span>
                            </span>
                          ) : (
                            <span className="judge-text is-ng">
                              <X size={17} strokeWidth={3} />
                              <span>不正解</span>
                            </span>
                          )}

                          <span className={`case-tag ${getToneTagClass(currentQuestion.badgeTone)}`}>
                            {currentQuestion.category}
                          </span>

                          <button
                            type="button"
                            className="ghost-toggle"
                            style={{ marginLeft: "auto" }}
                            onClick={() => speakEnglishSentence(outcome.correctSentence)}
                          >
                            <Volume2 size={14} />
                            <span>英文を聴く</span>
                          </button>
                        </div>

                        {!outcome.isCorrect && (
                          <>
                            <p className="order-correct-sentence font-en">
                              正解：<strong>{outcome.correctSentence}</strong>
                            </p>
                            <p className="reset-note">
                              {outcome.lostStreak > 0
                                ? `連続 ${outcome.lostStreak} 問でストップ。記録は 0 にリセットされました。`
                                : "記録は 0 のままです。語順ルールを確認して再挑戦しよう！"}
                            </p>
                          </>
                        )}

                        <p className="explanation-body">{currentQuestion.explanation}</p>
                      </div>

                      <div className="stage-actions">
                        {!outcome.isCorrect && (
                          <button
                            type="button"
                            className="btn-paper-outline"
                            onClick={() => setHintModalOpen(true)}
                          >
                            <BookOpen size={15} />
                            <span>一般動詞・三単現 語順ルール表で復習する</span>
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
                                <span>次の問題へ（{streak + 1} / {targetStreak}）</span>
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
                </AnimatePresence>

                <div className="kbd-footer">
                  <span>
                    操作：ブロックを<strong>タップ</strong>または<strong>ドラッグ</strong>で並び替え
                  </span>
                  <span>
                    <span className="kbd-chip">Backspace</span> 戻る /{" "}
                    <span className="kbd-chip">Enter</span> 判定・次へ
                  </span>
                </div>
              </motion.article>
            </AnimatePresence>
          </motion.section>
        )}

        {screen === "clear" && clearRecord && (
          <ClearScreen
            key="gverb-clear"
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

      {/* 指・カーソルに吸い付いて追従するドラッグ中フローティングブロック */}
      {dragView?.isDragging && (
        <div
          className="word-block word-block-floating font-en"
          style={{
            left: dragView.x,
            top: dragView.y,
          }}
          aria-hidden="true"
        >
          <GripVertical size={13} className="word-block-grip" />
          <span>{dragView.token.text}</span>
        </div>
      )}

      {/* 一般動詞・三単現 語順ルール表モーダル（スタート画面 & 間違えた直後のみ） */}
      <AnimatePresence>
        {hintModalOpen && (
          <motion.div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gverb-hint-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setHintModalOpen(false);
            }}
          >
            <motion.div
              className="modal-dialog modal-dialog-wide"
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
            >
              <div className="modal-header">
                <div>
                  <h2 id="gverb-hint-title" className="modal-title">
                    一般動詞・三単現 語順ルール表
                  </h2>
                  <p className="modal-subtitle">
                    肯定文・否定文・疑問文のブロックの並べ方を確認しよう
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
                <div className="table-wrap">
                  <table className="pronoun-table">
                    <thead>
                      <tr>
                        <th>文のタイプ</th>
                        <th>語順の公式</th>
                        <th>例文</th>
                      </tr>
                    </thead>
                    <tbody>
                      {GENERAL_VERB_RULE_ROWS.map((row) => (
                        <tr key={row.type}>
                          <td>{row.type}</td>
                          <td>{row.order}</td>
                          <td className="font-en">{row.example}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="tips-box">
                  <p className="tips-box-title">テストで間違えやすい3つのポイント</p>
                  <ul>
                    <li>
                      <strong>doesn&apos;t / Does の後ろは必ず原形</strong>：<code>Does Ken plays</code> や <code>He doesn&apos;t has</code> はNG！<code>play</code> / <code>have</code> に戻そう。
                    </li>
                    <li>
                      <strong>always / usually / often / sometimes の位置</strong>：一般動詞の<strong>すぐ前</strong>に置きます（例：<code>He always gets up</code>）。
                    </li>
                    <li>
                      <strong>場所・時は文のうしろ</strong>：<code>in the park</code>、<code>after school</code>、<code>every day</code> は「主語＋動詞＋目的語」のあとに並べます。
                    </li>
                  </ul>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-ink"
                  style={{ padding: "10px 22px", fontSize: "13.5px" }}
                  onClick={() => setHintModalOpen(false)}
                >
                  閉じる
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
