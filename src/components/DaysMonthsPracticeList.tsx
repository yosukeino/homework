"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Music,
  Play,
  Square,
  Volume2,
} from "lucide-react";
import {
  DAYS_MONTHS_ITEMS,
  RHYTHM_CHANT_BLOCKS,
  type DayMonthKind,
  type RhythmChantBlock,
} from "@/data/daysMonths";
import { playDaysMonthsAudio, stopSpeech } from "@/lib/speech";

type FilterKind = "all" | DayMonthKind;

export function DaysMonthsPracticeList() {
  const [filter, setFilter] = useState<FilterKind>("all");
  const [hideSpelling, setHideSpelling] = useState(false);
  const [revealedSlugs, setRevealedSlugs] = useState<Set<string>>(new Set());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [autoChainKind, setAutoChainKind] = useState<DayMonthKind | null>(null);
  const autoChainActiveRef = useRef(false);

  useEffect(() => {
    return () => {
      autoChainActiveRef.current = false;
      stopSpeech();
    };
  }, []);

  const stopAll = useCallback(() => {
    autoChainActiveRef.current = false;
    setAutoChainKind(null);
    setPlayingId(null);
    stopSpeech();
  }, []);

  const playSingleChant = useCallback((block: RhythmChantBlock) => {
    autoChainActiveRef.current = false;
    setAutoChainKind(null);
    setPlayingId(block.slug);
    playDaysMonthsAudio(block.slug, block.spokenText, {
      onEnd: () => setPlayingId((cur) => (cur === block.slug ? null : cur)),
    });
  }, []);

  const playChain = useCallback(
    (kind: DayMonthKind) => {
      if (autoChainKind === kind) {
        stopAll();
        return;
      }
      const list = RHYTHM_CHANT_BLOCKS.filter((b) => b.kind === kind);
      if (list.length === 0) return;

      autoChainActiveRef.current = true;
      setAutoChainKind(kind);

      const playAt = (index: number) => {
        if (!autoChainActiveRef.current || index >= list.length) {
          autoChainActiveRef.current = false;
          setAutoChainKind(null);
          setPlayingId(null);
          return;
        }
        const block = list[index];
        setPlayingId(block.slug);
        playDaysMonthsAudio(block.slug, block.spokenText, {
          onEnd: () => {
            if (!autoChainActiveRef.current) return;
            setTimeout(() => playAt(index + 1), 350);
          },
        });
      };

      playAt(0);
    },
    [autoChainKind, stopAll]
  );

  const playSingleWord = useCallback((slug: string, word: string) => {
    autoChainActiveRef.current = false;
    setAutoChainKind(null);
    setPlayingId(slug);
    playDaysMonthsAudio(slug, word, {
      onEnd: () => setPlayingId((cur) => (cur === slug ? null : cur)),
    });
  }, []);

  const toggleReveal = (slug: string) => {
    setRevealedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const monthChants = useMemo(
    () => RHYTHM_CHANT_BLOCKS.filter((b) => b.kind === "month"),
    []
  );
  const dayChants = useMemo(
    () => RHYTHM_CHANT_BLOCKS.filter((b) => b.kind === "day"),
    []
  );

  const filteredItems = useMemo(() => {
    if (filter === "all") return DAYS_MONTHS_ITEMS;
    return DAYS_MONTHS_ITEMS.filter((item) => item.kind === filter);
  }, [filter]);

  return (
    <main className="app-shell mypage-shell">
      <header className="top-strip">
        <div className="top-strip-left">
          <Link
            href="/drills/days-months"
            className="ghost-toggle"
            style={{ textDecoration: "none" }}
          >
            <ArrowLeft size={14} />
            <span>ドリルへ戻る</span>
          </Link>
        </div>

        <Link
          href="/drills/days-months"
          className="btn-primary"
          style={{ textDecoration: "none", padding: "7px 14px", fontSize: 12.5 }}
        >
          <span>10問連続テストに挑戦</span>
          <ArrowRight size={14} />
        </Link>
      </header>

      <section className="sheet mypage-sheet">
        <div className="eyebrow font-en">DAYS &amp; MONTHS / RHYTHM STUDY SHEET</div>
        <h1 className="mypage-name" style={{ marginTop: 4 }}>
          曜日・月 リズム暗記＆スペル一覧シート
        </h1>
        <p className="mypage-hero-sub">
          まずは3か月ずつのリズム音声を聴きながら口に出して覚えよう！下のスペル一覧は「スペルを隠す」で暗記チェックにも使えます。
        </p>

        {/* ================= 1. 月の3か月リズム暗記 ================= */}
        <div className="mypage-section">
          <div className="mypage-section-head">
            <h2 className="mypage-section-title">
              <Music size={16} color="var(--brand)" />
              <span>月（1月〜12月）3か月ごとのリズム暗記</span>
            </h2>

            <button
              type="button"
              className={`ghost-toggle${autoChainKind === "month" ? " is-active-toggle" : ""}`}
              onClick={() => playChain("month")}
            >
              {autoChainKind === "month" ? <Square size={13} /> : <Play size={13} />}
              <span>
                {autoChainKind === "month" ? "連続再生を止める" : "1月〜12月を連続再生"}
              </span>
            </button>
          </div>

          <div className="dm-chant-grid">
            {monthChants.map((block) => {
              const isPlaying = playingId === block.slug;
              return (
                <button
                  key={block.id}
                  type="button"
                  className={`dm-chant-card${isPlaying ? " is-playing" : ""}`}
                  onClick={() => playSingleChant(block)}
                >
                  <div className="dm-chant-card-head">
                    <span className="dm-chant-card-title">{block.title}</span>
                    <span className="dm-chant-play-badge">
                      <Volume2 size={13} />
                      <span>{isPlaying ? "再生中" : "聴く"}</span>
                    </span>
                  </div>
                  <div className="dm-chant-card-sub">{block.subtitle}</div>
                  <div className="dm-chant-beats">
                    {block.words.map((w, i) => (
                      <div key={w} className="dm-chant-beat">
                        <span className="dm-chant-beat-ja">{block.jaLabels[i]}</span>
                        <strong className="dm-chant-beat-en font-en">{w}</strong>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= 2. 曜日のリズム暗記 ================= */}
        <div className="mypage-section">
          <div className="mypage-section-head">
            <h2 className="mypage-section-title">
              <Music size={16} color="var(--ochre)" />
              <span>曜日（日曜〜土曜）リズム暗記</span>
            </h2>

            <button
              type="button"
              className={`ghost-toggle${autoChainKind === "day" ? " is-active-toggle" : ""}`}
              onClick={() => playChain("day")}
            >
              {autoChainKind === "day" ? <Square size={13} /> : <Play size={13} />}
              <span>
                {autoChainKind === "day" ? "連続再生を止める" : "日曜〜土曜を連続再生"}
              </span>
            </button>
          </div>

          <div className="dm-chant-grid">
            {dayChants.map((block) => {
              const isPlaying = playingId === block.slug;
              return (
                <button
                  key={block.id}
                  type="button"
                  className={`dm-chant-card is-day${isPlaying ? " is-playing" : ""}`}
                  onClick={() => playSingleChant(block)}
                >
                  <div className="dm-chant-card-head">
                    <span className="dm-chant-card-title">{block.title}</span>
                    <span className="dm-chant-play-badge">
                      <Volume2 size={13} />
                      <span>{isPlaying ? "再生中" : "聴く"}</span>
                    </span>
                  </div>
                  <div className="dm-chant-card-sub">{block.subtitle}</div>
                  <div className="dm-chant-beats">
                    {block.words.map((w, i) => (
                      <div key={w} className="dm-chant-beat">
                        <span className="dm-chant-beat-ja">{block.jaLabels[i]}</span>
                        <strong className="dm-chant-beat-en font-en">{w}</strong>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= 3. 全19語スペル暗記シート ================= */}
        <div className="mypage-section">
          <div className="mypage-section-head">
            <h2 className="mypage-section-title">
              <span>全19語 スペル＆覚え方一覧</span>
            </h2>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div className="mypage-filter-pills" role="tablist">
                {(
                  [
                    ["all", "すべて (19)"],
                    ["day", "曜日 (7)"],
                    ["month", "月 (12)"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="tab"
                    aria-selected={filter === val}
                    className={`mypage-filter-pill ${filter === val ? "is-active" : ""}`}
                    onClick={() => setFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={`ghost-toggle${hideSpelling ? " is-active-toggle" : ""}`}
                onClick={() => {
                  setHideSpelling((v) => !v);
                  setRevealedSlugs(new Set());
                }}
              >
                {hideSpelling ? <Eye size={14} /> : <EyeOff size={14} />}
                <span>{hideSpelling ? "スペルをすべて表示" : "スペルを隠す"}</span>
              </button>
            </div>
          </div>

          <div className="dm-study-list">
            {filteredItems.map((item) => {
              const isHidden = hideSpelling && !revealedSlugs.has(item.slug);
              const isPlaying = playingId === item.slug;

              return (
                <div
                  key={item.slug}
                  className={`dm-study-row${isPlaying ? " is-playing" : ""}`}
                >
                  <button
                    type="button"
                    className="dm-study-audio-btn"
                    onClick={() => playSingleWord(item.slug, item.word)}
                    aria-label={`${item.word} の発音を聞く`}
                  >
                    <Volume2 size={16} />
                  </button>

                  <div className="dm-study-main">
                    <div className="dm-study-top">
                      <span
                        className={`case-tag ${
                          item.kind === "day" ? "tag-subject" : "tag-possessive"
                        }`}
                      >
                        {item.ja}
                      </span>
                      <span className="dm-study-abbr font-mono">{item.abbr}</span>

                      {isHidden ? (
                        <button
                          type="button"
                          className="dm-hidden-pill"
                          onClick={() => toggleReveal(item.slug)}
                        >
                          タップしてスペルを確認（{item.word.length}文字）
                        </button>
                      ) : (
                        <span
                          className="dm-study-word font-en"
                          onClick={() => hideSpelling && toggleReveal(item.slug)}
                        >
                          {item.word}
                        </span>
                      )}

                      {!isHidden && (
                        <span className="dm-syllable-pill font-en">{item.syllableGuide}</span>
                      )}
                    </div>

                    <div className="dm-study-tip">{item.memoryTip}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
