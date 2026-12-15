"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpDown,
  Award,
  Blocks,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Flame,
  GitCompare,
  Headphones,
  KeyRound,
  LayoutGrid,
  Puzzle,
  Scale,
  SpellCheck,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  Zap,
} from "lucide-react";
import {
  formatStudyDurationCompact,
  loadLocalStudent,
  loadPortalSummaryCache,
  loadSavedPortalTab,
  savePortalSummaryCache,
  savePortalTab,
  subscribeLocalStudent,
  type PortalStudentSummaryCache,
} from "@/lib/studentClient";
import type {
  GradeKey,
  GradeSectionMeta,
  HomeworkUnitMeta,
  UnitCategory,
  UnitIconKey,
} from "@/lib/units";
import {
  getGradeShortLabel,
  type LocalStudentSession,
  type UnitProgressStatus,
} from "@/types/student";
import { StudentAuthCard } from "./StudentAuthCard";

type ActiveGradeTab = GradeKey | "all";
type ActiveCategoryFilter = "all" | UnitCategory;
type CourseSortKey =
  | "default"
  | "uncleared-first"
  | "cleared-first"
  | "quick-first"
  | "pool-desc";

const SORT_STORAGE_KEY = "inoclass_portal_sort_v1";
const HIDE_CLEARED_STORAGE_KEY = "inoclass_portal_hide_cleared_v1";

const VALID_SORT_KEYS = new Set<CourseSortKey>([
  "default",
  "uncleared-first",
  "cleared-first",
  "quick-first",
  "pool-desc",
]);

function statusOrderUnclearedFirst(st: UnitProgressStatus): number {
  switch (st) {
    case "playing":
      return 0;
    case "unplayed":
      return 1;
    case "cleared":
      return 2;
    case "perfect":
      return 3;
  }
}

function statusOrderClearedFirst(st: UnitProgressStatus): number {
  switch (st) {
    case "perfect":
      return 0;
    case "cleared":
      return 1;
    case "playing":
      return 2;
    case "unplayed":
      return 3;
  }
}

interface PortalCatalogProps {
  sections: GradeSectionMeta[];
  units: HomeworkUnitMeta[];
}

interface SummaryApiPayload {
  ok: boolean;
  configured?: boolean;
  profile?: {
    id: string;
    totalStudySeconds: number;
    totalAnswered: number;
  } | null;
  streakDays?: number;
  clearedUnitCount?: number;
  totalUnitCount?: number;
  unitStatuses?: Record<string, UnitProgressStatus>;
}

const CATEGORY_TABS: readonly {
  value: ActiveCategoryFilter;
  label: string;
}[] = [
  { value: "all", label: "すべて" },
  { value: "vocab", label: "単語" },
  { value: "grammar", label: "文法" },
  { value: "spelling", label: "スペル" },
];

function isGradeTab(val: string | null): val is ActiveGradeTab {
  return val === "j1" || val === "j2" || val === "j3" || val === "all";
}

function gradeToTab(grade: string): GradeKey | null {
  if (grade === "j1" || grade === "j2" || grade === "j3") return grade;
  return null;
}

function renderCategoryIcon(cat: ActiveCategoryFilter) {
  switch (cat) {
    case "vocab":
      return <Headphones size={13} />;
    case "grammar":
      return <Puzzle size={13} />;
    case "spelling":
      return <SpellCheck size={13} />;
    default:
      return <LayoutGrid size={13} />;
  }
}

function renderUnitIcon(iconKey: UnitIconKey) {
  switch (iconKey) {
    case "vocab":
      return <Headphones size={21} strokeWidth={2.2} />;
    case "be-verb":
      return <Zap size={21} strokeWidth={2.2} />;
    case "general-verb":
      return <Blocks size={21} strokeWidth={2.2} />;
    case "pronouns":
      return <Users size={21} strokeWidth={2.2} />;
    case "prepositions":
      return <Compass size={21} strokeWidth={2.2} />;
    case "days-months":
      return <Calendar size={21} strokeWidth={2.2} />;
    case "marathon":
      return <Flag size={21} strokeWidth={2.2} />;
    case "infinitive":
      return <GitCompare size={21} strokeWidth={2.2} />;
    case "comparison":
      return <Scale size={21} strokeWidth={2.2} />;
    case "irregular":
      return <SpellCheck size={21} strokeWidth={2.2} />;
  }
}

