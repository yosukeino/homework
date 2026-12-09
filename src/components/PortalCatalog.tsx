"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  KeyRound,
  Sparkles,
  Trophy,
  UserPlus,
} from "lucide-react";
import {
  formatStudyDuration,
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
} from "@/lib/units";
import {
  getGradeShortLabel,
  type LocalStudentSession,
  type UnitProgressStatus,
} from "@/types/student";
import { StudentAuthCard } from "./StudentAuthCard";

type ActiveGradeTab = GradeKey | "all";
type ActiveCategoryFilter = "all" | UnitCategory;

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

const CATEGORY_TABS: readonly { value: ActiveCategoryFilter; label: string }[] = [
  { value: "all", label: "すべて" },
  { value: "vocab", label: "英単語" },
  { value: "grammar", label: "文法・表現" },
  { value: "spelling", label: "スペル" },
];

function isGradeTab(val: string | null): val is ActiveGradeTab {
  return val === "j1" || val === "j2" || val === "j3" || val === "all";
}

function gradeToTab(grade: string): GradeKey | null {
  if (grade === "j1" || grade === "j2" || grade === "j3") return grade;
  return null;
}

export function PortalCatalog({ sections, units }: PortalCatalogProps) {
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<LocalStudentSession | null>(null);
  const [summary, setSummary] = useState<PortalStudentSummaryCache | null>(null);
  const [modalMode, setModalMode] = useState<"register" | "restore" | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveGradeTab>("j1");
  const [activeCategory, setActiveCategory] = useState<ActiveCategoryFilter>("all");

  // 初期ハイドレーション：ローカルキャッシュから即座に復元（ラグ・ガタつきなし）
  useEffect(() => {
    const local = loadLocalStudent();
    setSession(local);
    if (local) {
      const cached = loadPortalSummaryCache(local.studentId);
      if (cached) setSummary(cached);
    }

    // 初期タブ決定：前回選んだタブ → 登録学年（中1〜中3）→ デフォルト中1
    const savedTab = loadSavedPortalTab();
    if (isGradeTab(savedTab)) {
      setActiveTab(savedTab);
    } else if (local) {
      const mapped = gradeToTab(local.grade);
      if (mapped) setActiveTab(mapped);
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

  // 軽量サマリーAPI（ランキング5,000行集計をスキップ）で裏側更新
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
      .catch(() => {
        // キャッシュ表示を維持
      });

    return () => {
      cancelled = true;
    };
  }, [session?.studentId, units.length]);

  const handleSelectGradeTab = (tab: ActiveGradeTab) => {
    setActiveTab(tab);
    setActiveCategory("all");
    savePortalTab(tab);
  };

  const unitStatuses = useMemo(
    () => summary?.unitStatuses ?? {},
    [summary?.unitStatuses]
  );

  // タブごとの単元数＆クリア数を算出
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

  // 現在のタブに属する単元
  const tabUnits = useMemo(() => {
    if (activeTab === "all") return units;
    return units.filter((u) => u.gradeKeys.includes(activeTab));
  }, [units, activeTab]);

  // カテゴリ絞り込み後の単元
  const visibleUnits = useMemo(() => {
    if (activeCategory === "all") return tabUnits;
    return tabUnits.filter((u) => u.category === activeCategory);
  }, [tabUnits, activeCategory]);

  // 現在のタブ内で存在するカテゴリ件数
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

  const activeSection = sections.find((s) => s.key === activeTab) ?? null;

  return (
    <div className="portal-hub">
      {/* ================= 生徒ステータスバナー（キャッシュ即時表示） ================= */}
      <div className="portal-banner-slot">
        {!hydrated ? (
          <div className="portal-banner-placeholder" aria-hidden="true" />
        ) : !session ? (
          <div className="portal-student-invite">
            <div className="portal-invite-copy">
              <div className="portal-invite-title">
                <UserPlus size={16} color="var(--brand)" />
                <span>なまえを登録して、学習きろく＆クリアバッジを集めよう</span>
              </div>
              <p className="portal-invite-desc">
                メール不要。登録した学年が自動で開き、総学習時間・クリア済み単元が一目でわかります。
              </p>
            </div>
            <div className="portal-invite-actions">
              <button
                type="button"
                className="btn-primary portal-invite-btn"
                onClick={() => setModalMode("register")}
              >
                なまえを登録する
              </button>
              <button
                type="button"
                className="ghost-toggle"
                onClick={() => setModalMode("restore")}
              >
                <KeyRound size={14} />
                <span>ひきつぎコード</span>
              </button>
            </div>
          </div>
        ) : (
          <Link href="/me" className="portal-student-strip" style={{ textDecoration: "none" }}>
            <div className="portal-student-strip-head">
              <div className="portal-student-id">
                <span className="portal-student-avatar" aria-hidden="true">
                  {session.displayName.slice(0, 1)}
                </span>
                <div>
                  <div className="portal-student-name-row">
                    <strong>{session.displayName}</strong>
                    <span className="portal-grade-chip">
                      {getGradeShortLabel(session.grade)}
                    </span>
                    {summary && summary.streakDays >= 2 && (
                      <span className="portal-streak-chip">
                        <Flame size={12} />
                        <span>{summary.streakDays}日連続</span>
                      </span>
                    )}
                  </div>
                  <div className="portal-student-sub">これまでの学習きろく・単元ランキング</div>
                </div>
              </div>

              <span className="portal-student-cta">
                <span>マイページ</span>
                <ArrowRight size={14} />
              </span>
            </div>

            <div className="portal-student-kpis">
              <div className="portal-student-kpi">
                <Clock size={14} color="var(--brand)" />
                <span className="portal-kpi-label">総学習時間</span>
                <strong className="portal-kpi-val font-mono">
                  {summary ? formatStudyDuration(summary.totalStudySeconds) : "—"}
                </strong>
              </div>
              <div className="portal-student-kpi">
                <CheckCircle2 size={14} color="var(--brand)" />
                <span className="portal-kpi-label">解いた問題</span>
                <strong className="portal-kpi-val font-mono">
                  {summary ? `${summary.totalAnswered}問` : "—"}
                </strong>
              </div>
              <div className="portal-student-kpi">
                <Award size={14} color="var(--ochre)" />
                <span className="portal-kpi-label">クリア単元</span>
                <strong className="portal-kpi-val font-mono">
                  {summary
                    ? `${summary.clearedUnitCount}/${summary.totalUnitCount}`
                    : `0/${units.length}`}
                </strong>
              </div>
            </div>
          </Link>
        )}
      </div>

      {/* ================= 1. 上部 学年タブ（1タップ切替・スクロール不要） ================= */}
      <div className="portal-grade-tabs" role="tablist" aria-label="学年を選択">
        {sections.map((section) => {
          const isActive = activeTab === section.key;
          const stats = tabMetaMap[section.key];
          return (
            <button
              key={section.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`portal-grade-tab accent-${section.accent}${isActive ? " is-active" : ""}`}
              onClick={() => handleSelectGradeTab(section.key)}
            >
              <div className="portal-grade-tab-top">
                <span className="portal-grade-tab-label">{section.label}</span>
                <span className="portal-grade-tab-count font-mono">{stats.total}</span>
              </div>
              <div className="portal-grade-tab-sub">
                {session && stats.cleared > 0 ? (
                  <span className="portal-grade-tab-progress font-mono">
                    ✓ {stats.cleared}/{stats.total} クリア
                  </span>
                ) : (
                  <span>{section.eikenTag}</span>
                )}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "all"}
          className={`portal-grade-tab accent-all${activeTab === "all" ? " is-active" : ""}`}
          onClick={() => handleSelectGradeTab("all")}
        >
          <div className="portal-grade-tab-top">
            <span className="portal-grade-tab-label">すべて</span>
            <span className="portal-grade-tab-count font-mono">{tabMetaMap.all.total}</span>
          </div>
          <div className="portal-grade-tab-sub">
            {session && tabMetaMap.all.cleared > 0 ? (
              <span className="portal-grade-tab-progress font-mono">
                ✓ {tabMetaMap.all.cleared}/{tabMetaMap.all.total}
              </span>
            ) : (
              <span>全学年一覧</span>
            )}
          </div>
        </button>
      </div>

      {/* ================= 2. 選択中学年の説明 ＋ カテゴリ絞り込みピル ================= */}
      <div className="portal-filter-bar">
        <div className="portal-filter-pills" role="group" aria-label="ジャンル絞り込み">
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
                <span>{cat.label}</span>
                <span className="portal-cat-count font-mono">{count}</span>
              </button>
            );
          })}
        </div>

        {activeSection && (
          <p className="portal-active-grade-desc">{activeSection.description}</p>
        )}
      </div>

      {/* ================= 3. コンパクト単元カードグリッド（クリアバッジ付き） ================= */}
      <div className="portal-compact-grid">
        {visibleUnits.map((item) => {
          const status: UnitProgressStatus = unitStatuses[item.slug] ?? "unplayed";
          const isPerfect = status === "perfect";
          const isCleared = status === "cleared" || isPerfect;
          const isPlaying = status === "playing";

          return (
            <div
              key={`${activeTab}-${item.slug}`}
              className={`portal-unit-card status-${status}`}
            >
              <div className="portal-unit-card-head">
                <div className="portal-unit-badges">
                  <span className={`drill-format-tag tone-${item.formatTone}`}>
                    {item.formatTag}
                  </span>

                  {isPerfect && (
                    <span className="portal-clear-badge is-perfect">
                      <Sparkles size={11} />
                      <span>ノーミス達成</span>
                    </span>
                  )}
                  {status === "cleared" && (
                    <span className="portal-clear-badge is-cleared">
                      <Check size={11} strokeWidth={3} />
                      <span>クリア済</span>
                    </span>
                  )}
                  {isPlaying && (
                    <span className="portal-clear-badge is-playing">
                      <span>挑戦中</span>
                    </span>
                  )}
                </div>

                <Link
                  href={`/rankings?unit=${encodeURIComponent(item.slug)}`}
                  className="portal-unit-rank-icon"
                  title={`${item.shortTitle} のランキングを見る`}
                  aria-label={`${item.shortTitle} のランキングを見る`}
                >
                  <Trophy size={14} color="var(--ochre)" />
                </Link>
              </div>

              <Link href={item.href} className="portal-unit-card-link">
                <div className="portal-unit-grade-kicker">{item.grade}</div>
                <h3 className="portal-unit-title">{item.shortTitle}</h3>
                <p className="portal-unit-desc">{item.summary}</p>

                <div className="portal-unit-foot">
                  <span className="portal-unit-meta font-mono">
                    {item.poolCount}
                    {item.goalLabel
                      ? `語 / ${item.goalLabel}`
                      : `問 / ${item.targetStreak}連続`}
                  </span>
                  <span className="portal-unit-go">
                    <span>{isCleared ? "再挑戦" : "スタート"}</span>
                    <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            </div>
          );
        })}
      </div>

      {activeTab === "j3" && (
        <div className="grade-coming-note" style={{ marginTop: 14 }}>
          <Sparkles size={14} />
          <span>中3英語（現在完了・受動態・関係代名詞・文法マラソン）も順次追加予定です。</span>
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
