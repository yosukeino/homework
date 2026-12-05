"use client";

import { FormEvent, useState } from "react";
import { Check, Copy, KeyRound, Sparkles, UserPlus, X } from "lucide-react";
import {
  formatTransferCode,
  registerStudentOnServer,
  restoreStudentByCode,
} from "@/lib/studentClient";
import {
  DEFAULT_STUDENT_GRADE,
  STUDENT_GRADES,
  type LocalStudentSession,
  type StudentGrade,
} from "@/types/student";

interface StudentAuthCardProps {
  initialMode?: "register" | "restore";
  compact?: boolean;
  onSuccess: (session: LocalStudentSession) => void;
  onClose?: () => void;
}

export function StudentAuthCard({
  initialMode = "register",
  compact = false,
  onSuccess,
  onClose,
}: StudentAuthCardProps) {
  const [mode, setMode] = useState<"register" | "restore">(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [grade, setGrade] = useState<StudentGrade>(DEFAULT_STUDENT_GRADE);
  const [isTest, setIsTest] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdSession, setCreatedSession] = useState<LocalStudentSession | null>(null);
  const [copied, setCopied] = useState(false);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    const result = await registerStudentOnServer({
      displayName,
      grade,
      isTest,
    });
    setLoading(false);
    if (!result.ok || !result.session) {
      setError(result.error || "登録に失敗しました。");
      return;
    }
    setCreatedSession(result.session);
  };

  const handleRestore = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    const result = await restoreStudentByCode(codeInput);
    setLoading(false);
    if (!result.ok || !result.session) {
      setError(result.error || "復元に失敗しました。");
      return;
    }
    onSuccess(result.session);
  };

  const handleCopyCode = async () => {
    if (!createdSession) return;
    try {
      await navigator.clipboard.writeText(formatTransferCode(createdSession.transferCode));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (createdSession) {
    return (
      <div className={`student-auth-card ${compact ? "is-compact" : ""}`}>
        <div className="student-auth-success">
          <div className="student-auth-success-badge">
            <Sparkles size={16} />
            <span>登録かんりょう！</span>
          </div>
          <h3 className="student-auth-title">
            ようこそ、{createdSession.displayName}さん！
          </h3>
          <p className="student-auth-desc">
            これからの学習時間・取り組んだ問題数・単元別ランキングが自動で記録されます。
            スマホを変えたときに記録を引き継げる<strong>ひきつぎコード</strong>を発行しました。
          </p>

          <div className="transfer-code-box">
            <div className="transfer-code-label">あなたのひきつぎコード</div>
            <div className="transfer-code-row">
              <span className="transfer-code-value font-mono">
                {formatTransferCode(createdSession.transferCode)}
              </span>
              <button
                type="button"
                className="ghost-toggle"
                onClick={handleCopyCode}
              >
                {copied ? <Check size={14} color="var(--ok)" /> : <Copy size={14} />}
                <span>{copied ? "コピー済" : "コピー"}</span>
              </button>
            </div>
            <p className="transfer-code-hint">
              ※いつでも「きろく（マイページ）」画面で確認できます。
            </p>
          </div>

          <button
            type="button"
            className="btn-primary student-auth-submit"
            onClick={() => onSuccess(createdSession)}
          >
            はじめる
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`student-auth-card ${compact ? "is-compact" : ""}`}>
      <div className="student-auth-header">
        <div>
          <div className="eyebrow font-en">STUDY PROFILE / NO EMAIL NEEDED</div>
          <h2 className="student-auth-title">学習きろくをスタートしよう</h2>
        </div>
        {onClose && (
          <button
            type="button"
            className="icon-close-btn"
            aria-label="閉じる"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="student-auth-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={`student-auth-tab ${mode === "register" ? "is-active" : ""}`}
          onClick={() => {
            setMode("register");
            setError("");
          }}
        >
          <UserPlus size={14} />
          <span>はじめて使う</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "restore"}
          className={`student-auth-tab ${mode === "restore" ? "is-active" : ""}`}
          onClick={() => {
            setMode("restore");
            setError("");
          }}
        >
          <KeyRound size={14} />
          <span>ひきつぎコードで復元</span>
        </button>
      </div>

      {mode === "register" ? (
        <form onSubmit={handleRegister} className="student-auth-form">
          <div className="student-field">
            <label htmlFor="student-register-name" className="student-field-label">
              なまえ（ランキングにも表示されます）
            </label>
            <input
              id="student-register-name"
              type="text"
              className="name-input"
              placeholder="例：山田 太郎"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              autoComplete="name"
            />
          </div>

          <div className="student-field">
            <span className="student-field-label">学年をえらぶ</span>
            <div className="grade-pill-grid" role="radiogroup" aria-label="学年">
              {STUDENT_GRADES.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  role="radio"
                  aria-checked={grade === g.value}
                  className={`grade-pill ${grade === g.value ? "is-selected" : ""}`}
                  onClick={() => setGrade(g.value)}
                >
                  {g.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <label className="student-test-toggle">
            <input
              type="checkbox"
              checked={isTest}
              onChange={(e) => setIsTest(e.target.checked)}
            />
            <span>塾の共有端末（テストユーザー）として使う</span>
          </label>

          {error && <p className="field-error">{error}</p>}

          <button
            type="submit"
            className="btn-primary student-auth-submit"
            disabled={loading}
          >
            {loading ? "登録中..." : "この名前できろくを始める"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleRestore} className="student-auth-form">
          <p className="student-auth-desc">
            前の端末で発行された6文字の<strong>ひきつぎコード</strong>を入力すると、これまでの学習時間やランキング記録をそのまま引き継げます。
          </p>
          <div className="student-field">
            <label htmlFor="student-restore-code" className="student-field-label">
              ひきつぎコード（例：K7M-92P）
            </label>
            <input
              id="student-restore-code"
              type="text"
              className="name-input font-mono"
              placeholder="K7M-92P"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              maxLength={10}
              autoCapitalize="characters"
            />
          </div>

          {error && <p className="field-error">{error}</p>}

          <button
            type="submit"
            className="btn-primary student-auth-submit"
            disabled={loading}
          >
            {loading ? "確認中..." : "きろくを復元する"}
          </button>
        </form>
      )}
    </div>
  );
}
