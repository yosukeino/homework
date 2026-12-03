import { ALL_DRILLS } from "@/data/drills";
import { IRREGULAR_TARGET_STREAK, IRREGULAR_VERBS } from "@/data/irregularVerbs";
import { ALL_VOCAB_COURSES } from "@/data/vocab";

export interface HomeworkUnitMeta {
  slug: string;
  href: string;
  grade: string;
  unitName: string;
  shortTitle: string;
  formatTag: string;
  formatTone: "default" | "tile" | "marathon" | "vocab";
  summary: string;
  topics: string[];
  poolCount: number;
  targetStreak: number;
  /** ポータル右下の単位表記（省略時は「〜問連続」） */
  goalLabel?: string;
}

/**
 * サイト内の全宿題単元メタ情報（ポータル・ランキングページ共通）
 */
export const HOMEWORK_UNITS: HomeworkUnitMeta[] = [
  ...ALL_VOCAB_COURSES.map((course) => ({
    slug: course.slug,
    href: `/drills/vocab/${course.slug}`,
    grade: `${course.grade}・${course.eikenLevel}`,
    unitName: course.unitName,
    shortTitle: course.shortTitle,
    formatTag: "サーキット＋リベンジ",
    formatTone: "vocab" as const,
    summary: course.summary,
    topics: course.topics,
    poolCount: course.words.length,
    targetStreak: 23,
    goalLabel: "サーキット完走",
  })),
  ...ALL_DRILLS.map((drill) => ({
    slug: drill.slug,
    href: `/drills/${drill.slug}`,
    grade: drill.grade,
    unitName: drill.unitName,
    shortTitle: drill.shortTitle,
    formatTag: drill.formatTag ?? `${drill.choiceCount ?? 6}択ドリル`,
    formatTone: (drill.hideJaBeforeAnswer ? "marathon" : "default") as
      | "default"
      | "marathon",
    summary: drill.summary,
    topics: drill.topics,
    poolCount: drill.questions.length,
    targetStreak: drill.targetStreak,
  })),
  {
    slug: "irregular-tiles",
    href: "/drills/irregular-tiles",
    grade: "中2〜3英語",
    unitName: "中2〜3英語・不規則動詞（スペル組み立て）",
    shortTitle: "不規則動詞（スペル組み立て）",
    formatTag: "文字タイル＋音声",
    formatTone: "tile",
    summary:
      "文字タイルをタップして過去形・過去分詞を組み立て。回答後に英語音声で3拍子読み上げ。",
    topics: ["AAA / ABA / ABB / ABC", "スペル定着", "英語音声付き"],
    poolCount: IRREGULAR_VERBS.length,
    targetStreak: IRREGULAR_TARGET_STREAK,
  },
];

export function getUnitMetaBySlug(slug: string): HomeworkUnitMeta | undefined {
  return HOMEWORK_UNITS.find((u) => u.slug === slug);
}
