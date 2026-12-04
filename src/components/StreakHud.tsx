"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";

interface StageTheme {
  id: 1 | 2 | 3 | 4;
  name: string;
  color: string;
  soft: string;
  msg: string;
}

const STAGE_THEMES: Record<1 | 2 | 3 | 4, StageTheme> = {
  1: {
    id: 1,
    name: "STAGE 1",
    color: "#0284c7",
    soft: "rgba(2, 132, 199, 0.14)",
    msg: "ウォームアップ！いいスタート",
  },
  2: {
    id: 2,
    name: "STAGE 2",
    color: "#059669",
    soft: "rgba(5, 150, 105, 0.14)",
    msg: "リズムに乗ってきた！折り返しへ",
  },
  3: {
    id: 3,
    name: "STAGE 3",
    color: "#ea580c",
    soft: "rgba(234, 88, 12, 0.15)",
    msg: "後半戦ヒートアップ！",
  },
  4: {
    id: 4,
    name: "STAGE 4",
    color: "#dc2626",
    soft: "rgba(220, 38, 38, 0.15)",
    msg: "ゾーン突入！ゴール目前！",
  },
};

function getStageId(streak: number, target: number): 1 | 2 | 3 | 4 {
  const q1 = Math.ceil(target * 0.25); // 5
  const q2 = Math.ceil(target * 0.5); // 10
  const q3 = Math.ceil(target * 0.75); // 15
  if (streak > q3) return 4;
  if (streak > q2) return 3;
  if (streak > q1) return 2;
  return 1;
}

interface BurstEffect {
  id: number;
  cellIndex: number;
  stageUp: boolean;
  label: string;
  color: string;
  sparks: Array<{ dx: number; dy: number }>;
}

interface StreakHudProps {
  studentName: string;
  streak: number;
  targetStreak: number;
  totalAnswered: number;
  missCount: number;
  answered: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRequestExit: () => void;
}

function generateSparks(): Array<{ dx: number; dy: number }> {
  const count = 8;
  return Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * 2 * i) / count + (i % 2 === 0 ? 0.12 : -0.12);
    const dist = 20 + (i % 3) * 6;
    return {
      dx: Math.round(Math.cos(angle) * dist),
      dy: Math.round(Math.sin(angle) * dist),
    };
  });
}

