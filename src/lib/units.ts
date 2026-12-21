export type GradeKey = "j1" | "j2" | "j3";
export type UnitCategory = "vocab" | "grammar" | "spelling";

export interface GradeSectionMeta {
  key: GradeKey;
  label: string;
  shortLabel: string;
  enLabel: string;
  eikenTag: string;
  description: string;
  accent: "j1" | "j2" | "j3";
}

export const GRADE_SECTIONS: GradeSectionMeta[] = [
  {
    key: "j1",
    label: "中学1年",
    shortLabel: "中1",
    enLabel: "GRADE 1",
    eikenTag: "英検5級目安",
    description:
      "英語の基礎固め。英単語・be動詞・一般動詞・前置詞・曜日と月・人称代名詞・文法マラソンをテンポよく演習。",
    accent: "j1",
  },
  {
    key: "j2",
    label: "中学2年",
    shortLabel: "中2",
    enLabel: "GRADE 2",
    eikenTag: "英検4級目安",
    description:
      "差がつく重要単元。中2英単語・不定詞＆動名詞・比較のトラップ対策・不規則動詞にチャレンジ。",
    accent: "j2",
  },
  {
    key: "j3",
    label: "中学3年",
    shortLabel: "中3",
    enLabel: "GRADE 3",
    eikenTag: "英検3級目安",
    description:
      "入試・英検3級に向けた総仕上げ。中3英単語・不規則動詞3変化ほか、新単元を順次追加予定。",
    accent: "j3",
  },
];

export type UnitIconKey =
  | "vocab"
  | "be-verb"
  | "general-verb"
  | "pronouns"
  | "prepositions"
  | "wh-questions"
  | "days-months"
  | "marathon"
  | "infinitive"
  | "comparison"
  | "irregular";

