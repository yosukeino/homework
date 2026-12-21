"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, Flame, Skull, Volume2, VolumeX } from "lucide-react";
import { playSoundEffect } from "@/lib/sound";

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
    msg: "後半戦ヒートアップ！油断するな",
  },
  4: {
    id: 4,
    name: "DANGER ZONE",
    color: "#dc2626",
    soft: "rgba(220, 38, 38, 0.16)",
    msg: "ここから1ミスで全部ゼロ!!",
  },
};

function getStageId(streak: number, target: number): 1 | 2 | 3 | 4 {
  const q1 = Math.ceil(target * 0.25); // 5 (or 3)
  const q2 = Math.ceil(target * 0.5); // 10 (or 5)
  const q3 = Math.floor(target * 0.75); // 15 (or 7)
  if (streak >= q3) return 4;
  if (streak > q2) return 3;
  if (streak > q1) return 2;
  return 1;
}

/**
 * 終盤プレッシャー段階（0=通常 / 1=警戒 15-16問 / 2=極限 17-18問 / 3=ラスト1問）
 */
function getPressureLevel(streak: number, target: number): 0 | 1 | 2 | 3 {
  if (streak <= 0 || streak >= target) return 0;
  const remaining = target - streak;
  if (remaining === 1) return 3;
  if (remaining <= (target <= 10 ? 2 : 3)) return 2;
  if (streak >= Math.floor(target * 0.75)) return 1;
  return 0;
}

function getPressureTauntText(streak: number, target: number): string {
  const remaining = target - streak;
  if (remaining === 1) {
    return "💀 泣いても笑ってもラスト1問!! ここで外したら伝説になるぞ!!";
  }
  if (remaining === 2) {
    return `🚨 あと2問!! 心臓バクバク!? ${streak}連続が吹き飛ぶまであと1ミス…`;
  }
  if (remaining === 3) {
    return `🔥 あと3問!! 手が震えてきた…？ 絶対ここでミスるな!!`;
  }
  if (remaining === 4) {
    return `⚠️ あと4問！ ここで落としたらめちゃくちゃ悔しいやつ!!`;
  }
  return `⚠️ ${streak}連続突破！ ここから1ミスで全部ゼロ… プレッシャーに勝てるか!?`;
}

function pickFailTaunt(
  lost: number,
  target: number,
  seq: number
): { tier: "legend" | "massive" | "mid" | "early"; badge: string; title: string; line: string } {
  const remaining = Math.max(1, target - lost);

  if (lost >= Math.floor(target * 0.75)) {
    const lines = [
      `あと${remaining}問だったのに… 嘘でしょ!? 天国から0問目へようこそ！`,
      `プレッシャーに飲まれたか!? ${lost}問分の努力、ただいま完全消滅!!`,
      `これぞ歴史的大崩壊!! もう1回やり直すしかない!!`,
      `手が滑った？それともビビった？ さあ1問目からリベンジだ！`,
    ];
    return {
      tier: "legend",
      badge: "💀 悲 報 💀",
      title: `${lost}連続 → 0`,
      line: lines[seq % lines.length],
    };
  }

  if (lost >= Math.ceil(target * 0.5)) {
    const lines = [
      `せっかくの${lost}連続が一瞬で水の泡!! 油断したな!?`,
      `うわぁぁぁ!! 今のは一番やっちゃいけないミス!!`,
      `はい、1問目からやり直し〜！ 気持ち切り替えていこう！`,
    ];
    return {
      tier: "massive",
      badge: "😱 痛恨の大崩壊!!",
      title: `${lost}連続が消滅…`,
      line: lines[seq % lines.length],
    };
  }

  if (lost >= 5) {
    const lines = [
      `いい調子だったのに〜！ ${lost}問分がゼロへ逆戻り！`,
      `おっと足元すくわれた！ 油断大敵だぞ〜！`,
      `そこまで積んでゼロ！ さあ倍返しで取り返そう！`,
    ];
    return {
      tier: "mid",
      badge: "💥 ゼロへ逆戻り！",
      title: `${lost}連続 ストップ`,
      line: lines[seq % lines.length],
    };
  }

  const earlyLines = [
    `おっと、まだ${lost}問目！ 今のうちに転んでおこう！`,
    `えっ、もう!? ウォーミングアップ終了、さあ本番だ！`,
    `出鼻をくじかれた！ 切り替えてここから連勝しよう！`,
  ];
  return {
    tier: "early",
    badge: "リセット！",
    title: `${lost}連続ストップ`,
    line: earlyLines[seq % earlyLines.length],
  };
}

