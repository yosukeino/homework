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
            <span className="inoclass-brand-sub">ENGLISH WORKOUT</span>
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

      <section className="sheet portal-sheet inoclass-portal-sheet portal-visual-sheet">
        <PortalCatalog sections={GRADE_SECTIONS} units={HOMEWORK_UNITS} />
      </section>
    </main>
  );
}
