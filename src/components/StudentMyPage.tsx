"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  KeyRound,
  LogOut,
  Pencil,
  RefreshCw,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  clearLocalStudent,
  formatStudyDuration,
  formatTransferCode,
  loadLocalStudent,
  profileToLocalSession,
  saveLocalStudent,
  subscribeLocalStudent,
} from "@/lib/studentClient";
import {
  getGradeLabel,
  getGradeShortLabel,
  STUDENT_GRADES,
  type LocalStudentSession,
  type StudentDashboardResponse,
  type StudentGrade,
  type StudentProfile,
  type UnitProgressStatus,
} from "@/types/student";
import { StudentAuthCard } from "./StudentAuthCard";

type UnitFilter = "all" | "cleared" | "remaining";

function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getStatusMeta(status: UnitProgressStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "perfect":
      return { label: "ノーミス達成", className: "is-perfect" };
    case "cleared":
      return { label: "クリア済", className: "is-cleared" };
    case "playing":
      return { label: "挑戦中", className: "is-playing" };
    default:
      return { label: "未挑戦", className: "is-unplayed" };
  }
}

export function StudentMyPage() {
  const [mounted, setMounted] = useState(false);
  const [session, setSession] = useState<LocalStudentSession | null>(null);
  const [data, setData] = useState<StudentDashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [unitFilter, setUnitFilter] = useState<UnitFilter>("all");
  const [copiedCode, setCopiedCode] = useState(false);

  // プロフィール編集状態
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editGrade, setEditGrade] = useState<StudentGrade>("j1");
  const [editIsTest, setEditIsTest] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editMessage, setEditMessage] = useState("");

  // 別コード復元モーダル
  const [showSwitchModal, setShowSwitchModal] = useState<"register" | "restore" | null>(
    null
  );

  useEffect(() => {
    setMounted(true);
    setSession(loadLocalStudent());
    return subscribeLocalStudent(setSession);
  }, []);

  const fetchDashboard = useCallback(async (studentId: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/student/me?id=${encodeURIComponent(studentId)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as StudentDashboardResponse;
      if (res.status === 404) {
        // サーバー側から削除された場合はローカルもリセット
        clearLocalStudent();
        setData(null);
        return;
      }
      if (!res.ok || !json.ok) {
        setError(json.error || "きろくの読み込みに失敗しました。");
        setData(json);
        return;
      }
      setData(json);
      if (json.profile) {
        saveLocalStudent(profileToLocalSession(json.profile));
      }
    } catch {
      setError("通信エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.studentId) {
      void fetchDashboard(session.studentId);
    } else {
      setData(null);
    }
  }, [session?.studentId, fetchDashboard]);

  const filteredUnits = useMemo(() => {
    if (!data?.units) return [];
    if (unitFilter === "cleared") {
      return data.units.filter((u) => u.status === "cleared" || u.status === "perfect");
    }
    if (unitFilter === "remaining") {
      return data.units.filter((u) => u.status === "unplayed" || u.status === "playing");
    }
    return data.units;
  }, [data?.units, unitFilter]);

  const maxDailyAnswered = useMemo(() => {
    if (!data?.recentDaily?.length) return 1;
    return Math.max(1, ...data.recentDaily.map((d) => d.answeredCount));
  }, [data?.recentDaily]);

  const handleCopyCode = async () => {
    const code = data?.profile?.transferCode || session?.transferCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(formatTransferCode(code));
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const openEditProfile = () => {
    const p = data?.profile;
    setEditName(p?.displayName || session?.displayName || "");
    setEditGrade(p?.grade || session?.grade || "j1");
    setEditIsTest(p?.isTest ?? session?.isTest ?? false);
    setEditMessage("");
    setEditingProfile(true);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || savingProfile) return;
    setSavingProfile(true);
    setEditMessage("");
    try {
      const res = await fetch("/api/student/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: session.studentId,
          displayName: editName,
          grade: editGrade,
          isTest: editIsTest,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        profile?: StudentProfile;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.profile) {
        setEditMessage(json.error || "更新に失敗しました。");
        return;
      }
      saveLocalStudent(profileToLocalSession(json.profile));
      setEditingProfile(false);
      await fetchDashboard(json.profile.id);
    } catch {
      setEditMessage("通信エラーが発生しました。");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOutDevice = () => {
    if (
      !window.confirm(
        "この端末からサインアウトして別の人へ切り替えますか？（ひきつぎコードがあればいつでも元に戻せます）"
      )
    ) {
      return;
    }
    clearLocalStudent();
    setData(null);
  };

  if (!mounted) {
    return (
      <main className="app-shell mypage-shell">
        <div className="sheet mypage-loading">読み込み中...</div>
      </main>
    );
  }

  // 未登録時：そのまま新規登録 / 引き継ぎ画面を表示
  if (!session) {
    return (
      <main className="app-shell mypage-shell">
        <header className="top-strip">
          <div className="top-strip-left">
            <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
              <ArrowLeft size={14} />
              <span>単元一覧へ</span>
            </Link>
          </div>
          <Link
            href="/rankings"
            className="ghost-toggle"
            style={{ textDecoration: "none", color: "var(--ink)" }}
          >
            <Trophy size={14} color="var(--ochre)" />
            <span>ランキング</span>
          </Link>
        </header>

        <StudentAuthCard
          initialMode="register"
          onSuccess={(next) => {
            setSession(next);
          }}
        />
      </main>
    );
  }

  const profile = data?.profile;
  const accuracy =
    profile && profile.totalAnswered > 0
      ? Math.round((profile.totalCorrect / profile.totalAnswered) * 100)
      : null;

  return (
    <main className="app-shell mypage-shell">
      <header className="top-strip">
        <div className="top-strip-left">
          <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
            <ArrowLeft size={14} />
            <span>単元一覧へ</span>
          </Link>
        </div>

        <div className="mypage-header-actions">
          <button
            type="button"
            className="ghost-toggle"
            onClick={() => session && void fetchDashboard(session.studentId)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            <span>更新</span>
          </button>
          <Link
            href="/rankings"
            className="ghost-toggle"
            style={{ textDecoration: "none", color: "var(--ink)" }}
          >
            <Trophy size={14} color="var(--ochre)" />
            <span>全体ランキング</span>
          </Link>
        </div>
      </header>

      <section className="sheet mypage-sheet">
        {/* プロフィール見出し */}
        <div className="mypage-hero">
          <div className="mypage-hero-id">
            <div className="mypage-avatar" aria-hidden="true">
              {(profile?.displayName || session.displayName).slice(0, 1)}
            </div>
            <div>
              <div className="eyebrow font-en">MY STUDY RECORD / INOCLASS</div>
              <div className="mypage-name-row">
                <h1 className="mypage-name">
                  {profile?.displayName || session.displayName}
                </h1>
                <span className="mypage-grade-badge">
                  {getGradeLabel(profile?.grade || session.grade)}
                </span>
                {(profile?.isTest ?? session.isTest) && (
                  <span className="mypage-test-badge">テスト端末</span>
                )}
              </div>
              <p className="mypage-hero-sub">
                {data && data.streakDays >= 2
                  ? `${data.streakDays}日連続で学習中！その調子でコツコツ積み上げよう。`
                  : "解いた問題も学習時間も、すべて自動で積み上がります。"}
              </p>
            </div>
          </div>

          <button type="button" className="ghost-toggle" onClick={openEditProfile}>
            <Pencil size={13} />
            <span>名前・学年を編集</span>
          </button>
        </div>

        {error && (
          <div className="mypage-error-box" role="alert">
            <span>{error}</span>
          </div>
        )}

        {/* 4つのKPIカード */}
        <div className="mypage-kpi-grid">
          <div className="mypage-kpi-card is-primary">
            <div className="mypage-kpi-top">
              <Clock size={16} color="var(--brand)" />
              <span>総計学習時間</span>
            </div>
            <div className="mypage-kpi-value font-mono">
              {profile ? formatStudyDuration(profile.totalStudySeconds) : "—"}
            </div>
            <div className="mypage-kpi-sub">
              今週 {data ? formatStudyDuration(data.weekStudySeconds) : "—"}
            </div>
          </div>

          <div className="mypage-kpi-card">
            <div className="mypage-kpi-top">
              <CheckCircle2 size={16} color="var(--brand)" />
              <span>取り組んだ問題数</span>
            </div>
            <div className="mypage-kpi-value font-mono">
              {profile ? `${profile.totalAnswered.toLocaleString()}問` : "—"}
            </div>
            <div className="mypage-kpi-sub">
              {accuracy !== null ? `正答率 ${accuracy}%` : "まずは1問チャレンジ！"}
            </div>
          </div>

          <div className="mypage-kpi-card">
            <div className="mypage-kpi-top">
              <Award size={16} color="var(--ochre)" />
              <span>クリア済み単元</span>
            </div>
            <div className="mypage-kpi-value font-mono">
              {data ? `${data.clearedUnitCount} / ${data.totalUnitCount}` : "—"}
            </div>
            <div className="mypage-kpi-sub">
              累計クリア {profile ? `${profile.totalClears}回` : "—"}
            </div>
          </div>

          <div className="mypage-kpi-card">
            <div className="mypage-kpi-top">
              <Flame size={16} color="#d95d1e" />
              <span>連続学習日数</span>
            </div>
            <div className="mypage-kpi-value font-mono">
              {data ? `${data.streakDays}日` : "—"}
            </div>
            <div className="mypage-kpi-sub">
              今週 {data ? `${data.weekAnswered}問` : "—"}
            </div>
          </div>
        </div>

        {/* 直近14日間の学習アクティビティ */}
        {data && data.recentDaily.length > 0 && (
          <div className="mypage-section">
            <div className="mypage-section-head">
              <h2 className="mypage-section-title">
                <BarChart3 size={16} color="var(--brand)" />
                <span>直近14日間の学習ペース</span>
              </h2>
              <span className="mypage-section-note">
                1日ごとの回答数（最大 {maxDailyAnswered}問）
              </span>
            </div>
            <div className="daily-chart-grid" aria-label="直近14日間の学習グラフ">
              {data.recentDaily.map((point) => {
                const pct =
                  point.answeredCount > 0
                    ? Math.max(12, Math.round((point.answeredCount / maxDailyAnswered) * 100))
                    : 0;
                return (
                  <div
                    key={point.date}
                    className="daily-chart-col"
                    title={`${point.date}: ${point.answeredCount}問 / ${formatStudyDuration(point.studySeconds)}`}
                  >
                    <div className="daily-chart-count font-mono">
                      {point.answeredCount > 0 ? point.answeredCount : ""}
                    </div>
                    <div className="daily-chart-track">
                      <div
                        className={`daily-chart-bar ${point.answeredCount > 0 ? "has-val" : ""}`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <div className="daily-chart-date font-mono">
                      {formatShortDateLabel(point.date)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 単元別の進捗＆ランキング一覧 */}
        <div className="mypage-section">
          <div className="mypage-section-head">
            <h2 className="mypage-section-title">
              <Trophy size={16} color="var(--ochre)" />
              <span>各単元のランキング＆進捗一覧</span>
            </h2>

            <div className="mypage-filter-pills" role="tablist">
              {(
                [
                  ["all", "すべて"],
                  ["cleared", "クリア済"],
                  ["remaining", "未クリア"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={unitFilter === val}
                  className={`mypage-filter-pill ${unitFilter === val ? "is-active" : ""}`}
                  onClick={() => setUnitFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mypage-unit-list">
            {filteredUnits.length === 0 ? (
              <div className="mypage-empty-note">該当する単元はまだありません。</div>
            ) : (
              filteredUnits.map((unit) => {
                const statusMeta = getStatusMeta(unit.status);
                const rankHref = `/rankings?unit=${encodeURIComponent(unit.unitSlug)}&highlight=${encodeURIComponent(profile?.displayName || session.displayName)}`;

                return (
                  <div key={unit.unitSlug} className={`mypage-unit-row ${statusMeta.className}`}>
                    <div className="mypage-unit-main">
                      <div className="mypage-unit-badges">
                        <span className={`mypage-status-chip ${statusMeta.className}`}>
                          {unit.status === "perfect" && <Sparkles size={11} />}
                          <span>{statusMeta.label}</span>
                        </span>
                        <span className="mypage-unit-grade">{unit.grade}</span>
                        <span className="mypage-unit-format">{unit.formatTag}</span>
                      </div>

                      <div className="mypage-unit-title">{unit.shortTitle}</div>

                      <div className="mypage-unit-meta">
                        <span>
                          回答 <strong className="font-mono">{unit.answeredCount}問</strong>
                        </span>
                        {unit.studySeconds > 0 && (
                          <span>
                            時間{" "}
                            <strong className="font-mono">
                              {formatStudyDuration(unit.studySeconds)}
                            </strong>
                          </span>
                        )}
                        {unit.bestElapsedText && (
                          <span>
                            自己ベスト{" "}
                            <strong className="font-mono">
                              {unit.bestMissCount === 0
                                ? "ノーミス"
                                : `${unit.bestMissCount}ミス`}{" "}
                              / {unit.bestElapsedText}
                            </strong>
                          </span>
                        )}
                        {unit.clearCount > 0 && (
                          <span>
                            クリア <strong className="font-mono">{unit.clearCount}回</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mypage-unit-right">
                      <Link
                        href={rankHref}
                        className={`mypage-rank-box ${unit.rank !== null && unit.rank <= 3 ? "is-top3" : ""}`}
                        style={{ textDecoration: "none" }}
                        title="この単元の全体ランキングを見る"
                      >
                        <span className="mypage-rank-kicker">順位</span>
                        {unit.rank !== null ? (
                          <span className="mypage-rank-num font-mono">
                            <strong>{unit.rank}</strong>位
                            <small>/{unit.totalPlayers}人</small>
                          </span>
                        ) : (
                          <span className="mypage-rank-unranked">
                            {unit.totalPlayers > 0
                              ? `未ランク (${unit.totalPlayers}人)`
                              : "未ランク"}
                          </span>
                        )}
                      </Link>

                      <Link
                        href={unit.href}
                        className="mypage-play-btn"
                        style={{ textDecoration: "none" }}
                      >
                        <span>{unit.clearCount > 0 ? "再挑戦" : "挑戦"}</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ひきつぎコード＆アカウント設定 */}
        <div className="mypage-section mypage-account-section">
          <div className="mypage-section-head">
            <h2 className="mypage-section-title">
              <KeyRound size={16} color="var(--brand)" />
              <span>ひきつぎコード・端末設定</span>
            </h2>
          </div>

          <div className="mypage-transfer-panel">
            <div>
              <div className="transfer-code-label">あなたのひきつぎコード</div>
              <div className="transfer-code-row">
                <span className="transfer-code-value font-mono">
                  {formatTransferCode(profile?.transferCode || session.transferCode)}
                </span>
                <button type="button" className="ghost-toggle" onClick={handleCopyCode}>
                  {copiedCode ? <Check size={14} color="var(--ok)" /> : <Copy size={14} />}
                  <span>{copiedCode ? "コピー済" : "コピー"}</span>
                </button>
              </div>
              <p className="transfer-code-hint">
                スマホを変えたときや別の端末で記録を見たいときに、この6文字を入力すると記録を引き継げます。
              </p>
            </div>

            <div className="mypage-account-btns">
              <button
                type="button"
                className="ghost-toggle"
                onClick={() => setShowSwitchModal("restore")}
              >
                <KeyRound size={14} />
                <span>別のコードで復元</span>
              </button>
              <button
                type="button"
                className="ghost-toggle"
                onClick={handleSignOutDevice}
              >
                <LogOut size={14} />
                <span>別の人に切り替え</span>
              </button>
            </div>
          </div>

          {editingProfile && (
            <form onSubmit={handleSaveProfile} className="mypage-edit-form">
              <div className="student-field">
                <label htmlFor="edit-student-name" className="student-field-label">
                  なまえ
                </label>
                <input
                  id="edit-student-name"
                  type="text"
                  className="name-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={40}
                />
              </div>

              <div className="student-field">
                <span className="student-field-label">学年</span>
                <div className="grade-pill-grid">
                  {STUDENT_GRADES.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      className={`grade-pill ${editGrade === g.value ? "is-selected" : ""}`}
                      onClick={() => setEditGrade(g.value)}
                    >
                      {g.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <label className="student-test-toggle">
                <input
                  type="checkbox"
                  checked={editIsTest}
                  onChange={(e) => setEditIsTest(e.target.checked)}
                />
                <span>塾の共有端末（テストユーザー）として扱う</span>
              </label>

              {editMessage && <p className="field-error">{editMessage}</p>}

              <div className="mypage-edit-actions">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={savingProfile}
                >
                  {savingProfile ? "保存中..." : "変更を保存"}
                </button>
                <button
                  type="button"
                  className="ghost-toggle"
                  onClick={() => setEditingProfile(false)}
                >
                  キャンセル
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {showSwitchModal && (
        <div
          className="student-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSwitchModal(null);
          }}
        >
          <div className="student-modal-dialog">
            <StudentAuthCard
              initialMode={showSwitchModal}
              onSuccess={(next) => {
                setSession(next);
                setShowSwitchModal(null);
              }}
              onClose={() => setShowSwitchModal(null)}
            />
          </div>
        </div>
      )}
    </main>
  );
}
