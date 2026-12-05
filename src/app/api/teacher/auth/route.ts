import { NextRequest, NextResponse } from "next/server";
import {
  clearTeacherAuthCookie,
  getTeacherPasscode,
  isTeacherAuthenticated,
  setTeacherAuthCookie,
  verifyTeacherPasscode,
} from "@/lib/teacherAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { isDefault } = getTeacherPasscode();
  return NextResponse.json(
    {
      ok: true,
      authenticated: isTeacherAuthenticated(req),
      isDefaultPasscode: isDefault,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { passcode?: string };
    const passcode = String(body.passcode || "");
    if (!verifyTeacherPasscode(passcode)) {
      return NextResponse.json(
        { ok: false, authenticated: false, error: "パスコードが正しくありません。" },
        { status: 401 }
      );
    }

    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      isDefaultPasscode: getTeacherPasscode().isDefault,
    });
    setTeacherAuthCookie(res);
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, authenticated: false, error: "認証処理でエラーが発生しました。" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, authenticated: false });
  clearTeacherAuthCookie(res);
  return res;
}
