import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, normalizeStudentKey } from "@/lib/supabase";
import {
  backfillLegacyClearsForNewStudent,
  dbRowToStudentProfile,
  generateTransferCode,
  isStudentSchemaMissingError,
  type StudentProfileDbRow,
} from "@/lib/studentServer";
import { normalizeStudentGrade } from "@/types/student";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      displayName?: string;
      grade?: string;
      isTest?: boolean;
    };

    const displayName = String(body.displayName || "").trim().slice(0, 40);
    if (!displayName) {
      return NextResponse.json(
        { ok: false, error: "なまえを入力してください。" },
        { status: 400 }
      );
    }

    const grade = normalizeStudentGrade(body.grade);
    const isTest = Boolean(body.isTest);
    const normalizedName = normalizeStudentKey(displayName);

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "データベースが設定されていません。" },
        { status: 503 }
      );
    }

    let createdRow: StudentProfileDbRow | null = null;
    let lastError: { code?: string; message?: string } | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const transferCode = generateTransferCode();
      const { data, error } = await supabase
        .from("student_profiles")
        .insert({
          transfer_code: transferCode,
          display_name: displayName,
          normalized_name: normalizedName,
          grade,
          is_test: isTest,
        })
        .select("*")
        .single();

      if (!error && data) {
        createdRow = data as StudentProfileDbRow;
        break;
      }

      lastError = error;
      if (isStudentSchemaMissingError(error)) {
        return NextResponse.json(
          {
            ok: false,
            schemaReady: false,
            error:
              "生徒プロフィール用のテーブルがまだ作成されていません。supabase/schema.sql を実行してください。",
          },
          { status: 503 }
        );
      }

      // unique violation (23505) on transfer_code → retry
      if (error?.code !== "23505") {
        break;
      }
    }

    if (!createdRow) {
      return NextResponse.json(
        { ok: false, error: lastError?.message || "登録に失敗しました。" },
        { status: 500 }
      );
    }

    // 過去のクリア記録（同名・未紐づけ）があれば自動で紐づけ＆累計へ反映
    const hydratedRow = await backfillLegacyClearsForNewStudent(supabase, createdRow);

    return NextResponse.json({
      ok: true,
      profile: dbRowToStudentProfile(hydratedRow),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "登録中にエラーが発生しました。",
      },
      { status: 500 }
    );
  }
}
