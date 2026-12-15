import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #158c6f 0%, #0c5c49 100%)",
          borderRadius: 40,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="156"
          height="156"
          viewBox="0 0 64 64"
          fill="none"
        >
          <path
            d="M50 11L51.4 14.6L55 16L51.4 17.4L50 21L48.6 17.4L45 16L48.6 14.6L50 11Z"
            fill="#ffd970"
          />
          <rect x="14" y="15" width="33" height="39" rx="6" fill="#084436" opacity="0.35" />
          <rect
            x="13"
            y="12"
            width="33"
            height="39"
            rx="6"
            fill="#fffdf6"
            stroke="#17191c"
            strokeWidth="2.4"
          />
          <rect
            x="9"
            y="18"
            width="8"
            height="3.6"
            rx="1.8"
            fill="#f3c56b"
            stroke="#17191c"
            strokeWidth="1.6"
          />
          <rect
            x="9"
            y="29"
            width="8"
            height="3.6"
            rx="1.8"
            fill="#f3c56b"
            stroke="#17191c"
            strokeWidth="1.6"
          />
          <rect
            x="9"
            y="40"
            width="8"
            height="3.6"
            rx="1.8"
            fill="#f3c56b"
            stroke="#17191c"
            strokeWidth="1.6"
          />
          <rect x="20" y="18" width="19" height="4" rx="2" fill="#cfece3" />
          <circle cx="24.5" cy="29.5" r="2.2" fill="#17191c" />
          <circle cx="34.5" cy="29.5" r="2.2" fill="#17191c" />
          <circle cx="21.5" cy="33" r="2.1" fill="#f7a09a" opacity="0.85" />
          <circle cx="37.5" cy="33" r="2.1" fill="#f7a09a" opacity="0.85" />
          <path
            d="M26.5 32.5C27.6 34.4 31.4 34.4 32.5 32.5"
            stroke="#17191c"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <g transform="translate(46 42) rotate(35)">
            <rect
              x="-5"
              y="-13"
              width="10"
              height="20"
              rx="2"
              fill="#f8be3c"
              stroke="#17191c"
              strokeWidth="2.2"
            />
            <rect
              x="-5"
              y="-17"
              width="10"
              height="5.5"
              rx="2"
              fill="#f48b94"
              stroke="#17191c"
              strokeWidth="2.2"
            />
            <path
              d="M-5 7L0 14.5L5 7Z"
              fill="#fce4b8"
              stroke="#17191c"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M-1.9 11.6L0 14.5L1.9 11.6Z" fill="#17191c" />
          </g>
        </svg>
      </div>
    ),
    { ...size }
  );
}
