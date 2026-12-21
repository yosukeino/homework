import Link from "next/link";
import { Radio, Trophy } from "lucide-react";
import { InoclassLogoMark } from "@/components/InoclassLogoMark";
import { PortalCatalog } from "@/components/PortalCatalog";
import { PortalQrShareButton } from "@/components/PortalQrShareButton";
import { PortalHeaderAccountLink } from "@/components/PortalStudentBar";
import { GRADE_SECTIONS, HOMEWORK_UNITS } from "@/lib/units";

export default function PortalHomePage() {
  return (
    <main className="app-shell inoclass-home-shell">
      <header className="top-strip inoclass-topbar">
        <div className="inoclass-brand">
          <InoclassLogoMark size={38} className="inoclass-logo-svg" />
          <div className="inoclass-brand-text">
            <span className="inoclass-wordmark font-en">Inoclass</span>
            <span className="inoclass-brand-sub">ENGLISH WORKOUT</span>
          </div>
        </div>

        <div className="inoclass-topbar-actions">
          <PortalHeaderAccountLink />
          <PortalQrShareButton />
          <Link
            href="/live"
            prefetch={false}
            className="ghost-toggle"
            style={{ textDecoration: "none", color: "var(--ink)" }}
          >
            <Radio size={14} color="var(--ng)" />
            <span>ライブ実況</span>
          </Link>
          <Link
            href="/rankings"
            prefetch={false}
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