interface BurstEffect {
  id: number;
  cellIndex: number;
  stageUp: boolean;
  label: string;
  color: string;
  sparks: Array<{ dx: number; dy: number }>;
}

interface FailTauntState {
  id: number;
  lost: number;
  tier: "legend" | "massive" | "mid" | "early";
  badge: string;
  title: string;
  line: string;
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
  const pressureLevel = getPressureLevel(streak, targetStreak);

  const prevStreakRef = useRef<number>(streak);
  const prevMissRef = useRef<number>(missCount);
  const burstSeqRef = useRef<number>(0);
  const failSeqRef = useRef<number>(0);

  const [burst, setBurst] = useState<BurstEffect | null>(null);
  const [shakeKey, setShakeKey] = useState<number>(0);
  const [failTaunt, setFailTaunt] = useState<FailTauntState | null>(null);
  const [lastFailLine, setLastFailLine] = useState<string>("");

  // 終盤プレッシャー時の心臓鼓動音（17問目〜・回答待ち中のみ）
  useEffect(() => {
    if (!soundEnabled || answered || pressureLevel < 2) return;
    const intervalMs = pressureLevel === 3 ? 720 : 1080;
    const intensity = pressureLevel === 3 ? 4 : 2;

    const firstTimer = window.setTimeout(() => {
      playSoundEffect("heartbeat", true, intensity);
    }, 320);

    const id = window.setInterval(() => {
      playSoundEffect("heartbeat", true, intensity);
    }, intervalMs);

    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(id);
    };
  }, [soundEnabled, answered, pressureLevel]);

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
            ? "FINAL 1!!"
            : stageUp
              ? nextStageId === 4
                ? "DANGER!!"
                : "STAGE UP!"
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
      setFailTaunt(null);

      const timer = window.setTimeout(() => {
        setBurst((cur) => (cur && cur.id === seq ? null : cur));
      }, 760);
      return () => window.clearTimeout(timer);
    }

    if (missCount > prevMiss || (streak === 0 && prevStreak > 0)) {
      setBurst(null);
      setShakeKey((k) => k + 1);

      const lost = Math.max(prevStreak, 0);
      failSeqRef.current += 1;
      const seq = failSeqRef.current;
      const picked = pickFailTaunt(lost, targetStreak, seq);
      setLastFailLine(picked.line);

      if (lost >= 3) {
        const nextFail: FailTauntState = {
          id: seq,
          lost,
          ...picked,
        };
        setFailTaunt(nextFail);

        // 5連続以上の崩壊時は煽りトロンボーン＆崩壊SEを発動！
        if (lost >= 5 && soundEnabled) {
          playSoundEffect("failTaunt", true, lost);
        }

        const durationMs = picked.tier === "legend" ? 2600 : picked.tier === "massive" ? 2300 : 1850;
        const timer = window.setTimeout(() => {
          setFailTaunt((cur) => (cur && cur.id === seq ? null : cur));
        }, durationMs);
        return () => window.clearTimeout(timer);
      }
    }
  }, [streak, missCount, targetStreak, soundEnabled]);

  let progressMsg = `${targetStreak}問連続正解を目指そう！`;
  if (streak >= targetStreak) {
    progressMsg = `${targetStreak}問連続達成！プレッシャー完全制覇！！`;
  } else if (pressureLevel >= 1) {
    progressMsg = getPressureTauntText(streak, targetStreak);
  } else if (streak > 0) {
    progressMsg = `${stage.msg}（残り ${remaining} 問）`;
  } else if (missCount > 0) {
    progressMsg = lastFailLine || "リセット！気持ちを切り替えて1問目から";
  }

  const badgeText =
    streak === 0
      ? "READY"
      : streak >= targetStreak
        ? "CLEAR!!"
        : pressureLevel === 3
          ? "FINAL 1!!"
          : pressureLevel === 2
            ? `あと${remaining}問!!`
            : stage.name;

  const q1 = Math.ceil(targetStreak * 0.25);
  const q2 = Math.ceil(targetStreak * 0.5);
  const q3 = Math.floor(targetStreak * 0.75);

  return (
    <header className="play-header">
      {/* 終盤プレッシャー：画面四隅の赤脈動ビネット（操作を一切ブロックしない） */}
      {pressureLevel >= 1 && (
        <div
          className={`pressure-vignette level-${pressureLevel}`}
          aria-hidden="true"
        />
      )}

      {/* 大崩壊時の画面赤フラッシュ＆煽りスタンプ（操作ブロックなし） */}
      <AnimatePresence>
        {failTaunt && (
          <motion.div
            key={`taunt-${failTaunt.id}`}
            className={`player-taunt-overlay tier-${failTaunt.tier}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            aria-live="assertive"
          >
            <motion.div
              className={`player-taunt-card tier-${failTaunt.tier}`}
              initial={{ scale: 1.45, rotate: -6, y: -14 }}
              animate={{ scale: 1, rotate: -2, y: 0 }}
              exit={{ scale: 0.88, y: -16, opacity: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
            >
              <span className="player-taunt-badge">{failTaunt.badge}</span>
              <strong className="player-taunt-title font-mono">{failTaunt.title}</strong>
              <p className="player-taunt-line">{failTaunt.line}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
            }${pressureLevel >= 2 ? " is-pressure-shake" : ""}`}
            style={{
              borderColor: streak > 0 ? stage.color : undefined,
              backgroundColor: streak > 0 ? stage.soft : undefined,
            }}
            aria-live="polite"
          >
            <span className="streak-readout-label font-mono">
              {pressureLevel === 3 ? "FINAL" : "STREAK"}
            </span>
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

      {/* 4段階カラー進化・終盤プレッシャー＆崩壊ゲージ */}
      <div
        key={shakeKey > 0 ? `shake-${shakeKey}` : "steady"}
        className={`sg-box sg-stage-${stageId}${shakeKey > 0 ? " sg-shake" : ""}${
          isReach ? " sg-reach-glow" : ""
        }${pressureLevel >= 1 ? ` sg-pressure-${pressureLevel}` : ""}`}
      >
        {/* 終盤プレッシャー警戒ハザード帯（15問目〜） */}
        {pressureLevel >= 1 && (
          <div className={`sg-hazard-strip level-${pressureLevel}`}>
            <span className="sg-hazard-icon" aria-hidden="true">
              {pressureLevel === 3 ? (
                <Skull size={13} />
              ) : pressureLevel === 2 ? (
                <Flame size={13} />
              ) : (
                <AlertTriangle size={13} />
              )}
            </span>
            <span className="sg-hazard-label font-en">
              {pressureLevel === 3
                ? "WARNING // 1 MISS = ZERO // FINAL QUESTION"
                : pressureLevel === 2
                  ? `EXTREME PRESSURE // あと ${remaining} 問でクリア`
                  : `DANGER ZONE // ミス1回で ${streak} 連続が消滅`}
            </span>
          </div>
        )}

        <div className="sg-top-row">
          <div className="sg-stage-group">
            <span
              className={`sg-stage-badge font-mono${pressureLevel >= 2 ? " is-danger-badge" : ""}`}
              style={{
                backgroundColor: streak === 0 ? "var(--paper-tinted)" : stage.soft,
                color: streak === 0 ? "var(--ink-muted)" : stage.color,
              }}
            >
              {badgeText}
            </span>
            <span
              className={`sg-status-msg${isReach || pressureLevel >= 2 ? " is-reach" : ""}${
                streak === 0 && missCount > 0 ? " is-taunt-msg" : ""
              }`}
            >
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
            const isShattering = failTaunt !== null && idx < failTaunt.lost;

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

                {/* ミス時：今まで貯まったマスがガラガラ下に崩れ落ちる */}
                {isShattering && failTaunt && (
                  <motion.div
                    key={`shatter-${failTaunt.id}-${idx}`}
                    className="sg-shatter-piece"
                    initial={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
                    animate={{
                      y: [0, -8, 86 + (idx % 4) * 14],
                      x: ((idx % 2 === 0 ? -1 : 1) * (10 + (idx % 5) * 5)),
                      rotate: (idx % 2 === 0 ? -1 : 1) * (95 + (idx % 4) * 45),
                      opacity: [1, 1, 0],
                    }}
                    transition={{
                      duration: 0.78,
                      delay: Math.max(0, (failTaunt.lost - 1 - idx) * 0.025),
                      ease: [0.45, 0.05, 0.75, 0.2],
                    }}
                  />
                )}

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
            <span className={streak >= q3 ? "is-passed" : undefined}>{q3} 🔥</span>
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
