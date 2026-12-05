import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, type HomeworkClearRow } from "@/lib/supabase";
import {
  addDaysToDateString,
  buildAllUnitRankingsMap,
  buildDailySeries,
  calculateStreakDays,
  dbRowToStudentProfile,
  diffDaysJst,
  findStudentRankingEntry,
  getJstDateString,
  isStudentSchemaMissingError,
  type StudentDailyLogDbRow,
  type StudentProfileDbRow,
  type StudentUnitProgressDbRow,
} from "@/lib/studentServer";
import { getTeacherPasscode, isTeacherAuthenticated } from "@/lib/teacherAuth";
import { HOMEWORK_UNITS } from "@/lib/units";
import type {
  TeacherDashboardResponse,
  TeacherStudentRow,
  UnitProgressStatus,
} from "@/types/student";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { isDefault } = getTeacherPasscode();

  if (!isTeacherAuthenticated(req)) {
    return NextResponse.json<TeacherDashboardResponse>(
      {
        ok: false,
        authenticated: false,
        isDefaultPasscode: isDefault,
        error: "先生用パスコードを入力してください。",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json<TeacherDashboardResponse>(
      {
        ok: true,
        authenticated: true,
        configured: false,
        isDefaultPasscode: isDefault,
        totalUnitCount: HOMEWORK_UNITS.length,
        generatedAtIso: new Date().toISOString(),
        students: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const now = new Date();
    const todayJst = getJstDateString(now);
    const thirtyDaysAgo = addDaysToDateString(todayJst, -30);
    const sevenDaysAgo = addDaysToDateString(todayJst, -6);

    const [profilesRes, dailyRes, progressRes, clearsRes] = await Promise.all([
      supabase
        .from("student_profiles")
        .select("*")
        .order("last_active_at", { ascending: false, nullsFirst: false })
        .limit(1000),
      supabase
        .from("student_daily_logs")
        .select("*")
        .gte("study_date", thirtyDaysAgo)
        .order("study_date", { ascending: true })
        .limit(15000),
      supabase.from("student_unit_progress").select("*").limit(15000),
      supabase
        .from("homework_clears")
        .select(
          "submission_id, unit_slug, unit_name, student_name, student_id, target_streak, total_answered, miss_count, elapsed_seconds, elapsed_text, cleared_at"
        )
        .order("miss_count", { ascending: true })
        .order("elapsed_seconds", { ascending: true })
        .limit(5000),
    ]);

    if (profilesRes.error) {
      if (isStudentSchemaMissingError(profilesRes.error)) {
        return NextResponse.json<TeacherDashboardResponse>(
          {
            ok: false,
            authenticated: true,
            configured: true,
            schemaReady: false,
            isDefaultPasscode: isDefault,
            error:
              "生徒プロフィール用テーブルが未作成です。Supabase SQL Editor で supabase/schema.sql を実行してください。",
          },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json<TeacherDashboardResponse>(
        {
          ok: false,
          authenticated: true,
          configured: true,
          isDefaultPasscode: isDefault,
          error: profilesRes.error.message,
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const profiles = ((profilesRes.data || []) as StudentProfileDbRow[]).map(
      dbRowToStudentProfile
    );
    const dailyLogs = (dailyRes.data || []) as StudentDailyLogDbRow[];
    const progressRows = (progressRes.data || []) as StudentUnitProgressDbRow[];
    const clearRows = (clearsRes.data || []) as HomeworkClearRow[];

    const dailyByStudent = new Map<string, StudentDailyLogDbRow[]>();
    for (const log of dailyLogs) {
      const arr = dailyByStudent.get(log.student_id) ?? [];
      arr.push(log);
      dailyByStudent.set(log.student_id, arr);
    }

    const progressByStudent = new Map<string, Map<string, StudentUnitProgressDbRow>>();
    for (const row of progressRows) {
      let map = progressByStudent.get(row.student_id);
      if (!map) {
        map = new Map<string, StudentUnitProgressDbRow>();
        progressByStudent.set(row.student_id, map);
      }
      map.set(row.unit_slug, row);
    }

    const rankingsByUnit = buildAllUnitRankingsMap(clearRows);

    const students: TeacherStudentRow[] = profiles.map((profile) => {
      const logs = dailyByStudent.get(profile.id) ?? [];
      const unitMap = progressByStudent.get(profile.id) ?? new Map();

      let weekStudySeconds = 0;
      let weekAnswered = 0;
      let weekClears = 0;
      const activeDates = new Set<string>();

      for (const log of logs) {
        if (log.answered_count > 0 || log.study_seconds > 0 || log.clear_count > 0) {
          activeDates.add(log.study_date);
        }
        if (log.study_date >= sevenDaysAgo) {
          weekStudySeconds += Math.max(0, Number(log.study_seconds) || 0);
          weekAnswered += Math.max(0, Number(log.answered_count) || 0);
          weekClears += Math.max(0, Number(log.clear_count) || 0);
        }
      }

      let clearedUnitCount = 0;
      const unitStatuses = HOMEWORK_UNITS.map((unit) => {
        const p = unitMap.get(unit.slug);
        const rankings = rankingsByUnit.get(unit.slug) ?? [];
        const myRankEntry = findStudentRankingEntry(rankings, profile.id, profile.displayName);

        const clearCount = Math.max(
          p ? Number(p.clear_count) || 0 : 0,
          myRankEntry ? myRankEntry.clearCount : 0
        );
        const bestMissCount =
          p?.best_miss_count !== null && p?.best_miss_count !== undefined
            ? p.best_miss_count
            : myRankEntry
              ? myRankEntry.missCount
              : null;
        const bestElapsedText = p?.best_elapsed_text ?? myRankEntry?.elapsedText ?? null;
        const answeredCount = Math.max(
          p ? Number(p.answered_count) || 0 : 0,
          myRankEntry ? myRankEntry.totalAnswered : 0
        );
        const studySeconds = p ? Number(p.study_seconds) || 0 : 0;

        let status: UnitProgressStatus = "unplayed";
        if (clearCount > 0) {
          clearedUnitCount += 1;
          status = bestMissCount === 0 ? "perfect" : "cleared";
        } else if (answeredCount > 0) {
          status = "playing";
        }

        return {
          unitSlug: unit.slug,
          shortTitle: unit.shortTitle,
          answeredCount,
          studySeconds,
          clearCount,
          bestMissCount,
          bestElapsedText,
          rank: myRankEntry ? myRankEntry.rank : null,
          totalPlayers: rankings.length,
          status,
        };
      });

      return {
        profile,
        weekStudySeconds,
        weekAnswered,
        weekClears,
        clearedUnitCount,
        daysSinceActive: diffDaysJst(profile.lastActiveAt, now),
        streakDays: calculateStreakDays(activeDates, now),
        recentDaily: buildDailySeries(logs, 14, now),
        unitStatuses,
      };
    });

    return NextResponse.json<TeacherDashboardResponse>(
      {
        ok: true,
        authenticated: true,
        configured: true,
        schemaReady: true,
        isDefaultPasscode: isDefault,
        totalUnitCount: HOMEWORK_UNITS.length,
        generatedAtIso: now.toISOString(),
        students,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json<TeacherDashboardResponse>(
      {
        ok: false,
        authenticated: true,
        configured: true,
        isDefaultPasscode: isDefault,
        error: err instanceof Error ? err.message : "ダッシュボード取得エラー",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
