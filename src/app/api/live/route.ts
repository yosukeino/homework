import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  LiveAnswerEvent,
  LiveGetResponse,
  LiveMissRecord,
  LiveQuestionSnapshot,
  LiveSessionPayload,
  LiveSessionRecord,
  LiveSessionStatus,
} from "@/types/live";

export const dynamic = "force-dynamic";

interface SupabaseLiveRow {
  session_id: string;
  unit_slug: string;
  unit_name: string;
  student_name: string;
  status: string;
  streak: number;
  best_streak: number;
  target_streak: number;
  total_answered: number;
  miss_count: number;
  started_at: string;
  updated_at: string;
  current_question: LiveQuestionSnapshot | null;
  last_event: LiveAnswerEvent | null;
  miss_history: LiveMissRecord[] | null;
}

const VALID_STATUSES: ReadonlySet<string> = new Set([
  "playing",
  "correct",
  "wrong",
  "cleared",
]);

const ACTIVE_WINDOW_HOURS = 12;

declare global {
  var __homeworkLiveSessions: Map<string, LiveSessionRecord> | undefined;
}

function getMemoryStore(): Map<string, LiveSessionRecord> {
  if (!globalThis.__homeworkLiveSessions) {
    globalThis.__homeworkLiveSessions = new Map();
  }
  return globalThis.__homeworkLiveSessions;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || "";
  const msg = (error.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("homework_live_sessions") &&
      (msg.includes("does not exist") || msg.includes("could not find the table"))
  );
}

function toRecord(row: SupabaseLiveRow): LiveSessionRecord {
  const status: LiveSessionStatus = VALID_STATUSES.has(row.status)
    ? (row.status as LiveSessionStatus)
    : "playing";

  return {
    sessionId: row.session_id,
    unitSlug: row.unit_slug,
    unitName: row.unit_name,
    studentName: row.student_name,
    status,
    streak: Number(row.streak) || 0,
    bestStreak: Number(row.best_streak) || 0,
    targetStreak: Math.max(1, Number(row.target_streak) || 20),
    totalAnswered: Math.max(0, Number(row.total_answered) || 0),
    missCount: Math.max(0, Number(row.miss_count) || 0),
    startedAtIso: row.started_at,
    updatedAtIso: row.updated_at,
    currentQuestion: row.current_question ?? null,
    lastEvent: row.last_event ?? null,
    missHistory: Array.isArray(row.miss_history) ? row.miss_history : [],
  };
}

/**
 * GET /api/live
 * 直近12時間以内に更新された生徒のリアルタイム進捗一覧を返します。
 */
export async function GET() {
  const nowIso = new Date().toISOString();
  const cutoffIso = new Date(Date.now() - ACTIVE_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const store = getMemoryStore();
    const sessions = Array.from(store.values())
      .filter((s) => s.updatedAtIso >= cutoffIso)
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));

    return NextResponse.json<LiveGetResponse>(
      {
        ok: true,
        storageMode: "memory",
        sessions,
        serverTimeIso: nowIso,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { data, error } = await supabase
      .from("homework_live_sessions")
      .select("*")
      .gte("updated_at", cutoffIso)
      .order("updated_at", { ascending: false })
      .limit(30);

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json<LiveGetResponse>(
          {
            ok: false,
            storageMode: "supabase",
            tableMissing: true,
            sessions: [],
            serverTimeIso: nowIso,
            error: "Supabase に homework_live_sessions テーブルがまだ作成されていません。",
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      return NextResponse.json<LiveGetResponse>(
        {
          ok: false,
          storageMode: "supabase",
          sessions: [],
          serverTimeIso: nowIso,
          error: error.message,
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const sessions = ((data ?? []) as SupabaseLiveRow[]).map(toRecord);

    return NextResponse.json<LiveGetResponse>(
      {
        ok: true,
        storageMode: "supabase",
        sessions,
        serverTimeIso: nowIso,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json<LiveGetResponse>(
      {
        ok: false,
        storageMode: "supabase",
        sessions: [],
        serverTimeIso: nowIso,
        error: err instanceof Error ? err.message : "取得に失敗しました。",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * POST /api/live
 * 生徒側のプレイ進捗・回答結果・ミス履歴をリアルタイムに upsert します。
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<LiveSessionPayload>;
    const sessionId = String(body.sessionId || "").trim().slice(0, 64);
    const studentName = String(body.studentName || "").trim().slice(0, 40);

    if (!sessionId || !studentName) {
      return NextResponse.json(
        { ok: false, error: "sessionId と studentName が必要です。" },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const status: LiveSessionStatus =
      body.status && VALID_STATUSES.has(body.status) ? body.status : "playing";

    const missHistory = Array.isArray(body.missHistory)
      ? body.missHistory.slice(0, 50)
      : [];

    const record: LiveSessionRecord = {
      sessionId,
      unitSlug: String(body.unitSlug || "unknown").trim().slice(0, 50),
      unitName: String(body.unitName || "オンライン宿題").trim().slice(0, 80),
      studentName,
      status,
      streak: Math.max(0, Number(body.streak) || 0),
      bestStreak: Math.max(0, Number(body.bestStreak) || 0),
      targetStreak: Math.max(1, Number(body.targetStreak) || 20),
      totalAnswered: Math.max(0, Number(body.totalAnswered) || 0),
      missCount: Math.max(0, Number(body.missCount) || 0),
      startedAtIso: String(body.startedAtIso || nowIso),
      updatedAtIso: nowIso,
      currentQuestion: body.currentQuestion ?? null,
      lastEvent: body.lastEvent ?? null,
      missHistory,
    };

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      const store = getMemoryStore();
      store.set(sessionId, record);
      return NextResponse.json({ ok: true, storageMode: "memory" });
    }

    const row: SupabaseLiveRow = {
      session_id: record.sessionId,
      unit_slug: record.unitSlug,
      unit_name: record.unitName,
      student_name: record.studentName,
      status: record.status,
      streak: record.streak,
      best_streak: record.bestStreak,
      target_streak: record.targetStreak,
      total_answered: record.totalAnswered,
      miss_count: record.missCount,
      started_at: record.startedAtIso,
      updated_at: record.updatedAtIso,
      current_question: record.currentQuestion,
      last_event: record.lastEvent,
      miss_history: record.missHistory,
    };

    const { error } = await supabase
      .from("homework_live_sessions")
      .upsert(row, { onConflict: "session_id" });

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ ok: false, tableMissing: true }, { status: 200 });
      }
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, storageMode: "supabase" });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "送信に失敗しました。" },
      { status: 400 }
    );
  }
}

/**
 * DELETE /api/live?sessionId=...
 * 授業終了後などに不要なセッションを実況一覧から消去します。
 */
export async function DELETE(req: NextRequest) {
  const sessionId = (req.nextUrl.searchParams.get("sessionId") || "").trim();
  const clearAll = req.nextUrl.searchParams.get("all") === "1";

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const store = getMemoryStore();
    if (clearAll) {
      store.clear();
    } else if (sessionId) {
      store.delete(sessionId);
    }
    return NextResponse.json({ ok: true, storageMode: "memory" });
  }

  try {
    if (clearAll) {
      const { error } = await supabase
        .from("homework_live_sessions")
        .delete()
        .neq("session_id", "");
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (!sessionId) {
      return NextResponse.json({ ok: false, error: "sessionId が必要です。" }, { status: 400 });
    }

    const { error } = await supabase
      .from("homework_live_sessions")
      .delete()
      .eq("session_id", sessionId);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "削除に失敗しました。" },
      { status: 500 }
    );
  }
}
