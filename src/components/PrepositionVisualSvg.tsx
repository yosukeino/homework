"use client";

import type { PrepositionSceneKey } from "@/data/prepositions";

interface PrepositionVisualSvgProps {
  sceneKey: PrepositionSceneKey;
}

/**
 * 中1前置詞ドリル用のミニマル図解SVGイラスト（Modern Editorial × Stationery 配色）
 */
export function PrepositionVisualSvg({ sceneKey }: PrepositionVisualSvgProps) {
  switch (sceneKey) {
    case "ball-in-box":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="28" y1="108" x2="232" y2="108" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* Box back */}
          <path d="M84 56 L176 56 L168 106 L92 106 Z" fill="#efeae1" stroke="#4a5058" strokeWidth="2.5" strokeLinejoin="round" />
          {/* Ball inside */}
          <circle cx="130" cy="64" r="19" fill="#0f6853" stroke="#17191c" strokeWidth="2.5" />
          <circle cx="123" cy="57" r="4.5" fill="#eaf5f1" opacity="0.8" />
          {/* Box front rim */}
          <path d="M84 68 L176 68 L168 106 L92 106 Z" fill="#e5d6be" fillOpacity="0.88" stroke="#17191c" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M84 56 L68 44 L96 44 L106 56" fill="#efeae1" stroke="#4a5058" strokeWidth="2" strokeLinejoin="round" />
          <path d="M176 56 L192 44 L164 44 L154 56" fill="#efeae1" stroke="#4a5058" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    case "book-on-desk":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          {/* Desk */}
          <rect x="52" y="66" width="156" height="12" rx="3" fill="#e5d6be" stroke="#17191c" strokeWidth="2.5" />
          <line x1="68" y1="78" x2="68" y2="112" stroke="#17191c" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="192" y1="78" x2="192" y2="112" stroke="#17191c" strokeWidth="3.5" strokeLinecap="round" />
          {/* Book resting on top */}
          <rect x="96" y="42" width="68" height="24" rx="3" fill="#0f6853" stroke="#17191c" strokeWidth="2.5" />
          <rect x="102" y="47" width="56" height="5" rx="2" fill="#eaf5f1" />
          <line x1="100" y1="58" x2="160" y2="58" stroke="#a7d7c7" strokeWidth="2" />
          {/* Contact highlight */}
          <line x1="92" y1="66" x2="168" y2="66" stroke="#b46515" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case "cat-under-table":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="28" y1="112" x2="232" y2="112" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* Table */}
          <rect x="50" y="34" width="160" height="12" rx="3" fill="#e5d6be" stroke="#17191c" strokeWidth="2.5" />
          <line x1="66" y1="46" x2="66" y2="112" stroke="#17191c" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="194" y1="46" x2="194" y2="112" stroke="#17191c" strokeWidth="3.5" strokeLinecap="round" />
          {/* Cat underneath */}
          <ellipse cx="130" cy="96" rx="24" ry="15" fill="#b46515" stroke="#17191c" strokeWidth="2.3" />
          <circle cx="114" cy="82" r="13" fill="#b46515" stroke="#17191c" strokeWidth="2.3" />
          <polygon points="103,74 106,62 113,71" fill="#b46515" stroke="#17191c" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="116,71 122,62 125,74" fill="#b46515" stroke="#17191c" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="110" cy="81" r="1.8" fill="#17191c" />
          <circle cx="118" cy="81" r="1.8" fill="#17191c" />
          <path d="M152 94 Q168 84 164 72" fill="none" stroke="#17191c" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case "tree-near-house":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="22" y1="108" x2="238" y2="108" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* House */}
          <rect x="134" y="60" width="66" height="48" fill="#ffffff" stroke="#17191c" strokeWidth="2.4" />
          <polygon points="124,62 167,30 210,62" fill="#b46515" stroke="#17191c" strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="158" y="80" width="18" height="28" rx="2" fill="#e5d6be" stroke="#17191c" strokeWidth="2" />
          {/* Big Tree nearby */}
          <rect x="64" y="76" width="12" height="32" fill="#8b5a2b" stroke="#17191c" strokeWidth="2" />
          <circle cx="70" cy="56" r="24" fill="#0f6853" stroke="#17191c" strokeWidth="2.4" />
          {/* Proximity dashed arc */}
          <path d="M98 92 L124 92" stroke="#0f6853" strokeWidth="2.2" strokeDasharray="4 3" />
          <circle cx="98" cy="92" r="2.5" fill="#0f6853" />
          <circle cx="124" cy="92" r="2.5" fill="#0f6853" />
        </svg>
      );

    case "chair-by-window":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="22" y1="112" x2="238" y2="112" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* Window */}
          <rect x="46" y="24" width="66" height="58" rx="4" fill="#e6f2fa" stroke="#17191c" strokeWidth="2.5" />
          <line x1="79" y1="24" x2="79" y2="82" stroke="#17191c" strokeWidth="2" />
          <line x1="46" y1="53" x2="112" y2="53" stroke="#17191c" strokeWidth="2" />
          {/* Chair right beside window */}
          <line x1="146" y1="54" x2="146" y2="112" stroke="#17191c" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="146" y="80" width="42" height="9" rx="2" fill="#0f6853" stroke="#17191c" strokeWidth="2.3" />
          <line x1="184" y1="89" x2="184" y2="112" stroke="#17191c" strokeWidth="3.5" strokeLinecap="round" />
          {/* Short proximity bracket */}
          <path d="M118 70 L138 70" stroke="#b46515" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="118,70 123,66 123,74" fill="#b46515" />
          <polygon points="138,70 133,66 133,74" fill="#b46515" />
        </svg>
      );

    case "walk-to-school":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="20" y1="106" x2="240" y2="106" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* Student dot / start */}
          <circle cx="48" cy="60" r="9" fill="#17191c" />
          <path d="M48 70 L48 90 M48 76 L38 84 M48 76 L58 82 M48 90 L40 105 M48 90 L57 105" stroke="#17191c" strokeWidth="3" strokeLinecap="round" />
          {/* Arrow pointing TO school */}
          <line x1="76" y1="74" x2="142" y2="74" stroke="#0f6853" strokeWidth="4" strokeLinecap="round" />
          <polygon points="154,74 138,64 138,84" fill="#0f6853" />
          {/* School */}
          <rect x="164" y="48" width="66" height="58" rx="3" fill="#ffffff" stroke="#17191c" strokeWidth="2.4" />
          <polygon points="178,48 197,30 216,48" fill="#e5d6be" stroke="#17191c" strokeWidth="2.2" />
          <circle cx="197" cy="62" r="7" fill="#eaf5f1" stroke="#0f6853" strokeWidth="2" />
          <rect x="188" y="82" width="18" height="24" fill="#e5d6be" stroke="#17191c" strokeWidth="2" />
          <text x="197" y="24" textAnchor="middle" fontSize="10" fontWeight="800" fill="#4a5058">SCHOOL</text>
        </svg>
      );

    case "from-station":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="20" y1="106" x2="240" y2="106" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* Station */}
          <rect x="26" y="48" width="66" height="58" rx="4" fill="#ffffff" stroke="#17191c" strokeWidth="2.4" />
          <rect x="34" y="56" width="50" height="14" rx="2" fill="#0f6853" />
          <text x="59" y="66" textAnchor="middle" fontSize="9" fontWeight="800" fill="#ffffff">STATION</text>
          <rect x="49" y="80" width="20" height="26" fill="#efeae1" stroke="#17191c" strokeWidth="2" />
          {/* Start dot + Arrow going AWAY from station */}
          <circle cx="104" cy="74" r="5" fill="#b46515" />
          <line x1="108" y1="74" x2="176" y2="74" stroke="#b46515" strokeWidth="4" strokeLinecap="round" />
          <polygon points="188,74 172,64 172,84" fill="#b46515" />
          {/* Home */}
          <rect x="198" y="68" width="38" height="38" fill="#ffffff" stroke="#17191c" strokeWidth="2.2" />
          <polygon points="192,70 217,48 242,70" fill="#e5d6be" stroke="#17191c" strokeWidth="2.2" />
          <text x="217" y="42" textAnchor="middle" fontSize="10" fontWeight="800" fill="#4a5058">HOME</text>
        </svg>
      );

    case "clock-at-seven":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <circle cx="130" cy="65" r="46" fill="#ffffff" stroke="#17191c" strokeWidth="3" />
          <circle cx="130" cy="65" r="4" fill="#17191c" />
          <text x="130" y="34" textAnchor="middle" fontSize="11" fontWeight="800" fill="#4a5058">12</text>
          <text x="164" y="69" textAnchor="middle" fontSize="11" fontWeight="800" fill="#4a5058">3</text>
          <text x="130" y="103" textAnchor="middle" fontSize="11" fontWeight="800" fill="#4a5058">6</text>
          <text x="96" y="69" textAnchor="middle" fontSize="11" fontWeight="800" fill="#4a5058">9</text>
          {/* 7:00 hands */}
          <line x1="130" y1="65" x2="130" y2="39" stroke="#17191c" strokeWidth="3" strokeLinecap="round" />
          <line x1="130" y1="65" x2="114" y2="85" stroke="#0f6853" strokeWidth="4.2" strokeLinecap="round" />
          <rect x="188" y="50" width="54" height="30" rx="8" fill="#eaf5f1" stroke="#a7d7c7" strokeWidth="1.5" />
          <text x="215" y="70" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f6853">7:00</text>
        </svg>
      );

    case "calendar-on-sunday":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <rect x="74" y="20" width="112" height="92" rx="10" fill="#ffffff" stroke="#17191c" strokeWidth="2.5" />
          <path d="M74 30 Q74 20 84 20 L176 20 Q186 20 186 30 L186 46 L74 46 Z" fill="#b46515" stroke="#17191c" strokeWidth="2.5" />
          <text x="130" y="37" textAnchor="middle" fontSize="12" fontWeight="800" fill="#ffffff">WEEK</text>
          <text x="130" y="76" textAnchor="middle" fontSize="22" fontWeight="800" fill="#b46515">SUN</text>
          <text x="130" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="#767d87">日曜日</text>
        </svg>
      );

    case "calendar-in-august":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <rect x="52" y="18" width="156" height="94" rx="12" fill="#eaf5f1" stroke="#0f6853" strokeWidth="2.5" />
          <text x="130" y="42" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f6853">AUGUST（8月）</text>
          {/* Month grid */}
          <g fill="#ffffff" stroke="#a7d7c7" strokeWidth="1.2">
            {[0, 1, 2, 3, 4, 5].map((c) => (
              <rect key={`r1-${c}`} x={66 + c * 22} y="52" width="18" height="14" rx="3" />
            ))}
            {[0, 1, 2, 3, 4, 5].map((c) => (
              <rect key={`r2-${c}`} x={66 + c * 22} y="70" width="18" height="14" rx="3" />
            ))}
            {[0, 1, 2, 3, 4, 5].map((c) => (
              <rect key={`r3-${c}`} x={66 + c * 22} y="88" width="18" height="14" rx="3" />
            ))}
          </g>
        </svg>
      );

    case "go-by-bus":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          <line x1="20" y1="104" x2="240" y2="104" stroke="#d5cec2" strokeWidth="2" strokeLinecap="round" />
          {/* Bus body */}
          <rect x="64" y="34" width="132" height="58" rx="10" fill="#0f6853" stroke="#17191c" strokeWidth="2.5" />
          <rect x="76" y="44" width="26" height="20" rx="3" fill="#eaf5f1" stroke="#17191c" strokeWidth="1.8" />
          <rect x="110" y="44" width="26" height="20" rx="3" fill="#eaf5f1" stroke="#17191c" strokeWidth="1.8" />
          <rect x="144" y="44" width="38" height="20" rx="3" fill="#eaf5f1" stroke="#17191c" strokeWidth="1.8" />
          <circle cx="94" cy="94" r="11" fill="#17191c" />
          <circle cx="94" cy="94" r="4.5" fill="#efeae1" />
          <circle cx="166" cy="94" r="11" fill="#17191c" />
          <circle cx="166" cy="94" r="4.5" fill="#efeae1" />
          <line x1="34" y1="54" x2="52" y2="54" stroke="#b46515" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="26" y1="68" x2="48" y2="68" stroke="#b46515" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case "timeline-before-eight":
      return (
        <svg viewBox="0 0 260 130" className="prep-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="130" rx="12" fill="#faf9f6" />
          {/* Timeline */}
          <line x1="28" y1="78" x2="230" y2="78" stroke="#4a5058" strokeWidth="3" strokeLinecap="round" />
          <polygon points="236,78 226,72 226,84" fill="#4a5058" />
          {/* 8:00 Marker */}
          <line x1="168" y1="58" x2="168" y2="96" stroke="#17191c" strokeWidth="3" strokeLinecap="round" />
          <text x="168" y="114" textAnchor="middle" fontSize="13" fontWeight="800" fill="#17191c">8:00</text>
          {/* Highlighted BEFORE zone */}
          <rect x="52" y="28" width="96" height="34" rx="8" fill="#eaf5f1" stroke="#0f6853" strokeWidth="2.2" />
          <text x="100" y="49" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f6853">家を出る！</text>
          <line x1="100" y1="62" x2="100" y2="74" stroke="#0f6853" strokeWidth="2.5" />
          <circle cx="100" cy="78" r="6" fill="#0f6853" />
          <text x="100" y="114" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f6853">8時より前</text>
        </svg>
      );
  }
}