export function StreakHud({
  studentName,
  streak,
  targetStreak,
  totalAnswered,
  missCount,
  answered,
  soundEnabled,
  onToggleSound,
  onRequestExit,
}: StreakHudProps) {
  const stageId = getStageId(streak, targetStreak);
  const stage = STAGE_THEMES[stageId];
  const remaining = Math.max(0, targetStreak - streak);
  const isReach = streak === targetStreak - 1;

  const prevStreakRef = useRef<number>(streak);
  const prevMissRef = useRef<number>(missCount);
  const burstSeqRef = useRef<number>(0);

  const [burst, setBurst] = useState<BurstEffect | null>(null);
  const [shakeKey, setShakeKey] = useState<number>(0);

  useEffect(() => {
    const prevStreak = prevStreakRef.current;
    const prevMiss = prevMissRef.current;
    prevStreakRef.current = streak;
    prevMissRef.current = missCount;

    if (streak > prevStreak) {
      const prevStageId = getStageId(prevStreak, targetStreak);
      const nextStageId = getStageId(streak, targetStreak);
      const stageUp = prevStreak > 0 && nextStageId > prevStageId;
      const nextTheme = STAGE_THEMES[nextStageId];

      const label =
        streak >= targetStreak
          ? "CLEAR!"
          : streak === targetStreak - 1
            ? "REACH!"
            : stageUp
              ? "STAGE UP!"
              : "+1";

      burstSeqRef.current += 1;
      const seq = burstSeqRef.current;
      setBurst({
        id: seq,
        cellIndex: streak - 1,
        stageUp,
        label,
        color: nextTheme.color,
        sparks: generateSparks(),
      });

      const timer = setTimeout(() => {
        setBurst((cur) => (cur && cur.id === seq ? null : cur));
      }, 760);
      return () => clearTimeout(timer);
    }

    if (missCount > prevMiss || (streak === 0 && prevStreak > 0)) {
      setBurst(null);
      setShakeKey((k) => k + 1);
    }
  }, [streak, missCount, targetStreak]);

  let progressMsg = `${targetStreak}問連続正解を目指そう！`;
  if (streak >= targetStreak) {
    progressMsg = `${targetStreak}問連続達成！おめでとう！！`;
  } else if (isReach) {
    progressMsg = "リーチ！！あと1問正解で宿題クリア！";
  } else if (streak > 0) {
    progressMsg = `${stage.msg}（残り ${remaining} 問）`;
  } else if (missCount > 0) {
    progressMsg = "リセット！気持ちを切り替えて1問目から";
  }

  const badgeText =
    streak === 0 ? "READY" : streak >= targetStreak ? "CLEAR!!" : stage.name;

  const q1 = Math.ceil(targetStreak * 0.25);
  const q2 = Math.ceil(targetStreak * 0.5);
  const q3 = Math.ceil(targetStreak * 0.75);

  return (
    <header className="play-header">
      {/* 最上部バー */}
      <div className="play-topbar">
        <div className="play-topbar-left">
          <button
            type="button"
            className="ghost-toggle"
            onClick={onRequestExit}
            title="トップへ戻る"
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
            onClick={onToggleSound}
            aria-label="効果音切替"
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{soundEnabled ? "音ON" : "音OFF"}</span>
          </button>

          <div
            className={`streak-readout streak-readout-stage-${stageId}${
              isReach ? " is-reach-pulse" : ""
            }`}
            style={{
              borderColor: streak > 0 ? stage.color : undefined,
              backgroundColor: streak > 0 ? stage.soft : undefined,
            }}
            aria-live="polite"
          >
            <span className="streak-readout-label font-mono">STREAK</span>
            <span style={{ display: "inline-flex", overflow: "hidden", height: "23px" }}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={streak}
                  className="streak-readout-num font-mono"
                  style={{ color: streak > 0 ? stage.color : "var(--ink)" }}
                  initial={{ y: streak === 0 ? -18 : 18, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: streak === 0 ? 18 : -18, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26 }}
                >
                  {String(streak).padStart(2, "0")}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="streak-readout-total font-mono">/ {targetStreak}</span>
          </div>
        </div>
      </div>

      {/* 4段階カラー進化・派手アニメーション連続ゲージ */}
      <div
        key={shakeKey > 0 ? `shake-${shakeKey}` : "steady"}
        className={`sg-box sg-stage-${stageId}${shakeKey > 0 ? " sg-shake" : ""}${
          isReach ? " sg-reach-glow" : ""
        }`}
      >
        <div className="sg-top-row">
          <div className="sg-stage-group">
            <span
              className="sg-stage-badge font-mono"
              style={{
                backgroundColor: streak === 0 ? "var(--paper-tinted)" : stage.soft,
                color: streak === 0 ? "var(--ink-muted)" : stage.color,
              }}
            >
              {badgeText}
            </span>
            <span className={`sg-status-msg${isReach ? " is-reach" : ""}`}>
              {progressMsg}
            </span>
          </div>

          <span className="sg-mini-stats font-mono">
            解答 {totalAnswered} / ミス {missCount}
          </span>
        </div>

        <div
          className={`sg-track sg-stage-${stageId}`}
          style={{ gridTemplateColumns: `repeat(${targetStreak}, 1fr)` }}
          aria-label={`連続正解ゲージ ${streak} / ${targetStreak}`}
        >
          {Array.from({ length: targetStreak }).map((_, idx) => {
            const filled = idx < streak;
            const isNext = idx === streak && !answered;
            const isGroupEnd = (idx + 1) % 5 === 0 && idx + 1 < targetStreak;
            const isJustAdded = burst !== null && burst.cellIndex === idx;
            const isWave = burst !== null && burst.stageUp && filled;
            const isShimmer = burst !== null && !burst.stageUp && filled;

            return (
              <div
                key={idx}
                className={`sg-seg${isNext ? " is-next" : ""}${
                  isGroupEnd ? " group-gap" : ""
                }${isJustAdded ? " is-just-filled" : ""}${
                  isWave ? " is-wave" : ""
                }${isShimmer ? " is-shimmer" : ""}`}
                style={
                  {
                    "--sg-delay": `${idx * (isWave ? 22 : 16)}ms`,
                    "--sg-burst-color": burst?.color ?? stage.color,
                  } as React.CSSProperties
                }
              >
                {filled && <div key={isJustAdded ? `fill-${burst?.id}` : "fill"} className="sg-fill" />}

                {/* 増えた1マスからの衝撃波リング・火花パーティクル・+1飛び出し */}
                {isJustAdded && burst && (
                  <div key={`fx-${burst.id}`} className="sg-fx-layer" aria-hidden="true">
                    <span className="sg-burst-ring" />
                    {burst.sparks.map((sp, sIdx) => (
                      <span
                        key={sIdx}
                        className="sg-spark"
                        style={
                          {
                            "--dx": `${sp.dx}px`,
                            "--dy": `${sp.dy}px`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                    <span className="sg-float-label font-mono">{burst.label}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 5 / 10 / 15 / 20 マイルストーン目盛り */}
        <div className="sg-ticks font-mono" aria-hidden="true">
          <div className="sg-tick-col sg-tick-first">
            <span>1</span>
            <span className={streak >= q1 ? "is-passed" : undefined}>{q1}</span>
          </div>
          <div className="sg-tick-col">
            <span className={streak >= q2 ? "is-passed" : undefined}>{q2}</span>
          </div>
          <div className="sg-tick-col">
            <span className={streak >= q3 ? "is-passed" : undefined}>{q3}</span>
          </div>
          <div className="sg-tick-col">
            <span className={streak >= targetStreak ? "is-passed" : undefined}>
              {targetStreak} ★
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
