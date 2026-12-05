import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildBestRankings,
  normalizeStudentKey,
  type HomeworkClearRow,
  type RankingEntry,
} from "@/lib/supabase";
import {
  normalizeStudentGrade,
  type DailyActivityPoint,
  type StudentProfile,
} from "@/types/student";

const TRANSFER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface StudentProfileDbRow {
  id: string;
  transfer_code: string;
  display_name: string;
  normalized_name: string;
  grade: string;
  is_test: boolean;
  total_answered: number;
  total_correct: number;
  total_study_seconds: number;
  total_clears: number;
  xp: number;
  last_active_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface StudentDailyLogDbRow {
  student_id: string;
  study_date: string;
  answered_count: number;
  correct_count: number;
  study_seconds: number;
  clear_count: number;
  xp_gained?: number;
}

export interface StudentUnitProgressDbRow {
  student_id: string;
  unit_slug: string;
  answered_count: number;
  correct_count: number;
  study_seconds: number;
  clear_count: number;
  best_miss_count: number | null;
  best_elapsed_seconds: number | null;
  best_elapsed_text: string | null;
  last_played_at: string | null;
}

export function dbRowToStudentProfile(row: StudentProfileDbRow): StudentProfile {
  return {
    id: row.id,
    transferCode: row.transfer_code,
    displayName: row.display_name,
    grade: normalizeStudentGrade(row.grade),
    isTest: Boolean(row.is_test),
    totalAnswered: Math.max(0, Number(row.total_answered) || 0),
    totalCorrect: Math.max(0, Number(row.total_correct) || 0),
    totalStudySeconds: Math.max(0, Number(row.total_study_seconds) || 0),
    totalClears: Math.max(0, Number(row.total_clears) || 0),
    xp: Math.max(0, Number(row.xp) || 0),
    lastActiveAt: row.last_active_at ?? null,
    createdAt: row.created_at,
  };
}

export function generateTransferCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += TRANSFER_ALPHABET[bytes[i] % TRANSFER_ALPHABET.length];
  }
  return out;
}

/**
 * 日本標準時（Asia/Tokyo）の YYYY-MM-DD を返す
 */
export function getJstDateString(date: Date = new Date()): string {
  const jstMs = date.getTime() + 9 * 60 * 60 * 1000;
  const d = new Date(jstMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * 過去 days 日間（今日を含む・古い順）の JST 日付文字列配列を返す
 */
export function getRecentJstDates(days: number, now: Date = new Date()): string[] {
  const today = getJstDateString(now);
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    out.push(addDaysToDateString(today, -i));
  }
  return out;
}

export function diffDaysJst(fromIso: string | null, now: Date = new Date()): number | null {
  if (!fromIso) return null;
  const parsed = new Date(fromIso);
  if (Number.isNaN(parsed.getTime())) return null;
  const todayStr = getJstDateString(now);
  const fromStr = getJstDateString(parsed);
  const [ty, tm, td] = todayStr.split("-").map(Number);
  const [fy, fm, fd] = fromStr.split("-").map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const fUtc = Date.UTC(fy, fm - 1, fd);
  return Math.max(0, Math.round((tUtc - fUtc) / (24 * 60 * 60 * 1000)));
}

export function calculateStreakDays(
  activeDates: ReadonlySet<string>,
  now: Date = new Date()
): number {
  const today = getJstDateString(now);
  let cursor = activeDates.has(today) ? today : addDaysToDateString(today, -1);
  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDaysToDateString(cursor, -1);
    if (streak > 3650) break;
  }
  return streak;
}

/**
 * 将来のレベルアップ機能に向けた経験値計算
 * - 1問回答ごと: +10 XP
 * - 正解ボーナス: +5 XP
 * - 単元クリア: +50 XP
 * - ノーミスクリア追加ボーナス: +50 XP
 */
export function calculateActivityXp(params: {
  answeredDelta: number;
  correctDelta: number;
  clearDelta: number;
  bestMissCount?: number | null;
}): number {
  const answered = Math.max(0, params.answeredDelta);
  const correct = Math.max(0, params.correctDelta);
  const clears = Math.max(0, params.clearDelta);
  const noMissBonus = clears > 0 && params.bestMissCount === 0 ? 50 : 0;
  return answered * 10 + correct * 5 + clears * 50 + noMissBonus;
}

export function isStudentSchemaMissingError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  const code = error.code || "";
  const msg = (error.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "42883" ||
    code === "42703" ||
    msg.includes("student_profiles") ||
    msg.includes("student_daily_logs") ||
    msg.includes("student_unit_progress") ||
    msg.includes("record_student_activity")
  );
}

/**
 * 既存クリア記録（homework_clears）を単元ごとにグルーピングしてランキングMapを作成する
 */
