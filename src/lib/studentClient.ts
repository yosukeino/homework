import {
  DEFAULT_STUDENT_GRADE,
  normalizeStudentGrade,
  type LocalStudentSession,
  type StudentGrade,
  type StudentProfile,
} from "@/types/student";

const STORAGE_KEY = "inoclass_student_profile_v1";
const SUMMARY_CACHE_KEY = "inoclass_portal_summary_v1";
const TAB_STORAGE_KEY = "inoclass_portal_grade_tab_v1";
const EVENT_NAME = "inoclass:student-changed";

export interface PortalStudentSummaryCache {
  studentId: string;
  totalStudySeconds: number;
  totalAnswered: number;
  clearedUnitCount: number;
  totalUnitCount: number;
  streakDays: number;
  unitStatuses: Record<string, "unplayed" | "playing" | "cleared" | "perfect">;
}

export function loadPortalSummaryCache(studentId: string): PortalStudentSummaryCache | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PortalStudentSummaryCache>;
    if (parsed.studentId !== studentId) return null;
    return {
      studentId,
      totalStudySeconds: Number(parsed.totalStudySeconds) || 0,
      totalAnswered: Number(parsed.totalAnswered) || 0,
      clearedUnitCount: Number(parsed.clearedUnitCount) || 0,
      totalUnitCount: Number(parsed.totalUnitCount) || 0,
      streakDays: Number(parsed.streakDays) || 0,
      unitStatuses: parsed.unitStatuses ?? {},
    };
  } catch {
    return null;
  }
}

export function savePortalSummaryCache(data: PortalStudentSummaryCache): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function loadSavedPortalTab(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TAB_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function savePortalTab(tab: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    // ignore
  }
}

export function formatTransferCode(code: string): string {
  const clean = normalizeTransferCodeInput(code);
  if (clean.length === 6) {
    return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  }
  return clean;
}

export function normalizeTransferCodeInput(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function formatStudyDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec === 0) return "0分";
  if (sec < 60) return `${sec}秒`;
  const totalMinutes = Math.floor(sec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours}時間${minutes}分` : `${hours}時間`;
  }
  return `${minutes}分`;
}

export function formatStudyDurationCompact(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec === 0) return "0分";
  if (sec < 60) return `${sec}秒`;
  const totalMinutes = Math.floor(sec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}分`;
}

export function loadLocalStudent(): LocalStudentSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalStudentSession>;
    if (!parsed.studentId || !parsed.displayName || !parsed.transferCode) {
      return null;
    }
    return {
      studentId: String(parsed.studentId),
      transferCode: normalizeTransferCodeInput(String(parsed.transferCode)),
      displayName: String(parsed.displayName),
      grade: normalizeStudentGrade(parsed.grade),
      isTest: Boolean(parsed.isTest),
    };
  } catch {
    return null;
  }
}

export function saveLocalStudent(session: LocalStudentSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: session }));
  } catch {
    // ignore storage errors
  }
}

export function clearLocalStudent(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: null }));
  } catch {
    // ignore
  }
}

export function profileToLocalSession(profile: StudentProfile): LocalStudentSession {
  return {
    studentId: profile.id,
    transferCode: profile.transferCode,
    displayName: profile.displayName,
    grade: profile.grade,
    isTest: profile.isTest,
  };
}

export function subscribeLocalStudent(
  listener: (session: LocalStudentSession | null) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const onCustom = () => listener(loadLocalStudent());
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      listener(loadLocalStudent());
    }
  };

  window.addEventListener(EVENT_NAME, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * 新規登録APIを呼び出してローカルに保存する
 */
export async function registerStudentOnServer(params: {
  displayName: string;
  grade?: StudentGrade;
  isTest?: boolean;
}): Promise<{ ok: boolean; session?: LocalStudentSession; error?: string }> {
  const displayName = params.displayName.trim();
  if (!displayName) {
    return { ok: false, error: "なまえを入力してください。" };
  }

  try {
    const res = await fetch("/api/student/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName,
        grade: params.grade ?? DEFAULT_STUDENT_GRADE,
        isTest: Boolean(params.isTest),
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      profile?: StudentProfile;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.profile) {
      return { ok: false, error: data.error || "登録に失敗しました。" };
    }
    const session = profileToLocalSession(data.profile);
    saveLocalStudent(session);
    return { ok: true, session };
  } catch {
    return { ok: false, error: "通信エラーが発生しました。" };
  }
}

/**
 * 引き継ぎコードからプロフィールを復元してローカルに保存する
 */
export async function restoreStudentByCode(
  transferCode: string
): Promise<{ ok: boolean; session?: LocalStudentSession; error?: string }> {
  const clean = normalizeTransferCodeInput(transferCode);
  if (clean.length < 4) {
    return { ok: false, error: "ひきつぎコードを入力してください。" };
  }

  try {
    const res = await fetch("/api/student/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transferCode: clean }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      profile?: StudentProfile;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.profile) {
      return { ok: false, error: data.error || "コードが見つかりませんでした。" };
    }
    const session = profileToLocalSession(data.profile);
    saveLocalStudent(session);
    return { ok: true, session };
  } catch {
    return { ok: false, error: "通信エラーが発生しました。" };
  }
}

/**
 * ドリル開始時にプロフィールが未登録（または別名に変更）なら自動で作成・更新する
 */
export async function ensureStudentForDrill(
  studentName: string,
  grade?: StudentGrade
): Promise<LocalStudentSession | null> {
  const cleaned = studentName.trim();
  if (!cleaned) return null;

  const existing = loadLocalStudent();
  if (existing) {
    if (existing.displayName === cleaned && (!grade || existing.grade === grade)) {
      return existing;
    }
    // 同じ端末で名前を微修正した場合はプロフィール名を更新
    try {
      const res = await fetch("/api/student/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: existing.studentId,
          displayName: cleaned,
          ...(grade ? { grade } : {}),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: StudentProfile };
      if (res.ok && data.ok && data.profile) {
        const updated = profileToLocalSession(data.profile);
        saveLocalStudent(updated);
        return updated;
      }
    } catch {
      // 失敗時はそのまま既存セッションを返す
    }
    return existing;
  }

  const created = await registerStudentOnServer({
    displayName: cleaned,
    grade: grade ?? DEFAULT_STUDENT_GRADE,
  });
  return created.session ?? null;
}
