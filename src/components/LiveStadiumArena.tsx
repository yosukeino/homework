"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  Check,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { playSoundEffect } from "@/lib/sound";
import type { LiveMissRecord, LiveQuestionSnapshot, LiveSessionRecord } from "@/types/live";
import { LiveStreakTower, type TowerCollapseEvent } from "./LiveStreakTower";

interface LiveStadiumArenaProps {
  sessions: LiveSessionRecord[];
  teacherMode?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  onRefresh: () => void;
  onSelectStudentDetail: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onClearAll: () => void;
  storageMode: "supabase" | "memory";
  nowMs: number;
}

const CLEARED_DISPLAY_GRACE_MS = 60 * 1000;
const IDLE_HIDE_MS = 5 * 60 * 1000;

type BroadcastBannerKind = "collapse" | "overtake" | "reach" | "clear";

interface BroadcastBanner {
  id: string;
  kind: BroadcastBannerKind;
  kicker: string;
  headline: string;
  subline?: string;
}

interface TickerEntry {
  id: string;
  kind: BroadcastBannerKind | "info";
  text: string;
  timeText: string;
}

interface RankedPlayer {
  session: LiveSessionRecord;
  rank: number;
  isVocab: boolean;
  towerValue: number;
  towerMax: number;
  progressPct: number;
  remaining: number;
  isReach: boolean;
  pressureLevel: 0 | 1 | 2 | 3;
  stageLabel: string | null;
}

function pickArenaCrashCopy(
  name: string,
  lost: number
): { kicker: string; headline: string } {
  if (lost >= 15) {
    return {
      kicker: "💀 悲報",
      headline: `${name}  ${lost} → 0`,
    };
  }
  if (lost >= 10) {
    return {
      kicker: "😱 大崩壊",
      headline: `${name}  ${lost} → 0`,
    };
  }
  return {
    kicker: "💥 崩壊",
    headline: `${name}  ${lost} → 0`,
  };
}

function isVocabUnit(slug: string): boolean {
  return slug.startsWith("vocab-");
}

function getVocabCombo(s: LiveSessionRecord): number {
  if (s.status === "wrong") return 0;
  if (typeof s.lastEvent?.combo === "number") {
    return Math.max(0, s.lastEvent.combo);
  }
  // combo未送信の旧セッション向けフォールバック
  return Math.min(s.streak, 15);
}

