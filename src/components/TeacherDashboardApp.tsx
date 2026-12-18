"use client";

import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Flame,
  GraduationCap,
  Lock,
  LogOut,
  Pencil,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import {
  formatStudyDuration,
  formatStudyDurationCompact,
  formatTransferCode,
} from "@/lib/studentClient";
import {
  getGradeShortLabel,
  STUDENT_GRADES,
  type StudentGrade,
  type TeacherDashboardResponse,
  type TeacherStudentRow,
} from "@/types/student";

type ActivityFilter = "all" | "active_week" | "inactive_3d" | "inactive_7d" | "never";
type SortKey =
  | "slacker"
  | "recent"
  | "week_time"
  | "total_time"
  | "total_answered"
  | "cleared_units";

function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getLastActiveBadge(days: number | null): {
  label: string;
  tone: "today" | "ok" | "warn" | "danger";
} {
  if (days === null) return { label: "未学習", tone: "danger" };
  if (days === 0) return { label: "今日", tone: "today" };
  if (days === 1) return { label: "昨日", tone: "ok" };
  if (days === 2) return { label: "2日前", tone: "ok" };
  if (days <= 6) return { label: `${days}日前`, tone: "warn" };
  return { label: `${days}日前`, tone: "danger" };
}

export function TeacherDashboardApp() {
  const [data, setData] = useState<TeacherDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // フィルタ＆ソート
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState<"all" | StudentGrade>("all");
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("slacker");
  const [showTestUsers, setShowTestUsers] = useState(false);

  // 行展開・編集・コピー
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editGrade, setEditGrade] = useState<StudentGrade>("j1");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/teacher/dashboard", { cache: "no-store" });
      const json = (await res.json()) as TeacherDashboardResponse;
      setData(json);
    } catch {
      setData({
        ok: false,
        authenticated: false,
        error: "通信エラーが発生しました。",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError("");
    try {
      const res = await fetch("/api/teacher/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setAuthError(json.error || "パスコードが違います。");
        return;
      }
      setPasscode("");
      await loadDashboard();
    } catch {
      setAuthError("通信エラーが発生しました。");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/teacher/auth", { method: "DELETE" });
    setData({ ok: false, authenticated: false, isDefaultPasscode: data?.isDefaultPasscode });
  };

  const handleCopyCode = async (studentId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(formatTransferCode(code));
      setCopiedId(studentId);
      setTimeout(() => setCopiedId((cur) => (cur === studentId ? null : cur)), 1600);
    } catch {
      // ignore
    }
  };

  const handleToggleTest = async (row: TeacherStudentRow) => {
    setActionBusyId(row.profile.id);
    try {
      const res = await fetch(`/api/teacher/students/${row.profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTest: !row.profile.isTest }),
      });
      if (res.ok) {
        await loadDashboard();
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const startEdit = (row: TeacherStudentRow) => {
    setEditingId(row.profile.id);
    setEditName(row.profile.displayName);
    setEditGrade(row.profile.grade);
  };

  const handleSaveEdit = async (studentId: string) => {
    if (!editName.trim()) return;
    setActionBusyId(studentId);
    try {
      const res = await fetch(`/api/teacher/students/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: editName.trim(), grade: editGrade }),
      });
      if (res.ok) {
        setEditingId(null);
        await loadDashboard();
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDelete = async (row: TeacherStudentRow) => {
    if (
      !window.confirm(
        `「${row.profile.displayName}」のプロフィールと学習履歴を削除しますか？（元に戻せません）`
      )
    ) {
      return;
    }
    setActionBusyId(row.profile.id);
    try {
      const res = await fetch(`/api/teacher/students/${row.profile.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (expandedId === row.profile.id) setExpandedId(null);
        await loadDashboard();
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const allStudents = useMemo(() => data?.students ?? [], [data?.students]);
  const realStudents = useMemo(
    () => allStudents.filter((s) => !s.profile.isTest),
    [allStudents]
  );
  const testUserCount = allStudents.length - realStudents.length;

  // 全体KPI（テストユーザー除外）
  const kpis = useMemo(() => {
    let activeThisWeek = 0;
    let inactive3Plus = 0;
    let inactive7Plus = 0;
    let weekSecondsSum = 0;
    let weekAnsweredSum = 0;

    for (const s of realStudents) {
      if (s.weekAnswered > 0 || s.weekStudySeconds > 0) {
        activeThisWeek += 1;
      }
      if (s.daysSinceActive === null || s.daysSinceActive >= 3) {
        inactive3Plus += 1;
      }
      if (s.daysSinceActive === null || s.daysSinceActive >= 7) {
        inactive7Plus += 1;
      }
      weekSecondsSum += s.weekStudySeconds;
      weekAnsweredSum += s.weekAnswered;
    }

    return {
      totalStudents: realStudents.length,
      activeThisWeek,
      inactive3Plus,
      inactive7Plus,
      weekSecondsSum,
      weekAnsweredSum,
    };
  }, [realStudents]);

  // 絞り込み＆並び替え
  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = allStudents.filter((row) => {
      if (!showTestUsers && row.profile.isTest) return false;
      if (gradeFilter !== "all" && row.profile.grade !== gradeFilter) return false;

      if (activityFilter === "active_week" && row.weekAnswered === 0 && row.weekStudySeconds === 0) {
        return false;
      }
      if (
        activityFilter === "inactive_3d" &&
        row.daysSinceActive !== null &&
        row.daysSinceActive < 3
      ) {
        return false;
      }
      if (
        activityFilter === "inactive_7d" &&
        row.daysSinceActive !== null &&
        row.daysSinceActive < 7
      ) {
        return false;
      }
      if (activityFilter === "never" && row.daysSinceActive !== null) {
        return false;
      }

      if (q) {
        const hay = `${row.profile.displayName} ${row.profile.transferCode} ${formatTransferCode(row.profile.transferCode)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "slacker": {
          // 未学習（null）や経過日数が大きい子を上に、同率なら今週学習が少ない順
          const da = a.daysSinceActive ?? 99999;
          const db = b.daysSinceActive ?? 99999;
          if (da !== db) return db - da;
          return a.weekStudySeconds - b.weekStudySeconds;
        }
        case "recent": {
          const ta = a.profile.lastActiveAt ? new Date(a.profile.lastActiveAt).getTime() : 0;
          const tb = b.profile.lastActiveAt ? new Date(b.profile.lastActiveAt).getTime() : 0;
          return tb - ta;
        }
        case "week_time":
          if (b.weekStudySeconds !== a.weekStudySeconds) {
            return b.weekStudySeconds - a.weekStudySeconds;
          }
          return b.weekAnswered - a.weekAnswered;
        case "total_time":
          return b.profile.totalStudySeconds - a.profile.totalStudySeconds;
        case "total_answered":
          return b.profile.totalAnswered - a.profile.totalAnswered;
        case "cleared_units":
          if (b.clearedUnitCount !== a.clearedUnitCount) {
            return b.clearedUnitCount - a.clearedUnitCount;
          }
          return b.profile.totalClears - a.profile.totalClears;
      }
    });
  }, [allStudents, showTestUsers, gradeFilter, activityFilter, search, sortKey]);

  // 未認証ロック画面
  if (!loading && (!data || !data.authenticated)) {
    return (
      <main className="app-shell teacher-shell">
        <header className="top-strip">
          <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
            <ArrowLeft size={14} />
            <span>Inoclass トップ</span>
          </Link>
        </header>

        <section className="sheet teacher-lock-sheet">
          <div className="teacher-lock-icon" aria-hidden="true">
            <Lock size={22} />
          </div>
          <div className="eyebrow font-en">TEACHER CONSOLE / PROTECTED</div>
          <h1 className="teacher-lock-title">先生用 学習管理ダッシュボード</h1>
          <p className="teacher-lock-desc">
            全生徒の学習時間・回答数・未学習チェック・ひきつぎコードを確認できます。先生用パスコードを入力してください。
          </p>

          <form onSubmit={handleLogin} className="teacher-lock-form">
            <input
              type="password"
              className="name-input"
              placeholder="先生用パスコード"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              autoFocus
            />
            {authError && <p className="field-error">{authError}</p>}
            <button
              type="submit"
              className="btn-primary teacher-lock-btn"
              disabled={authLoading || !passcode.trim()}
            >
              {authLoading ? "確認中..." : "ダッシュボードを開く"}
            </button>
          </form>

          {data?.isDefaultPasscode && (
            <div className="teacher-default-hint">
              <ShieldAlert size={14} />
              <span>
                初期パスコードは <code className="font-mono">inoclass2026</code> です。公開運用時は
                Vercel の環境変数 <code className="font-mono">TEACHER_PASSCODE</code> を設定してください。
              </span>
            </div>
          )}
        </section>
      </main>
    );
  }

  const totalUnits = data?.totalUnitCount ?? 9;

  return (
    <main className="app-shell teacher-shell-wide">
      <header className="top-strip teacher-topbar">
        <div className="top-strip-left">
          <Link href="/" className="ghost-toggle" style={{ textDecoration: "none" }}>
            <ArrowLeft size={14} />
            <span>Inoclass トップ</span>
          </Link>
          <span className="inoclass-brand-sub" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <GraduationCap size={15} color="var(--brand)" />
            <strong>先生用ダッシュボード</strong>
          </span>
        </div>

        <div className="teacher-topbar-actions">
          <Link
            href="/live?teacher=1"
            className="ghost-toggle"
            style={{ textDecoration: "none", color: "var(--ink)" }}
          >
            <Radio size={14} color="var(--ng)" />
            <span>リアルタイム実況</span>
          </Link>
          <button
            type="button"
            className="ghost-toggle"
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            <span>更新</span>
          </button>
          <button type="button" className="ghost-toggle" onClick={handleLogout}>
            <LogOut size={14} />
            <span>ロック</span>
          </button>
        </div>
      </header>

      <section className="sheet teacher-sheet">
        <div className="teacher-hero">
          <div>
            <div className="eyebrow font-en">INOCLASS / TEACHER DASHBOARD</div>
            <h1 className="teacher-title">生徒の学習状況＆取り組みチェック</h1>
            <p className="teacher-lead">
              今週のがんばり度・最終学習日・累計学習時間・単元クリア状況を一覧で把握できます。行をクリックすると日別グラフと単元詳細が開きます。
            </p>
          </div>
        </div>

        {data?.isDefaultPasscode && (
          <div className="teacher-default-hint" style={{ marginBottom: 16 }}>
            <ShieldAlert size={15} />
            <span>
              現在デフォルトのパスコード（<code className="font-mono">inoclass2026</code>
              ）が使用されています。安全のため Vercel の環境変数{" "}
              <code className="font-mono">TEACHER_PASSCODE</code> の設定をおすすめします。
            </span>
          </div>
        )}

        {data?.error && (
          <div className="mypage-error-box" role="alert">
            <span>{data.error}</span>
          </div>
        )}

        {/* KPIサマリー */}
        <div className="teacher-kpi-grid">
          <button
            type="button"
            className={`teacher-kpi-card ${activityFilter === "all" ? "is-selected" : ""}`}
            onClick={() => setActivityFilter("all")}
          >
            <div className="teacher-kpi-top">
              <Users size={15} color="var(--brand)" />
              <span>登録生徒</span>
            </div>
            <div className="teacher-kpi-val font-mono">
              {kpis.totalStudents}
              <small>人</small>
            </div>
            <div className="teacher-kpi-sub">
              {testUserCount > 0 ? `ほかテスト端末 ${testUserCount}件` : "テスト端末なし"}
            </div>
          </button>

          <button
            type="button"
            className={`teacher-kpi-card ${activityFilter === "active_week" ? "is-selected" : ""}`}
            onClick={() => setActivityFilter("active_week")}
          >
            <div className="teacher-kpi-top">
              <Flame size={15} color="var(--ok)" />
              <span>今週アクティブ</span>
            </div>
            <div className="teacher-kpi-val font-mono">
              {kpis.activeThisWeek}
              <small>人</small>
            </div>
            <div className="teacher-kpi-sub">
              稼働率{" "}
              {kpis.totalStudents > 0
                ? `${Math.round((kpis.activeThisWeek / kpis.totalStudents) * 100)}%`
                : "—"}
            </div>
          </button>

          <button
            type="button"
            className={`teacher-kpi-card is-alert ${activityFilter === "inactive_3d" ? "is-selected" : ""}`}
            onClick={() => {
              setActivityFilter("inactive_3d");
              setSortKey("slacker");
            }}
          >
            <div className="teacher-kpi-top">
              <AlertTriangle size={15} color="var(--ng)" />
              <span>3日以上未学習</span>
            </div>
            <div className="teacher-kpi-val font-mono">
              {kpis.inactive3Plus}
              <small>人</small>
            </div>
            <div className="teacher-kpi-sub">うち7日以上・未着手 {kpis.inactive7Plus}人</div>
          </button>

          <div className="teacher-kpi-card is-static">
            <div className="teacher-kpi-top">
              <Clock size={15} color="var(--ochre)" />
              <span>今週のクラス合計</span>
            </div>
            <div className="teacher-kpi-val font-mono">
              {formatStudyDurationCompact(kpis.weekSecondsSum)}
            </div>
            <div className="teacher-kpi-sub">
              総回答 {kpis.weekAnsweredSum.toLocaleString()}問
            </div>
          </div>
        </div>

        {/* フィルタ＆ソートバー */}
        <div className="teacher-toolbar">
          <div className="teacher-search-box">
            <Search size={14} color="var(--ink-muted)" />
            <input
              type="text"
              placeholder="生徒名・ひきつぎコードで検索..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="teacher-select-group">
            <select
              aria-label="学年絞り込み"
              className="teacher-select"
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value as "all" | StudentGrade)}
            >
              <option value="all">全学年</option>
              {STUDENT_GRADES.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>

            <select
              aria-label="状態絞り込み"
              className="teacher-select"
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value as ActivityFilter)}
            >
              <option value="all">すべての状態</option>
              <option value="active_week">今週アクティブ</option>
              <option value="inactive_3d">3日以上未学習</option>
              <option value="inactive_7d">7日以上未学習</option>
              <option value="never">まだ0問（未着手）</option>
            </select>

            <select
              aria-label="並び替え"
              className="teacher-select"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
            >
              <option value="slacker">未学習が長い順（サボり発見）</option>
              <option value="week_time">今週の学習が多い順（がんばり順）</option>
              <option value="recent">最終学習が新しい順</option>
              <option value="total_time">累計学習時間が多い順</option>
              <option value="total_answered">累計問題数が多い順</option>
              <option value="cleared_units">クリア単元が多い順</option>
            </select>
          </div>

          <label className="teacher-test-check">
            <input
              type="checkbox"
              checked={showTestUsers}
              onChange={(e) => setShowTestUsers(e.target.checked)}
            />
            <span>テスト端末も表示 ({testUserCount})</span>
          </label>
        </div>

        {/* 生徒一覧テーブル */}
        <div className="teacher-table-wrap">
          {loading && !data ? (
            <div className="mypage-empty-note">読み込み中...</div>
          ) : visibleStudents.length === 0 ? (
            <div className="mypage-empty-note">
              条件に合う生徒はまだ登録されていません。
            </div>
          ) : (
            <table className="teacher-table">
              <thead>
                <tr>
                  <th>生徒</th>
                  <th>最終学習</th>
                  <th>今週（7日間）</th>
                  <th>累計</th>
                  <th>クリア単元</th>
                  <th>ひきつぎコード</th>
                  <th aria-label="詳細" />
                </tr>
              </thead>
              <tbody>
                {visibleStudents.map((row) => {
                  const badge = getLastActiveBadge(row.daysSinceActive);
                  const isExpanded = expandedId === row.profile.id;
                  const accuracy =
                    row.profile.totalAnswered > 0
                      ? Math.round((row.profile.totalCorrect / row.profile.totalAnswered) * 100)
                      : null;
                  const clearPct = Math.round((row.clearedUnitCount / Math.max(1, totalUnits)) * 100);
                  const maxDaily = Math.max(
                    1,
                    ...row.recentDaily.map((d) => d.answeredCount)
                  );

                  return (
                    <Fragment key={row.profile.id}>
                      <tr
                        className={`teacher-row ${isExpanded ? "is-expanded" : ""} ${row.profile.isTest ? "is-test-row" : ""}`}
                        onClick={() => setExpandedId(isExpanded ? null : row.profile.id)}
                      >
                        <td>
                          <div className="teacher-student-cell">
                            <span className="teacher-grade-pill">
                              {getGradeShortLabel(row.profile.grade)}
                            </span>
                            <strong className="teacher-student-name">
                              {row.profile.displayName}
                            </strong>
                            {row.profile.isTest && (
                              <span className="mypage-test-badge">テスト</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className={`teacher-active-badge tone-${badge.tone}`}>
                            {badge.label}
                          </span>
                          {row.streakDays >= 2 && (
                            <span className="teacher-mini-streak font-mono">
                              {row.streakDays}日連続
                            </span>
                          )}
                        </td>
                        <td className="font-mono">
                          <div className="teacher-metric-main">
                            {formatStudyDurationCompact(row.weekStudySeconds)}
                          </div>
                          <div className="teacher-metric-sub">{row.weekAnswered}問</div>
                        </td>
                        <td className="font-mono">
                          <div className="teacher-metric-main">
                            {formatStudyDurationCompact(row.profile.totalStudySeconds)}
                          </div>
                          <div className="teacher-metric-sub">
                            {row.profile.totalAnswered}問
                            {accuracy !== null ? ` (${accuracy}%)` : ""}
                          </div>
                        </td>
                        <td>
                          <div className="teacher-progress-cell">
                            <span className="font-mono">
                              {row.clearedUnitCount}/{totalUnits}
                            </span>
                            <div className="teacher-progress-bar">
                              <div style={{ width: `${clearPct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="teacher-code-btn font-mono"
                            onClick={() =>
                              void handleCopyCode(row.profile.id, row.profile.transferCode)
                            }
                            title="クリックでコピー"
                          >
                            <span>{formatTransferCode(row.profile.transferCode)}</span>
                            {copiedId === row.profile.id ? (
                              <Check size={12} color="var(--ok)" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </td>
                        <td className="teacher-chevron-cell">
                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="teacher-detail-row">
                          <td colSpan={7}>
                            <div className="teacher-detail-box">
                              <div className="teacher-detail-grid">
                                {/* 直近14日グラフ */}
                                <div>
                                  <div className="teacher-detail-heading">
                                    直近14日間の取り組み（回答数）
                                  </div>
                                  <div className="daily-chart-grid is-compact">
                                    {row.recentDaily.map((pt) => {
                                      const pct =
                                        pt.answeredCount > 0
                                          ? Math.max(
                                              14,
                                              Math.round((pt.answeredCount / maxDaily) * 100)
                                            )
                                          : 0;
                                      return (
                                        <div
                                          key={pt.date}
                                          className="daily-chart-col"
                                          title={`${pt.date}: ${pt.answeredCount}問 / ${formatStudyDuration(pt.studySeconds)}`}
                                        >
                                          <div className="daily-chart-count font-mono">
                                            {pt.answeredCount > 0 ? pt.answeredCount : ""}
                                          </div>
                                          <div className="daily-chart-track">
                                            <div
                                              className={`daily-chart-bar ${pt.answeredCount > 0 ? "has-val" : ""}`}
                                              style={{ height: `${pct}%` }}
                                            />
                                          </div>
                                          <div className="daily-chart-date font-mono">
                                            {formatShortDateLabel(pt.date)}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* 単元別進捗チップ */}
                                <div>
                                  <div className="teacher-detail-heading">
                                    単元別のクリア状況・順位
                                  </div>
                                  <div className="teacher-unit-chips">
                                    {row.unitStatuses.map((u) => (
                                      <div
                                        key={u.unitSlug}
                                        className={`teacher-unit-chip is-${u.status}`}
                                      >
                                        <div className="teacher-unit-chip-name">
                                          {u.shortTitle}
                                        </div>
                                        <div className="teacher-unit-chip-meta font-mono">
                                          <span>{u.answeredCount}問</span>
                                          {u.rank !== null && (
                                            <span>
                                              {u.rank}位/{u.totalPlayers}人
                                            </span>
                                          )}
                                          {u.bestElapsedText && <span>{u.bestElapsedText}</span>}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              {/* 先生用管理アクション */}
                              <div className="teacher-admin-bar">
                                {editingId === row.profile.id ? (
                                  <div className="teacher-inline-edit">
                                    <input
                                      type="text"
                                      className="teacher-edit-input"
                                      value={editName}
                                      onChange={(e) => setEditName(e.target.value)}
                                      maxLength={40}
                                    />
                                    <select
                                      className="teacher-select"
                                      value={editGrade}
                                      onChange={(e) =>
                                        setEditGrade(e.target.value as StudentGrade)
                                      }
                                    >
                                      {STUDENT_GRADES.map((g) => (
                                        <option key={g.value} value={g.value}>
                                          {g.label}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      className="btn-primary teacher-sm-btn"
                                      onClick={() => void handleSaveEdit(row.profile.id)}
                                      disabled={actionBusyId === row.profile.id}
                                    >
                                      保存
                                    </button>
                                    <button
                                      type="button"
                                      className="ghost-toggle"
                                      onClick={() => setEditingId(null)}
                                    >
                                      取消
                                    </button>
                                  </div>
                                ) : (
                                  <div className="teacher-admin-actions">
                                    <button
                                      type="button"
                                      className="ghost-toggle"
                                      onClick={() => startEdit(row)}
                                    >
                                      <Pencil size={13} />
                                      <span>名前・学年を修正</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="ghost-toggle"
                                      onClick={() => void handleToggleTest(row)}
                                      disabled={actionBusyId === row.profile.id}
                                    >
                                      <span>
                                        {row.profile.isTest
                                          ? "通常生徒に戻す"
                                          : "テスト端末として除外"}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      className="ghost-toggle teacher-danger-btn"
                                      onClick={() => void handleDelete(row)}
                                      disabled={actionBusyId === row.profile.id}
                                    >
                                      <Trash2 size={13} />
                                      <span>削除</span>
                                    </button>
                                    <span className="teacher-xp-meta font-mono">
                                      蓄積XP: {row.profile.xp.toLocaleString()}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </main>
  );
}
