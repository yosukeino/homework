"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Play,
  Search,
  Square,
  Volume2,
} from "lucide-react";
import {
  IRREGULAR_TARGET_STREAK,
  IRREGULAR_VERBS,
  type IrregularVerb,
  type VerbPattern,
} from "@/data/irregularVerbs";
import { speakVerbTriplet, stopSpeech } from "@/lib/speech";

type HideMode = "none" | "forms" | "meaning";

const FILTERS: Array<{ key: "ALL" | VerbPattern; label: string }> = [
  { key: "ALL", label: "すべて (50)" },
  { key: "AAA", label: "AAA型 (5)" },
  { key: "ABA", label: "ABA型 (3)" },
  { key: "ABB", label: "ABB型 (26)" },
  { key: "ABC", label: "ABC型 (16)" },
];

export function IrregularVerbPracticeList() {
  const [filter, setFilter] = useState<"ALL" | VerbPattern>("ALL");
  const [query, setQuery] = useState("");
  const [hideMode, setHideMode] = useState<HideMode>("none");
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set());

  const [playingId, setPlayingId] = useState<number | null>(null);
  const [playingBeat, setPlayingBeat] = useState<number | null>(null);
  const [autoPlaying, setAutoPlaying] = useState(false);

  const autoPlayAbortRef = useRef(false);
  const autoPlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  const filteredVerbs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return IRREGULAR_VERBS.filter((v) => {
      if (filter !== "ALL" && v.pattern !== filter) return false;
      if (!q) return true;
      return (
        v.base.toLowerCase().includes(q) ||
        v.past.toLowerCase().includes(q) ||
        v.pp.toLowerCase().includes(q) ||
        v.meaning.includes(q) ||
        v.groupLabel.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  const stopAllPlayback = useCallback(() => {
    autoPlayAbortRef.current = true;
    if (autoPlayTimerRef.current) {
      clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
    stopSpeech();
    setAutoPlaying(false);
    setPlayingId(null);
    setPlayingBeat(null);
  }, []);

  useEffect(() => {
    return () => {
      autoPlayAbortRef.current = true;
      if (autoPlayTimerRef.current) clearTimeout(autoPlayTimerRef.current);
      stopSpeech();
    };
  }, []);

  // フィルタや検索が変わったら自動再生を止める
  useEffect(() => {
    if (autoPlaying) {
      stopAllPlayback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, query]);

  const handlePlaySingle = useCallback(
    (verb: IrregularVerb) => {
      stopAllPlayback();
      setPlayingId(verb.id);
      setPlayingBeat(0);
      speakVerbTriplet(
        verb,
        (beat) => setPlayingBeat(beat),
        () => {
          setPlayingId(null);
          setPlayingBeat(null);
        }
      );
    },
    [stopAllPlayback]
  );

  const handleStartAutoPlay = useCallback(() => {
    if (filteredVerbs.length === 0) return;
    stopAllPlayback();
    autoPlayAbortRef.current = false;
    setAutoPlaying(true);

    const playAt = (index: number) => {
      if (autoPlayAbortRef.current || index >= filteredVerbs.length) {
        setAutoPlaying(false);
        setPlayingId(null);
        setPlayingBeat(null);
        return;
      }

      const verb = filteredVerbs[index];
      setPlayingId(verb.id);
      setPlayingBeat(0);

      const rowEl = rowRefs.current.get(verb.id);
      if (rowEl) {
        rowEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }

      speakVerbTriplet(
        verb,
        (beat) => {
          if (!autoPlayAbortRef.current) setPlayingBeat(beat);
        },
        () => {
          if (autoPlayAbortRef.current) return;
          autoPlayTimerRef.current = setTimeout(() => {
            playAt(index + 1);
          }, 520);
        }
      );
    };

    playAt(0);
  }, [filteredVerbs, stopAllPlayback]);

  const toggleRevealRow = (id: number) => {
    if (hideMode === "none") return;
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleChangeHideMode = (mode: HideMode) => {
    setHideMode(mode);
    setRevealedIds(new Set());
  };

  return (
    <main className="app-shell practice-list-shell">
      <div className="top-strip">
        <div className="top-strip-left">
          <Link
            href="/drills/irregular-tiles"
            className="ghost-toggle"
            style={{ textDecoration: "none" }}
          >
            <ArrowLeft size={14} />
            <span>ドリルへ戻る</span>
          </Link>
          <span className="unit-dot" aria-hidden="true" />
          <span>中2〜3英語</span>
          <span aria-hidden="true">/</span>
          <span className="font-mono">PRACTICE SHEET {IRREGULAR_VERBS.length}</span>
        </div>

        <Link
          href="/drills/irregular-tiles"
          className="btn-ink"
          style={{ textDecoration: "none", padding: "7px 14px", fontSize: "12.5px" }}
        >
          <span>{IRREGULAR_TARGET_STREAK}問連続テストへ</span>
          <ArrowRight size={14} />
        </Link>
      </div>

      <section className="sheet practice-sheet">
        <header className="practice-header">
          <div>
            <div className="eyebrow font-en">IRREGULAR VERBS — PRACTICE TABLE</div>
            <h1 className="portal-title">不規則動詞 50語 練習用一覧表</h1>
            <p className="portal-lead">
              テストに収録されている全50語を、音のパターン別に練習できます。各行をタップすると
              <strong className="font-en">「teach — taught — taught」</strong>
              の3拍子音声が流れます。
            </p>
          </div>

          <div className="practice-autoplay-wrap">
            {autoPlaying ? (
              <button
                type="button"
                className="btn-retry-solid"
                style={{ width: "auto", padding: "10px 18px", fontSize: "13.5px" }}
                onClick={stopAllPlayback}
              >
                <Square size={14} fill="currentColor" />
                <span>連続再生を止める</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-brand"
                style={{ width: "auto", padding: "10px 18px", fontSize: "13.5px" }}
                onClick={handleStartAutoPlay}
                disabled={filteredVerbs.length === 0}
              >
                <Play size={14} fill="currentColor" />
                <span>表示中の {filteredVerbs.length}語を連続聞き流し</span>
              </button>
            )}
          </div>
        </header>

        {/* フィルタ・暗記シート・検索コントロール */}
        <div className="practice-controls">
          <div className="pattern-tabs" role="tablist" aria-label="変化型フィルタ" style={{ marginBottom: 0 }}>
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                className={`pattern-tab${filter === f.key ? " is-active" : ""}`}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="practice-sub-controls">
            <div className="hide-mode-group" role="group" aria-label="暗記シートモード">
              <button
                type="button"
                className={`hide-mode-btn${hideMode === "none" ? " is-active" : ""}`}
                onClick={() => handleChangeHideMode("none")}
              >
                <Eye size={13} />
                <span>すべて表示</span>
              </button>
              <button
                type="button"
                className={`hide-mode-btn${hideMode === "forms" ? " is-active" : ""}`}
                onClick={() => handleChangeHideMode("forms")}
              >
                <EyeOff size={13} />
                <span>過去・過去分詞を隠す</span>
              </button>
              <button
                type="button"
                className={`hide-mode-btn${hideMode === "meaning" ? " is-active" : ""}`}
                onClick={() => handleChangeHideMode("meaning")}
              >
                <EyeOff size={13} />
                <span>意味を隠す</span>
              </button>
            </div>

            <label className="practice-search-box">
              <Search size={14} color="var(--ink-muted)" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="単語や意味で検索（例：teach / 食べる）"
                aria-label="不規則動詞を検索"
              />
            </label>
          </div>
        </div>

        {/* 一覧テーブル */}
        <div className="practice-body">
          {hideMode !== "none" && (
            <p className="practice-hint-strip">
              暗記シートON：隠れているセルをタップすると答えをめくれます。スピーカーボタンで3拍子音声を確認しよう！
            </p>
          )}

          <div className="table-wrap">
            <table className="pronoun-table verb-practice-table">
              <thead>
                <tr>
                  <th style={{ width: "44px" }}>No.</th>
                  <th style={{ width: "68px" }}>型</th>
                  <th>意味</th>
                  <th>1. 原形</th>
                  <th>2. 過去形</th>
                  <th>3. 過去分詞</th>
                  <th style={{ width: "68px" }}>音声</th>
                </tr>
              </thead>
              <tbody>
                {filteredVerbs.map((verb) => {
                  const isPlaying = playingId === verb.id;
                  const isRevealed = revealedIds.has(verb.id);
                  const hideForms = hideMode === "forms" && !isRevealed;
                  const hideMeaning = hideMode === "meaning" && !isRevealed;

                  return (
                    <tr
                      key={verb.id}
                      ref={(el) => {
                        if (el) rowRefs.current.set(verb.id, el);
                        else rowRefs.current.delete(verb.id);
                      }}
                      className={isPlaying ? "practice-row-playing" : undefined}
                    >
                      <td className="font-mono" style={{ color: "var(--ink-muted)", fontSize: "12px" }}>
                        {String(verb.id).padStart(2, "0")}
                      </td>
                      <td>
                        <span className={`pattern-mini-badge pat-${verb.pattern.toLowerCase()}`}>
                          {verb.pattern}
                        </span>
                      </td>
                      <td
                        className={`practice-meaning-cell${hideMeaning ? " is-masked" : ""}`}
                        onClick={() => hideMode === "meaning" && toggleRevealRow(verb.id)}
                      >
                        {hideMeaning ? (
                          <span className="mask-pill">タップで表示</span>
                        ) : (
                          <span>{verb.meaning}</span>
                        )}
                      </td>
                      <td
                        className={`font-en practice-word-cell${
                          isPlaying && playingBeat === 0 ? " is-beat-cell" : ""
                        }`}
                        style={{ fontWeight: 800 }}
                      >
                        {verb.base}
                      </td>
                      <td
                        className={`font-en practice-word-cell${
                          hideForms ? " is-masked" : ""
                        }${isPlaying && playingBeat === 1 ? " is-beat-cell" : ""}`}
                        onClick={() => hideMode === "forms" && toggleRevealRow(verb.id)}
                      >
                        {hideForms ? <span className="mask-pill">？？？</span> : verb.past}
                      </td>
                      <td
                        className={`font-en practice-word-cell${
                          hideForms ? " is-masked" : ""
                        }${isPlaying && playingBeat === 2 ? " is-beat-cell" : ""}`}
                        onClick={() => hideMode === "forms" && toggleRevealRow(verb.id)}
                      >
                        {hideForms ? <span className="mask-pill">？？？</span> : verb.pp}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`audio-mini-btn${isPlaying ? " is-playing" : ""}`}
                          aria-label={`${verb.base} ${verb.past} ${verb.pp} を再生`}
                          onClick={() => handlePlaySingle(verb)}
                        >
                          <Volume2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="practice-bottom-cta">
            <Link href="/drills/irregular-tiles" className="btn-brand" style={{ textDecoration: "none", maxWidth: "360px" }}>
              <span>覚えたら {IRREGULAR_TARGET_STREAK}問連続テストに挑戦！</span>
              <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
