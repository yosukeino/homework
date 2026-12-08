import type { BadgeTone } from "@/types/drill";

export const PREPOSITIONS_UNIT_SLUG = "prepositions";
export const PREPOSITIONS_UNIT_NAME = "中1英語・前置詞（4形式ミックス50問）";
export const PREPOSITIONS_TARGET_STREAK = 20;

export type PrepositionSceneKey =
  | "ball-in-box"
  | "book-on-desk"
  | "cat-under-table"
  | "tree-near-house"
  | "chair-by-window"
  | "walk-to-school"
  | "from-station"
  | "clock-at-seven"
  | "calendar-on-sunday"
  | "calendar-in-august"
  | "go-by-bus"
  | "timeline-before-eight";

export interface StandardPrepositionQuestion {
  id: number;
  kind: "standard";
  category: string;
  badgeTone: BadgeTone;
  before: string;
  after: string;
  answer: string;
  choices: [string, string, string, string];
  ja: string;
  explanation: string;
  dialogueBefore?: string;
  speaker?: string;
  spokenSentence: string;
}

export interface VisualPrepositionQuestion {
  id: number;
  kind: "visual";
  category: string;
  badgeTone: BadgeTone;
  sceneKey: PrepositionSceneKey;
  sceneCaption: string;
  before: string;
  after: string;
  answer: string;
  choices: [string, string, string, string];
  ja: string;
  explanation: string;
  spokenSentence: string;
}

export interface DoubleSlotPrepositionQuestion {
  id: number;
  kind: "double";
  category: string;
  badgeTone: BadgeTone;
  part1: string;
  part2: string;
  part3: string;
  answers: [string, string];
  choices: [string, string, string, string];
  ja: string;
  explanation: string;
  spokenSentence: string;
}

export interface CommonPrepositionQuestion {
  id: number;
  kind: "common";
  category: string;
  badgeTone: BadgeTone;
  sentenceA: { before: string; after: string; ja: string };
  sentenceB: { before: string; after: string; ja: string };
  answer: string;
  choices: [string, string, string, string];
  explanation: string;
  spokenSentence: string;
}

export type PrepositionQuestion =
  | StandardPrepositionQuestion
  | VisualPrepositionQuestion
  | DoubleSlotPrepositionQuestion
  | CommonPrepositionQuestion;

