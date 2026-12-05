import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  dbRowToStudentProfile,
  isStudentSchemaMissingError,
  type StudentProfileDbRow,
} from "@/lib/studentServer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { transferCode?: string };
    const code = String(body.transferCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    if (code.length < 4) {
      return NextResponse.json(
        { ok: false, error: "ひきつぎコードを正しく入力してください。" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "データベースが設定されていません。" },
        { status: 503 }
      );
    }

    const { data, error } = await supabase
      .from("student_profiles")
      .select("*")
      .eq("transfer_code", code)
      .maybeSingle();

    if (error) {
      if (isStudentSchemaMissingError(error)) {
        return NextResponse.json(
          {
            ok: false,
            schemaReady: false,
            error: "生徒用テーブルが未作成です。supabase/schema.sql を実行してください。",
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json(
        {
          ok: false,
          error: "そのひきつぎコードは見つかりませんでした。文字を確認してください。",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      profile: dbRowToStudentProfile(data as StudentProfileDbRow),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "復元中にエラーが発生しました。",
      },
      { status: 500 }
    );
  }
}