export function buildAllUnitRankingsMap(
  clearRows: HomeworkClearRow[]
): Map<string, RankingEntry[]> {
  const byUnit = new Map<string, HomeworkClearRow[]>();
  for (const row of clearRows) {
    const arr = byUnit.get(row.unit_slug) ?? [];
    arr.push(row);
    byUnit.set(row.unit_slug, arr);
  }
  const result = new Map<string, RankingEntry[]>();
  for (const [slug, rows] of byUnit.entries()) {
    result.set(slug, buildBestRankings(rows));
  }
  return result;
}

export function findStudentRankingEntry(
  rankings: RankingEntry[],
  studentId: string,
  displayName: string
): RankingEntry | null {
  const byId = rankings.find((r) => r.studentId && r.studentId === studentId);
  if (byId) return byId;
  const key = normalizeStudentKey(displayName);
  if (!key) return null;
  return rankings.find((r) => normalizeStudentKey(r.studentName) === key) ?? null;
}

export function buildDailySeries(
  logs: StudentDailyLogDbRow[],
  days: number,
  now: Date = new Date()
): DailyActivityPoint[] {
  const byDate = new Map<string, StudentDailyLogDbRow>();
  for (const row of logs) {
    byDate.set(row.study_date, row);
  }
  return getRecentJstDates(days, now).map((date) => {
    const hit = byDate.get(date);
    return {
      date,
      answeredCount: hit ? Math.max(0, Number(hit.answered_count) || 0) : 0,
      correctCount: hit ? Math.max(0, Number(hit.correct_count) || 0) : 0,
      studySeconds: hit ? Math.max(0, Number(hit.study_seconds) || 0) : 0,
      clearCount: hit ? Math.max(0, Number(hit.clear_count) || 0) : 0,
    };
  });
}

/**
 * 新規登録時：過去の homework_clears で同名の未紐づけレコードがあれば
 * student_id を紐づけ、過去の累計学習時間・回答数・単元進捗へ自動反映する
 */
export async function backfillLegacyClearsForNewStudent(
  supabase: SupabaseClient,
  profile: StudentProfileDbRow
): Promise<StudentProfileDbRow> {
  const targetKey = normalizeStudentKey(profile.display_name);
  if (!targetKey) return profile;

  const { data: legacyRows, error } = await supabase
    .from("homework_clears")
    .select(
      "id, submission_id, unit_slug, unit_name, student_name, student_id, target_streak, total_answered, miss_count, elapsed_seconds, elapsed_text, cleared_at"
    )
    .is("student_id", null)
    .limit(5000);

  if (error || !legacyRows || legacyRows.length === 0) {
    return profile;
  }

  const matched = (legacyRows as (HomeworkClearRow & { id: string })[]).filter(
    (row) => normalizeStudentKey(row.student_name) === targetKey
  );
  if (matched.length === 0) {
    return profile;
  }

  // 1. homework_clears へ student_id を紐づけ
  const matchedIds = matched.map((r) => r.id).filter(Boolean);
  if (matchedIds.length > 0) {
    await supabase
      .from("homework_clears")
      .update({ student_id: profile.id })
      .in("id", matchedIds);
  }

  // 2. 過去のクリア実績から日別ログ・単元進捗・累計を反映
  for (const row of matched) {
    const answered = Math.max(0, Number(row.total_answered) || 0);
    const miss = Math.max(0, Number(row.miss_count) || 0);
    const correct = Math.max(0, answered - miss);
    const elapsed = Math.max(1, Number(row.elapsed_seconds) || 1);
    const studyDate = getJstDateString(new Date(row.cleared_at));
    const xpDelta = calculateActivityXp({
      answeredDelta: answered,
      correctDelta: correct,
      clearDelta: 1,
      bestMissCount: miss,
    });

    await supabase.rpc("record_student_activity", {
      p_student_id: profile.id,
      p_unit_slug: row.unit_slug,
      p_study_date: studyDate,
      p_answered_delta: answered,
      p_correct_delta: correct,
      p_seconds_delta: elapsed,
      p_clear_delta: 1,
      p_xp_delta: xpDelta,
      p_best_miss: miss,
      p_best_elapsed: elapsed,
      p_best_elapsed_text: row.elapsed_text,
    });
  }

  // last_active_at を最も新しい cleared_at に揃えて再取得
  const latestClearedAt = matched
    .map((r) => r.cleared_at)
    .sort()
    .at(-1);
  if (latestClearedAt) {
    await supabase
      .from("student_profiles")
      .update({ last_active_at: latestClearedAt })
      .eq("id", profile.id);
  }

  const { data: refreshed } = await supabase
    .from("student_profiles")
    .select("*")
    .eq("id", profile.id)
    .single();

  return (refreshed as StudentProfileDbRow | null) ?? profile;
}