export const PREPOSITION_QUESTIONS: PrepositionQuestion[] = [
  // ===========================================================================
  // A. 通常穴埋め・会話穴埋め（20問：id 1〜20）
  // ===========================================================================
  {
    id: 1,
    kind: "standard",
    category: "時（時刻）",
    badgeTone: "blue",
    before: "I get up ",
    after: " 6:30 every morning.",
    answer: "at",
    choices: ["at", "on", "in", "to"],
    ja: "私は毎朝6時30分に起きます。",
    explanation: "時刻（6:30, seven など）の「〜に」は点で表す at を使います。",
    spokenSentence: "I get up at 6:30 every morning.",
  },
  {
    id: 2,
    kind: "standard",
    category: "時（曜日）",
    badgeTone: "blue",
    before: "We don't have school ",
    after: " Sunday.",
    answer: "on",
    choices: ["on", "in", "at", "for"],
    ja: "日曜日は学校がありません。",
    explanation: "曜日（Sunday, Monday など）の前には必ず on を使います。",
    spokenSentence: "We don't have school on Sunday.",
  },
  {
    id: 3,
    kind: "standard",
    category: "時（日付）",
    badgeTone: "blue",
    before: "My birthday is ",
    after: " May 5.",
    answer: "on",
    choices: ["on", "in", "at", "by"],
    ja: "私の誕生日は5月5日です。",
    explanation: "月だけなら in ですが、「5月5日」のように日付が入ると特定の1日なので on を使います。",
    spokenSentence: "My birthday is on May 5.",
  },
  {
    id: 4,
    kind: "standard",
    category: "時（月）",
    badgeTone: "blue",
    before: "The new school year starts ",
    after: " April.",
    answer: "in",
    choices: ["in", "on", "at", "from"],
    ja: "新学年は4月に始まります。",
    explanation: "月（April, July など）の「〜月に」は幅のある期間を表す in を使います。",
    spokenSentence: "The new school year starts in April.",
  },
  {
    id: 5,
    kind: "standard",
    category: "時（季節）",
    badgeTone: "blue",
    before: "It is very hot here ",
    after: " summer.",
    answer: "in",
    choices: ["in", "on", "at", "with"],
    ja: "ここは夏にとても暑いです。",
    explanation: "季節（spring, summer, fall, winter）の前には in を使います。",
    spokenSentence: "It is very hot here in summer.",
  },
  {
    id: 6,
    kind: "standard",
    category: "時（時間帯）",
    badgeTone: "blue",
    before: "I study English ",
    after: " the afternoon.",
    answer: "in",
    choices: ["in", "at", "on", "to"],
    ja: "私は午後に英語を勉強します。",
    explanation: "in the morning / in the afternoon / in the evening は定番セットで覚えましょう。",
    spokenSentence: "I study English in the afternoon.",
  },
  {
    id: 7,
    kind: "standard",
    category: "時（〜のあと）",
    badgeTone: "blue",
    before: "I play tennis ",
    after: " school.",
    answer: "after",
    choices: ["after", "before", "under", "about"],
    ja: "私は放課後にテニスをします。",
    explanation: "「放課後に」は after school と言います（after＝〜のあとで）。",
    spokenSentence: "I play tennis after school.",
  },
  {
    id: 8,
    kind: "standard",
    category: "時（〜のまえ）",
    badgeTone: "blue",
    before: "Wash your hands ",
    after: " dinner.",
    answer: "before",
    choices: ["before", "after", "near", "from"],
    ja: "夕食の前に手を洗いなさい。",
    explanation: "「〜の前に」は before を使います（before dinner＝夕食の前に）。",
    spokenSentence: "Wash your hands before dinner.",
  },
  {
    id: 9,
    kind: "standard",
    category: "時（夜・正午）",
    badgeTone: "blue",
    before: "My father reads books ",
    after: " night.",
    answer: "at",
    choices: ["at", "in", "on", "for"],
    ja: "父は夜に本を読みます。",
    explanation: "in the morning / evening と違い、「夜に」は at night を使います（the なし）。",
    spokenSentence: "My father reads books at night.",
  },
  {
    id: 10,
    kind: "standard",
    category: "場所（広い場所）",
    badgeTone: "emerald",
    before: "My aunt lives ",
    after: " Hokkaido.",
    answer: "in",
    choices: ["in", "on", "at", "to"],
    ja: "私のおばは北海道に住んでいます。",
    explanation: "国・都道府県・都市など広い範囲の中に住んでいるときは in を使います。",
    spokenSentence: "My aunt lives in Hokkaido.",
  },
  {
    id: 11,
    kind: "standard",
    category: "場所（地点・施設）",
    badgeTone: "emerald",
    before: "We eat lunch ",
    after: " school.",
    answer: "at",
    choices: ["at", "to", "on", "of"],
    ja: "私たちは学校で昼食を食べます。",
    explanation: "at school（学校で）、at home（家で）のように場所の地点を表すときは at を使います。",
    spokenSentence: "We eat lunch at school.",
  },
  {
    id: 12,
    kind: "standard",
    category: "場所（接触・面）",
    badgeTone: "emerald",
    before: "There is a clock ",
    after: " the wall.",
    answer: "on",
    choices: ["on", "in", "under", "at"],
    ja: "壁に時計があります。",
    explanation: "on のコアイメージは「面にぴったり接触」。壁に掛かっている時計も on the wall です。",
    spokenSentence: "There is a clock on the wall.",
  },
  {
    id: 13,
    kind: "standard",
    category: "場所（〜の下）",
    badgeTone: "emerald",
    before: "Let's take a rest ",
    after: " that big tree.",
    answer: "under",
    choices: ["under", "on", "in", "about"],
    ja: "あの大きな木の下で休みましょう。",
    explanation: "「〜の下に（で）」は under を使います。",
    spokenSentence: "Let's take a rest under that big tree.",
  },
  {
    id: 14,
    kind: "standard",
    category: "場所（〜の近く）",
    badgeTone: "emerald",
    before: "Is there a library ",
    after: " here?",
    answer: "near",
    choices: ["near", "in", "on", "to"],
    ja: "この近くに図書館はありますか。",
    explanation: "「この近くに」は near here というよく使う表現です。",
    spokenSentence: "Is there a library near here?",
  },
  {
    id: 15,
    kind: "standard",
    category: "出身・起点",
    badgeTone: "violet",
    dialogueBefore: "A: Where are you from?",
    speaker: "B:",
    before: "I am ",
    after: " Canada.",
    answer: "from",
    choices: ["from", "in", "to", "of"],
    ja: "A：出身はどこですか？　B：カナダ出身です。",
    explanation: "「〜出身です」は be from 〜（または come from 〜）で表します。",
    spokenSentence: "I am from Canada.",
  },
  {
    id: 16,
    kind: "standard",
    category: "相手（〜と一緒に）",
    badgeTone: "violet",
    before: "I often go shopping ",
    after: " my mother.",
    answer: "with",
    choices: ["with", "by", "for", "of"],
    ja: "私はよく母と一緒に買い物に行きます。",
    explanation: "「〜と一緒に」は with を使います。",
    spokenSentence: "I often go shopping with my mother.",
  },
  {
    id: 17,
    kind: "standard",
    category: "手段（交通）",
    badgeTone: "violet",
    before: "Tom goes to the park ",
    after: " bike.",
    answer: "by",
    choices: ["by", "with", "on", "at"],
    ja: "トムは自転車で公園へ行きます。",
    explanation: "交通手段は「by＋乗り物（a や the をつけない）」で表します（by bike, by bus, by train）。",
    spokenSentence: "Tom goes to the park by bike.",
  },
  {
    id: 18,
    kind: "standard",
    category: "対象（〜のために）",
    badgeTone: "violet",
    before: "This birthday cake is ",
    after: " you.",
    answer: "for",
    choices: ["for", "of", "at", "by"],
    ja: "このバースデーケーキはあなたのためのものです。",
    explanation: "「〜のために／〜向けの」は for を使います（for you＝あなたへ・あなたのため）。",
    spokenSentence: "This birthday cake is for you.",
  },
  {
    id: 19,
    kind: "standard",
    category: "動詞＋前置詞",
    badgeTone: "ochre",
    dialogueBefore: "A: What do you do in your free time?",
    speaker: "B:",
    before: "I listen ",
    after: " music.",
    answer: "to",
    choices: ["to", "at", "in", "for"],
    ja: "A：ひまなときは何をしますか？　B：音楽を聴きます。",
    explanation: "「〜を聴く」は listen to 〜 でセット！listen に耳を向ける方向 to をつけます。",
    spokenSentence: "I listen to music.",
  },
  {
    id: 20,
    kind: "standard",
    category: "動詞＋前置詞",
    badgeTone: "ochre",
    dialogueBefore: "A: What are you reading?",
    speaker: "B:",
    before: "It's a book ",
    after: " Japanese history.",
    answer: "about",
    choices: ["about", "with", "at", "from"],
    ja: "A：何を読んでいるの？　B：日本の歴史についての本だよ。",
    explanation: "「〜について（の本・話）」は about を使います（a book about 〜 / talk about 〜）。",
    spokenSentence: "It's a book about Japanese history.",
  },

  // ===========================================================================
  // B. ビジュアル図解クイズ（12問：id 21〜32）
  // ===========================================================================
  {
    id: 21,
    kind: "visual",
    category: "図解・位置",
    badgeTone: "emerald",
    sceneKey: "ball-in-box",
    sceneCaption: "ボールは箱のどこにある？",
    before: "The ball is ",
    after: " the box.",
    answer: "in",
    choices: ["in", "on", "under", "by"],
    ja: "ボールは箱の中にあります。",
    explanation: "枠や空間の「中に」すっぽり入っているイメージが in です。",
    spokenSentence: "The ball is in the box.",
  },
  {
    id: 22,
    kind: "visual",
    category: "図解・位置",
    badgeTone: "emerald",
    sceneKey: "book-on-desk",
    sceneCaption: "本は机のどこにある？",
    before: "The book is ",
    after: " the desk.",
    answer: "on",
    choices: ["on", "in", "under", "near"],
    ja: "本は机の上にあります。",
    explanation: "表面にぴったりくっついて「上に」あるイメージが on です。",
    spokenSentence: "The book is on the desk.",
  },
  {
    id: 23,
    kind: "visual",
    category: "図解・位置",
    badgeTone: "emerald",
    sceneKey: "cat-under-table",
    sceneCaption: "猫はテーブルのどこにいる？",
    before: "The cat is ",
    after: " the table.",
    answer: "under",
    choices: ["under", "on", "in", "to"],
    ja: "猫はテーブルの下にいます。",
    explanation: "何かの真下・下側にある位置関係は under で表します。",
    spokenSentence: "The cat is under the table.",
  },
  {
    id: 24,
    kind: "visual",
    category: "図解・位置",
    badgeTone: "emerald",
    sceneKey: "tree-near-house",
    sceneCaption: "大きな木は家のどこにある？",
    before: "The big tree is ",
    after: " the house.",
    answer: "near",
    choices: ["near", "in", "on", "under"],
    ja: "その大きな木は家の近くにあります。",
    explanation: "ある場所の「近くに」あるときは near を使います。",
    spokenSentence: "The big tree is near the house.",
  },
  {
    id: 25,
    kind: "visual",
    category: "図解・位置",
    badgeTone: "emerald",
    sceneKey: "chair-by-window",
    sceneCaption: "イスは窓のどこにある？",
    before: "The chair is ",
    after: " the window.",
    answer: "by",
    choices: ["by", "in", "on", "under"],
    ja: "そのイスは窓のそばにあります。",
    explanation: "「〜のすぐそばに」は by を使います（by the window＝窓辺に・窓のそばに）。",
    spokenSentence: "The chair is by the window.",
  },
  {
    id: 26,
    kind: "visual",
    category: "図解・方向",
    badgeTone: "violet",
    sceneKey: "walk-to-school",
    sceneCaption: "矢印の向きに注目！",
    before: "Ken walks ",
    after: " school every day.",
    answer: "to",
    choices: ["to", "from", "at", "with"],
    ja: "ケンは毎日学校へ歩いて行きます。",
    explanation: "目的地へ向かう矢印（→）のイメージが to です（go to / walk to）。",
    spokenSentence: "Ken walks to school every day.",
  },
  {
    id: 27,
    kind: "visual",
    category: "図解・起点",
    badgeTone: "violet",
    sceneKey: "from-station",
    sceneCaption: "スタート地点（駅）から離れる矢印に注目！",
    before: "I walk home ",
    after: " the station.",
    answer: "from",
    choices: ["from", "to", "in", "on"],
    ja: "私は駅から歩いて帰ります。",
    explanation: "スタート地点から離れていく矢印のイメージが from（〜から）です。",
    spokenSentence: "I walk home from the station.",
  },
  {
    id: 28,
    kind: "visual",
    category: "図解・時",
    badgeTone: "blue",
    sceneKey: "clock-at-seven",
    sceneCaption: "時計の針が示す「点」の時刻！",
    before: "I eat breakfast ",
    after: " seven.",
    answer: "at",
    choices: ["at", "on", "in", "by"],
    ja: "私は7時に朝食を食べます。",
    explanation: "時計の針が指すピンポイントの時刻には at を使います。",
    spokenSentence: "I eat breakfast at seven.",
  },
  {
    id: 29,
    kind: "visual",
    category: "図解・時",
    badgeTone: "blue",
    sceneKey: "calendar-on-sunday",
    sceneCaption: "カレンダーの「1日・曜日」に注目！",
    before: "I visit my grandmother ",
    after: " Sunday.",
    answer: "on",
    choices: ["on", "in", "at", "to"],
    ja: "私は日曜日に祖母を訪ねます。",
    explanation: "カレンダーの特定の曜日や1日には on を使います。",
    spokenSentence: "I visit my grandmother on Sunday.",
  },
  {
    id: 30,
    kind: "visual",
    category: "図解・時",
    badgeTone: "blue",
    sceneKey: "calendar-in-august",
    sceneCaption: "カレンダーの「月まるごと」の枠に注目！",
    before: "We go to Okinawa ",
    after: " August.",
    answer: "in",
    choices: ["in", "on", "at", "for"],
    ja: "私たちは8月に沖縄へ行きます。",
    explanation: "1か月まるごと・季節・年のような大きな枠の中には in を使います。",
    spokenSentence: "We go to Okinawa in August.",
  },
  {
    id: 31,
    kind: "visual",
    category: "図解・手段",
    badgeTone: "violet",
    sceneKey: "go-by-bus",
    sceneCaption: "通学の交通手段は？",
    before: "Yuki goes to school ",
    after: " bus.",
    answer: "by",
    choices: ["by", "in", "with", "for"],
    ja: "ユキはバスで学校へ行きます。",
    explanation: "乗り物の手段は by bus / by train / by subway のように by を使います。",
    spokenSentence: "Yuki goes to school by bus.",
  },
  {
    id: 32,
    kind: "visual",
    category: "図解・時",
    badgeTone: "blue",
    sceneKey: "timeline-before-eight",
    sceneCaption: "タイムラインで8時より「前」に注目！",
    before: "I leave home ",
    after: " eight.",
    answer: "before",
    choices: ["before", "after", "under", "of"],
    ja: "私は8時より前に家を出ます。",
    explanation: "ある時刻より前を表すときは before を使います（反対は after）。",
    spokenSentence: "I leave home before eight.",
  },

  // ===========================================================================
  // C. ダブル空欄・2スロットはめ込み（10問：id 33〜42）
  // ===========================================================================
  {
    id: 33,
    kind: "double",
    category: "ダブル空欄（時）",
    badgeTone: "ochre",
    part1: "We have math ",
    part2: " nine ",
    part3: " ten.",
    answers: ["from", "to"],
    choices: ["from", "to", "at", "on"],
    ja: "私たちは9時から10時まで数学の授業があります。",
    explanation: "「AからBまで」は from A to B の鉄板コンビです。",
    spokenSentence: "We have math from nine to ten.",
  },
  {
    id: 34,
    kind: "double",
    category: "ダブル空欄（方向＋手段）",
    badgeTone: "ochre",
    part1: "I go ",
    part2: " school ",
    part3: " bus.",
    answers: ["to", "by"],
    choices: ["to", "by", "in", "with"],
    ja: "私はバスで学校へ行きます。",
    explanation: "目的地「学校へ」が to、交通手段「バスで」が by です。",
    spokenSentence: "I go to school by bus.",
  },
  {
    id: 35,
    kind: "double",
    category: "ダブル空欄（相手＋曜日）",
    badgeTone: "ochre",
    part1: "Ken plays soccer ",
    part2: " his friends ",
    part3: " Sunday.",
    answers: ["with", "on"],
    choices: ["with", "on", "at", "for"],
    ja: "ケンは日曜日に友だちとサッカーをします。",
    explanation: "「友だちと一緒に」は with、「日曜日に」は曜日なので on です。",
    spokenSentence: "Ken plays soccer with his friends on Sunday.",
  },
  {
    id: 36,
    kind: "double",
    category: "ダブル空欄（動詞＋時間帯）",
    badgeTone: "ochre",
    part1: "I listen ",
    part2: " music ",
    part3: " the evening.",
    answers: ["to", "in"],
    choices: ["to", "in", "at", "on"],
    ja: "私は夕方に音楽を聴きます。",
    explanation: "listen to music（音楽を聴く）＋ in the evening（夕方に）の定番組み合わせです。",
    spokenSentence: "I listen to music in the evening.",
  },
  {
    id: 37,
    kind: "double",
    category: "ダブル空欄（時刻＋時間帯）",
    badgeTone: "ochre",
    part1: "She gets up ",
    part2: " six ",
    part3: " the morning.",
    answers: ["at", "in"],
    choices: ["at", "in", "on", "to"],
    ja: "彼女は朝6時に起きます。",
    explanation: "時刻の「6時に」は at six、時間帯の「朝に」は in the morning です。",
    spokenSentence: "She gets up at six in the morning.",
  },
  {
    id: 38,
    kind: "double",
    category: "ダブル空欄（動詞＋位置）",
    badgeTone: "ochre",
    part1: "Look ",
    part2: " the dog ",
    part3: " the table.",
    answers: ["at", "under"],
    choices: ["at", "under", "on", "to"],
    ja: "テーブルの下にいる犬を見てください。",
    explanation: "「〜を見る」は look at 〜、「テーブルの下に」は under the table です。",
    spokenSentence: "Look at the dog under the table.",
  },
  {
    id: 39,
    kind: "double",
    category: "ダブル空欄（対象＋特定の日）",
    badgeTone: "ochre",
    part1: "This is a present ",
    part2: " my mother ",
    part3: " her birthday.",
    answers: ["for", "on"],
    choices: ["for", "on", "at", "in"],
    ja: "これは母の誕生日に贈る、母へのプレゼントです。",
    explanation: "「母のための」は for、「誕生日に」は特定の1日なので on を使います。",
    spokenSentence: "This is a present for my mother on her birthday.",
  },
  {
    id: 40,
    kind: "double",
    category: "ダブル空欄（話題＋相手）",
    badgeTone: "ochre",
    part1: "I talk ",
    part2: " movies ",
    part3: " my sister.",
    answers: ["about", "with"],
    choices: ["about", "with", "of", "by"],
    ja: "私は妹と映画について話します。",
    explanation: "「〜について話す」は talk about 〜、「〜と一緒に話す」は talk with 〜 です。",
    spokenSentence: "I talk about movies with my sister.",
  },
  {
    id: 41,
    kind: "double",
    category: "ダブル空欄（出身＋場所）",
    badgeTone: "ochre",
    part1: "My uncle comes ",
    part2: " America, and he lives ",
    part3: " Osaka.",
    answers: ["from", "in"],
    choices: ["from", "in", "to", "on"],
    ja: "おじはアメリカ出身で、大阪に住んでいます。",
    explanation: "「〜出身」は come from 〜、「大阪（広い都市）に住む」は live in 〜 です。",
    spokenSentence: "My uncle comes from America, and he lives in Osaka.",
  },
  {
    id: 42,
    kind: "double",
    category: "ダブル空欄（時＋相手）",
    badgeTone: "ochre",
    part1: "I play basketball ",
    part2: " school ",
    part3: " my friends.",
    answers: ["after", "with"],
    choices: ["after", "with", "before", "by"],
    ja: "私は放課後に友だちとバスケットボールをします。",
    explanation: "「放課後に」は after school、「友だちと」は with my friends です。",
    spokenSentence: "I play basketball after school with my friends.",
  },

  // ===========================================================================
  // D. 2文共通コアイメージ問題（8問：id 43〜50）
  // ===========================================================================
  {
    id: 43,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "The cat is ",
      after: " the box.",
      ja: "その猫は箱の中にいます。",
    },
    sentenceB: {
      before: "My birthday is ",
      after: " July.",
      ja: "私の誕生日は7月です。",
    },
    answer: "in",
    choices: ["in", "on", "at", "to"],
    explanation: "箱の「中」も、7月という大きな枠の「中」も、どちらもコアイメージは in です！",
    spokenSentence: "The cat is in the box. My birthday is in July.",
  },
  {
    id: 44,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "The notebook is ",
      after: " the desk.",
      ja: "ノートは机の上にあります。",
    },
    sentenceB: {
      before: "I play tennis ",
      after: " Saturday.",
      ja: "私は土曜日にテニスをします。",
    },
    answer: "on",
    choices: ["on", "in", "at", "under"],
    explanation: "机の面に接する「on the desk」と、曜日の「on Saturday」はどちらも on です。",
    spokenSentence: "The notebook is on the desk. I play tennis on Saturday.",
  },
  {
    id: 45,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "I eat breakfast ",
      after: " seven.",
      ja: "私は7時に朝食を食べます。",
    },
    sentenceB: {
      before: "Look ",
      after: " that tall building.",
      ja: "あの高い建物を見てください。",
    },
    answer: "at",
    choices: ["at", "in", "on", "to"],
    explanation: "時刻の1点（at seven）も、視線を1点に向ける（look at）も、どちらも「点」の at です。",
    spokenSentence: "I eat breakfast at seven. Look at that tall building.",
  },
  {
    id: 46,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "I walk ",
      after: " the park every morning.",
      ja: "私は毎朝公園へ歩いて行きます。",
    },
    sentenceB: {
      before: "I often listen ",
      after: " pop music.",
      ja: "私はよくポップミュージックを聴きます。",
    },
    answer: "to",
    choices: ["to", "at", "for", "from"],
    explanation: "公園へ「向かう（walk to）」も、音楽に耳を「向ける（listen to）」も、矢印の to です。",
    spokenSentence: "I walk to the park every morning. I often listen to pop music.",
  },
  {
    id: 47,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "My father goes to work ",
      after: " train.",
      ja: "父は電車で仕事に行きます。",
    },
    sentenceB: {
      before: "The desk is ",
      after: " the window.",
      ja: "その机は窓のそばにあります。",
    },
    answer: "by",
    choices: ["by", "on", "with", "in"],
    explanation: "交通手段（by train）と、すぐそば（by the window）の2つは中1で必須の by の用法です。",
    spokenSentence: "My father goes to work by train. The desk is by the window.",
  },
  {
    id: 48,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "Ms. Green is ",
      after: " Australia.",
      ja: "グリーン先生はオーストラリア出身です。",
    },
    sentenceB: {
      before: "The shop is open ",
      after: " ten to six.",
      ja: "その店は10時から6時まで開いています。",
    },
    answer: "from",
    choices: ["from", "to", "of", "for"],
    explanation: "出身（be from）も、開始時刻（from ten to six）も「出発点（〜から）」の from です。",
    spokenSentence: "Ms. Green is from Australia. The shop is open from ten to six.",
  },
  {
    id: 49,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "This is a picture ",
      after: " Mt. Fuji.",
      ja: "これは富士山の写真です。",
    },
    sentenceB: {
      before: "I am a member ",
      after: " the soccer club.",
      ja: "私はサッカー部の一員です。",
    },
    answer: "of",
    choices: ["of", "for", "about", "with"],
    explanation: "「〜の写真（a picture of）」「〜のメンバー（a member of）」はどちらも所属・関連の of です。",
    spokenSentence: "This is a picture of Mt. Fuji. I am a member of the soccer club.",
  },
  {
    id: 50,
    kind: "common",
    category: "2文共通イメージ",
    badgeTone: "violet",
    sentenceA: {
      before: "I live ",
      after: " my family in Tokyo.",
      ja: "私は東京で家族と一緒に住んでいます。",
    },
    sentenceB: {
      before: "I want to talk ",
      after: " our English teacher.",
      ja: "私は英語の先生と話したいです。",
    },
    answer: "with",
    choices: ["with", "about", "by", "of"],
    explanation: "「家族と一緒に（live with）」「先生と話す（talk with）」はどちらも相手と一緒の with です。",
    spokenSentence: "I live with my family in Tokyo. I want to talk with our English teacher.",
  },
];

