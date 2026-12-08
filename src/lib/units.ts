import { ALL_DRILLS } from "@/data/drills";
import {
  GENERAL_VERB_QUESTIONS,
  GENERAL_VERB_TARGET_STREAK,
  GENERAL_VERB_UNIT_NAME,
  GENERAL_VERB_UNIT_SLUG,
} from "@/data/generalVerbOrder";
import {
  DAYS_MONTHS_ITEMS,
  DAYS_MONTHS_TARGET_STREAK,
  DAYS_MONTHS_UNIT_NAME,
  DAYS_MONTHS_UNIT_SLUG,
} from "@/data/daysMonths";
import {
  INFINITIVE_GERUND_QUESTIONS,
  INFINITIVE_GERUND_TARGET_STREAK,
  INFINITIVE_GERUND_UNIT_NAME,
  INFINITIVE_GERUND_UNIT_SLUG,
} from "@/data/infinitiveGerund";
import { IRREGULAR_TARGET_STREAK, IRREGULAR_VERBS } from "@/data/irregularVerbs";
import {
  PREPOSITION_QUESTIONS,
  PREPOSITIONS_TARGET_STREAK,
  PREPOSITIONS_UNIT_NAME,
  PREPOSITIONS_UNIT_SLUG,
} from "@/data/prepositions";
import { ALL_VOCAB_COURSES } from "@/data/vocab";

export type GradeKey = "j1" | "j2" | "j3";

export interface GradeSectionMeta {
  key: GradeKey;
  label: string;
  enLabel: string;
  eikenTag: string;
  description: string;
  accent: "j1" | "j2" | "j3";
}

export const GRADE_SECTIONS: GradeSectionMeta[] = [
  {
    key: "j1",
    label: "中学1年",
    enLabel: "GRADE 1",
    eikenTag: "英検5級目安",
    description: "英語の基礎固め。英単語サーキット・be動詞・一般動詞並び替え・前置詞・曜日と月・文法マラソン・人称代名詞をテンポよく演習。",
    accent: "j1",
  },
  {
    key: "j2",
    label: "中学2年",
    enLabel: "GRADE 2",
    eikenTag: "英検4級目安",
    description: "差がつく重要単元。不定詞＆動名詞・比較のトラップ対策や不規則動詞のスペル定着にチャレンジ。",
    accent: "j2",
  },
  {
    key: "j3",
    label: "中学3年",
    enLabel: "GRADE 3",
    eikenTag: "英検3級目安",
    description: "入試・英検3級に向けた仕上げ演習。不規則動詞3変化ほか、新単元を順次追加予定。",
    accent: "j3",
  },
];

export interface HomeworkUnitMeta {
  slug: string;
  href: string;
  grade: string;
  gradeKeys: GradeKey[];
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

function inferGradeKeys(slug: string, grade: string): GradeKey[] {
  if (slug === "vocab-j1" || slug === "j1-grammar" || slug === "pronouns" || slug === "be-verb") {
    return ["j1"];
  }
  if (slug === "vocab-j2" || slug === "comparison") return ["j2"];
  if (slug === "vocab-j3") return ["j3"];
  if (grade.includes("中1")) return ["j1"];
  if (grade.includes("中2") && grade.includes("3")) return ["j2", "j3"];
  if (grade.includes("中2")) return ["j2"];
  if (grade.includes("中3")) return ["j3"];
  return ["j1"];
}

/**
 * サイト内の全宿題単元メタ情報（ポータル・ランキングページ共通）
 */
export const HOMEWORK_UNITS: HomeworkUnitMeta[] = [
  ...ALL_VOCAB_COURSES.map((course) => ({
    slug: course.slug,
    href: `/drills/vocab/${course.slug}`,
    grade: `${course.grade}・${course.eikenLevel}`,
    gradeKeys: inferGradeKeys(course.slug, course.grade),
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
    gradeKeys: inferGradeKeys(drill.slug, drill.grade),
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
    slug: GENERAL_VERB_UNIT_SLUG,
    href: `/drills/${GENERAL_VERB_UNIT_SLUG}`,
    grade: "中1英語",
    gradeKeys: ["j1"],
    unitName: GENERAL_VERB_UNIT_NAME,
    shortTitle: "一般動詞・三単現（語順ブロック並び替え）",
    formatTag: "ブロック並び替え",
    formatTone: "tile",
    summary:
      "肯定・三単現・否定・疑問文を単語ブロックのタップ＆ドラッグで組み立て。完成英文の英語音声付き。",
    topics: ["三単現 -s / -es", "don't / doesn't", "Do / Does疑問文", "タップ＆ドラッグ"],
    poolCount: GENERAL_VERB_QUESTIONS.length,
    targetStreak: GENERAL_VERB_TARGET_STREAK,
  },
  {
    slug: PREPOSITIONS_UNIT_SLUG,
    href: `/drills/${PREPOSITIONS_UNIT_SLUG}`,
    grade: "中1英語",
    gradeKeys: ["j1"],
    unitName: PREPOSITIONS_UNIT_NAME,
    shortTitle: "前置詞ドリル（時・場所・方向・手段）",
    formatTag: "4形式ミックス",
    formatTone: "tile",
    summary:
      "in / on / at / under / to / from / with / by などを「通常穴埋め・図解クイズ・ダブル空欄・2文共通」の4形式で50問徹底演習。",
    topics: ["図解イラスト", "ダブル空欄 ①②", "2文共通イメージ", "時・場所・手段"],
    poolCount: PREPOSITION_QUESTIONS.length,
    targetStreak: PREPOSITIONS_TARGET_STREAK,
  },
  {
    slug: DAYS_MONTHS_UNIT_SLUG,
    href: `/drills/${DAYS_MONTHS_UNIT_SLUG}`,
    grade: "中1英語",
    gradeKeys: ["j1"],
    unitName: DAYS_MONTHS_UNIT_NAME,
    shortTitle: "曜日と月のスペル特訓（リズム暗記付き）",
    formatTag: "スペル＋リズム音声",
    formatTone: "tile",
    summary:
      "曜日7語＋月12語を文字タイル組み立てで10問連続クリア。3か月ごとのリズム暗記シート付きで耳と手から定着。",
    topics: ["曜日7語・月12語", "大文字スタート", "3か月リズム音声", "10問連続クリア"],
    poolCount: DAYS_MONTHS_ITEMS.length,
    targetStreak: DAYS_MONTHS_TARGET_STREAK,
  },
  {
    slug: INFINITIVE_GERUND_UNIT_SLUG,
    href: `/drills/${INFINITIVE_GERUND_UNIT_SLUG}`,
    grade: "中2英語",
    gradeKeys: ["j2"],
    unitName: INFINITIVE_GERUND_UNIT_NAME,
    shortTitle: "不定詞＆動名詞（4形式ミックス）",
    formatTag: "4形式ミックス",
    formatTone: "tile",
    summary:
      "不定詞・動名詞・前置詞＋-ing・動詞の使い分けを「4択穴埋め・意味キャッチ・to vs -ing 仕分け・語順ブロック」の4形式で50問徹底演習。",
    topics: ["不定詞・動名詞", "意味キャッチ", "to vs -ing 仕分け", "語順ブロック"],
    poolCount: INFINITIVE_GERUND_QUESTIONS.length,
    targetStreak: INFINITIVE_GERUND_TARGET_STREAK,
  },
  {
    slug: "irregular-tiles",
    href: "/drills/irregular-tiles",
    grade: "中2〜3英語",
    gradeKeys: ["j2", "j3"],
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
