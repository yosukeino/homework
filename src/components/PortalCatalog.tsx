"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, Sparkles, Trophy } from "lucide-react";
import type { GradeKey, GradeSectionMeta, HomeworkUnitMeta } from "@/lib/units";

interface PortalCatalogProps {
  sections: GradeSectionMeta[];
  units: HomeworkUnitMeta[];
}

export function PortalCatalog({ sections, units }: PortalCatalogProps) {
  // 初期状態は中1を展開（他学年もワンタップで複数同時展開可能）
  const [openGrades, setOpenGrades] = useState<Record<GradeKey, boolean>>({
    j1: true,
    j2: false,
    j3: false,
  });

  const allOpen = sections.every((s) => openGrades[s.key]);

  const toggleGrade = (key: GradeKey) => {
    setOpenGrades((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAll = () => {
    const next = !allOpen;
    setOpenGrades({ j1: next, j2: next, j3: next });
  };

  return (
    <div className="grade-catalog">
      <div className="grade-catalog-bar">
        <span className="grade-catalog-hint">学年をタップして教材を開く</span>
        <button type="button" className="ghost-toggle" onClick={toggleAll}>
          <span>{allOpen ? "すべて閉じる" : "すべて開く"}</span>
        </button>
      </div>

      <div className="grade-accordion-stack">
        {sections.map((section) => {
          const gradeUnits = units.filter((u) => u.gradeKeys.includes(section.key));
          const isOpen = openGrades[section.key];

          return (
            <div
              key={section.key}
              className={`grade-acc-item accent-${section.accent}${isOpen ? " is-open" : ""}`}
            >
              <button
                type="button"
                className="grade-acc-trigger"
                aria-expanded={isOpen}
                aria-controls={`grade-panel-${section.key}`}
                onClick={() => toggleGrade(section.key)}
              >
                <div className="grade-acc-left">
                  <span className={`grade-badge accent-${section.accent}`}>
                    {section.label}
                  </span>
                  <div className="grade-acc-titles">
                    <div className="grade-acc-title-row">
                      <span className="grade-acc-en font-mono">{section.enLabel}</span>
                      <span className="grade-acc-eiken">{section.eikenTag}</span>
                    </div>
                    <p className="grade-acc-desc">{section.description}</p>
                  </div>
                </div>

                <div className="grade-acc-right">
                  <span className="grade-count-pill font-mono">
                    {gradeUnits.length} コンテンツ
                  </span>
                  <span className={`grade-chevron${isOpen ? " is-open" : ""}`}>
                    <ChevronDown size={18} />
                  </span>
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={`grade-panel-${section.key}`}
                    className="grade-acc-body"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                  >
                    <div className="grade-acc-inner">
                      <div className="portal-grid">
                        {gradeUnits.map((item, idx) => (
                          <div key={`${section.key}-${item.slug}`} className="drill-card-wrap">
                            <Link href={item.href} className="drill-card">
                              <div className="drill-card-top">
                                <div className="drill-card-badges">
                                  <span className="drill-grade-tag">{item.grade}</span>
                                  <span className={`drill-format-tag tone-${item.formatTone}`}>
                                    {item.formatTag}
                                  </span>
                                </div>
                                <span className="drill-index font-mono">
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                              </div>

                              <h3 className="drill-card-title">{item.shortTitle}</h3>
                              <p className="drill-card-desc">{item.summary}</p>

                              <div className="drill-topics">
                                {item.topics.map((topic) => (
                                  <span key={topic} className="drill-topic-chip">
                                    {topic}
                                  </span>
                                ))}
                              </div>

                              <div className="drill-card-foot">
                                <span className="font-mono">
                                  {item.poolCount}
                                  {item.goalLabel
                                    ? `語プール / ${item.goalLabel}`
                                    : `問プール / ${item.targetStreak}問連続`}
                                </span>
                                <span className="drill-go-label">
                                  <span>挑戦する</span>
                                  <ArrowRight size={15} />
                                </span>
                              </div>
                            </Link>

                            <Link
                              href={`/rankings?unit=${encodeURIComponent(item.slug)}`}
                              className="drill-rank-link"
                            >
                              <Trophy size={13} color="var(--ochre)" />
                              <span>この単元のランキングを見る</span>
                              <ArrowRight size={13} />
                            </Link>
                          </div>
                        ))}
                      </div>

                      {section.key === "j3" && (
                        <div className="grade-coming-note">
                          <Sparkles size={14} />
                          <span>
                            中3英語文法マラソン・英検3級英単語サーキットも順次追加予定です。
                          </span>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}
