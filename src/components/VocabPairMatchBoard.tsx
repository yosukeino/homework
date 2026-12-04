"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";

export interface PairMatchItem {
  id: number;
  word: string;
  ja: string;
}

interface PairTheme {
  stroke: string;
  glow: string;
  softBg: string;
  border: string;
  text: string;
}

const PAIR_THEMES: PairTheme[] = [
  {
    stroke: "#0f766e",
    glow: "rgba(15, 118, 110, 0.25)",
    softBg: "#edf7f5",
    border: "#5eead4",
    text: "#0f766e",
  },
  {
    stroke: "#0284c7",
    glow: "rgba(2, 132, 199, 0.25)",
    softBg: "#f0f9ff",
    border: "#7dd3fc",
    text: "#0369a1",
  },
  {
    stroke: "#d97706",
    glow: "rgba(217, 119, 6, 0.25)",
    softBg: "#fffbeb",
    border: "#fcd34d",
    text: "#b45309",
  },
  {
    stroke: "#7c3aed",
    glow: "rgba(124, 58, 237, 0.24)",
    softBg: "#f5f3ff",
    border: "#c4b5fd",
    text: "#6d28d9",
  },
];

interface Point {
  x: number;
  y: number;
}

interface ThreadLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  path: string;
  theme: PairTheme;
}

interface WrongThreadLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  path: string;
}

interface VocabPairMatchBoardProps {
  roundNum: number;
  totalRounds: number;
  leftOrder: PairMatchItem[];
  rightOrder: PairMatchItem[];
  matchedIds: number[];
  selectedLeftId: number | null;
  selectedRightId: number | null;
  wrongPairIds: { left: number; right: number } | null;
  onTapLeft: (id: number) => void;
  onTapRight: (id: number) => void;
}