export interface HomeworkUnitMeta {
  slug: string;
  href: string;
  grade: string;
  gradeKeys: GradeKey[];
  category: UnitCategory;
  iconKey: UnitIconKey;
  hasAudio?: boolean;
  unitName: string;
  shortTitle: string;
  /** TOPページのタイル用・一目で読める超短い見出し */
  cardTitle: string;
  /** 1〜2語のミニ補足タグ（例: "英検5級" / "語順ブロック"） */
  cardTag: string;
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
 * サイト内の全宿題単元メタ情報（ポータル・ランキング・API共通）
 * ※問題データ本体は import せず軽量な静的メタ情報のみを保持することで、
 *   TOPページやAPIのバンドル膨張・読み込み遅延を防ぎます。
 */
export const HOMEWORK_UNITS: HomeworkUnitMeta[] = [
  // ======================== 中学1年 ========================
  {
    slug: "vocab-j1",
    href: "/drills/vocab/vocab-j1",
    grade: "中1・英検5級",
    gradeKeys: ["j1"],
    category: "vocab",
    iconKey: "vocab",
    hasAudio: true,
    unitName: "中1英単語サーキット（英検5級・100語）",
    shortTitle: "中1英単語（英検5級サーキット）",
    cardTitle: "中1 英単語",
    cardTag: "英検5級",
    formatTag: "サーキット＋リベンジ",
    formatTone: "vocab",
    summary:
      "中1基本単語100語を4択・ペアマッチ・音声＆例文・文字タイル＋リベンジ戦で飽きずに定着。",
    topics: ["厳選100語", "ペアマッチ", "文字タイル"],
    poolCount: 100,
    targetStreak: 23,
    goalLabel: "サーキット完走",
  },
  {
    slug: "be-verb",
    href: "/drills/be-verb",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "grammar",
    iconKey: "be-verb",
    unitName: "中1英語・be動詞（am / is / are）",
    shortTitle: "be動詞（am / is / are）スピード3択",
    cardTitle: "be動詞",
    cardTag: "3択スピード",
    formatTag: "スピード3択",
    formatTone: "default",
    summary:
      "am / is / are の使い分けをスピード3択で徹底反復。単数・複数のひっかけや疑問文・否定文も網羅。",
    topics: ["am / is / are", "単数 vs 複数", "疑問文・否定文"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "general-verb",
    href: "/drills/general-verb",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "grammar",
    iconKey: "general-verb",
    hasAudio: true,
    unitName: "中1英語・一般動詞・三単現（語順ブロック並び替え）",
    shortTitle: "一般動詞・三単現（語順ブロック）",
    cardTitle: "一般動詞・三単現",
    cardTag: "語順ブロック",
    formatTag: "ブロック並び替え",
    formatTone: "tile",
    summary:
      "肯定・三単現・否定・疑問文を単語ブロックのタップ＆ドラッグで組み立て。完成英文の英語音声付き。",
    topics: ["三単現 -s/-es", "don't / doesn't", "Do / Does疑問文"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "pronouns",
    href: "/drills/pronouns",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "grammar",
    iconKey: "pronouns",
    unitName: "中学英語・人称代名詞",
    shortTitle: "人称代名詞（主格・所有格・目的格）",
    cardTitle: "人称代名詞",
    cardTag: "6択ドリル",
    formatTag: "6択ドリル",
    formatTone: "default",
    summary:
      "I / you / he / she / it / we / they の4変化を文脈で使い分ける全50問。",
    topics: ["主格", "所有格", "目的格", "所有代名詞"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "prepositions",
    href: "/drills/prepositions",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "grammar",
    iconKey: "prepositions",
    hasAudio: true,
    unitName: "中1英語・前置詞（4形式ミックス50問）",
    shortTitle: "前置詞ドリル（時・場所・方向・手段）",
    cardTitle: "前置詞",
    cardTag: "図解・4形式",
    formatTag: "4形式ミックス",
    formatTone: "tile",
    summary:
      "in / on / at / under / to / from / with / by を「穴埋め・図解・ダブル空欄・2文共通」で徹底演習。",
    topics: ["図解イラスト", "ダブル空欄 ①②", "2文共通イメージ"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "wh-questions",
    href: "/drills/wh-questions",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "grammar",
    iconKey: "wh-questions",
    hasAudio: true,
    unitName: "中1英語・疑問詞（4択30問＋語句整序20問）",
    shortTitle: "疑問詞ドリル（単体・複合＋語句整序）",
    cardTitle: "疑問詞",
    cardTag: "4択＋語句整序",
    formatTag: "4択＋整序ミックス",
    formatTone: "tile",
    summary:
      "Who / What / Where / When や What time / How many friends などの複合疑問詞を、4択30問＋語句整序20問の計50問で徹底演習。",
    topics: ["複合疑問詞", "対話4択30問", "語句整序20問"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "days-months",
    href: "/drills/days-months",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "spelling",
    iconKey: "days-months",
    hasAudio: true,
    unitName: "中1英語・曜日と月のスペル特訓",
    shortTitle: "曜日と月のスペル特訓（リズム暗記）",
    cardTitle: "曜日と月",
    cardTag: "スペル＋リズム",
    formatTag: "スペル＋リズム音声",
    formatTone: "tile",
    summary:
      "曜日7語＋月12語を文字タイル組み立てで10問連続クリア。3か月リズム暗記シート付き。",
    topics: ["曜日7語・月12語", "大文字スタート", "3か月リズム音声"],
    poolCount: 19,
    targetStreak: 10,
  },
  {
    slug: "j1-grammar",
    href: "/drills/j1-grammar",
    grade: "中1英語",
    gradeKeys: ["j1"],
    category: "grammar",
    iconKey: "marathon",
    unitName: "中1英語文法マラソン（英検形式4択）",
    shortTitle: "中1英語文法マラソン（英検4択）",
    cardTitle: "中1 文法マラソン",
    cardTag: "英検4択・100問",
    formatTag: "英検4択マラソン",
    formatTone: "marathon",
    summary:
      "be動詞・三単現・進行形・疑問詞・過去形から基本語彙まで全100問。解答前は英語のみの英検形式。",
    topics: ["中1文法75問", "語彙・熟語25問", "英検4択"],
    poolCount: 100,
    targetStreak: 20,
  },

  // ======================== 中学2年 ========================
  {
    slug: "vocab-j2",
    href: "/drills/vocab/vocab-j2",
    grade: "中2・英検4級",
    gradeKeys: ["j2"],
    category: "vocab",
    iconKey: "vocab",
    hasAudio: true,
    unitName: "中2英単語サーキット（英検4級・100語）",
    shortTitle: "中2英単語（英検4級サーキット）",
    cardTitle: "中2 英単語",
    cardTag: "英検4級",
    formatTag: "サーキット＋リベンジ",
    formatTone: "vocab",
    summary:
      "中2重要単語100語（中1と重複ゼロ）を4択・ペアマッチ・音声・文字タイル＋リベンジ戦で習得。",
    topics: ["厳選100語", "英検4級対策", "ペアマッチ"],
    poolCount: 100,
    targetStreak: 23,
    goalLabel: "サーキット完走",
  },
  {
    slug: "infinitive-gerund",
    href: "/drills/infinitive-gerund",
    grade: "中2英語",
    gradeKeys: ["j2"],
    category: "grammar",
    iconKey: "infinitive",
    hasAudio: true,
    unitName: "中2英語・不定詞＆動名詞（4形式ミックス50問）",
    shortTitle: "不定詞＆動名詞（4形式ミックス）",
    cardTitle: "不定詞＆動名詞",
    cardTag: "to vs -ing",
    formatTag: "4形式ミックス",
    formatTone: "tile",
    summary:
      "不定詞・動名詞・前置詞＋-ing・動詞の使い分けを「4択・意味キャッチ・2択仕分け・語順」で50問演習。",
    topics: ["to vs -ing 仕分け", "意味キャッチ", "語順ブロック"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "comparison",
    href: "/drills/comparison",
    grade: "中2英語",
    gradeKeys: ["j2"],
    category: "grammar",
    iconKey: "comparison",
    unitName: "中2英語・比較（原級・比較級・最上級）",
    shortTitle: "比較（原級・比較級・最上級）",
    cardTitle: "比較",
    cardTag: "原級・比較・最上",
    formatTag: "6択ドリル",
    formatTone: "default",
    summary:
      "-er / more・不規則変化・in / of・動詞と結びつく比較表現までテスト頻出トラップを50問収録。",
    topics: ["as〜as", "比較級・最上級", "good-better-best"],
    poolCount: 50,
    targetStreak: 20,
  },
  {
    slug: "irregular-tiles",
    href: "/drills/irregular-tiles",
    grade: "中2〜3英語",
    gradeKeys: ["j2", "j3"],
    category: "spelling",
    iconKey: "irregular",
    hasAudio: true,
    unitName: "中2〜3英語・不規則動詞（スペル組み立て）",
    shortTitle: "不規則動詞（スペル組み立て）",
    cardTitle: "不規則動詞",
    cardTag: "3拍子スペル",
    formatTag: "文字タイル＋音声",
    formatTone: "tile",
    summary:
      "文字タイルで過去形・過去分詞を組み立て。回答後にネイティブ3拍子音声読み上げ＆一覧表付き。",
    topics: ["50語収録", "3拍子ネイティブ音声", "10問連続クリア"],
    poolCount: 50,
    targetStreak: 10,
  },

  // ======================== 中学3年 ========================
  {
    slug: "vocab-j3",
    href: "/drills/vocab/vocab-j3",
    grade: "中3・英検3級",
    gradeKeys: ["j3"],
    category: "vocab",
    iconKey: "vocab",
    hasAudio: true,
    unitName: "中3英単語サーキット（英検3級・100語）",
    shortTitle: "中3英単語（英検3級サーキット）",
    cardTitle: "中3 英単語",
    cardTag: "英検3級",
    formatTag: "サーキット＋リベンジ",
    formatTone: "vocab",
    summary:
      "中3・高校入試・英検3級の頻出単語100語を4択・ペアマッチ・音声・文字タイル＋リベンジ戦で総仕上げ。",
    topics: ["厳選100語", "英検3級・入試", "ペアマッチ"],
    poolCount: 100,
    targetStreak: 23,
    goalLabel: "サーキット完走",
  },
  {
    slug: "j3-prefectural-q2",
    href: "/drills/j3-prefectural-q2",
    grade: "中3英語",
    gradeKeys: ["j3"],
    category: "grammar",
    iconKey: "marathon",
    unitName: "県立入試大問２特訓（文脈4択・100問）",
    shortTitle: "県立入試大問２特訓（4択100問）",
    cardTitle: "県立入試大問２特訓",
    cardTag: "入試4択・100問",
    formatTag: "入試4択20連勝",
    formatTone: "marathon",
    summary:
      "県立入試の大問2形式で分詞・現在完了・関係代名詞・仮定法・文脈語彙を全100問収録。和訳なし20問連続正解でクリア。",
    topics: ["文法・語法70問", "文脈語彙30問", "20問連続クリア"],
    poolCount: 100,
    targetStreak: 20,
  },
];

export function getUnitMetaBySlug(slug: string): HomeworkUnitMeta | undefined {
  return HOMEWORK_UNITS.find((u) => u.slug === slug);
}
