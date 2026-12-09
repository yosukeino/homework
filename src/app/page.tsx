import Link from "next/link";
import { GraduationCap, Trophy } from "lucide-react";
import { PortalCatalog } from "@/components/PortalCatalog";
import { PortalHeaderAccountLink } from "@/components/PortalStudentBar";
import { GRADE_SECTIONS, HOMEWORK_UNITS } from "@/lib/units";

export default function PortalHomePage() {
  return (
    <main className="app-shell inoclass-home-shell">
      <header className="top-strip inoclass-topbar">
        <div className="inoclass-brand">
          <span className="inoclass-logo-mark" aria-hidden="true">
            <GraduationCap size={17} strokeWidth={2.3} />
          </span>
          <div className="inoclass-brand-text">
            <span className="inoclass-wordmark font-en">Inoclass</span>
            <span className="inoclass-brand-sub">中学英語 オンライン演習</span>
          </div>
        </div>

        <div className="inoclass-topbar-actions">
          <PortalHeaderAccountLink />
          <Link
            href="/rankings"
            className="ghost-toggle"
            style={{ textDecoration: "none", color: "var(--ink)" }}
          >
            <Trophy size={14} color="var(--ochre)" />
            <span>ランキング</span>
          </Link>
        </div>
      </header>

      <section className="sheet portal-sheet inoclass-portal-sheet">
        <div className="inoclass-hero">
          <div className="inoclass-hero-copy">
            <div className="eyebrow font-en">INOCLASS / ENGLISH WORKOUT</div>
            <h1 className="inoclass-hero-title">
              <span className="font-en">Inoclass</span> 英語トレーニング
            </h1>
            <p className="portal-lead">
              学年タブから単元を選んでスタートしよう。英単語・英文法・スペルをテンポよく演習し、クリア記録は自動で保存＆ランキング登録されます。
            </p>
          </div>

          <div className="inoclass-hero-stats">
            <div className="inoclass-stat-box">
              <span className="inoclass-stat-num font-mono">{GRADE_SECTIONS.length}</span>
              <span className="inoclass-stat-label">学年</span>
            </div>
            <div className="inoclass-stat-box">
              <span className="inoclass-stat-num font-mono">{HOMEWORK_UNITS.length}</span>
              <span className="inoclass-stat-label">収録単元</span>
            </div>
          </div>
        </div>

        <PortalCatalog sections={GRADE_SECTIONS} units={HOMEWORK_UNITS} />
      </section>
    </main>
  );
}
