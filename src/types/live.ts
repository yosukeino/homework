import type { BadgeTone, DialogueLine } from "./drill";

export type LiveSessionStatus = "playing" | "correct" | "wrong" | "cleared";

export interface LiveQuestionSnapshot {
  id: number;
  category: string;
  badgeTone: BadgeTone;
  before: string;
  after: string;
  answer: string;
  ja: string;
  choices: string[];
  explanation: string;
  speaker?: string;
  dialogueBefore?: DialogueLine;
  dialogueAfter?: DialogueLine;
}

export interface LiveAnswerEvent {
  isCorrect: boolean;
  selectedWord: string;
  lostStreak: number;
  answeredAtIso: string;
  questionNumber: number;
  question: LiveQuestionSnapshot;
  /** 英単語サーキット等の連続コンボ数（タワー表示用） */
  combo?: number;
  /** 現在のステージ表示（例: "STAGE 2・ペアマッチ", "FINAL・リベンジ戦"） */
  stageLabel?: string;
}

export interface LiveMissRecord {
  questionNumber: number;
  selectedWord: string;
  lostStreak: number;
  missedAtIso: string;
  question: LiveQuestionSnapshot;
}

export interface LiveSessionPayload {
  sessionId: string;
  unitSlug: string;
  unitName: string;
  studentName: string;
  status: LiveSessionStatus;
  streak: number;
  bestStreak: number;
  targetStreak: number;
  totalAnswered: number;
  missCount: number;
  startedAtIso: string;
  updatedAtIso?: string;
  currentQuestion: LiveQuestionSnapshot | null;
  lastEvent: LiveAnswerEvent | null;
  missHistory: LiveMissRecord[];
}

export interface LiveSessionRecord extends LiveSessionPayload {
  updatedAtIso: string;
}

export interface LiveGetResponse {
  ok: boolean;
  storageMode: "supabase" | "memory";
  tableMissing?: boolean;
  sessions: LiveSessionRecord[];
  serverTimeIso: string;
  error?: string;
}
