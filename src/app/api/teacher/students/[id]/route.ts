import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, normalizeStudentKey } from "@/lib/supabase";
import { dbRowToStudentProfile, type StudentProfileDbRow } from "@/lib/studentServer";
import { isTeacherAuthenticated } from "@/lib/teacherAuth";
import { isValidStudentGrade } from "@/types/student";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isTeacherAuthenticated(req)) {
    return NextResponse.json({ ok: false, error: "認証が必要です。" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ ok: false, error: "Invalid student ID" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "DB未設定" }, { status: 503 });
  }

  try {
    const body = (await req.json()) as {
      displayName?: string;
      grade?: string;
      isTest?: boolean;
    };

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    let newDisplayName: string | null = null;
    if (typeof body.displayName === "string") {
      const cleaned = body.displayName.trim().slice(0, 40);
      if (!cleaned) {
        return NextResponse.json({ ok: false, error: "名前が空です。" }, { status: 400 });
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
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { ok: false, error: error?.message || "更新に失敗しました。" },
        { status: 500 }
      );
    }

    if (newDisplayName) {
      await supabase
        .from("homework_clears")
        .update({ student_name: newDisplayName })
        .eq("student_id", id);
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

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isTeacherAuthenticated(req)) {
    return NextResponse.json({ ok: false, error: "認証が必要です。" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ ok: false, error: "Invalid student ID" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "DB未設定" }, { status: 503 });
  }

  const { error } = await supabase.from("student_profiles").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
