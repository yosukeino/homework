import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";

export const TEACHER_AUTH_COOKIE = "inoclass_teacher_auth";
const DEFAULT_PASSCODE = "inoclass2026";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14日間保持

export function getTeacherPasscode(): { passcode: string; isDefault: boolean } {
  const envPass = (process.env.TEACHER_PASSCODE || "").trim();
  if (envPass) {
    return { passcode: envPass, isDefault: false };
  }
  return { passcode: DEFAULT_PASSCODE, isDefault: true };
}

function getSigningSecret(): string {
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const { passcode } = getTeacherPasscode();
  return crypto
    .createHash("sha256")
    .update(`inoclass-teacher-v1::${passcode}::${serviceKey}`)
    .digest("hex");
}

function createSignedToken(): string {
  const issuedAt = String(Date.now());
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(issuedAt)
    .digest("hex");
  return `${issuedAt}.${sig}`;
}

function verifySignedToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [issuedAt, providedSig] = parts;
  if (!issuedAt || !providedSig) return false;

  const issuedMs = Number(issuedAt);
  if (!Number.isFinite(issuedMs)) return false;
  if (Date.now() - issuedMs > COOKIE_MAX_AGE_SECONDS * 1000) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(issuedAt)
    .digest("hex");

  try {
    const a = Buffer.from(providedSig, "hex");
    const b = Buffer.from(expectedSig, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyTeacherPasscode(input: string): boolean {
  const { passcode } = getTeacherPasscode();
  const a = Buffer.from(input.trim(), "utf8");
  const b = Buffer.from(passcode, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isTeacherAuthenticated(req: NextRequest): boolean {
  const cookie = req.cookies.get(TEACHER_AUTH_COOKIE)?.value;
  return verifySignedToken(cookie);
}

export function setTeacherAuthCookie(res: NextResponse): void {
  res.cookies.set(TEACHER_AUTH_COOKIE, createSignedToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
}

export function clearTeacherAuthCookie(res: NextResponse): void {
  res.cookies.set(TEACHER_AUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