function buildCurvePath(p1: Point, p2: Point): string {
  const dx = Math.max(24, Math.abs(p2.x - p1.x) * 0.56);
  return `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
}

export function VocabPairMatchBoard({
  roundNum,
  totalRounds,
  leftOrder,
  rightOrder,
  matchedIds,
  selectedLeftId,
  selectedRightId,
  wrongPairIds,
  onTapLeft,
  onTapRight,
}: VocabPairMatchBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const leftPinRefs = useRef<Map<number, HTMLSpanElement>>(new Map());
  const rightPinRefs = useRef<Map<number, HTMLSpanElement>>(new Map());

  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [matchedLines, setMatchedLines] = useState<ThreadLine[]>([]);
  const [wrongLine, setWrongLine] = useState<WrongThreadLine | null>(null);

  const measureThreads = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;

    const boardRect = board.getBoundingClientRect();
    if (boardRect.width === 0 || boardRect.height === 0) return;

    setSvgSize({ width: boardRect.width, height: boardRect.height });

    const getCenter = (el: HTMLSpanElement | undefined): Point | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.left - boardRect.left + r.width / 2,
        y: r.top - boardRect.top + r.height / 2,
      };
    };

    const nextLines: ThreadLine[] = [];
    matchedIds.forEach((wordId, idx) => {
      const p1 = getCenter(leftPinRefs.current.get(wordId));
      const p2 = getCenter(rightPinRefs.current.get(wordId));
      if (!p1 || !p2) return;
      nextLines.push({
        key: `match-${roundNum}-${wordId}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        path: buildCurvePath(p1, p2),
        theme: PAIR_THEMES[idx % PAIR_THEMES.length],
      });
    });
    setMatchedLines(nextLines);

    if (wrongPairIds) {
      const p1 = getCenter(leftPinRefs.current.get(wrongPairIds.left));
      const p2 = getCenter(rightPinRefs.current.get(wrongPairIds.right));
      if (p1 && p2) {
        setWrongLine({
          key: `wrong-${roundNum}-${wrongPairIds.left}-${wrongPairIds.right}`,
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          path: buildCurvePath(p1, p2),
        });
      } else {
        setWrongLine(null);
      }
    } else {
      setWrongLine(null);
    }
  }, [matchedIds, wrongPairIds, roundNum]);

  useLayoutEffect(() => {
    measureThreads();
    const raf = requestAnimationFrame(measureThreads);
    return () => cancelAnimationFrame(raf);
  }, [measureThreads, leftOrder, rightOrder]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const ro = new ResizeObserver(() => measureThreads());
    ro.observe(board);
    window.addEventListener("resize", measureThreads);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measureThreads);
    };
  }, [measureThreads]);

  return (
    <div className="vocab-pair-stage">
      <div className="vocab-pair-head">
        <p className="vocab-pair-instruction">
          英語と日本語のペアをタップして糸でつなごう！（ラウンド {roundNum} / {totalRounds}）
        </p>
      </div>

      <div ref={boardRef} className="vocab-pair-board">
        {/* 中央を貫くSVG糸レイヤー */}
        {svgSize.width > 0 && svgSize.height > 0 && (
          <svg
            className="vocab-pair-svg"
            width={svgSize.width}
            height={svgSize.height}
            viewBox={`0 0 ${svgSize.width} ${svgSize.height}`}
            aria-hidden="true"
          >
            {/* 正解ペアの糸 */}
            {matchedLines.map((line) => (
              <g key={line.key}>
                {/* 柔らかな光彩（下のレイヤー） */}
                <motion.path
                  d={line.path}
                  fill="none"
                  stroke={line.theme.glow}
                  strokeWidth={10}
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                />

                {/* メインの糸 */}
                <motion.path
                  d={line.path}
                  fill="none"
                  stroke={line.theme.stroke}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                />

                {/* 結び目リング（左・右） */}
                <motion.circle
                  cx={line.x1}
                  cy={line.y1}
                  r={5}
                  fill="none"
                  stroke={line.theme.stroke}
                  strokeWidth={2}
                  initial={{ scale: 0.5, opacity: 0.9 }}
                  animate={{ scale: 2.3, opacity: 0 }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                  style={{ transformOrigin: `${line.x1}px ${line.y1}px` }}
                />
                <motion.circle
                  cx={line.x2}
                  cy={line.y2}
                  r={5}
                  fill="none"
                  stroke={line.theme.stroke}
                  strokeWidth={2}
                  initial={{ scale: 0.5, opacity: 0.9 }}
                  animate={{ scale: 2.5, opacity: 0 }}
                  transition={{ duration: 0.48, delay: 0.22, ease: "easeOut" }}
                  style={{ transformOrigin: `${line.x2}px ${line.y2}px` }}
                />

                {/* 結び目の芯ドット */}
                <motion.circle
                  cx={line.x1}
                  cy={line.y1}
                  r={4.2}
                  fill={line.theme.stroke}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 460, damping: 20 }}
                  style={{ transformOrigin: `${line.x1}px ${line.y1}px` }}
                />
                <motion.circle
                  cx={line.x2}
                  cy={line.y2}
                  r={4.2}
                  fill={line.theme.stroke}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 460, damping: 20, delay: 0.2 }}
                  style={{ transformOrigin: `${line.x2}px ${line.y2}px` }}
                />
              </g>
            ))}

            {/* 誤答ペア：赤い破線が伸びて切れる演出 */}
            {wrongLine && (
              <motion.path
                key={wrongLine.key}
                d={wrongLine.path}
                fill="none"
                stroke="#b83227"
                strokeWidth={2.6}
                strokeDasharray="6 6"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.95 }}
                animate={{ pathLength: 1, opacity: [0.95, 0.95, 0] }}
                transition={{ duration: 0.42, ease: "easeOut" }}
              />
            )}
          </svg>
        )}

        {/* 左右のカード列 */}
        <div className="vocab-pair-grid">
          <div className="vocab-pair-col">
            {leftOrder.map((item) => {
              const matchIndex = matchedIds.indexOf(item.id);
              const isMatched = matchIndex !== -1;
              const isSelected = selectedLeftId === item.id;
              const isWrong = wrongPairIds?.left === item.id;
              const theme = isMatched ? PAIR_THEMES[matchIndex % PAIR_THEMES.length] : null;

              return (
                <motion.button
                  key={`L-${roundNum}-${item.id}`}
                  type="button"
                  disabled={isMatched}
                  animate={
                    isWrong
                      ? { x: [0, -6, 6, -4, 4, 0] }
                      : isMatched
                        ? { scale: [1, 1.03, 1] }
                        : {}
                  }
                  transition={{ duration: 0.3 }}
                  style={
                    theme
                      ? {
                          borderColor: theme.stroke,
                          backgroundColor: theme.softBg,
                          color: theme.text,
                        }
                      : undefined
                  }
                  className={`vocab-pair-btn is-en${
                    isMatched
                      ? " is-matched is-connected"
                      : isWrong
                        ? " is-wrong"
                        : isSelected
                          ? " is-selected"
                          : ""
                  }`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTapLeft(item.id);
                  }}
                >
                  <span className="vocab-pair-text font-en">{item.word}</span>
                  {isMatched && <Check size={14} strokeWidth={3} className="vocab-pair-check" />}
                  <span
                    ref={(el) => {
                      if (el) leftPinRefs.current.set(item.id, el);
                      else leftPinRefs.current.delete(item.id);
                    }}
                    className={`vocab-pair-pin is-right-pin${
                      isSelected ? " is-waiting" : isMatched ? " is-linked" : isWrong ? " is-wrong" : ""
                    }`}
                    style={
                      theme
                        ? { borderColor: theme.stroke, backgroundColor: theme.stroke }
                        : undefined
                    }
                    aria-hidden="true"
                  />
                </motion.button>
              );
            })}
          </div>

          <div className="vocab-pair-col">
            {rightOrder.map((item) => {
              const matchIndex = matchedIds.indexOf(item.id);
              const isMatched = matchIndex !== -1;
              const isSelected = selectedRightId === item.id;
              const isWrong = wrongPairIds?.right === item.id;
              const theme = isMatched ? PAIR_THEMES[matchIndex % PAIR_THEMES.length] : null;

              return (
                <motion.button
                  key={`R-${roundNum}-${item.id}`}
                  type="button"
                  disabled={isMatched}
                  animate={
                    isWrong
                      ? { x: [0, -6, 6, -4, 4, 0] }
                      : isMatched
                        ? { scale: [1, 1.03, 1] }
                        : {}
                  }
                  transition={{ duration: 0.3 }}
                  style={
                    theme
                      ? {
                          borderColor: theme.stroke,
                          backgroundColor: theme.softBg,
                          color: theme.text,
                        }
                      : undefined
                  }
                  className={`vocab-pair-btn is-ja${
                    isMatched
                      ? " is-matched is-connected"
                      : isWrong
                        ? " is-wrong"
                        : isSelected
                          ? " is-selected"
                          : ""
                  }`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTapRight(item.id);
                  }}
                >
                  <span
                    ref={(el) => {
                      if (el) rightPinRefs.current.set(item.id, el);
                      else rightPinRefs.current.delete(item.id);
                    }}
                    className={`vocab-pair-pin is-left-pin${
                      isSelected ? " is-waiting" : isMatched ? " is-linked" : isWrong ? " is-wrong" : ""
                    }`}
                    style={
                      theme
                        ? { borderColor: theme.stroke, backgroundColor: theme.stroke }
                        : undefined
                    }
                    aria-hidden="true"
                  />
                  <span className="vocab-pair-text">{item.ja}</span>
                  {isMatched && <Check size={14} strokeWidth={3} className="vocab-pair-check" />}
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
