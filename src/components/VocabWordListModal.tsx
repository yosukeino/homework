"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2, X } from "lucide-react";
import { playVocabAudio, stopSpeech } from "@/lib/speech";
import type { VocabItem, VocabPos } from "@/types/vocab";

interface VocabWordListModalProps {
  open: boolean;
  courseSlug: string;
  title: string;
  words: VocabItem[];
  audioEnabled: boolean;
  onClose: () => void;
}

const POS_FILTERS: { key: "all" | VocabPos; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "verb", label: "動詞" },
  { key: "noun", label: "名詞" },
  { key: "adj", label: "形容詞" },
  { key: "adv", label: "副詞" },
];

export function VocabWordListModal({
  open,
  courseSlug,
  title,
  words,
  audioEnabled,
  onClose,
}: VocabWordListModalProps) {
  const [filter, setFilter] = useState<"all" | VocabPos>("all");
  const [speakingId, setSpeakingId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      stopSpeech();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const filteredWords =
    filter === "all" ? words : words.filter((w) => w.pos === filter);

  const handleSpeak = (item: VocabItem) => {
    if (!audioEnabled) return;
    setSpeakingId(item.id);
    playVocabAudio(courseSlug, item.word, {
      onEnd: () => setSpeakingId((curr) => (curr === item.id ? null : curr)),
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vocab-list-modal-title"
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
                <h2 id="vocab-list-modal-title" className="modal-title">
                  {title}（全{words.length}語）
                </h2>
                <p className="modal-subtitle">
                  {audioEnabled
                    ? "単語をタップすると英語音声で発音を確認できます"
                    : "品詞別に絞り込んで意味と例文を確認できます"}
                </p>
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
              <div className="vocab-filter-row">
                {POS_FILTERS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`vocab-filter-pill${filter === tab.key ? " is-active" : ""}`}
                    onClick={() => setFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="table-wrap">
                <table className="pronoun-table">
                  <thead>
                    <tr>
                      <th>英単語</th>
                      <th>品詞</th>
                      <th>意味</th>
                      <th>例文</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWords.map((item) => (
                      <tr key={item.id}>
                        <td>
                          {audioEnabled ? (
                            <button
                              type="button"
                              className={`vocab-speak-word-btn${
                                speakingId === item.id ? " is-speaking" : ""
                              }`}
                              onClick={() => handleSpeak(item)}
                            >
                              <Volume2 size={13} />
                              <span className="font-en">{item.word}</span>
                            </button>
                          ) : (
                            <strong className="font-en">{item.word}</strong>
                          )}
                        </td>
                        <td>{item.posLabel}</td>
                        <td>{item.ja}</td>
                        <td style={{ fontSize: "12.5px" }}>
                          {item.clozeBefore}
                          <strong>{item.clozeAnswer ?? item.word}</strong>
                          {item.clozeAfter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
