export type BadgeTone = "blue" | "emerald" | "violet" | "ochre";

export interface DialogueLine {
  speaker: string;
  text: string;
}

export interface DrillQuestion {
  id: number;
  category: string;
  badgeTone: BadgeTone;
  before: string;
  after: string;
  answer: string;
  ja: string;
  choices: string[];
  explanation: string;
  /** 会話問題の場合、空欄を含む行の話者ラベル（例: "A" / "B"） */
  speaker?: string;
  /** 会話問題の場合、空欄行の前にあるセリフ */
  dialogueBefore?: DialogueLine;
  /** 会話問題の場合、空欄行の後にあるセリフ */
  dialogueAfter?: DialogueLine;
}

export type HintKind =
  | "pronouns"
  | "comparison"
  | "j1-grammar"
  | "be-verb"
  | "prefectural-q2";

export interface DrillDefinition {
  slug: string;
  grade: string;
  unitName: string;
  eyebrow: string;
  title: string;
  shortTitle: string;
  lead: string;
  summary: string;
  topics: string[];
  targetStreak: number;
  storageKey: string;
  hintKind: HintKind;
  hintButtonLabel: string;
  reviewHintButtonLabel: string;
  /** ポータル一覧のフォーマットタグ（省略時は選択肢数から自動生成） */
  formatTag?: string;
  /** 選択肢の数（デフォルト 6） */
  choiceCount?: number;
  /** true のとき解答前は和訳を隠し、解答後のフィードバック内に表示（英検形式） */
  hideJaBeforeAnswer?: boolean;
  questions: DrillQuestion[];
}
