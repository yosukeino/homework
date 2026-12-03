export type VocabPos = "verb" | "noun" | "adj" | "adv";

export interface VocabItem {
  id: number;
  word: string;
  pos: VocabPos;
  posLabel: string;
  ja: string;
  /** 例文（空欄の前） */
  clozeBefore: string;
  /** 例文（空欄の後ろ） */
  clozeAfter: string;
  /** 例文の空欄に入る形（通常は word と同じ。活用がある場合は明示） */
  clozeAnswer?: string;
  /** 例文の日本語訳 */
  exampleJa: string;
  /** 覚え方・ワンポイント（任意） */
  tip?: string;
}

export interface VocabCourseDefinition {
  slug: string;
  grade: string;
  eikenLevel: string;
  unitName: string;
  eyebrow: string;
  title: string;
  shortTitle: string;
  lead: string;
  summary: string;
  topics: string[];
  storageKey: string;
  words: VocabItem[];
}
