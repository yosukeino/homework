"use client";

import { useCallback, useEffect, useRef } from "react";
import { ensureStudentForDrill, loadLocalStudent } from "@/lib/studentClient";
import type { StudentGrade } from "@/types/student";

const MAX_SECONDS_PER_QUESTION = 60;
const BATCH_FLUSH_THRESHOLD = 5;

interface PendingDelta {
  answered: number;
  correct: number;
  seconds: number;
}

interface ClearBonus {
  missCount: number;
  elapsedSeconds: number;
  elapsedText: string;
}

/**
 * 全ドリル共通の学習トラッカーフック。
 * - 1問ごとの回答数・正誤・実学習時間（1問上限60秒、非表示タブ時は自動一時停止）を計測
 * - 5問ごと / クリア時 / タブ離脱時に /api/student/activity へ安全に送信
 */
export function useStudyTracker(unitSlug: string) {
  const studentIdRef = useRef<string | null>(null);
  const pendingRef = useRef<PendingDelta>({ answered: 0, correct: 0, seconds: 0 });
  const pendingClearRef = useRef<ClearBonus | null>(null);

  // アクティブ経過秒（タブ非表示時は停止）
  const activeStartMsRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);

  const consumeQuestionSeconds = useCallback((): number => {
    const now = Date.now();
    let totalMs = accumulatedMsRef.current;
    if (activeStartMsRef.current !== null && document.visibilityState === "visible") {
      totalMs += Math.max(0, now - activeStartMsRef.current);
    }
    accumulatedMsRef.current = 0;
    activeStartMsRef.current = document.visibilityState === "visible" ? now : null;

    if (totalMs <= 0) return 1;
    const sec = Math.max(1, Math.round(totalMs / 1000));
    return Math.min(MAX_SECONDS_PER_QUESTION, sec);
  }, []);

  const flush = useCallback(
    (useBeacon = false) => {
      const studentId = studentIdRef.current || loadLocalStudent()?.studentId || null;
      if (!studentId) return;
      studentIdRef.current = studentId;

      const delta = pendingRef.current;
      const clearInfo = pendingClearRef.current;
      if (delta.answered === 0 && delta.seconds === 0 && !clearInfo) {
        return;
      }

      const payload = {
        studentId,
        unitSlug,
        answeredDelta: delta.answered,
        correctDelta: delta.correct,
        secondsDelta: delta.seconds,
        clearDelta: clearInfo ? 1 : 0,
        bestMissCount: clearInfo ? clearInfo.missCount : null,
        bestElapsedSeconds: clearInfo ? clearInfo.elapsedSeconds : null,
        bestElapsedText: clearInfo ? clearInfo.elapsedText : null,
      };

      // 先にキューを空にして二重送信を防止
      pendingRef.current = { answered: 0, correct: 0, seconds: 0 };
      pendingClearRef.current = null;

      const body = JSON.stringify(payload);

      if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        try {
          const blob = new Blob([body], { type: "application/json" });
          const sent = navigator.sendBeacon("/api/student/activity", blob);
          if (sent) return;
        } catch {
          // fallback to fetch below
        }
      }

      void fetch("/api/student/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {
        // 通信失敗でも生徒の演習を止めない
      });
    },
    [unitSlug]
  );

  // タブ切り替え・離脱時のタイマー一時停止＆自動フラッシュ
  useEffect(() => {
    const existing = loadLocalStudent();
    if (existing) {
      studentIdRef.current = existing.studentId;
    }

    const handleVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === "hidden") {
        if (activeStartMsRef.current !== null) {
          accumulatedMsRef.current += Math.max(0, now - activeStartMsRef.current);
          activeStartMsRef.current = null;
        }
        flush(true);
      } else {
        activeStartMsRef.current = now;
      }
    };

    const handlePageHide = () => {
      flush(true);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      flush(true);
    };
  }, [flush]);

  /**
   * 演習開始時に呼ぶ：未登録ならプロフィールを自動作成し、タイマー開始
   */
  const beginSession = useCallback(
    (studentName: string, grade?: StudentGrade) => {
      accumulatedMsRef.current = 0;
      activeStartMsRef.current = document.visibilityState === "visible" ? Date.now() : null;

      const local = loadLocalStudent();
      if (local) {
        studentIdRef.current = local.studentId;
      }

      void ensureStudentForDrill(studentName, grade).then((session) => {
        if (session) {
          studentIdRef.current = session.studentId;
          // 解決前に溜まっていた回答があれば即フラッシュ
          if (
            pendingRef.current.answered >= BATCH_FLUSH_THRESHOLD ||
            pendingClearRef.current !== null
          ) {
            flush(false);
          }
        }
      });
    },
    [flush]
  );

  /**
   * 新しい問題が表示されたタイミングで呼ぶ
   */
  const markQuestionStart = useCallback(() => {
    accumulatedMsRef.current = 0;
    activeStartMsRef.current = document.visibilityState === "visible" ? Date.now() : null;
  }, []);

  /**
   * 1問回答したタイミングで呼ぶ
   */
  const recordAnswer = useCallback(
    (isCorrect: boolean, count = 1) => {
      const n = Math.max(1, Math.round(count));
      const sec = consumeQuestionSeconds();
      pendingRef.current.answered += n;
      pendingRef.current.correct += isCorrect ? n : 0;
      pendingRef.current.seconds += sec;

      if (pendingRef.current.answered >= BATCH_FLUSH_THRESHOLD) {
        flush(false);
      }
    },
    [consumeQuestionSeconds, flush]
  );

  /**
   * 単元クリア時に呼ぶ（溜まっている回答も一緒に即時フラッシュ）
   */
  const recordClear = useCallback(
    (info: ClearBonus) => {
      pendingClearRef.current = info;
      flush(false);
    },
    [flush]
  );

  const getStudentId = useCallback((): string | null => {
    return studentIdRef.current || loadLocalStudent()?.studentId || null;
  }, []);

  return {
    beginSession,
    markQuestionStart,
    recordAnswer,
    recordClear,
    flush,
    getStudentId,
  };
}
