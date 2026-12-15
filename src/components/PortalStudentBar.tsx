"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  KeyRound,
  User,
  UserPlus,
} from "lucide-react";
import {
  formatStudyDuration,
  loadLocalStudent,
  subscribeLocalStudent,
} from "@/lib/studentClient";
import {
  getGradeShortLabel,
  type LocalStudentSession,
  type StudentDashboardResponse,
} from "@/types/student";
import { StudentAuthCard } from "./StudentAuthCard";

export function PortalHeaderAccountLink() {
  const [session, setSession] = useState<LocalStudentSession | null>(null);

  useEffect(() => {
    setSession(loadLocalStudent());
    return subscribeLocalStudent(setSession);
  }, []);

  if (session) {
    return (
      <Link
        href="/me"
        prefetch={false}
        className="ghost-toggle portal-account-pill"
        style={{ textDecoration: "none" }}
      >
        <User size={14} color="var(--brand)" />
        <span className="portal-account-name">{session.displayName}</span>
        <span className="portal-account-grade">{getGradeShortLabel(session.grade)}</span>
      </Link>
    );
  }

  return (
    <Link
      href="/me"
      prefetch={false}
      className="ghost-toggle"
      style={{ textDecoration: "none", color: "var(--ink)" }}
    >
      <UserPlus size={14} color="var(--brand)" />
      <span>きろく登録</span>
    </Link>
  );
}

export function PortalStudentBanner() {
  const [mounted, setMounted] = useState(false);
  const [session, setSession] = useState<LocalStudentSession | null>(null);
  const [summary, setSummary] = useState<StudentDashboardResponse | null>(null);
  const [modalMode, setModalMode] = useState<"register" | "restore" | null>(null);

  useEffect(() => {
    setMounted(true);
    setSession(loadLocalStudent());
    return subscribeLocalStudent(setSession);
  }, []);

  useEffect(() => {
    if (!session?.studentId) {
      setSummary(null);
      return;
    }

    let cancelled = false;
    fetch(`/api/student/me?id=${encodeURIComponent(session.studentId)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: StudentDashboardResponse) => {
        if (!cancelled && data.ok && data.profile) {
          setSummary(data);
        }
      })
      .catch(() => {
        // ignore
      });

    return () => {
      cancelled = true;
    };
  }, [session?.studentId]);

  if (!mounted) {
    return null;
  }

  if (!session) {
    return (
      <>
        <div className="portal-student-invite">
          <div className="portal-invite-copy">
            <div className="portal-invite-title">
              <UserPlus size={16} color="var(--brand)" />
              <span>なまえを登録して、学習きろくを残そう（メール不要）</span>
            </div>
            <p className="portal-invite-desc">
              今までの学習時間・取り組んだ問題数・単元別ランキングをいつでも確認できます。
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
      </>
    );
  }

  const profile = summary?.profile;
  const totalTimeText = profile ? formatStudyDuration(profile.totalStudySeconds) : "—";
  const totalAnswered = profile ? profile.totalAnswered : null;
  const clearedUnits = summary ? summary.clearedUnitCount : null;
  const totalUnits = summary ? summary.totalUnitCount : null;
  const streakDays = summary?.streakDays ?? 0;

  return (
    <Link href="/me" className="portal-student-strip" style={{ textDecoration: "none" }}>
      <div className="portal-student-strip-head">
        <div className="portal-student-id">
          <span className="portal-student-avatar" aria-hidden="true">
            {session.displayName.slice(0, 1)}
          </span>
          <div>
            <div className="portal-student-name-row">
              <strong>{session.displayName}</strong>
              <span className="portal-grade-chip">{getGradeShortLabel(session.grade)}</span>
              {streakDays >= 2 && (
                <span className="portal-streak-chip">
                  <Flame size={12} />
                  <span>{streakDays}日連続</span>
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
          <strong className="portal-kpi-val font-mono">{totalTimeText}</strong>
        </div>
        <div className="portal-student-kpi">
          <CheckCircle2 size={14} color="var(--brand)" />
          <span className="portal-kpi-label">解いた問題</span>
          <strong className="portal-kpi-val font-mono">
            {totalAnswered !== null ? `${totalAnswered}問` : "—"}
          </strong>
        </div>
        <div className="portal-student-kpi">
          <Award size={14} color="var(--ochre)" />
          <span className="portal-kpi-label">クリア単元</span>
          <strong className="portal-kpi-val font-mono">
            {clearedUnits !== null && totalUnits !== null
              ? `${clearedUnits}/${totalUnits}`
              : "—"}
          </strong>
        </div>
      </div>
    </Link>
  );
}
