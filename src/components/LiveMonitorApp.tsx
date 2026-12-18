"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  Flame,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Trash2,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { CHOICE_LETTERS } from "@/data/pronouns";
import { playSoundEffect } from "@/lib/sound";
import type { BadgeTone } from "@/types/drill";
import type {
  LiveGetResponse,
  LiveMissRecord,
  LiveQuestionSnapshot,
  LiveSessionRecord,
} from "@/types/live";
import { LiveStadiumArena } from "./LiveStadiumArena";

const POLL_INTERVAL_MS = 1500;

const LIVE_TABLE_SQL = `create table if not exists public.homework_live_sessions (
  session_id text primary key,
  unit_slug text not null,
  unit_name text not null,
  student_name text not null,
  status text not null default 'playing',
  streak integer not null default 0,
  best_streak integer not null default 0,
  target_streak integer not null default 20,
  total_answered integer not null default 0,
  miss_count integer not null default 0,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  current_question jsonb,
  last_event jsonb,
  miss_history jsonb not null default '[]'::jsonb
);

create index if not exists idx_homework_live_updated
  on public.homework_live_sessions (updated_at desc);

alter table public.homework_live_sessions enable row level security;`;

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

function formatRelativeTime(iso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 5) return "たった今";
  if (diffSec < 60) return `${diffSec}秒前`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}分前`;
  const hr = Math.floor(min / 60);
  return `${hr}時間前`;
}

function formatElapsedDuration(startedIso: string, updatedIso: string, status: string, nowMs: number): string {
  const startMs = new Date(startedIso).getTime();
  const endMs = status === "cleared" ? new Date(updatedIso).getTime() : nowMs;
  const sec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  return m > 0 ? `${m}分${String(rem).padStart(2, "0")}秒` : `${rem}秒`;
}

function formatClockJP(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function QuestionPromptView({
  question,
  revealAnswer,
}: {
  question: LiveQuestionSnapshot;
  revealAnswer: boolean;
}) {
  const isDialogue = Boolean(
    question.speaker || question.dialogueBefore || question.dialogueAfter
  );

  const blankSlot = (
    <span className={`live-blank${revealAnswer ? " is-revealed" : ""}`}>
      {revealAnswer ? question.answer : "(　　)"}
    </span>
  );

  if (isDialogue) {
    return (
      <div className="live-dialogue-box">
        {question.dialogueBefore && (
          <div className="live-dialogue-row">
            <span className="live-dialogue-speaker font-mono">
              {question.dialogueBefore.speaker}:
            </span>
            <span className="live-sentence">{question.dialogueBefore.text}</span>
          </div>
        )}
        <div className="live-dialogue-row">
          {question.speaker && (
            <span className="live-dialogue-speaker font-mono">{question.speaker}:</span>
          )}
          <span className="live-sentence">
            {question.before}
            {blankSlot}
            {question.after}
          </span>
        </div>
        {question.dialogueAfter && (
          <div className="live-dialogue-row">
            <span className="live-dialogue-speaker font-mono">
              {question.dialogueAfter.speaker}:
            </span>
            <span className="live-sentence">{question.dialogueAfter.text}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="live-sentence">
      {question.before}
      {blankSlot}
      {question.after}
    </div>
  );
}

function MissDetailCard({
  miss,
  isLatest,
}: {
  miss: LiveMissRecord;
  isLatest?: boolean;
}) {
  return (
    <div className={`live-miss-card${isLatest ? " is-latest" : ""}`}>
      <div className="live-miss-meta">
        <div className="live-miss-meta-left">
          <span className="live-miss-qbadge font-mono">
            Q.{String(miss.questionNumber).padStart(2, "0")}
          </span>
          <span className={`case-tag ${getToneTagClass(miss.question.badgeTone)}`}>
            {miss.question.category}
          </span>
          {miss.lostStreak > 0 && (
            <span className="live-lost-chip">連続 {miss.lostStreak} 問でストップ</span>
          )}
        </div>
        <span className="live-time-tag font-mono">{formatClockJP(miss.missedAtIso)}</span>
      </div>

      <div className="live-miss-prompt">
        <QuestionPromptView question={miss.question} revealAnswer />
      </div>

      <div className="live-answer-compare">
        <div className="live-compare-pill is-wrong">
          <X size={14} strokeWidth={3} />
          <span className="live-compare-label">生徒の解答</span>
          <strong className="font-en">{miss.selectedWord}</strong>
        </div>
        <div className="live-compare-pill is-correct">
          <Check size={14} strokeWidth={3} />
          <span className="live-compare-label">正解</span>
          <strong className="font-en">{miss.question.answer}</strong>
        </div>
      </div>

      <p className="feedback-ja" style={{ marginTop: 10 }}>
        <span className="feedback-ja-label">和訳</span>
        <span>{miss.question.ja}</span>
      </p>

      <p className="explanation-body">{miss.question.explanation}</p>
    </div>
  );
}

export function LiveMonitorApp() {
  const searchParams = useSearchParams();
  const isTeacherMode = searchParams.get("teacher") === "1";

  const [viewMode, setViewMode] = useState<"stadium" | "detail">("stadium");
  const [sessions, setSessions] = useState<LiveSessionRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [isPaused, setIsPaused] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [shareSafeMode, setShareSafeMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [storageMode, setStorageMode] = useState<"supabase" | "memory">("supabase");
  const [errorMsg, setErrorMsg] = useState("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedSql, setCopiedSql] = useState(false);

  const prevEventKeyRef = useRef<string>("");

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch("/api/live", { cache: "no-store" });
      const data = (await res.json()) as LiveGetResponse;

      setStorageMode(data.storageMode);
      setTableMissing(Boolean(data.tableMissing));

      if (!data.ok && !data.tableMissing) {
        setErrorMsg(data.error || "実況データの取得に失敗しました。");
      } else {
        setErrorMsg("");
        setSessions(data.sessions);
      }
      setNowMs(Date.now());
    } catch {
      setErrorMsg("通信エラーが発生しました。再接続を試みています...");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    if (isPaused) return;
    const id = setInterval(() => {
      void fetchSessions();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [isPaused, fetchSessions]);

  // 経過時間・相対時刻の1秒更新
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // 選択中のセッションを決定（未選択 or 削除済みなら最新セッションを自動選択）
  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    if (selectedSessionId) {
      const found = sessions.find((s) => s.sessionId === selectedSessionId);
      if (found) return found;
    }
    return sessions[0];
  }, [sessions, selectedSessionId]);

  // 選択中セッションのミス／クリアを検知して通知音（個別解説モード＆ON時のみ）
  useEffect(() => {
    if (viewMode !== "detail" || !activeSession) return;
    const eventKey = `${activeSession.sessionId}:${activeSession.totalAnswered}:${activeSession.status}`;
    if (!prevEventKeyRef.current) {
      prevEventKeyRef.current = eventKey;
      return;
    }
    if (prevEventKeyRef.current !== eventKey) {
      prevEventKeyRef.current = eventKey;
      if (soundEnabled) {
        if (activeSession.status === "wrong") {
          playSoundEffect("wrong", true);
        } else if (activeSession.status === "cleared") {
          playSoundEffect("clear", true);
        } else if (activeSession.status === "correct") {
          playSoundEffect("correct", true);
        }
      }
    }
  }, [activeSession, soundEnabled, viewMode]);

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await fetch(`/api/live?sessionId=${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
      });
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      if (selectedSessionId === sessionId) {
        setSelectedSessionId("");
      }
    } catch {
      // ignore
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm("実況ボード上のセッション履歴をすべて消去しますか？")) return;
    try {
      await fetch("/api/live?all=1", { method: "DELETE" });
      setSessions([]);
      setSelectedSessionId("");
    } catch {
      // ignore
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(LIVE_TABLE_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore
    }
  };

  const renderStatusPill = (status: LiveSessionRecord["status"]) => {
    switch (status) {
      case "playing":
        return (
          <span className="live-status-pill is-playing">
            <Radio size={13} />
            <span>解答中</span>
          </span>
        );
      case "correct":
        return (
          <span className="live-status-pill is-correct">
            <CheckCircle2 size={13} />
            <span>正解！</span>
          </span>
        );
      case "wrong":
        return (
          <span className="live-status-pill is-wrong">
            <AlertTriangle size={13} />
            <span>ミス発生！</span>
          </span>
        );
      case "cleared":
        return (
          <span className="live-status-pill is-cleared">
            <Trophy size={13} />
            <span>クリア達成！</span>
          </span>
        );
    }
  };

  const latestMiss = activeSession?.missHistory[0] ?? null;
  const isStadium = !isTeacherMode || viewMode === "stadium";

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) playSoundEffect(isStadium ? "overtake" : "correct", true);
  };

  const handleJumpToDetail = (sessionId: string) => {
    if (!isTeacherMode) return;
    const target = sessions.find((s) => s.sessionId === sessionId);
    setSelectedSessionId(sessionId);
    if (target) {
      prevEventKeyRef.current = `${target.sessionId}:${target.totalAnswered}:${target.status}`;
    }
    setViewMode("detail");
  };

  return (
    <main className={`app-shell live-shell${isStadium ? " is-stadium-page" : ""}`}>
      {/* 上部バー */}
      <div className={`top-strip${isStadium ? " live-stadium-topstrip" : ""}`}>
        <div className="top-strip-left">
          <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
            <ArrowLeft size={14} />
            <span>単元一覧</span>
          </Link>

          {isTeacherMode && (
            <div className="live-mode-switch" role="tablist" aria-label="表示モード切替">
              <button
                type="button"
                role="tab"
                aria-selected={isStadium}
                className={`live-mode-tab${isStadium ? " is-active" : ""}`}
                onClick={() => setViewMode("stadium")}
              >
                <Tv size={14} />
                <span>スタジアム実況</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isStadium}
                className={`live-mode-tab${!isStadium ? " is-active" : ""}`}
                onClick={() => setViewMode("detail")}
              >
                <ClipboardList size={14} />
                <span>個別解説</span>
              </button>
            </div>
          )}
        </div>

        <div className="live-toolbar">
          {isTeacherMode && (
            <Link
              href="/teacher"
              className="ghost-toggle"
              style={{ textDecoration: "none" }}
            >
              <span>生徒管理 (/teacher)</span>
            </Link>
          )}

          {!isStadium && (
            <>
              <button
                type="button"
                className={`ghost-toggle${shareSafeMode ? " is-active-toggle" : ""}`}
                onClick={() => setShareSafeMode((v) => !v)}
                title="Google Meetで画面共有するとき、今解いている問題の答えを隠します"
              >
                {shareSafeMode ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{shareSafeMode ? "画面共有中（現在問非表示）" : "画面共有モード"}</span>
              </button>

              <button
                type="button"
                className="ghost-toggle"
                onClick={handleToggleSound}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>通知音 {soundEnabled ? "ON" : "OFF"}</span>
              </button>

              <button
                type="button"
                className="ghost-toggle"
                onClick={() => setIsPaused((v) => !v)}
              >
                {isPaused ? <Play size={14} /> : <Pause size={14} />}
                <span>{isPaused ? "再開" : "一時停止"}</span>
              </button>

              <button
                type="button"
                className="ghost-toggle"
                onClick={() => void fetchSessions()}
                title="今すぐ更新"
              >
                <RefreshCw size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* テーブル未作成ガイド */}
      {tableMissing && (
        <section className="sheet live-setup-box">
          <div className="live-setup-head">
            <AlertTriangle size={18} color="var(--ng)" />
            <h2>初回セットアップ（約30秒）：Supabase に実況用テーブルを作成してください</h2>
          </div>
          <p className="live-setup-desc">
            Supabase ダッシュボードの <strong>SQL Editor → New query</strong>{" "}
            に下の SQL を貼り付けて <strong>Run</strong> を押すと、すぐにリアルタイム実況が始まります。
          </p>
          <pre className="live-sql-block font-mono">{LIVE_TABLE_SQL}</pre>
          <div className="live-setup-actions">
            <button type="button" className="btn-ink" onClick={handleCopySql}>
              <Copy size={15} />
              <span>{copiedSql ? "SQLをコピーしました！" : "SQLをコピーする"}</span>
            </button>
            <button
              type="button"
              className="btn-paper-outline"
              onClick={() => void fetchSessions()}
            >
              <RefreshCw size={14} />
              <span>作成後に再チェック</span>
            </button>
          </div>
        </section>
      )}

      {errorMsg && !tableMissing && (
        <div className="demo-notice" style={{ marginBottom: 14 }}>
          {errorMsg}
        </div>
      )}

      {/* スタジアム実況モード */}
      {isStadium && !tableMissing && (
        <LiveStadiumArena
          sessions={sessions}
          teacherMode={isTeacherMode}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          isPaused={isPaused}
          onTogglePause={() => setIsPaused((v) => !v)}
          onRefresh={() => void fetchSessions()}
          onSelectStudentDetail={handleJumpToDetail}
          onDeleteSession={(id) => void handleDeleteSession(id)}
          onClearAll={() => void handleClearAll()}
          storageMode={storageMode}
          nowMs={nowMs}
        />
      )}

      {/* 個別解説モード（従来の1人詳細ビュー） */}
      {!isStadium && sessions.length > 0 && (
        <div className="live-session-strip">
          <div className="live-session-tabs">
            {sessions.map((s) => {
              const isSelected = activeSession?.sessionId === s.sessionId;
              return (
                <button
                  key={s.sessionId}
                  type="button"
                  className={`live-session-tab${isSelected ? " is-selected" : ""}${
                    s.status === "wrong" ? " is-wrong-tab" : ""
                  }`}
                  onClick={() => {
                    setSelectedSessionId(s.sessionId);
                    prevEventKeyRef.current = `${s.sessionId}:${s.totalAnswered}:${s.status}`;
                  }}
                >
                  <span className="live-tab-name">{s.studentName}</span>
                  <span className="live-tab-streak font-mono">
                    {s.streak}/{s.targetStreak}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="ghost-toggle"
            onClick={() => void handleClearAll()}
            title="すべての実況履歴を消去"
          >
            <Trash2 size={13} />
            <span>全消去</span>
          </button>
        </div>
      )}

      {/* 待機中表示（個別解説モード） */}
      {!isStadium && !loading && !tableMissing && !activeSession && (
        <section className="sheet live-empty-sheet">
          <div className="live-empty-icon">
            <Radio size={26} />
          </div>
          <h1 className="live-empty-title">生徒のスタートを待機しています</h1>
          <p className="live-empty-desc">
            生徒がいつもの宿題ページで名前を入力して「開始する」を押すと、ここに自動でリアルタイム表示されます（2秒ごとに自動更新中）。
          </p>
          <p className="live-empty-sub">
            {storageMode === "memory"
              ? "※現在ローカルテストモード（メモリ保存）で動作中"
              : "Supabase 接続済み・待機中"}
          </p>
        </section>
      )}

      {/* メイン実況ビュー（個別解説モード） */}
      {!isStadium && activeSession && (
        <div className="live-main-stack">
          {/* 1. 実況ステータス＆20マスゲージ */}
          <section
            className={`sheet live-hero-sheet${
              activeSession.status === "wrong"
                ? " is-wrong-border"
                : activeSession.status === "cleared"
                  ? " is-cleared-border"
                  : ""
            }`}
          >
            <div className="live-hero-top">
              <div>
                <div className="live-hero-eyebrow">
                  {renderStatusPill(activeSession.status)}
                  <span className="live-unit-label">{activeSession.unitName}</span>
                </div>
                <h1 className="live-student-heading">{activeSession.studentName}</h1>
                <p className="live-hero-sub font-mono">
                  経過{" "}
                  {formatElapsedDuration(
                    activeSession.startedAtIso,
                    activeSession.updatedAtIso,
                    activeSession.status,
                    nowMs
                  )}{" "}
                  ・ 最終更新 {formatRelativeTime(activeSession.updatedAtIso, nowMs)}
                </p>
              </div>

              <div className="live-hero-right">
                <div
                  className={`live-big-streak${
                    activeSession.status === "wrong"
                      ? " is-wrong"
                      : activeSession.status === "cleared"
                        ? " is-cleared"
                        : activeSession.streak >= activeSession.targetStreak - 1
                          ? " is-reach"
                          : ""
                  }`}
                >
                  <span className="live-big-streak-label font-mono">STREAK</span>
                  <div className="live-big-streak-nums font-mono">
                    <strong>{String(activeSession.streak).padStart(2, "0")}</strong>
                    <span>/ {activeSession.targetStreak}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="ghost-toggle"
                  onClick={() => void handleDeleteSession(activeSession.sessionId)}
                  title="このセッションを一覧から消す"
                >
                  <Trash2 size={13} />
                  <span>削除</span>
                </button>
              </div>
            </div>

            {/* 20マスゲージ */}
            <div className="streak-track-wrap" style={{ marginTop: 14 }}>
              <div
                className="streak-track"
                style={{ gridTemplateColumns: `repeat(${activeSession.targetStreak}, 1fr)` }}
              >
                {Array.from({ length: activeSession.targetStreak }).map((_, idx) => {
                  const filled = idx < activeSession.streak;
                  const isCurrent =
                    idx === activeSession.streak && activeSession.status === "playing";
                  const isGroupEnd =
                    (idx + 1) % 5 === 0 && idx + 1 < activeSession.targetStreak;
                  const fillTier =
                    activeSession.streak >= Math.ceil(activeSession.targetStreak * 0.75)
                      ? " tier-high"
                      : activeSession.streak >= Math.ceil(activeSession.targetStreak * 0.5)
                        ? " tier-mid"
                        : "";
                  return (
                    <div
                      key={idx}
                      className={`streak-cell${isCurrent ? " is-current" : ""}${
                        isGroupEnd ? " group-gap" : ""
                      }`}
                    >
                      {filled && <div className={`streak-cell-fill${fillTier}`} />}
                    </div>
                  );
                })}
              </div>

              <div className="live-kpi-row">
                <div className="live-kpi-chip">
                  <span>総解答数</span>
                  <strong className="font-mono">{activeSession.totalAnswered}問</strong>
                </div>
                <div className="live-kpi-chip is-miss">
                  <span>ミス回数</span>
                  <strong className="font-mono">{activeSession.missCount}回</strong>
                </div>
                <div className="live-kpi-chip">
                  <span>セッション最高連続</span>
                  <strong className="font-mono">
                    {activeSession.bestStreak} / {activeSession.targetStreak}
                  </strong>
                </div>
                {activeSession.streak >= activeSession.targetStreak - 3 &&
                  activeSession.streak < activeSession.targetStreak && (
                    <div className="live-kpi-chip is-hot">
                      <Flame size={13} />
                      <span>あと {activeSession.targetStreak - activeSession.streak} 問！</span>
                    </div>
                  )}
              </div>
            </div>
          </section>

          {/* 2. 直近ミスのハイライト（間違えたら即表示・解説つき） */}
          {latestMiss && (
            <section className="sheet live-section-sheet is-miss-highlight">
              <div className="live-section-head">
                <div className="live-section-title is-danger">
                  <AlertTriangle size={17} />
                  <h2>
                    {activeSession.status === "wrong"
                      ? "たった今ここで間違えました！（問題と解説）"
                      : "直近で間違えた問題と解説"}
                  </h2>
                </div>
                <span className="live-share-tip">
                  Google Meet でこの画面を共有して一緒に復習できます
                </span>
              </div>

              <MissDetailCard miss={latestMiss} isLatest />
            </section>
          )}

          {/* 3. 今まさに生徒の画面に出ている問題 */}
          {activeSession.currentQuestion && activeSession.status !== "cleared" && (
            <section className="sheet live-section-sheet">
              <div className="live-section-head">
                <div className="live-section-title">
                  <Radio size={16} color="var(--brand)" />
                  <h2>
                    {activeSession.status === "playing"
                      ? `いま生徒が解いている問題（Q.${activeSession.totalAnswered + 1}）`
                      : `直前に表示された問題（Q.${activeSession.totalAnswered}）`}
                  </h2>
                </div>
                <span
                  className={`case-tag ${getToneTagClass(
                    activeSession.currentQuestion.badgeTone
                  )}`}
                >
                  {activeSession.currentQuestion.category}
                </span>
              </div>

              {shareSafeMode ? (
                <div className="live-hidden-notice">
                  <EyeOff size={16} />
                  <span>
                    画面共有モードONのため、現在解いている問題と正解を隠しています（上の「画面共有中」ボタンで解除）。
                  </span>
                </div>
              ) : (
                <div className="live-current-body">
                  <QuestionPromptView
                    question={activeSession.currentQuestion}
                    revealAnswer={activeSession.status !== "playing"}
                  />

                  <div className="live-choices-preview">
                    {activeSession.currentQuestion.choices.map((choice, idx) => {
                      const isCorrectChoice =
                        choice === activeSession.currentQuestion?.answer;
                      return (
                        <div
                          key={`${idx}-${choice}`}
                          className={`live-choice-chip${
                            isCorrectChoice ? " is-teacher-answer" : ""
                          }`}
                        >
                          <span className="keycap">{CHOICE_LETTERS[idx]}</span>
                          <span>{choice}</span>
                          {isCorrectChoice && (
                            <span className="live-ans-mini">正解</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <p className="feedback-ja" style={{ marginTop: 12 }}>
                    <span className="feedback-ja-label">和訳</span>
                    <span>{activeSession.currentQuestion.ja}</span>
                  </p>
                  <p className="explanation-body">
                    {activeSession.currentQuestion.explanation}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* 4. このセッションの間違い履歴（2件目以降も含めて全件） */}
          {activeSession.missHistory.length > 1 && (
            <section className="sheet live-section-sheet">
              <div className="live-section-head">
                <div className="live-section-title">
                  <h2>このセッションの間違い履歴（全 {activeSession.missHistory.length} 問）</h2>
                </div>
              </div>

              <div className="live-miss-list">
                {activeSession.missHistory.slice(1).map((miss, idx) => (
                  <MissDetailCard
                    key={`${miss.questionNumber}-${miss.missedAtIso}-${idx}`}
                    miss={miss}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