export function PortalCatalog({ sections, units }: PortalCatalogProps) {
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<LocalStudentSession | null>(null);
  const [summary, setSummary] = useState<PortalStudentSummaryCache | null>(null);
  const [modalMode, setModalMode] = useState<"register" | "restore" | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveGradeTab>("j1");
  const [activeCategory, setActiveCategory] = useState<ActiveCategoryFilter>("all");
  const [sortBy, setSortBy] = useState<CourseSortKey>("default");
  const [hideCleared, setHideCleared] = useState(false);

  useEffect(() => {
    const local = loadLocalStudent();
    setSession(local);
    if (local) {
      const cached = loadPortalSummaryCache(local.studentId);
      if (cached) setSummary(cached);
    }

    const savedTab = loadSavedPortalTab();
    if (isGradeTab(savedTab)) {
      setActiveTab(savedTab);
    } else if (local) {
      const mapped = gradeToTab(local.grade);
      if (mapped) setActiveTab(mapped);
    }

    try {
      const savedSort = window.localStorage.getItem(SORT_STORAGE_KEY) as CourseSortKey | null;
      if (savedSort && VALID_SORT_KEYS.has(savedSort)) {
        setSortBy(savedSort);
      }
      if (window.localStorage.getItem(HIDE_CLEARED_STORAGE_KEY) === "1") {
        setHideCleared(true);
      }
    } catch {
      // ignore
    }

    setHydrated(true);

    return subscribeLocalStudent((next) => {
      setSession(next);
      if (!next) {
        setSummary(null);
      } else {
        const cached = loadPortalSummaryCache(next.studentId);
        if (cached) setSummary(cached);
        const mapped = gradeToTab(next.grade);
        if (mapped) {
          setActiveTab(mapped);
          savePortalTab(mapped);
        }
      }
    });
  }, []);

  useEffect(() => {
    if (!session?.studentId) return;
    let cancelled = false;

    fetch(`/api/student/me?id=${encodeURIComponent(session.studentId)}&summary=1`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: SummaryApiPayload) => {
        if (cancelled || !data.ok || !data.profile) return;
        const fresh: PortalStudentSummaryCache = {
          studentId: data.profile.id,
          totalStudySeconds: data.profile.totalStudySeconds,
          totalAnswered: data.profile.totalAnswered,
          clearedUnitCount: data.clearedUnitCount ?? 0,
          totalUnitCount: data.totalUnitCount ?? units.length,
          streakDays: data.streakDays ?? 0,
          unitStatuses: data.unitStatuses ?? {},
        };
        setSummary(fresh);
        savePortalSummaryCache(fresh);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [session?.studentId, units.length]);

  const handleSelectGradeTab = (tab: ActiveGradeTab) => {
    setActiveTab(tab);
    setActiveCategory("all");
    savePortalTab(tab);
  };

  const handleChangeSort = (next: CourseSortKey) => {
    setSortBy(next);
    try {
      window.localStorage.setItem(SORT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleToggleHideCleared = () => {
    setHideCleared((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_CLEARED_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const unitStatuses = useMemo(
    () => summary?.unitStatuses ?? {},
    [summary?.unitStatuses]
  );

  const tabMetaMap = useMemo(() => {
    const map: Record<ActiveGradeTab, { total: number; cleared: number }> = {
      j1: { total: 0, cleared: 0 },
      j2: { total: 0, cleared: 0 },
      j3: { total: 0, cleared: 0 },
      all: { total: units.length, cleared: 0 },
    };

    for (const u of units) {
      const st = unitStatuses[u.slug];
      const isCleared = st === "cleared" || st === "perfect";
      if (isCleared) map.all.cleared += 1;
      for (const gk of u.gradeKeys) {
        map[gk].total += 1;
        if (isCleared) map[gk].cleared += 1;
      }
    }
    return map;
  }, [units, unitStatuses]);

  const tabUnits = useMemo(() => {
    if (activeTab === "all") return units;
    return units.filter((u) => u.gradeKeys.includes(activeTab));
  }, [units, activeTab]);

  const visibleUnits = useMemo(() => {
    const byCat =
      activeCategory === "all"
        ? tabUnits
        : tabUnits.filter((u) => u.category === activeCategory);

    const filtered = hideCleared
      ? byCat.filter((u) => {
          const st = unitStatuses[u.slug] ?? "unplayed";
          return st !== "cleared" && st !== "perfect";
        })
      : byCat;

    if (sortBy === "default") return filtered;

    return [...filtered].sort((a, b) => {
      const stA: UnitProgressStatus = unitStatuses[a.slug] ?? "unplayed";
      const stB: UnitProgressStatus = unitStatuses[b.slug] ?? "unplayed";
      switch (sortBy) {
        case "uncleared-first":
          return statusOrderUnclearedFirst(stA) - statusOrderUnclearedFirst(stB);
        case "cleared-first":
          return statusOrderClearedFirst(stA) - statusOrderClearedFirst(stB);
        case "quick-first":
          return a.targetStreak - b.targetStreak;
        case "pool-desc":
          return b.poolCount - a.poolCount;
      }
    });
  }, [tabUnits, activeCategory, hideCleared, sortBy, unitStatuses]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ActiveCategoryFilter, number> = {
      all: tabUnits.length,
      vocab: 0,
      grammar: 0,
      spelling: 0,
    };
    for (const u of tabUnits) {
      counts[u.category] += 1;
    }
    return counts;
  }, [tabUnits]);

  const activeStats = tabMetaMap[activeTab];
  const masteryPct =
    activeStats.total > 0
      ? Math.round((activeStats.cleared / activeStats.total) * 100)
      : 0;

  return (
    <div className="portal-hub-v2">
      {/* ================= 1. コンパクト生徒バー（アイコン中心） ================= */}
      <div className="portal-banner-slot-v2">
        {!hydrated ? (
          <div className="portal-banner-skeleton-v2" aria-hidden="true" />
        ) : !session ? (
          <div className="portal-invite-v2">
            <div className="portal-invite-v2-left">
              <span className="portal-invite-v2-icon" aria-hidden="true">
                <UserPlus size={17} />
              </span>
              <strong>きろく登録</strong>
              <span className="portal-invite-v2-tag">メール不要</span>
            </div>
            <div className="portal-invite-actions">
              <button
                type="button"
                className="btn-primary portal-invite-btn"
                onClick={() => setModalMode("register")}
              >
                なまえを登録
              </button>
              <button
                type="button"
                className="ghost-toggle"
                onClick={() => setModalMode("restore")}
                aria-label="ひきつぎコードで復元"
              >
                <KeyRound size={14} />
                <span>復元</span>
              </button>
            </div>
          </div>
        ) : (
          <Link href="/me" className="portal-me-bar-v2" style={{ textDecoration: "none" }}>
            <div className="portal-me-v2-id">
              <span className="portal-student-avatar" aria-hidden="true">
                {session.displayName.slice(0, 1)}
              </span>
              <strong className="portal-me-v2-name">{session.displayName}</strong>
              <span className="portal-grade-chip">{getGradeShortLabel(session.grade)}</span>
              {summary && summary.streakDays >= 2 && (
                <span className="portal-streak-chip font-mono">
                  <Flame size={12} />
                  <span>{summary.streakDays}d</span>
                </span>
              )}
            </div>

            <div className="portal-me-v2-stats font-mono">
              <span className="portal-mini-stat" title="総学習時間">
                <Clock size={13} color="var(--brand)" />
                <strong>
                  {summary ? formatStudyDurationCompact(summary.totalStudySeconds) : "—"}
                </strong>
              </span>
              <span className="portal-mini-stat" title="取り組んだ問題数">
                <CheckCircle2 size={13} color="var(--brand)" />
                <strong>{summary ? `${summary.totalAnswered}Q` : "—"}</strong>
              </span>
              <span className="portal-mini-stat" title="クリア単元">
                <Award size={13} color="var(--ochre)" />
                <strong>
                  {summary
                    ? `${summary.clearedUnitCount}/${summary.totalUnitCount}`
                    : `0/${units.length}`}
                </strong>
              </span>
              <ArrowRight size={15} color="var(--ink-muted)" />
            </div>
          </Link>
        )}
      </div>

      {/* ================= 2. 学年タブ（ビジュアル進捗バー内蔵） ================= */}
      <div className="portal-grade-tabs-v2" role="tablist" aria-label="学年を選択">
        {sections.map((section) => {
          const isActive = activeTab === section.key;
          const stats = tabMetaMap[section.key];
          const pct = stats.total > 0 ? Math.round((stats.cleared / stats.total) * 100) : 0;

          return (
            <button
              key={section.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`portal-gtab-v2 accent-${section.accent}${isActive ? " is-active" : ""}`}
              onClick={() => handleSelectGradeTab(section.key)}
            >
              <div className="portal-gtab-v2-row">
                <span className="portal-gtab-v2-label">{section.label}</span>
                <span className="portal-gtab-v2-count font-mono">{stats.total}</span>
              </div>
              <div className="portal-gtab-v2-bar" aria-hidden="true">
                <div style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "all"}
          className={`portal-gtab-v2 accent-all${activeTab === "all" ? " is-active" : ""}`}
          onClick={() => handleSelectGradeTab("all")}
        >
          <div className="portal-gtab-v2-row">
            <span className="portal-gtab-v2-label">ALL</span>
            <span className="portal-gtab-v2-count font-mono">{tabMetaMap.all.total}</span>
          </div>
          <div className="portal-gtab-v2-bar" aria-hidden="true">
            <div
              style={{
                width: `${
                  tabMetaMap.all.total > 0
                    ? Math.round((tabMetaMap.all.cleared / tabMetaMap.all.total) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </button>
      </div>

      {/* ================= 3. アイコン付きジャンル切替 ＋ ソート・クリア非表示・進捗 ================= */}
      <div className="portal-subbar-v2">
        <div className="portal-filter-pills" role="group" aria-label="ジャンル">
          {CATEGORY_TABS.map((cat) => {
            const count = categoryCounts[cat.value];
            if (cat.value !== "all" && count === 0) return null;
            const isSelected = activeCategory === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                className={`portal-cat-pill${isSelected ? " is-active" : ""}`}
                onClick={() => setActiveCategory(cat.value)}
              >
                {renderCategoryIcon(cat.value)}
                <span>{cat.label}</span>
                <span className="portal-cat-count font-mono">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="portal-controls-right">
          <button
            type="button"
            className={`portal-hide-cleared-btn${hideCleared ? " is-active" : ""}`}
            aria-pressed={hideCleared}
            onClick={handleToggleHideCleared}
            title="クリア済みの単元を非表示にする"
          >
            {hideCleared ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{hideCleared ? "未クリアのみ" : "クリア済みを隠す"}</span>
          </button>

          <label className="portal-sort-pill" aria-label="並び替え">
            <ArrowUpDown size={13} color="var(--ink-muted)" />
            <select
              className="portal-sort-select"
              value={sortBy}
              onChange={(e) => handleChangeSort(e.target.value as CourseSortKey)}
            >
              <option value="default">おすすめ順</option>
              <option value="uncleared-first">未クリア優先</option>
              <option value="cleared-first">クリア済優先</option>
              <option value="quick-first">短い目標順</option>
              <option value="pool-desc">問題数が多い順</option>
            </select>
          </label>

          <div className="portal-mastery-meter" title="この学年のクリア進捗">
            {masteryPct === 100 && activeStats.total > 0 ? (
              <Crown size={15} color="var(--ochre)" />
            ) : (
              <Check size={14} color="var(--brand)" strokeWidth={3} />
            )}
            <div className="portal-mastery-track">
              <div className="portal-mastery-fill" style={{ width: `${masteryPct}%` }} />
            </div>
            <span className="portal-mastery-num font-mono">
              {activeStats.cleared}/{activeStats.total}
            </span>
          </div>
        </div>
      </div>

      {/* ================= 4. ビジュアル重視・ゲームタイルグリッド（説明文ゼロ） ================= */}
      {visibleUnits.length === 0 ? (
        <div className="portal-all-cleared-box">
          <span className="portal-all-cleared-crown" aria-hidden="true">
            <Crown size={24} />
          </span>
          <strong className="portal-all-cleared-title">すべてクリア済！</strong>
          <button
            type="button"
            className="ghost-toggle"
            onClick={handleToggleHideCleared}
          >
            <Eye size={14} />
            <span>クリア済みを表示</span>
          </button>
        </div>
      ) : (
      <div className="portal-tile-grid">
        {visibleUnits.map((item) => {
          const status: UnitProgressStatus = unitStatuses[item.slug] ?? "unplayed";
          const isPerfect = status === "perfect";
          const isCleared = status === "cleared";
          const isPlaying = status === "playing";

          return (
            <div
              key={`${activeTab}-${item.slug}`}
              className={`game-tile status-${status}`}
            >
              {/* 右上：ステータススタンプ ＋ トロフィー */}
              <div className="game-tile-top">
                <span className={`game-tile-emblem icon-${item.iconKey}`} aria-hidden="true">
                  {renderUnitIcon(item.iconKey)}
                </span>

                <div className="game-tile-actions">
                  {isPerfect && (
                    <span className="game-medal is-perfect" title="ノーミス達成">
                      <Crown size={14} strokeWidth={2.5} />
                    </span>
                  )}
                  {isCleared && (
                    <span className="game-medal is-cleared" title="クリア済">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                  {isPlaying && (
                    <span className="game-medal is-playing" title="挑戦中" />
                  )}

                  <Link
                    href={`/rankings?unit=${encodeURIComponent(item.slug)}`}
                    className="game-rank-btn"
                    title={`${item.cardTitle} ランキング`}
                    aria-label={`${item.cardTitle} ランキング`}
                  >
                    <Trophy size={13} />
                  </Link>
                </div>
              </div>

              {/* メイン領域：タイトル ＋ 超短いタグ ＋ アイコンメタ */}
              <Link href={item.href} className="game-tile-body">
                <h3 className="game-tile-title">{item.cardTitle}</h3>
                <span className="game-tile-tag">{item.cardTag}</span>

                <div className="game-tile-foot">
                  <div className="game-tile-icons font-mono">
                    <span className="game-icon-chip" title={`クリア目標 ${item.targetStreak}`}>
                      <Flame size={12} color="#d95d1e" />
                      <span>{item.targetStreak}</span>
                    </span>
                    {item.hasAudio && (
                      <span className="game-icon-chip is-audio" title="英語音声あり">
                        <Volume2 size={12} />
                      </span>
                    )}
                  </div>

                  <span className="game-tile-arrow" aria-hidden="true">
                    <ArrowRight size={15} />
                  </span>
                </div>
              </Link>
            </div>
          );
        })}
      </div>
      )}

      {/* 初回登録 / 引き継ぎモーダル */}
      {modalMode && (
        <div
          className="student-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalMode(null);
          }}
        >
          <div className="student-modal-dialog">
            <StudentAuthCard
              initialMode={modalMode}
              onSuccess={(next) => {
                setSession(next);
                setModalMode(null);
              }}
              onClose={() => setModalMode(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
