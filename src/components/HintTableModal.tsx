"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { PRONOUN_TABLE_ROWS } from "@/data/pronouns";
import type { HintKind } from "@/types/drill";

interface HintTableModalProps {
  open: boolean;
  kind: HintKind;
  onClose: () => void;
}

const COMPARISON_CHANGE_ROWS = [
  { rule: "基本（短い語）", base: "tall / fast", comp: "taller / faster", sup: "the tallest / fastest" },
  { rule: "語尾が e", base: "large / nice", comp: "larger / nicer", sup: "the largest / nicest" },
  { rule: "短母音＋子音字", base: "hot / big", comp: "hotter / bigger", sup: "the hottest / biggest" },
  { rule: "子音字＋y", base: "easy / happy", comp: "easier / happier", sup: "the easiest / happiest" },
  { rule: "長い語（more / most）", base: "famous / popular", comp: "more famous", sup: "the most famous" },
  { rule: "不規則①（良い・上手に）", base: "good / well", comp: "better", sup: "the best" },
  { rule: "不規則②（悪い）", base: "bad", comp: "worse", sup: "the worst" },
  { rule: "不規則③（多い）", base: "many / much", comp: "more", sup: "the most" },
];

const J1_GRAMMAR_ROWS = [
  {
    unit: "be動詞（現在・過去）",
    form: "am / is / are → was / were",
    point: "主語に合わせて変化（I→am/was、複数→are/were）",
  },
  {
    unit: "一般動詞・三単現",
    form: "plays / watches / studies / has",
    point: "Does・doesn't の後ろは必ず動詞の原形",
  },
  {
    unit: "現在進行形",
    form: "be動詞 + 動詞-ing",
    point: "Look! / now が目印（write→writing, run→running）",
  },
  {
    unit: "助動詞 can",
    form: "can / can't + 動詞の原形",
    point: "主語が三人称単数でも動詞に s をつけない",
  },
  {
    unit: "命令文・Let's",
    form: "動詞の原形〜 / Don't〜 / Let's〜",
    point: "be動詞の命令文は Be quiet. のように Be で始める",
  },
  {
    unit: "疑問詞",
    form: "What / Who / Where / When / Whose / Which / How many",
    point: "返答の内容（人・場所・時刻・所有・数）から選ぶ",
  },
  {
    unit: "前置詞（時・手段）",
    form: "at 時刻 / on 曜日・日付 / in 月・季節 / by 乗り物",
    point: "on Tuesday morning のように曜日が入ると on",
  },
  {
    unit: "過去形（規則・不規則）",
    form: "visited / studied / went / ate / saw / bought",
    point: "Did・didn't の後ろは必ず動詞の原形",
  },
];

const PREFECTURAL_Q2_ROWS = [
  {
    unit: "分詞の後置修飾",
    form: "名詞 + -ing（〜している） / 過去分詞（〜された）",
    point: "後ろに by 〜 があれば過去分詞。文全体の動詞が別にあるか確認",
  },
  {
    unit: "現在完了・進行形",
    form: "have + 過去分詞 / have been + -ing",
    point: "just・already・yet（完了）/ ever（経験）/ for・since（継続）",
  },
  {
    unit: "不定詞・動名詞",
    form: "want / ask / tell + 人 + to V｜前置詞 + -ing",
    point: "look forward to -ing / enjoy・finish・stop + -ing に注意",
  },
  {
    unit: "関係代名詞",
    form: "人 → who / モノ → which・that",
    point: "主格の後ろの動詞は先行詞（単数・複数）に合わせて変化",
  },
  {
    unit: "仮定法過去",
    form: "If S + 過去形, S + would/could + 原形｜I wish S + 過去形",
    point: "現在の事実と反対の仮定。if節の中に would / will は置かない",
  },
  {
    unit: "受動態・間接疑問文",
    form: "be動詞 + 過去分詞｜疑問詞 + 主語 + 動詞",
    point: "Do you know why she is 〜? のように普通の語順にする",
  },
  {
    unit: "比較・重要熟語",
    form: "one of the 最上級 + 複数形｜as 原級 as",
    point: "be interested in / be famous for / take care of / make O 形容詞",
  },
];

const BE_VERB_ROWS = [
  {
    subject: "I（私）",
    affirm: "am",
    neg: "am not ('m not)",
    quest: "Am I 〜?",
  },
  {
    subject: "you（あなた・あなたたち）",
    affirm: "are",
    neg: "aren't (are not)",
    quest: "Are you 〜?",
  },
  {
    subject: "単数（he / she / it / this / that / 1人・1つ）",
    affirm: "is",
    neg: "isn't (is not)",
    quest: "Is he / this 〜?",
  },
  {
    subject: "複数（we / they / these / those / 2人以上）",
    affirm: "are",
    neg: "aren't (are not)",
    quest: "Are they / these 〜?",
  },
];

