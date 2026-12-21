"use client";

import { useEffect, useState } from "react";
import { Check, Copy, QrCode, Radio, Home, X } from "lucide-react";

type ShareTarget = "home" | "live";

const FALLBACK_ORIGIN = "https://homework-delta-sepia.vercel.app";

export function PortalQrShareButton() {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<ShareTarget>("home");
  const [origin, setOrigin] = useState(FALLBACK_ORIGIN);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const shareUrl = target === "live" ? `${origin}/live` : `${origin}/`;

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;

    void import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(shareUrl, {
          width: 480,
          margin: 2,
          errorCorrectionLevel: "M",
          color: {
            dark: "#0f172a",
            light: "#ffffff",
          },
        })
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // ignore
      });

    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <button
        type="button"
        className="ghost-toggle"
        onClick={() => {
          setTarget("home");
          setCopied(false);
          setOpen(true);
        }}
        title="QRコードでこのサイトを共有"
        aria-label="QRでこのサイトを共有"
      >
        <QrCode size={14} color="var(--brand)" />
        <span>QR共有</span>
      </button>

      {open && (
        <div
          className="qr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-share-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="qr-modal-dialog">
            <div className="qr-modal-head">
              <div className="qr-modal-title-wrap">
                <QrCode size={18} color="var(--brand)" />
                <h2 id="qr-share-title" className="qr-modal-title">
                  QRでこのサイトを共有
                </h2>
              </div>

              <button
                type="button"
                className="qr-modal-close"
                onClick={() => setOpen(false)}
                aria-label="閉じる"
              >
                <X size={18} />
              </button>
            </div>

            {/* トップ / ライブ実況 の切替ピル */}
            <div className="qr-target-tabs" role="tablist" aria-label="共有先ページ">
              <button
                type="button"
                role="tab"
                aria-selected={target === "home"}
                className={`qr-target-tab${target === "home" ? " is-active" : ""}`}
                onClick={() => {
                  setTarget("home");
                  setCopied(false);
                }}
              >
                <Home size={13} />
                <span>トップページ</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={target === "live"}
                className={`qr-target-tab${target === "live" ? " is-active" : ""}`}
                onClick={() => {
                  setTarget("live");
                  setCopied(false);
                }}
              >
                <Radio size={13} />
                <span>ライブ実況</span>
              </button>
            </div>

            {/* 後ろの席からも読み取りやすい大型・高コントラストQR */}
            <div className="qr-frame">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`${shareUrl} のQRコード`}
                  className="qr-image"
                  width={272}
                  height={272}
                />
              ) : (
                <div className="qr-skeleton" aria-hidden="true" />
              )}
            </div>

            {/* URL表示＆1タップコピー */}
            <div className="qr-url-row">
              <code className="qr-url-text font-mono">{shareUrl}</code>
              <button
                type="button"
                className={`qr-copy-btn${copied ? " is-copied" : ""}`}
                onClick={() => void handleCopy()}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? "コピー済" : "コピー"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