function formatNowClock(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatShortElapsed(
  startedIso: string,
  updatedIso: string,
  status: string,
  nowMs: number
): string {
  const startMs = new Date(startedIso).getTime();
  const endMs = status === "cleared" ? new Date(updatedIso).getTime() : nowMs;
  const sec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function rankSessions(list: LiveSessionRecord[]): RankedPlayer[] {
  const decorated = list.map((session) => {
    const isVocab = isVocabUnit(session.unitSlug);
    const target = Math.max(1, session.targetStreak);
    const progressPct = Math.min(100, Math.round((session.streak / target) * 100));
    const remaining = Math.max(0, target - session.streak);
    const towerValue = isVocab ? getVocabCombo(session) : session.streak;
    const towerMax = isVocab ? 15 : Math.min(20, target);
    const isReach =
      session.status !== "cleared" &&
      session.streak > 0 &&
      remaining <= (target <= 10 ? 2 : 3);

    let pressureLevel: 0 | 1 | 2 | 3 = 0;
    if (session.status !== "cleared" && session.streak > 0) {
      if (remaining === 1) {
        pressureLevel = 3;
      } else if (remaining <= (target <= 10 ? 2 : 3)) {
        pressureLevel = 2;
      } else if (session.streak >= Math.floor(target * 0.75)) {
        pressureLevel = 1;
      }
    }

    const stageLabel = isVocab
      ? session.lastEvent?.stageLabel || session.currentQuestion?.category || null
      : null;

    return {
      session,
      rank: 1,
      isVocab,
      towerValue,
      towerMax,
      progressPct,
      remaining,
      isReach,
      pressureLevel,
      stageLabel,
    };
  });

  decorated.sort((a, b) => {
    const aCleared = a.session.status === "cleared" ? 1 : 0;
    const bCleared = b.session.status === "cleared" ? 1 : 0;
    if (aCleared !== bCleared) return bCleared - aCleared;

    if (aCleared && bCleared) {
      if (a.session.missCount !== b.session.missCount) {
        return a.session.missCount - b.session.missCount;
      }
      const aDur =
        new Date(a.session.updatedAtIso).getTime() - new Date(a.session.startedAtIso).getTime();
      const bDur =
        new Date(b.session.updatedAtIso).getTime() - new Date(b.session.startedAtIso).getTime();
      return aDur - bDur;
    }

    if (a.progressPct !== b.progressPct) return b.progressPct - a.progressPct;
    if (a.towerValue !== b.towerValue) return b.towerValue - a.towerValue;
    if (a.session.missCount !== b.session.missCount) {
      return a.session.missCount - b.session.missCount;
    }
    return b.session.updatedAtIso.localeCompare(a.session.updatedAtIso);
  });

  return decorated.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

function formatMissClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function ArenaMissSentence({ question }: { question: LiveQuestionSnapshot }) {
  const blank = <span className="arena-miss-blank">{question.answer}</span>;
  const isDialogue = Boolean(
    question.speaker || question.dialogueBefore || question.dialogueAfter
  );

  if (isDialogue) {
    return (
      <div className="arena-miss-dialogue">
        {question.dialogueBefore && (
          <div>
            <span className="arena-miss-speaker font-mono">
              {question.dialogueBefore.speaker}:
            </span>{" "}
            {question.dialogueBefore.text}
          </div>
        )}
        <div>
          {question.speaker && (
            <>
              <span className="arena-miss-speaker font-mono">{question.speaker}:</span>{" "}
            </>
          )}
          {question.before}
          {blank}
          {question.after}
        </div>
        {question.dialogueAfter && (
          <div>
            <span className="arena-miss-speaker font-mono">
              {question.dialogueAfter.speaker}:
            </span>{" "}
            {question.dialogueAfter.text}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="arena-miss-sentence">
      {question.before}
      {blank}
      {question.after}
    </div>
  );
}

const DEMO_SAMPLE_MISSES: LiveQuestionSnapshot[] = [
  {
    id: 101,
    category: "時・月",
    badgeTone: "blue",
    before: "We go to Okinawa ",
    after: " August.",
    answer: "in",
    ja: "私たちは8月に沖縄へ行きます。",
    choices: ["in", "on", "at", "for"],
    explanation: "「月（August）」の前には枠を表す in を使います。",
  },
  {
    id: 102,
    category: "定番表現",
    badgeTone: "emerald",
    before: "Ken is good ",
    after: " playing soccer.",
    answer: "at",
    ja: "ケンはサッカーをするのが得意です。",
    choices: ["at", "in", "on", "with"],
    explanation: "「〜が得意だ」は be good at 〜 の定番フレーズです。",
  },
];

/**
 * 授業前の動作確認・デモ演出用 擬似バトルフレーム生成
 */
function makeDemoFrame(
  baseTimeMs: number,
  players: Array<{
    id: string;
    name: string;
    status: LiveSessionRecord["status"];
    streak: number;
    best: number;
    miss: number;
    total: number;
    lost?: number;
  }>
): LiveSessionRecord[] {
  const nowIso = new Date().toISOString();
  return players.map((p, idx) => {
    const sampleQ = DEMO_SAMPLE_MISSES[idx % DEMO_SAMPLE_MISSES.length];
    const wrongPick = sampleQ.choices.find((c) => c !== sampleQ.answer) || "on";
    const missHistory: LiveMissRecord[] =
      p.miss > 0
        ? [
            {
              questionNumber: p.total,
              selectedWord: wrongPick,
              lostStreak: p.lost ?? 0,
              missedAtIso: new Date(
                p.lost && p.lost > 0 ? Date.now() : baseTimeMs + 15000 + idx * 1000
              ).toISOString(),
              question: sampleQ,
            },
          ]
        : [];

    return {
      sessionId: `demo-${p.id}`,
      unitSlug: "prepositions",
      unitName: "中1英語・前置詞ドリル（デモバトル）",
      studentName: p.name,
      status: p.status,
      streak: p.streak,
      bestStreak: p.best,
      targetStreak: 20,
      totalAnswered: p.total,
      missCount: p.miss,
      startedAtIso: new Date(baseTimeMs - idx * 3000).toISOString(),
      updatedAtIso: nowIso,
      currentQuestion: null,
      lastEvent:
        p.lost && p.lost > 0
          ? {
              isCorrect: false,
              selectedWord: wrongPick,
              lostStreak: p.lost,
              answeredAtIso: nowIso,
              questionNumber: p.total,
              question: sampleQ,
            }
          : null,
      missHistory,
    };
  });
}

const CONFETTI_PIECES = Array.from({ length: 28 }).map((_, i) => ({
  id: i,
  leftPct: (i * 3.7 + (i % 5) * 4) % 100,
  delay: (i % 7) * 0.09,
  duration: 2.1 + (i % 4) * 0.35,
  color: ["#facc15", "#34d399", "#38bdf8", "#f472b6", "#fb923c"][i % 5],
  rotate: (i % 2 === 0 ? 1 : -1) * (180 + (i % 5) * 65),
}));

export function LiveStadiumArena({
  sessions,
  teacherMode = false,
  soundEnabled,
  onToggleSound,
  isPaused,
  onTogglePause,
  onRefresh,
  onSelectStudentDetail,
  onDeleteSession,
  onClearAll,
  storageMode,
  nowMs,
}: LiveStadiumArenaProps) {
  const [unitFilter, setUnitFilter] = useState<string>("all");
  const [showArchive, setShowArchive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // デモバトル状態（Supabase非書込・ローカル演出確認用）
  const [demoSessions, setDemoSessions] = useState<LiveSessionRecord[] | null>(null);
  const demoTimersRef = useRef<number[]>([]);

  // 演出ステート
  const [collapseMap, setCollapseMap] = useState<Record<string, TowerCollapseEvent>>({});
  const [overtakeHighlightId, setOvertakeHighlightId] = useState<string | null>(null);
  const [banner, setBanner] = useState<BroadcastBanner | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [stadiumFlash, setStadiumFlash] = useState<"none" | "mid" | "massive">("none");
  const [ticker, setTicker] = useState<TickerEntry[]>([]);
  const [focusedMissSessionId, setFocusedMissSessionId] = useState<string | null>(null);
  const tauntSeedRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);

  // 差分検知用リファレンス
  const prevStateRef = useRef<
    Map<
      string,
      {
        streak: number;
        towerValue: number;
        missCount: number;
        status: LiveSessionRecord["status"];
        isReach: boolean;
        pressureLevel: 0 | 1 | 2 | 3;
      }
    >
  >(new Map());
  const prevLeaderIdRef = useRef<string | null>(null);
  const hasHydratedRef = useRef(false);
  const bannerTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);
  const overtakeTimerRef = useRef<number | null>(null);

  // 現役セッションの絞り込み（デフォルト：同一生徒の最新1件のみ・クリア後60秒で自動退出・5分放置で自動非表示）
  const { activeSessions, archivedClearedCount, hiddenTotalCount } = useMemo(() => {
    if (demoSessions) {
      return {
        activeSessions: demoSessions,
        archivedClearedCount: 0,
        hiddenTotalCount: 0,
      };
    }

    const sortedByLatest = [...sessions].sort((a, b) =>
      b.updatedAtIso.localeCompare(a.updatedAtIso)
    );

    if (showArchive) {
      return {
        activeSessions: sortedByLatest,
        archivedClearedCount: sortedByLatest.filter((s) => s.status === "cleared").length,
        hiddenTotalCount: 0,
      };
    }

    const seenStudents = new Set<string>();
    const kept: LiveSessionRecord[] = [];
    let clearedHidden = 0;
    let totalHidden = 0;

    for (const s of sortedByLatest) {
      const studentKey = s.studentName.trim().toLowerCase();
      if (seenStudents.has(studentKey)) {
        totalHidden += 1;
        if (s.status === "cleared") clearedHidden += 1;
        continue;
      }

      const updatedMs = new Date(s.updatedAtIso).getTime();
      const ageMs = Number.isNaN(updatedMs) ? 0 : Math.max(0, nowMs - updatedMs);

      if (s.status === "cleared" && ageMs > CLEARED_DISPLAY_GRACE_MS) {
        seenStudents.add(studentKey);
        clearedHidden += 1;
        totalHidden += 1;
        continue;
      }

      if (s.status !== "cleared" && ageMs > IDLE_HIDE_MS) {
        seenStudents.add(studentKey);
        totalHidden += 1;
        continue;
      }

      seenStudents.add(studentKey);
      kept.push(s);
    }

    return {
      activeSessions: kept,
      archivedClearedCount: clearedHidden,
      hiddenTotalCount: totalHidden,
    };
  }, [demoSessions, sessions, showArchive, nowMs]);

  // 単元一覧（フィルター用）
  const availableUnits = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; count: number }>();
    for (const s of activeSessions) {
      const existing = map.get(s.unitSlug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(s.unitSlug, { slug: s.unitSlug, name: s.unitName, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [activeSessions]);

  const effectiveFilter =
    unitFilter !== "all" && !availableUnits.some((u) => u.slug === unitFilter)
      ? "all"
      : unitFilter;

  const filteredSessions = useMemo(() => {
    if (effectiveFilter === "all") return activeSessions;
    return activeSessions.filter((s) => s.unitSlug === effectiveFilter);
  }, [activeSessions, effectiveFilter]);

  const rankedPlayers = useMemo(() => rankSessions(filteredSessions), [filteredSessions]);

  // 表示中メンバーの「直前に間違った問題」一覧（新しいミス順）
  const recentMissItems = useMemo(() => {
    const items: Array<{
      sessionId: string;
      studentName: string;
      unitName: string;
      miss: LiveMissRecord;
    }> = [];
    for (const p of rankedPlayers) {
      const latest = p.session.missHistory[0];
      if (latest && latest.question) {
        items.push({
          sessionId: p.session.sessionId,
          studentName: p.session.studentName,
          unitName: p.session.unitName,
          miss: latest,
        });
      }
    }
    items.sort((a, b) => b.miss.missedAtIso.localeCompare(a.miss.missedAtIso));
    return items;
  }, [rankedPlayers]);

  const activeMissItem = useMemo(() => {
    if (recentMissItems.length === 0) return null;
    if (focusedMissSessionId) {
      const found = recentMissItems.find((m) => m.sessionId === focusedMissSessionId);
      if (found) return found;
    }
    return recentMissItems[0];
  }, [recentMissItems, focusedMissSessionId]);

  const pushTicker = useCallback((kind: TickerEntry["kind"], text: string) => {
    const entry: TickerEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      text,
      timeText: formatNowClock(),
    };
    setTicker((prev) => [entry, ...prev].slice(0, 14));
  }, []);

  const showBanner = useCallback((next: Omit<BroadcastBanner, "id">, durationMs = 3000) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBanner({ ...next, id });
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner((curr) => (curr?.id === id ? null : curr));
    }, durationMs);
  }, []);

  // フルスクリーン状態監視
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ブラウザ制限時は無視
    }
  }, []);

  // クリーンアップ
  useEffect(() => {
    const demoTimers = demoTimersRef;
    return () => {
      demoTimers.current.forEach((t) => window.clearTimeout(t));
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
      if (overtakeTimerRef.current) window.clearTimeout(overtakeTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // 差分イベント検知エンジン（崩壊・逆転・リーチ・クリア）
  useEffect(() => {
    if (rankedPlayers.length === 0) {
      prevStateRef.current.clear();
      prevLeaderIdRef.current = null;
      return;
    }

    const prevMap = prevStateRef.current;

    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      for (const p of rankedPlayers) {
        prevMap.set(p.session.sessionId, {
          streak: p.session.streak,
          towerValue: p.towerValue,
          missCount: p.session.missCount,
          status: p.session.status,
          isReach: p.isReach,
          pressureLevel: p.pressureLevel,
        });
      }
      prevLeaderIdRef.current = rankedPlayers[0]?.session.sessionId ?? null;
      return;
    }

    let highestPriorityBanner: {
      priority: number;
      data: Omit<BroadcastBanner, "id">;
      duration: number;
    } | null = null;
    let playedSound = false;

    const considerBanner = (
      priority: number,
      data: Omit<BroadcastBanner, "id">,
      duration = 3000
    ) => {
      if (!highestPriorityBanner || priority > highestPriorityBanner.priority) {
        highestPriorityBanner = { priority, data, duration };
      }
    };

    for (const p of rankedPlayers) {
      const s = p.session;
      const prev = prevMap.get(s.sessionId);

      if (prev) {
        // 1. クリア達成検知
        if (prev.status !== "cleared" && s.status === "cleared") {
          pushTicker("clear", `🏆 ${s.studentName} CLEAR!`);
          considerBanner(
            100,
            {
              kind: "clear",
              kicker: s.missCount === 0 ? "🏆 PERFECT CLEAR" : "🏆 CLEAR",
              headline: s.studentName,
            },
            3200
          );
          setShowConfetti(true);
          if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
          confettiTimerRef.current = window.setTimeout(() => setShowConfetti(false), 3600);
          playSoundEffect("stadiumClear", soundEnabled);
          playedSound = true;
        }

        // 2. タワー崩壊検知（ミス数増、または連続正解急落）
        const missIncreased = s.missCount > prev.missCount;
        const streakDropped = !p.isVocab && prev.streak > 0 && s.streak < prev.streak;
        const vocabComboDropped =
          p.isVocab && prev.towerValue > 0 && p.towerValue === 0 && s.status === "wrong";

        if (missIncreased || streakDropped || vocabComboDropped) {
          // 新しいミスが発生したら「直前のミス」パネルをその生徒に自動フォーカス
          setFocusedMissSessionId(s.sessionId);

          const lostCount = Math.max(
            s.lastEvent?.lostStreak ?? 0,
            prev.towerValue,
            1
          );
          if (lostCount >= 3) {
            tauntSeedRef.current += 1;
            const copy = pickArenaCrashCopy(s.studentName, lostCount);
            const collapseId = `${s.sessionId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

            setCollapseMap((curr) => ({
              ...curr,
              [s.sessionId]: {
                id: collapseId,
                lostCount,
                isVocabCombo: p.isVocab,
              },
            }));

            window.setTimeout(() => {
              setCollapseMap((curr) => {
                if (curr[s.sessionId]?.id !== collapseId) return curr;
                const next = { ...curr };
                delete next[s.sessionId];
                return next;
              });
            }, 2100);

            // 5連続以上崩壊時はスタジアム全体が赤くフラッシュ＆振動！
            if (lostCount >= 5) {
              setStadiumFlash(lostCount >= 10 ? "massive" : "mid");
              if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
              flashTimerRef.current = window.setTimeout(
                () => setStadiumFlash("none"),
                lostCount >= 10 ? 900 : 550
              );
            }

            pushTicker(
              "collapse",
              `${lostCount >= 15 ? "💀" : "💥"} ${s.studentName} ${lostCount} → 0`
            );

            considerBanner(
              lostCount >= 15 ? 95 : 85,
              {
                kind: "collapse",
                kicker: copy.kicker,
                headline: copy.headline,
              },
              lostCount >= 10 ? 2900 : 2300
            );

            if (!playedSound) {
              playSoundEffect(
                lostCount >= 10 ? "failTaunt" : "crumble",
                soundEnabled,
                lostCount
              );
              playedSound = true;
            }
          }
        }

        // 3. 終盤プレッシャー段階アップ検知
        if (p.pressureLevel > prev.pressureLevel) {
          if (p.pressureLevel === 3) {
            pushTicker("reach", `💀 ${s.studentName} ラスト1問`);
            considerBanner(
              72,
              {
                kind: "reach",
                kicker: "💀 ラスト1問",
                headline: `${s.studentName}  ${s.streak} / ${s.targetStreak}`,
              },
              2400
            );
            if (!playedSound) {
              playSoundEffect("reach", soundEnabled);
              playedSound = true;
            }
          } else if (p.pressureLevel === 2) {
            pushTicker("reach", `🔥 ${s.studentName} あと${p.remaining}問`);
            if (!playedSound) {
              playSoundEffect("reach", soundEnabled);
              playedSound = true;
            }
          }
        }
      }

      prevMap.set(s.sessionId, {
        streak: s.streak,
        towerValue: p.towerValue,
        missCount: s.missCount,
        status: s.status,
        isReach: p.isReach,
        pressureLevel: p.pressureLevel,
      });
    }

    // 4. 首位逆転検知（2人以上参加時、トップが別生徒に交代＆新トップが1以上進んでいる）
    const currentLeader = rankedPlayers[0];
    const prevLeaderId = prevLeaderIdRef.current;
    if (
      rankedPlayers.length >= 2 &&
      currentLeader &&
      prevLeaderId &&
      currentLeader.session.sessionId !== prevLeaderId &&
      (currentLeader.session.streak > 0 || currentLeader.session.status === "cleared")
    ) {
      const leaderName = currentLeader.session.studentName;
      pushTicker("overtake", `👑 逆転1位 ${leaderName}`);
      considerBanner(
        90,
        {
          kind: "overtake",
          kicker: "👑 逆転1位",
          headline: leaderName,
        },
        2400
      );

      setOvertakeHighlightId(currentLeader.session.sessionId);
      if (overtakeTimerRef.current) window.clearTimeout(overtakeTimerRef.current);
      overtakeTimerRef.current = window.setTimeout(() => setOvertakeHighlightId(null), 2400);

      if (!playedSound) {
        playSoundEffect("overtake", soundEnabled);
      }
    }

    prevLeaderIdRef.current = currentLeader?.session.sessionId ?? null;

    if (highestPriorityBanner !== null) {
      const chosen = highestPriorityBanner as {
        priority: number;
        data: Omit<BroadcastBanner, "id">;
        duration: number;
      };
      showBanner(chosen.data, chosen.duration);
    }
  }, [rankedPlayers, soundEnabled, pushTicker, showBanner]);

  // 擬似デモバトル再生
  const stopDemoBattle = useCallback(() => {
    demoTimersRef.current.forEach((t) => window.clearTimeout(t));
    demoTimersRef.current = [];
    setDemoSessions(null);
    setCollapseMap({});
    setBanner(null);
    setShowConfetti(false);
    hasHydratedRef.current = false;
    prevStateRef.current.clear();
    prevLeaderIdRef.current = null;
  }, []);

  const startDemoBattle = useCallback(() => {
    stopDemoBattle();
    const baseMs = Date.now() - 42_000;

    // 初期配置（ハイドレーション済みにしてからステップを進める）
    const frame0 = makeDemoFrame(baseMs, [
      { id: "haruki", name: "ハルキ", status: "playing", streak: 14, best: 14, miss: 0, total: 14 },
      { id: "mio", name: "ミオ", status: "playing", streak: 12, best: 12, miss: 0, total: 12 },
      { id: "souta", name: "ソウタ", status: "playing", streak: 9, best: 9, miss: 1, total: 13 },
      { id: "yui", name: "ユイ", status: "playing", streak: 7, best: 11, miss: 1, total: 19 },
      { id: "ren", name: "レン", status: "playing", streak: 5, best: 5, miss: 0, total: 5 },
    ]);
    setDemoSessions(frame0);
    setTicker([
      {
        id: "demo-start",
        kind: "info",
        text: "🎬 デモバトル開始！ハルキが14連続でトップを快走中！",
        timeText: formatNowClock(),
      },
    ]);

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(fn, delayMs);
      demoTimersRef.current.push(id);
    };

    // 2.2秒後：ハルキが17連続リーチ！
    schedule(2200, () => {
      setDemoSessions(
        makeDemoFrame(baseMs, [
          { id: "haruki", name: "ハルキ", status: "correct", streak: 17, best: 17, miss: 0, total: 17 },
          { id: "mio", name: "ミオ", status: "correct", streak: 15, best: 15, miss: 0, total: 15 },
          { id: "souta", name: "ソウタ", status: "correct", streak: 11, best: 11, miss: 1, total: 15 },
          { id: "yui", name: "ユイ", status: "correct", streak: 9, best: 11, miss: 1, total: 21 },
          { id: "ren", name: "レン", status: "correct", streak: 8, best: 8, miss: 0, total: 8 },
        ])
      );
    });

    // 4.8秒後：ハルキが19連続（あと1問!!）、ミオも17連続リーチ
    schedule(4800, () => {
      setDemoSessions(
        makeDemoFrame(baseMs, [
          { id: "haruki", name: "ハルキ", status: "correct", streak: 19, best: 19, miss: 0, total: 19 },
          { id: "mio", name: "ミオ", status: "correct", streak: 17, best: 17, miss: 0, total: 17 },
          { id: "souta", name: "ソウタ", status: "correct", streak: 13, best: 13, miss: 1, total: 17 },
          { id: "yui", name: "ユイ", status: "wrong", streak: 0, best: 11, miss: 2, total: 22, lost: 9 },
          { id: "ren", name: "レン", status: "correct", streak: 11, best: 11, miss: 0, total: 11 },
        ])
      );
    });

    // 8.2秒後：ハルキ 19連続で大崩壊!! → ミオが逆転1位!!
    schedule(8200, () => {
      setDemoSessions(
        makeDemoFrame(baseMs, [
          { id: "haruki", name: "ハルキ", status: "wrong", streak: 0, best: 19, miss: 1, total: 20, lost: 19 },
          { id: "mio", name: "ミオ", status: "correct", streak: 18, best: 18, miss: 0, total: 18 },
          { id: "souta", name: "ソウタ", status: "correct", streak: 15, best: 15, miss: 1, total: 19 },
          { id: "yui", name: "ユイ", status: "correct", streak: 3, best: 11, miss: 2, total: 25 },
          { id: "ren", name: "レン", status: "correct", streak: 14, best: 14, miss: 0, total: 14 },
        ])
      );
    });

    // 11.8秒後：ミオ 19連続あと1問！ソウタも17連続リーチ！
    schedule(11800, () => {
      setDemoSessions(
        makeDemoFrame(baseMs, [
          { id: "haruki", name: "ハルキ", status: "correct", streak: 4, best: 19, miss: 1, total: 24 },
          { id: "mio", name: "ミオ", status: "correct", streak: 19, best: 19, miss: 0, total: 19 },
          { id: "souta", name: "ソウタ", status: "correct", streak: 17, best: 17, miss: 1, total: 21 },
          { id: "yui", name: "ユイ", status: "correct", streak: 6, best: 11, miss: 2, total: 28 },
          { id: "ren", name: "レン", status: "correct", streak: 16, best: 16, miss: 0, total: 16 },
        ])
      );
    });

    // 15.0秒後：ミオ 20問連続クリア達成!!
    schedule(15000, () => {
      setDemoSessions(
        makeDemoFrame(baseMs, [
          { id: "haruki", name: "ハルキ", status: "correct", streak: 7, best: 19, miss: 1, total: 27 },
          { id: "mio", name: "ミオ", status: "cleared", streak: 20, best: 20, miss: 0, total: 20 },
          { id: "souta", name: "ソウタ", status: "correct", streak: 18, best: 18, miss: 1, total: 22 },
          { id: "yui", name: "ユイ", status: "correct", streak: 9, best: 11, miss: 2, total: 31 },
          { id: "ren", name: "レン", status: "correct", streak: 18, best: 18, miss: 0, total: 18 },
        ])
      );
    });
  }, [stopDemoBattle]);

  const gridDensityClass =
    rankedPlayers.length <= 3
      ? " density-xl"
      : rankedPlayers.length <= 6
        ? " density-lg"
        : " density-compact";

  return (
    <div
      className={`live-stadium-root${isFullscreen ? " is-fullscreen" : ""}${
        stadiumFlash !== "none" ? ` is-stadium-flash-${stadiumFlash}` : ""
      }`}
    >
      {/* 大崩壊時のスタジアム赤衝撃フラッシュ */}
      {stadiumFlash !== "none" && (
        <div className={`arena-screen-flash kind-${stadiumFlash}`} aria-hidden="true" />
      )}
      {/* 紙吹雪パーティクル（クリア達成時） */}
      {showConfetti && (
        <div className="arena-confetti-layer" aria-hidden="true">
          {CONFETTI_PIECES.map((c) => (
            <span
              key={c.id}
              className="arena-confetti-piece"
              style={{
                left: `${c.leftPct}%`,
                backgroundColor: c.color,
                animationDelay: `${c.delay}s`,
                animationDuration: `${c.duration}s`,
                ["--confetti-rot" as string]: `${c.rotate}deg`,
              }}
            />
          ))}
        </div>
      )}

      {/* スタジアム上部放送バー */}
      <div className="arena-broadcast-bar">
        <div className="arena-broadcast-left">
          <span className={`arena-onair-pill${isPaused && !demoSessions ? " is-paused" : ""}`}>
            <span className="arena-onair-dot" />
            <span className="font-en">{demoSessions ? "DEMO MATCH" : "LIVE ON AIR"}</span>
          </span>

          <div className="arena-title-group">
            <h1 className="arena-title">Inoclass LIVE STADIUM</h1>
            <span className="arena-player-count font-mono">
              <Users size={13} />
              <span>{rankedPlayers.length}人参戦中</span>
            </span>
          </div>
        </div>

        <div className="arena-controls">
          {demoSessions ? (
            <button
              type="button"
              className="arena-ctrl-btn is-demo-stop"
              onClick={stopDemoBattle}
            >
              <Square size={13} />
              <span>デモ終了</span>
            </button>
          ) : (
            <button
              type="button"
              className="arena-ctrl-btn is-demo"
              onClick={startDemoBattle}
              title="仮想生徒5名で崩壊＆逆転演出をテスト再生します（DBには保存されません）"
            >
              <Sparkles size={14} />
              <span>デモ再生</span>
            </button>
          )}

          <button
            type="button"
            className={`arena-ctrl-btn${soundEnabled ? " is-sound-on" : ""}`}
            onClick={onToggleSound}
            title="崩壊音・逆転ファンファーレ・クリア音を切り替えます"
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>演出SE {soundEnabled ? "ON" : "OFF"}</span>
          </button>

          {!demoSessions && (
            <>
              {(hiddenTotalCount > 0 || showArchive) && (
                <button
                  type="button"
                  className={`arena-ctrl-btn${showArchive ? " is-archive-on" : ""}`}
                  onClick={() => setShowArchive((v) => !v)}
                  title="クリア後60秒経過・5分以上操作がない過去セッションの表示を切り替えます"
                >
                  {showArchive ? <Eye size={14} /> : <EyeOff size={14} />}
                  <span>
                    {showArchive
                      ? "終了分を隠す"
                      : archivedClearedCount > 0
                        ? `終了分 ${hiddenTotalCount}件（🏆${archivedClearedCount}）`
                        : `終了分 ${hiddenTotalCount}件`}
                  </span>
                </button>
              )}

              <button
                type="button"
                className="arena-ctrl-btn"
                onClick={onTogglePause}
              >
                {isPaused ? <Play size={14} /> : <Pause size={14} />}
                <span>{isPaused ? "再開" : "一時停止"}</span>
              </button>

              <button
                type="button"
                className="arena-ctrl-btn"
                onClick={onRefresh}
                title="今すぐ更新"
              >
                <RefreshCw size={14} />
              </button>

              {teacherMode && sessions.length > 0 && (
                <button
                  type="button"
                  className="arena-ctrl-btn"
                  onClick={onClearAll}
                  title="全セッションをリセット"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </>
          )}

          <button
            type="button"
            className="arena-ctrl-btn"
            onClick={() => void toggleFullscreen()}
            title="教室ディスプレイ用フルスクリーン切替"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{isFullscreen ? "解除" : "全画面"}</span>
          </button>
        </div>
      </div>

      {/* 単元フィルターピル（2単元以上が同時稼働しているときに表示） */}
      {availableUnits.length > 1 && (
        <div className="arena-unit-filter-bar" role="tablist" aria-label="単元で絞り込む">
          <button
            type="button"
            className={`arena-unit-pill${effectiveFilter === "all" ? " is-active" : ""}`}
            onClick={() => setUnitFilter("all")}
          >
            <span>すべて</span>
            <span className="font-mono">{activeSessions.length}</span>
          </button>
          {availableUnits.map((u) => (
            <button
              key={u.slug}
              type="button"
              className={`arena-unit-pill${effectiveFilter === u.slug ? " is-active" : ""}`}
              onClick={() => setUnitFilter(u.slug)}
            >
              <span>{u.name}</span>
              <span className="font-mono">{u.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* 大型実況カットインバナー（崩壊・逆転1位・リーチ・クリア） */}
      <AnimatePresence mode="wait">
        {banner && (
          <motion.div
            key={banner.id}
            className={`arena-cutin-banner kind-${banner.kind}`}
            initial={{ y: -34, scale: 0.92, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: -24, scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            role="status"
            aria-live="polite"
          >
            <span className="arena-cutin-kicker">{banner.kicker}</span>
            <strong className="arena-cutin-headline font-mono">{banner.headline}</strong>
            {banner.subline && <span className="arena-cutin-sub">{banner.subline}</span>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* メインアリーナ（待機中 or 全員タワーグリッド） */}
      {rankedPlayers.length === 0 ? (
        <div className="arena-empty-stage">
          <div className="arena-empty-radar">
            <Radio size={34} />
          </div>
          <h2 className="arena-empty-title">生徒のスタートを待機中…</h2>
          <p className="arena-empty-desc">
            生徒が各ドリルや英単語サーキットで名前を入れてスタートすると、ここに全員の連続正解タワーがリアルタイム出現します（ネタバレなし・自動順位ソート）。
          </p>
          <div className="arena-empty-actions">
            <button
              type="button"
              className="arena-demo-cta"
              onClick={startDemoBattle}
            >
              <Sparkles size={16} />
              <span>デモバトルを再生して演出を確認する</span>
            </button>
          </div>
          <p className="arena-empty-foot font-mono">
            {storageMode === "memory"
              ? "LOCAL MEMORY MODE"
              : "SUPABASE LIVE READY ・ 1.5s AUTO SYNC"}
          </p>
        </div>
      ) : (
        <LayoutGroup>
          <div className={`arena-grid${gridDensityClass}`}>
            {rankedPlayers.map((p) => {
              const s = p.session;
              const collapseEvent = collapseMap[s.sessionId] ?? null;
              const isLeader = p.rank === 1 && (s.streak > 0 || s.status === "cleared");
              const isOvertakeGlow = overtakeHighlightId === s.sessionId;
              const isCleared = s.status === "cleared";

              return (
                <motion.article
                  key={s.sessionId}
                  layout
                  transition={{
                    layout: { type: "spring", stiffness: 250, damping: 24 },
                  }}
                  className={`arena-player-card rank-${Math.min(p.rank, 4)}${
                    collapseEvent ? " is-shaking" : ""
                  }${p.pressureLevel >= 1 && !isCleared ? ` is-pressure-card-${p.pressureLevel}` : ""}${
                    p.isReach ? " is-reach-card" : ""
                  }${isCleared ? " is-cleared-card" : ""}${
                    isOvertakeGlow ? " is-overtake-glow" : ""
                  }`}
                >
                  {/* 終盤プレッシャー警戒バー（文字なしの動く斜めストライプ） */}
                  {p.pressureLevel >= 1 && !isCleared && !collapseEvent && (
                    <div
                      className={`arena-pressure-bar level-${p.pressureLevel}`}
                      aria-hidden="true"
                    />
                  )}
                  {/* 上部：順位メダル ＋ 生徒名 ＋ 状態 */}
                  <div className="arena-card-head">
                    <div className="arena-card-identity">
                      <span
                        className={`arena-rank-medal font-mono rank-${Math.min(p.rank, 4)}`}
                      >
                        {isLeader ? <Crown size={14} /> : null}
                        <span>{p.rank}</span>
                      </span>

                      <div className="arena-name-stack">
                        <h2 className="arena-player-name" title={s.studentName}>
                          {s.studentName}
                        </h2>
                        <span className="arena-player-unit">
                          {p.stageLabel ? p.stageLabel : s.unitName}
                        </span>
                      </div>
                    </div>

                    {teacherMode && !demoSessions && (
                      <div className="arena-card-head-actions">
                        <button
                          type="button"
                          className="arena-detail-jump"
                          onClick={() => onSelectStudentDetail(s.sessionId)}
                          title="この生徒の個別解説画面を開く"
                        >
                          詳細
                        </button>
                        <button
                          type="button"
                          className="arena-dismiss-btn"
                          onClick={() => onDeleteSession(s.sessionId)}
                          title="このセッションを実況ボードから消す"
                          aria-label={`${s.studentName}のセッションを消す`}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 英単語サーキット専用：全体の完走進捗バー */}
                  {p.isVocab && (
                    <div className="arena-vocab-progress">
                      <div className="arena-vocab-progress-row font-mono">
                        <span>サーキット進捗</span>
                        <strong>
                          {s.streak} / {s.targetStreak}語
                        </strong>
                      </div>
                      <div className="arena-vocab-bar-track">
                        <div
                          className={`arena-vocab-bar-fill${isCleared ? " is-cleared" : ""}`}
                          style={{ width: `${p.progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* メイン：縦型ブロックタワー（＋崩壊物理アニメーション） */}
                  <LiveStreakTower
                    value={p.towerValue}
                    maxBlocks={p.towerMax}
                    isReach={p.isReach}
                    pressureLevel={p.pressureLevel}
                    isCleared={isCleared}
                    isVocabMode={p.isVocab}
                    collapseEvent={collapseEvent}
                  />

                  {/* ビッグスコア＆ステータスフッター */}
                  <div className="arena-card-score">
                    <div className="arena-score-main font-mono">
                      <span className="arena-score-label">
                        {p.isVocab ? "COMBO" : "STREAK"}
                      </span>
                      <div className="arena-score-digits">
                        <strong>{String(p.towerValue).padStart(2, "0")}</strong>
                        {!p.isVocab && <span>/ {s.targetStreak}</span>}
                      </div>
                    </div>

                    <div className="arena-score-badges">
                      {isCleared ? (
                        <span className="arena-mini-badge is-cleared">
                          <Trophy size={12} />
                          <span>CLEAR</span>
                        </span>
                      ) : p.isReach ? (
                        <span className="arena-mini-badge is-reach">
                          <Flame size={12} />
                          <span>あと{p.remaining}</span>
                        </span>
                      ) : p.towerValue >= 5 ? (
                        <span className="arena-mini-badge is-hot">
                          <Zap size={12} />
                          <span>HOT</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="arena-card-foot font-mono">
                    <span>最高 {s.bestStreak}</span>
                    <span className={s.missCount > 0 ? "is-miss-text" : undefined}>
                      {p.isVocab ? (
                        <>
                          <RotateCcw size={10} /> リベンジ {s.missCount}
                        </>
                      ) : (
                        <>ミス {s.missCount}</>
                      )}
                    </span>
                    <span>
                      {formatShortElapsed(s.startedAtIso, s.updatedAtIso, s.status, nowMs)}
                    </span>
                  </div>

                  {/* カード内ミニ直前ミス（クリックで下の直前ミス詳細へ切替） */}
                  {s.missHistory[0] && (
                    <button
                      type="button"
                      className={`arena-card-lastmiss${
                        activeMissItem?.sessionId === s.sessionId ? " is-focused" : ""
                      }`}
                      onClick={() => setFocusedMissSessionId(s.sessionId)}
                      title="直前に間違った問題を表示"
                    >
                      <span className="arena-card-lastmiss-wrong font-en">
                        <X size={11} strokeWidth={3} />
                        {s.missHistory[0].selectedWord}
                      </span>
                      <span className="arena-card-lastmiss-arrow">→</span>
                      <span className="arena-card-lastmiss-ans font-en">
                        <Check size={11} strokeWidth={3} />
                        {s.missHistory[0].question.answer}
                      </span>
                    </button>
                  )}
                </motion.article>
              );
            })}
          </div>
        </LayoutGroup>
      )}

      {/* 直前に間違った問題パネル（クラス全員で即復習・ネタバレなし） */}
      {activeMissItem && (
        <section className="arena-miss-panel" aria-live="polite">
          <div className="arena-miss-panel-head">
            <div className="arena-miss-panel-title">
              <span className="arena-miss-badge">直前のミス</span>
              <strong className="arena-miss-student">{activeMissItem.studentName}</strong>
              <span className="arena-miss-cat">{activeMissItem.miss.question.category}</span>
              {activeMissItem.miss.lostStreak >= 3 && (
                <span className="arena-miss-lost font-mono">
                  {activeMissItem.miss.lostStreak} → 0
                </span>
              )}
              <span className="arena-miss-clock font-mono">
                {formatMissClock(activeMissItem.miss.missedAtIso)}
              </span>
            </div>

            {recentMissItems.length > 1 && (
              <div className="arena-miss-tabs" role="tablist" aria-label="直前ミスの生徒切替">
                {recentMissItems.slice(0, 6).map((item) => {
                  const isCurrent = item.sessionId === activeMissItem.sessionId;
                  return (
                    <button
                      key={item.sessionId}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      className={`arena-miss-tab${isCurrent ? " is-active" : ""}`}
                      onClick={() => setFocusedMissSessionId(item.sessionId)}
                    >
                      {item.studentName}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="arena-miss-panel-body">
            <div className="arena-miss-main">
              <ArenaMissSentence question={activeMissItem.miss.question} />
              <div className="arena-miss-meta-lines">
                {activeMissItem.miss.question.ja && (
                  <span className="arena-miss-ja">{activeMissItem.miss.question.ja}</span>
                )}
                {activeMissItem.miss.question.explanation && (
                  <span className="arena-miss-exp">
                    {activeMissItem.miss.question.explanation}
                  </span>
                )}
              </div>
            </div>

            <div className="arena-miss-compare">
              <div className="arena-miss-pill is-wrong">
                <X size={14} strokeWidth={3} />
                <span className="arena-miss-pill-label">解答</span>
                <strong className="font-en">{activeMissItem.miss.selectedWord}</strong>
              </div>
              <div className="arena-miss-pill is-correct">
                <Check size={14} strokeWidth={3} />
                <span className="arena-miss-pill-label">正解</span>
                <strong className="font-en">{activeMissItem.miss.question.answer}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 下部スポーツ中継風・実況ニュースティッカー */}
      <div className="arena-ticker-bar" aria-live="polite">
        <span className="arena-ticker-label font-en">PLAY-BY-PLAY</span>
        <div className="arena-ticker-stream">
          {ticker.length === 0 ? (
            <span className="arena-ticker-empty">
              実況ログ待機中 — 連続記録の崩壊・リーチ突入・逆転1位がリアルタイムで流れます
            </span>
          ) : (
            ticker.slice(0, 5).map((item) => (
              <span key={item.id} className={`arena-ticker-item kind-${item.kind}`}>
                <span className="arena-ticker-time font-mono">{item.timeText}</span>
                <span>{item.text}</span>
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
