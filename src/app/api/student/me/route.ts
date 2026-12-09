import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, normalizeStudentKey, type HomeworkClearRow } from "@/lib/supabase";
import {
  addDaysToDateString,
  buildAllUnitRankingsMap,
  buildDailySeries,
  calculateStreakDays,
  dbRowToStudentProfile,
  findStudentRankingEntry,
  getJstDateString,
  isStudentSchemaMissingError,
  type StudentDailyLogDbRow,
  type StudentProfileDbRow,
  type StudentUnitProgressDbRow,
} from "@/lib/studentServer";
import { HOMEWORK_UNITS } from "@/lib/units";
import {
  isValidStudentGrade,
  type StudentDashboardResponse,
  type StudentUnitSummary,
  type UnitProgressStatus,
} from "@/types/student";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const studentId = (searchParams.get("id") || "").trim();
  const summaryOnly = searchParams.get("summary") === "1";

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json<StudentDashboardResponse>(
      {
        ok: true,
        configured: false,
        profile: null,
        weekStudySeconds: 0,
        weekAnswered: 0,
        weekClears: 0,
        streakDays: 0,
        clearedUnitCount: 0,
        totalUnitCount: HOMEWORK_UNITS.length,
        recentDaily: [],
        units: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!UUID_REGEX.test(studentId)) {
    return NextResponse.json<StudentDashboardResponse>(
      {
        ok: false,
        configured: true,
        profile: null,
        weekStudySeconds: 0,
        weekAnswered: 0,
        weekClears: 0,
        streakDays: 0,
        clearedUnitCount: 0,
        totalUnitCount: HOMEWORK_UNITS.length,
        recentDaily: [],
        units: [],
        error: "有効な生徒IDが指定されていません。",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const todayJst = getJstDateString();
    const sixtyDaysAgo = addDaysToDateString(todayJst, -60);
    const sevenDaysAgo = addDaysToDateString(todayJst, -6);

    // TOPページ専用の軽量サマリーモード（全体ランキング5,000行の集計をスキップして高速応答）
    if (summaryOnly) {
      const [profileRes, dailyRes, progressRes] = await Promise.all([
        supabase.from("student_profiles").select("*").eq("id", studentId).maybeSingle(),
        supabase
          .from("student_daily_logs")
          .select("study_date, answered_count, study_seconds, clear_count")
          .eq("student_id", studentId)
          .gte("study_date", sixtyDaysAgo),
        supabase
          .from("student_unit_progress")
          .select("unit_slug, answered_count, clear_count, best_miss_count")
          .eq("student_id", studentId),
      ]);

      if (profileRes.error) {
        return NextResponse.json(
          { ok: false, configured: true, error: profileRes.error.message },
          { status: isStudentSchemaMissingError(profileRes.error) ? 503 : 500 }
        );
      }
      if (!profileRes.data) {
        return NextResponse.json(
          { ok: false, configured: true, profile: null, error: "プロフィールが見つかりません。" },
          { status: 404 }
        );
      }

      const profile = dbRowToStudentProfile(profileRes.data as StudentProfileDbRow);
      const dailyLogs = (dailyRes.data || []) as StudentDailyLogDbRow[];
      const unitRows = (progressRes.data || []) as StudentUnitProgressDbRow[];

      let weekStudySeconds = 0;
      let weekAnswered = 0;
      const activeDates = new Set<string>();
      for (const log of dailyLogs) {
        if (log.answered_count > 0 || log.study_seconds > 0 || log.clear_count > 0) {
          activeDates.add(log.study_date);
        }
        if (log.study_date >= sevenDaysAgo) {
          weekStudySeconds += Math.max(0, Number(log.study_seconds) || 0);
          weekAnswered += Math.max(0, Number(log.answered_count) || 0);
        }
      }

      const unitStatuses: Record<string, UnitProgressStatus> = {};
      let clearedUnitCount = 0;
      for (const row of unitRows) {
        const clears = Number(row.clear_count) || 0;
        const answered = Number(row.answered_count) || 0;
        if (clears > 0) {
          clearedUnitCount += 1;
          unitStatuses[row.unit_slug] = row.best_miss_count === 0 ? "perfect" : "cleared";
        } else if (answered > 0) {
          unitStatuses[row.unit_slug] = "playing";
        }
      }

      return NextResponse.json(
        {
          ok: true,
          configured: true,
          profile,
          weekStudySeconds,
          weekAnswered,
          streakDays: calculateStreakDays(activeDates),
          clearedUnitCount,
          totalUnitCount: HOMEWORK_UNITS.length,
          unitStatuses,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const [profileRes, dailyRes, progressRes, clearsRes] = await Promise.all([
      supabase.from("student_profiles").select("*").eq("id", studentId).maybeSingle(),
      supabase
        .from("student_daily_logs")
        .select("*")
        .eq("student_id", studentId)
        .gte("study_date", sixtyDaysAgo)
        .order("study_date", { ascending: true }),
      supabase.from("student_unit_progress").select("*").eq("student_id", studentId),
      supabase
        .from("homework_clears")
        .select(
          "submission_id, unit_slug, unit_name, student_name, student_id, target_streak, total_answered, miss_count, elapsed_seconds, elapsed_text, cleared_at"
        )
        .order("miss_count", { ascending: true })
        .order("elapsed_seconds", { ascending: true })
        .limit(5000),
    ]);

    if (profileRes.error) {
      if (isStudentSchemaMissingError(profileRes.error)) {
        return NextResponse.json<StudentDashboardResponse>(
          {
            ok: false,
            configured: true,
            schemaReady: false,
            profile: null,
            weekStudySeconds: 0,
            weekAnswered: 0,
            weekClears: 0,
            streakDays: 0,
            clearedUnitCount: 0,
            totalUnitCount: HOMEWORK_UNITS.length,
            recentDaily: [],
            units: [],
            error: "生徒用テーブルが未作成です。supabase/schema.sql を実行してください。",
          },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json<StudentDashboardResponse>(
        {
          ok: false,
          configured: true,
          profile: null,
          weekStudySeconds: 0,
          weekAnswered: 0,
          weekClears: 0,
          streakDays: 0,
          clearedUnitCount: 0,
          totalUnitCount: HOMEWORK_UNITS.length,
          recentDaily: [],
          units: [],
          error: profileRes.error.message,
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!profileRes.data) {
      return NextResponse.json<StudentDashboardResponse>(
        {
          ok: false,
          configured: true,
          profile: null,
          weekStudySeconds: 0,
          weekAnswered: 0,
          weekClears: 0,
          streakDays: 0,
          clearedUnitCount: 0,
          totalUnitCount: HOMEWORK_UNITS.length,
          recentDaily: [],
          units: [],
          error: "プロフィールが見つかりませんでした。",
        },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const profile = dbRowToStudentProfile(profileRes.data as StudentProfileDbRow);
    const dailyLogs = (dailyRes.data || []) as StudentDailyLogDbRow[];
    const unitRows = (progressRes.data || []) as StudentUnitProgressDbRow[];
    const clearRows = (clearsRes.data || []) as HomeworkClearRow[];

    const unitProgressMap = new Map<string, StudentUnitProgressDbRow>();
    for (const row of unitRows) {
      unitProgressMap.set(row.unit_slug, row);
    }

    const rankingsByUnit = buildAllUnitRankingsMap(clearRows);

    // 直近7日（今日含む）の集計
    let weekStudySeconds = 0;
    let weekAnswered = 0;
    let weekClears = 0;
    const activeDates = new Set<string>();

    for (const log of dailyLogs) {
      if (log.answered_count > 0 || log.study_seconds > 0 || log.clear_count > 0) {
        activeDates.add(log.study_date);
      }
      if (log.study_date >= sevenDaysAgo) {
        weekStudySeconds += Math.max(0, Number(log.study_seconds) || 0);
        weekAnswered += Math.max(0, Number(log.answered_count) || 0);
        weekClears += Math.max(0, Number(log.clear_count) || 0);
      }
    }

    const streakDays = calculateStreakDays(activeDates);
    const recentDaily = buildDailySeries(dailyLogs, 14);

    let clearedUnitCount = 0;
    const units: StudentUnitSummary[] = HOMEWORK_UNITS.map((unit) => {
      const progress = unitProgressMap.get(unit.slug);
      const rankings = rankingsByUnit.get(unit.slug) ?? [];
      const myRankEntry = findStudentRankingEntry(rankings, profile.id, profile.displayName);

      const clearCount = Math.max(
        progress ? Number(progress.clear_count) || 0 : 0,
        myRankEntry ? myRankEntry.clearCount : 0
      );
      const bestMissCount =
        progress?.best_miss_count !== null && progress?.best_miss_count !== undefined
          ? progress.best_miss_count
          : myRankEntry
            ? myRankEntry.missCount
            : null;
      const bestElapsedSeconds =
        progress?.best_elapsed_seconds !== null && progress?.best_elapsed_seconds !== undefined
          ? progress.best_elapsed_seconds
          : myRankEntry
            ? myRankEntry.elapsedSeconds
            : null;
      const bestElapsedText = progress?.best_elapsed_text ?? myRankEntry?.elapsedText ?? null;

      const answeredCount = Math.max(
        progress ? Number(progress.answered_count) || 0 : 0,
        myRankEntry ? myRankEntry.totalAnswered : 0
      );
      const correctCount = progress ? Number(progress.correct_count) || 0 : 0;
      const studySeconds = progress ? Number(progress.study_seconds) || 0 : 0;

      let status: UnitProgressStatus = "unplayed";
      if (clearCount > 0) {
        clearedUnitCount += 1;
        status = bestMissCount === 0 ? "perfect" : "cleared";
      } else if (answeredCount > 0) {
        status = "playing";
      }

      return {
        unitSlug: unit.slug,
        unitName: unit.unitName,
        shortTitle: unit.shortTitle,
        grade: unit.grade,
        href: unit.href,
        formatTag: unit.formatTag,
        answeredCount,
        correctCount,
        studySeconds,
        clearCount,
        bestMissCount,
        bestElapsedSeconds,
        bestElapsedText,
        rank: myRankEntry ? myRankEntry.rank : null,
        totalPlayers: rankings.length,
        status,
        lastPlayedAt: progress?.last_played_at ?? myRankEntry?.clearedAt ?? null,
      };
    });

    return NextResponse.json<StudentDashboardResponse>(
      {
        ok: true,
        configured: true,
        schemaReady: true,
        profile,
        weekStudySeconds,
        weekAnswered,
        weekClears,
        streakDays,
        clearedUnitCount,
        totalUnitCount: HOMEWORK_UNITS.length,
        recentDaily,
        units,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json<StudentDashboardResponse>(
      {
        ok: false,
        configured: true,
        profile: null,
        weekStudySeconds: 0,
        weekAnswered: 0,
        weekClears: 0,
        streakDays: 0,
        clearedUnitCount: 0,
        totalUnitCount: HOMEWORK_UNITS.length,
        recentDaily: [],
        units: [],
        error: err instanceof Error ? err.message : "取得に失敗しました。",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      studentId?: string;
      displayName?: string;
      grade?: string;
      isTest?: boolean;
    };

    const studentId = String(body.studentId || "").trim();
    if (!UUID_REGEX.test(studentId)) {
      return NextResponse.json({ ok: false, error: "Invalid studentId" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "DB未設定" }, { status: 503 });
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    let newDisplayName: string | null = null;
    if (typeof body.displayName === "string") {
      const cleaned = body.displayName.trim().slice(0, 40);
      if (!cleaned) {
        return NextResponse.json({ ok: false, error: "なまえを入力してください。" }, { status: 400 });
      }
      newDisplayName = cleaned;
      patch.display_name = cleaned;
      patch.normalized_name = normalizeStudentKey(cleaned);
    }

    if (body.grade !== undefined && isValidStudentGrade(body.grade)) {
      patch.grade = body.grade;
    }

    if (typeof body.isTest === "boolean") {
      patch.is_test = body.isTest;
    }

    const { data, error } = await supabase
      .from("student_profiles")
      .update(patch)
      .eq("id", studentId)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { ok: false, error: error?.message || "更新に失敗しました。" },
        { status: 500 }
      );
    }

    // 名前変更時、紐づくランキング記録の表示名も揃える
    if (newDisplayName) {
      await supabase
        .from("homework_clears")
        .update({ student_name: newDisplayName })
        .eq("student_id", studentId);
    }

    return NextResponse.json({
      ok: true,
      profile: dbRowToStudentProfile(data as StudentProfileDbRow),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "更新エラー" },
      { status: 500 }
    );
  }
}