export function HintTableModal({ open, kind, onClose }: HintTableModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const modalTitle =
    kind === "be-verb"
      ? "be動詞（am / is / are）使い分け早見表"
      : kind === "j1-grammar"
        ? "中1英文法・語彙まとめ表"
        : kind === "prefectural-q2"
          ? "県立入試 大問２攻略ポイント表"
          : kind === "comparison"
            ? "比較の変化・トラップ対策表"
            : "人称代名詞の変化表";

  const modalSubtitle =
    kind === "be-verb"
      ? "主語が「I」「you」「単数」「複数」のどれかで一瞬で見分けよう"
      : kind === "j1-grammar"
        ? "中1の重要文法と英検大問1で狙われやすいポイントを確認しよう"
        : kind === "prefectural-q2"
          ? "下野模試・県立入試の4択空所補充で最頻出の文法と文脈チェック法を確認しよう"
          : kind === "comparison"
            ? "原級・比較級・最上級の形と in / of / than の使い分けを確認しよう"
            : "主格・所有格・目的格・所有代名詞の形と意味を確認しよう";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hint-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            className="modal-dialog"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
          >
            <div className="modal-header">
              <div>
                <h2 id="hint-modal-title" className="modal-title">
                  {modalTitle}
                </h2>
                <p className="modal-subtitle">{modalSubtitle}</p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="閉じる"
                onClick={onClose}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              {kind === "be-verb" ? (
                <>
                  <div className="table-wrap">
                    <table className="pronoun-table">
                      <thead>
                        <tr>
                          <th>主語のタイプ</th>
                          <th>肯定文</th>
                          <th>否定文</th>
                          <th>疑問文</th>
                        </tr>
                      </thead>
                      <tbody>
                        {BE_VERB_ROWS.map((row) => (
                          <tr key={row.subject}>
                            <td>{row.subject}</td>
                            <td>{row.affirm}</td>
                            <td>{row.neg}</td>
                            <td>{row.quest}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="tips-box">
                    <p className="tips-box-title">中1が引っかかりやすい主語トラップ</p>
                    <ul>
                      <li>
                        <strong>Tom and I → are</strong>：直前に I があっても「2人（複数）」なので am ではなく <strong>are</strong>！
                      </li>
                      <li>
                        <strong>your dog / your father → is</strong>：your に引っ張られず、後ろの名詞が1つ（単数）なら <strong>is</strong>！
                      </li>
                      <li>
                        <strong>This / That → is、These / Those → are</strong>：複数形の指示語（These / Those）に注意！
                      </li>
                      <li>
                        <strong>What / Where / How old の後ろを見る</strong>：<code>Where are my keys?</code>（複数）と <code>How old is your sister?</code>（単数）のように、後ろの主語で決まります。
                      </li>
                    </ul>
                  </div>
                </>
              ) : kind === "j1-grammar" ? (
                <>
                  <div className="table-wrap">
                    <table className="pronoun-table">
                      <thead>
                        <tr>
                          <th>単元</th>
                          <th>基本の形</th>
                          <th>最重要ポイント</th>
                        </tr>
                      </thead>
                      <tbody>
                        {J1_GRAMMAR_ROWS.map((row) => (
                          <tr key={row.unit}>
                            <td>{row.unit}</td>
                            <td>{row.form}</td>
                            <td>{row.point}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="tips-box">
                    <p className="tips-box-title">英検大問1スタイルを解くコツ</p>
                    <ul>
                      <li>
                        <strong>まず「時を表す語」を探す</strong>：<code>now / Look!</code> → 進行形、<code>every day / usually</code> → 現在形、<code>yesterday / last 〜</code> → 過去形。
                      </li>
                      <li>
                        <strong>助動詞・疑問文・否定文の後ろは原形</strong>：<code>Does / doesn&apos;t / Did / didn&apos;t / can / Let&apos;s</code> の後ろに <code>-s</code> や過去形はつけない。
                      </li>
                      <li>
                        <strong>会話文は返答（Bのセリフ）が最大のヒント</strong>：<code>Yes, I do.</code> なら <code>Do</code>、<code>It&apos;s mine.</code> なら <code>Whose</code>、<code>By bus.</code> なら <code>How</code>。
                      </li>
                      <li>
                        <strong>語彙問題は前後の名詞・動詞のペアで判断</strong>：<code>listen to music</code>、<code>look at 〜</code>、<code>good at 〜</code>、<code>a lot of 〜</code> などの定番表現を覚えよう。
                      </li>
                    </ul>
                  </div>
                </>
              ) : kind === "prefectural-q2" ? (
                <>
                  <div className="table-wrap">
                    <table className="pronoun-table">
                      <thead>
                        <tr>
                          <th>頻出単元</th>
                          <th>基本の形</th>
                          <th>入試で見抜くポイント</th>
                        </tr>
                      </thead>
                      <tbody>
                        {PREFECTURAL_Q2_ROWS.map((row) => (
                          <tr key={row.unit}>
                            <td>{row.unit}</td>
                            <td>{row.form}</td>
                            <td>{row.point}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="tips-box">
                    <p className="tips-box-title">大問２（文脈4択）を確実に取る3ステップ</p>
                    <ul>
                      <li>
                        <strong>まず選択肢の形を見る</strong>：同じ動詞の変化形（<code>sing / sang / singing / to sing</code>）なら文法問題、意味の違う4語なら文脈語彙問題！
                      </li>
                      <li>
                        <strong>空欄の前後2〜3語をチェック</strong>：<code>for / at / in</code> の直後なら <code>-ing</code>、<code>want / ask / tell + 人</code> の後ろなら <code>to V</code>、<code>If ... could / would</code> なら仮定法過去。
                      </li>
                      <li>
                        <strong>文脈語彙は「もう1つの文」がヒント</strong>：2文セットの因果関係（<code>because / so</code>）や逆接（<code>However</code>）に注目すると答えが1つに絞れます。
                      </li>
                    </ul>
                  </div>
                </>
              ) : kind === "comparison" ? (
                <>
                  <div className="table-wrap">
                    <table className="pronoun-table">
                      <thead>
                        <tr>
                          <th>変化パターン</th>
                          <th>
                            原級<small>as 〜 as</small>
                          </th>
                          <th>
                            比較級<small>〜 than</small>
                          </th>
                          <th>
                            最上級<small>in / of</small>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {COMPARISON_CHANGE_ROWS.map((row) => (
                          <tr key={row.rule}>
                            <td>{row.rule}</td>
                            <td>{row.base}</td>
                            <td>{row.comp}</td>
                            <td>{row.sup}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="tips-box">
                    <p className="tips-box-title">テストで引っかかりやすいトラップ対策</p>
                    <ul>
                      <li>
                        <strong>in と of の見分け</strong>：後ろが場所・単数の集団（<code>in Japan</code>, <code>in our class</code>, <code>in your family</code>）なら <strong>in</strong>。後ろが数・複数・all（<code>of the three</code>, <code>of all</code>）なら <strong>of</strong>。
                      </li>
                      <li>
                        <strong>as 〜 as の中は必ず原級</strong>：taller や more 〜 を入れない（<code>as tall as</code> / <code>not as long as</code>）。
                      </li>
                      <li>
                        <strong>比較級の強調は much</strong>：「ずっと大きい」は <code>very larger</code> ではなく <strong><code>much larger</code></strong>。
                      </li>
                      <li>
                        <strong>like A better than B / like A the best</strong>：「より好き・一番好き」は more / most ではなく <strong>better / best</strong>。
                      </li>
                    </ul>
                  </div>
                </>
              ) : (
                <>
                  <div className="table-wrap">
                    <table className="pronoun-table">
                      <thead>
                        <tr>
                          <th>意味</th>
                          <th>
                            主格<small>〜は・〜が</small>
                          </th>
                          <th>
                            所有格<small>〜の</small>
                          </th>
                          <th>
                            目的格<small>〜を・〜に</small>
                          </th>
                          <th>
                            所有代名詞<small>〜のもの</small>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {PRONOUN_TABLE_ROWS.map((row) => (
                          <tr key={row.meaning}>
                            <td>{row.meaning}</td>
                            <td>{row.subject}</td>
                            <td>{row.possessive}</td>
                            <td>{row.object}</td>
                            <td style={row.possessivePronoun ? undefined : { color: "#94a3b8" }}>
                              {row.possessivePronoun ?? "なし"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="tips-box">
                    <p className="tips-box-title">見分け方のワンポイント</p>
                    <ul>
                      <li>
                        <strong>主格</strong>：文の主語（動詞の前）に置く。文頭は大文字（I はいつでも大文字）。
                      </li>
                      <li>
                        <strong>所有格</strong>：うしろに必ず名詞（book, dog, name など）が続く。
                      </li>
                      <li>
                        <strong>目的格</strong>：動詞や前置詞（with, for, to など）のうしろに置く。
                      </li>
                      <li>
                        <strong>所有代名詞</strong>：「所有格＋名詞」を1語で表す（うしろに名詞は置かない）。
                      </li>
                    </ul>
                  </div>
                </>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-ink"
                style={{ padding: "10px 22px", fontSize: "13.5px" }}
                onClick={onClose}
              >
                閉じる
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
