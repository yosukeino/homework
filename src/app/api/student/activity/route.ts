import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  calculateActivityXp,
  getJstDateString,
  isStudentSchemaMissingError,
} from "@/lib/studentServer";

export const dynamic = "force-dynamic";

export interface ActivityPayload {
  studentId: string;
  unitSlug: string;
  answeredDelta: number;
  correctDelta: number;
  secondsDelta: number;
  clearDelta?: number;
  bestMissCount?: number | null;
  bestElapsedSeconds?: number | null;
  bestElapsedText?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ActivityPayload>;
    const studentId = String(body.studentId || "").trim();
    const unitSlug = String(body.unitSlug || "").trim().slice(0, 60);

    if (!UUID_REGEX.test(studentId)) {
      return NextResponse.json({ ok: false, error: "Invalid studentId" }, { status: 400 });
    }

    const answeredDelta = Math.min(200, Math.max(0, Math.round(Number(body.answeredDelta) || 0)));
    const correctDelta = Math.min(
      answeredDelta,
      Math.max(0, Math.round(Number(body.correctDelta) || 0))
    );
    const secondsDelta = Math.min(3600, Math.max(0, Math.round(Number(body.secondsDelta) || 0)));
    const clearDelta = Math.min(5, Math.max(0, Math.round(Number(body.clearDelta) || 0)));

    if (answeredDelta === 0 && secondsDelta === 0 && clearDelta === 0) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: true, demo: true });
    }

    const bestMissCount =
      clearDelta > 0 && body.bestMissCount !== undefined && body.bestMissCount !== null
        ? Math.max(0, Math.round(Number(body.bestMissCount)))
        : null;
    const bestElapsedSeconds =
      clearDelta > 0 &&
      body.bestElapsedSeconds !== undefined &&
      body.bestElapsedSeconds !== null
        ? Math.max(1, Math.round(Number(body.bestElapsedSeconds)))
        : null;
    const bestElapsedText =
      clearDelta > 0 && body.bestElapsedText
        ? String(body.bestElapsedText).slice(0, 30)
        : null;

    const xpDelta = calculateActivityXp({
      answeredDelta,
      correctDelta,
      clearDelta,
      bestMissCount,
    });

    const studyDate = getJstDateString();

    const { error } = await supabase.rpc("record_student_activity", {
      p_student_id: studentId,
      p_unit_slug: unitSlug,
      p_study_date: studyDate,
      p_answered_delta: answeredDelta,
      p_correct_delta: correctDelta,
      p_seconds_delta: secondsDelta,
      p_clear_delta: clearDelta,
      p_xp_delta: xpDelta,
      p_best_miss: bestMissCount,
      p_best_elapsed: bestElapsedSeconds,
      p_best_elapsed_text: bestElapsedText,
    });

    if (error) {
      if (isStudentSchemaMissingError(error)) {
        return NextResponse.json({ ok: true, schemaReady: false });
      }
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, xpDelta });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error" },
      { status: 500 }
    );
  }
}