export const PREPOSITION_RULE_GROUPS = [
  {
    title: "1. 時を表す前置詞",
    rows: [
      { prep: "at", meaning: "時刻・ピンポイント", example: "at 7:00 / at noon / at night" },
      { prep: "on", meaning: "曜日・日付・特定の日", example: "on Sunday / on May 5 / on my birthday" },
      { prep: "in", meaning: "月・季節・年・時間帯", example: "in April / in summer / in the morning" },
      { prep: "before / after", meaning: "〜の前に / 〜の後に", example: "before dinner / after school" },
      { prep: "from A to B", meaning: "AからBまで", example: "from nine to ten" },
    ],
  },
  {
    title: "2. 場所・位置を表す前置詞",
    rows: [
      { prep: "in", meaning: "〜の中に・広い地域", example: "in the box / in Hokkaido / in Tokyo" },
      { prep: "on", meaning: "〜の上に（接触）", example: "on the desk / on the wall" },
      { prep: "under", meaning: "〜の下に", example: "under the table / under the tree" },
      { prep: "at", meaning: "地点・施設で", example: "at school / at home / at the station" },
      { prep: "near / by", meaning: "〜の近くに / すぐそばに", example: "near the house / by the window" },
    ],
  },
  {
    title: "3. 方向・手段・相手・関連",
    rows: [
      { prep: "to", meaning: "〜へ（到達・方向）", example: "go to school / walk to the park" },
      { prep: "from", meaning: "〜から・〜出身", example: "be from Canada / walk from the station" },
      { prep: "with", meaning: "〜と一緒に", example: "play soccer with Ken / live with my family" },
      { prep: "by", meaning: "〜で（交通手段）", example: "by bus / by train / by bike" },
      { prep: "for", meaning: "〜のために", example: "a present for you / This cake is for you." },
      { prep: "of / about", meaning: "〜の / 〜について", example: "a picture of Mt. Fuji / a book about history" },
    ],
  },
  {
    title: "4. 動詞＋前置詞の定番セット",
    rows: [
      { prep: "listen to ~", meaning: "〜を聴く", example: "I listen to music." },
      { prep: "look at ~", meaning: "〜を見る", example: "Look at the dog." },
      { prep: "talk about ~", meaning: "〜について話す", example: "talk about movies" },
      { prep: "talk with ~", meaning: "〜と話す", example: "talk with my sister" },
    ],
  },
] as const;
