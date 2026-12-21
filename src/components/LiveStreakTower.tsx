"use client";

import { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, RotateCcw, Skull, Trophy } from "lucide-react";

export interface TowerCollapseEvent {
  id: string;
  lostCount: number;
  isVocabCombo?: boolean;
  tauntTag?: string;
}

interface LiveStreakTowerProps {
  value: number;
  maxBlocks: number;
  isReach: boolean;
  pressureLevel?: 0 | 1 | 2 | 3;
  isCleared: boolean;
  isVocabMode?: boolean;
  collapseEvent: TowerCollapseEvent | null;
}

function hashSeed(str: string, index: number): number {
  let h = 2166136261 ^ index;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function getTierClass(value: number, maxBlocks: number, isReach: boolean, isCleared: boolean): string {
  if (isCleared) return "tier-cleared";
  if (isReach || value >= Math.ceil(maxBlocks * 0.75)) return "tier-reach";
  if (value >= Math.ceil(maxBlocks * 0.5)) return "tier-hot";
  if (value >= Math.max(3, Math.ceil(maxBlocks * 0.25))) return "tier-warm";
  return "tier-base";
}

export function LiveStreakTower({
  value,
  maxBlocks,
  isReach,
  pressureLevel = 0,
  isCleared,
  isVocabMode = false,
  collapseEvent,
}: LiveStreakTowerProps) {
  const safeMax = Math.max(5, Math.min(20, maxBlocks));
  const clampedValue = Math.max(0, Math.min(safeMax, value));
  const tierClass = getTierClass(value, safeMax, isReach, isCleared);

  // 崩壊デブリ配列（イベントIDごとに決定論的な物理パラメータを生成）
  const debrisBricks = useMemo(() => {
    if (!collapseEvent) return [];
    const count = Math.min(safeMax, Math.max(2, collapseEvent.lostCount));
    const lostTier = getTierClass(
      collapseEvent.lostCount,
      safeMax,
      collapseEvent.lostCount >= safeMax - 3,
      false
    );

    return Array.from({ length: count }).map((_, idx) => {
      const r1 = hashSeed(collapseEvent.id, idx * 7 + 1);
      const r2 = hashSeed(collapseEvent.id, idx * 7 + 2);
      const r3 = hashSeed(collapseEvent.id, idx * 7 + 3);
      // 上の段ほど早く・大きく吹き飛ぶ
      const fromTop = count - 1 - idx;
      const side = idx % 2 === 0 ? -1 : 1;
      const spreadFactor = 0.55 + (idx / Math.max(1, count)) * 0.85;
      const dx = side * (16 + r1 * 56) * spreadFactor + (r2 - 0.5) * 18;
      const popY = -(8 + r2 * 18);
      const bottomPct = (idx / safeMax) * 100;
      const fallDist = 110 + (idx / safeMax) * 170 + r3 * 36;
      const rotate = side * (110 + r3 * 240);
      const delay = fromTop * 0.026 + r1 * 0.02;

      return {
        idx,
        bottomPct,
        dx,
        popY,
        fallDist,
        rotate,
        delay,
        lostTier,
      };
    });
  }, [collapseEvent, safeMax]);

  const guideTicks = useMemo(() => {
    if (safeMax <= 10) return [5, 10];
    return [5, 10, 15, safeMax];
  }, [safeMax]);

  const brickHeightPct = 100 / safeMax;

  return (
    <div
      className={`arena-tower-wrap ${tierClass}${collapseEvent ? " is-collapsing" : ""}${
        pressureLevel >= 1 && !isCleared ? ` is-pressure-${pressureLevel}` : ""
      }`}
      aria-label={isVocabMode ? `コンボ ${value}` : `連続正解 ${value}/${maxBlocks}`}
    >
      {/* 左目盛り */}
      <div className="arena-tower-guides" aria-hidden="true">
        {guideTicks.map((tick) => {
          const pct = (tick / safeMax) * 100;
          return (
            <div
              key={tick}
              className={`arena-guide-line${tick === safeMax ? " is-goal" : ""}`}
              style={{ bottom: `${pct}%` }}
            >
              <span className="arena-guide-num font-mono">
                {tick === safeMax && !isVocabMode ? "GOAL" : tick}
              </span>
            </div>
          );
        })}
      </div>

      {/* メイン縦型チャンバー */}
      <div className="arena-tower-chamber">
        {/* 積み上がったブロック群（下から上へ） */}
        <div className="arena-brick-stack">
          {Array.from({ length: clampedValue }).map((_, idx) => {
            const isTop = idx === clampedValue - 1;
            const bottomPct = idx * brickHeightPct;
            return (
              <motion.div
                key={`brick-${idx}`}
                className={`arena-brick ${tierClass}${isTop ? " is-top-brick" : ""}`}
                style={{
                  bottom: `calc(${bottomPct}% + 1.5px)`,
                  height: `calc(${brickHeightPct}% - 3px)`,
                }}
                initial={{ y: -28, scale: 1.07, opacity: 0.4 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={{
                  type: "spring",
                  stiffness: 420,
                  damping: 22,
                  mass: 0.7,
                }}
              />
            );
          })}
        </div>

        {/* リーチ／ラスト1問／クリア時の上部オーラ */}
        {!isCleared && !collapseEvent && pressureLevel === 3 && (
          <div className="arena-reach-beacon is-final-one" aria-hidden="true">
            <Skull size={14} />
            <span>落とすな!!</span>
          </div>
        )}
        {!isCleared && !collapseEvent && pressureLevel !== 3 && (isReach || pressureLevel >= 1) && (
          <div className="arena-reach-beacon" aria-hidden="true">
            <Flame size={14} />
            <span className="font-en">{pressureLevel >= 2 ? "REACH!!" : "DANGER"}</span>
          </div>
        )}

        {isCleared && (
          <div className="arena-cleared-beacon" aria-hidden="true">
            <Trophy size={16} />
            <span className="font-en">CLEAR!</span>
          </div>
        )}

        {/* オーバーフローコンボ表示（20超え時） */}
        {value > safeMax && !collapseEvent && (
          <div className="arena-overflow-badge font-mono">
            <Flame size={12} />
            <span>{value} COMBO!</span>
          </div>
        )}

        {/* 💥 物理風ガラガラ崩壊アニメーションオーバーレイ */}
        <AnimatePresence>
          {collapseEvent && (
            <motion.div
              key={collapseEvent.id}
              className="arena-collapse-layer"
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {/* 赤い衝撃波フラッシュ */}
              <motion.div
                className="arena-shockwave"
                initial={{ scale: 0.25, opacity: 0.95 }}
                animate={{ scale: 2.3, opacity: 0 }}
                transition={{ duration: 0.55, ease: "easeOut" }}
              />

              {/* 崩れ落ちるブロック片 */}
              {debrisBricks.map((d) => (
                <motion.div
                  key={`${collapseEvent.id}-d-${d.idx}`}
                  className={`arena-debris-brick ${d.lostTier}`}
                  style={{
                    bottom: `calc(${d.bottomPct}% + 1.5px)`,
                    height: `calc(${brickHeightPct}% - 3px)`,
                  }}
                  initial={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
                  animate={{
                    x: [0, d.dx * 0.45, d.dx],
                    y: [0, d.popY, d.fallDist],
                    rotate: [0, d.rotate * 0.4, d.rotate],
                    scale: [1, 1.04, 0.78],
                    opacity: [1, 1, 0.92, 0],
                  }}
                  transition={{
                    duration: 0.95,
                    delay: d.delay,
                    times: [0, 0.22, 0.82, 1],
                    ease: [0.38, 0.04, 0.72, 0.22],
                  }}
                />
              ))}

              {/* 底面の砂煙・破片バースト */}
              <motion.div
                className="arena-dust-burst"
                initial={{ scaleX: 0.3, scaleY: 0.4, opacity: 0 }}
                animate={{ scaleX: [0.3, 1.3, 1.65], scaleY: [0.4, 1.1, 0.2], opacity: [0, 0.85, 0] }}
                transition={{ duration: 0.7, delay: 0.35, ease: "easeOut" }}
              />

              {/* 中央クラッシュスタンプ */}
              <motion.div
                className={`arena-crash-stamp${collapseEvent.lostCount >= 10 ? " is-legend-crash" : ""}`}
                initial={{ scale: 1.85, rotate: -10, opacity: 0 }}
                animate={{ scale: 1, rotate: -4, opacity: 1 }}
                exit={{ scale: 0.85, opacity: 0 }}
                transition={{ type: "spring", stiffness: 460, damping: 20 }}
              >
                <span className="arena-crash-kicker font-en">
                  {collapseEvent.lostCount >= 15
                    ? "💀 悲 報 💀"
                    : collapseEvent.lostCount >= 10
                      ? "😱 大 崩 壊 !!"
                      : "CRASH!!"}
                </span>
                <strong className="arena-crash-num font-mono">
                  {collapseEvent.lostCount}
                  {collapseEvent.isVocabCombo ? " COMBO" : "連続"} → 0
                </strong>
                {collapseEvent.tauntTag && (
                  <span className="arena-crash-taunt">{collapseEvent.tauntTag}</span>
                )}
                {collapseEvent.isVocabCombo && (
                  <span className="arena-crash-sub">
                    <RotateCcw size={11} />
                    <span>リベンジ行き</span>
                  </span>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
