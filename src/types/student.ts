export type StudentGrade = "elem" | "j1" | "j2" | "j3" | "h1" | "h2" | "h3";

export interface StudentGradeOption {
  value: StudentGrade;
  label: string;
  shortLabel: string;
}

export const STUDENT_GRADES: readonly StudentGradeOption[] = [
  { value: "elem", label: "小学生", shortLabel: "小学生" },
  { value: "j1", label: "中学1年", shortLabel: "中1" },
  { value: "j2", label: "中学2年", shortLabel: "中2" },
  { value: "j3", label: "中学3年", shortLabel: "中3" },
  { value: "h1", label: "高校1年", shortLabel: "高1" },
  { value: "h2", label: "高校2年", shortLabel: "高2" },
  { value: "h3", label: "高校3年", shortLabel: "高3" },
] as const;

export const DEFAULT_STUDENT_GRADE: StudentGrade = "j1";

const VALID_GRADE_SET = new Set<string>(STUDENT_GRADES.map((g) => g.value));

export function isValidStudentGrade(value: unknown): value is StudentGrade {
  return typeof value === "string" && VALID_GRADE_SET.has(value);
}

export function normalizeStudentGrade(value: unknown): StudentGrade {
  return isValidStudentGrade(value) ? value : DEFAULT_STUDENT_GRADE;
}

export function getGradeLabel(grade: StudentGrade | string): string {
  return STUDENT_GRADES.find((g) => g.value === grade)?.label ?? "中学1年";
}

export function getGradeShortLabel(grade: StudentGrade | string): string {
  return STUDENT_GRADES.find((g) => g.value === grade)?.shortLabel ?? "中1";
}

export interface StudentProfile {
  id: string;
  transferCode: string;
  displayName: string;
  grade: StudentGrade;
  isTest: boolean;
  totalAnswered: number;
  totalCorrect: number;
  totalStudySeconds: number;
  totalClears: number;
  xp: number;
  lastActiveAt: string | null;
  createdAt: string;
}

export interface LocalStudentSession {
  studentId: string;
  transferCode: string;
  displayName: string;
  grade: StudentGrade;
  isTest: boolean;
}

export type UnitProgressStatus = "unplayed" | "playing" | "cleared" | "perfect";

export interface StudentUnitSummary {
  unitSlug: string;
  unitName: string;
  shortTitle: string;
  grade: string;
  href: string;
  formatTag: string;
  answeredCount: number;
  correctCount: number;
  studySeconds: number;
  clearCount: number;
  bestMissCount: number | null;
  bestElapsedSeconds: number | null;
  bestElapsedText: string | null;
  rank: number | null;
  totalPlayers: number;
  status: UnitProgressStatus;
  lastPlayedAt: string | null;
}

export interface DailyActivityPoint {
  date: string; // YYYY-MM-DD (JST)
  answeredCount: number;
  correctCount: number;
  studySeconds: number;
  clearCount: number;
}

export interface StudentDashboardResponse {
  ok: boolean;
  configured: boolean;
  schemaReady?: boolean;
  profile: StudentProfile | null;
  weekStudySeconds: number;
  weekAnswered: number;
  weekClears: number;
  streakDays: number;
  clearedUnitCount: number;
  totalUnitCount: number;
  recentDaily: DailyActivityPoint[];
  units: StudentUnitSummary[];
  error?: string;
}

export interface TeacherStudentRow {
  profile: StudentProfile;
  weekStudySeconds: number;
  weekAnswered: number;
  weekClears: number;
  clearedUnitCount: number;
  daysSinceActive: number | null;
  streakDays: number;
  recentDaily: DailyActivityPoint[];
  unitStatuses: {
    unitSlug: string;
    shortTitle: string;
    answeredCount: number;
    studySeconds: number;
    clearCount: number;
    bestMissCount: number | null;
    bestElapsedText: string | null;
    rank: number | null;
    totalPlayers: number;
    status: UnitProgressStatus;
  }[];
}

export interface TeacherDashboardResponse {
  ok: boolean;
  authenticated: boolean;
  configured?: boolean;
  schemaReady?: boolean;
  isDefaultPasscode?: boolean;
  totalUnitCount?: number;
  generatedAtIso?: string;
  students?: TeacherStudentRow[];
  error?: string;
}
