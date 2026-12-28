import { ImageResponse } from "next/og";

export const alt = "Reliquary Tower — MTG Deck Builder & Collection Tracker";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background:
            "radial-gradient(circle at 20% 20%, #1c2240 0%, #0a0c18 65%, #070811 100%)",
          color: "#f2f5ff",
          padding: "64px",
          fontFamily: "sans-serif",
          border: "2px solid #383e65",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "24px",
            marginBottom: "28px",
          }}
        >
          <svg
            width="84"
            height="84"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 2L17 6.5V19.5L12 22L7 19.5V6.5L12 2Z"
              stroke="#73fffe"
              strokeWidth="1.5"
            />
            <path
              d="M12 2V22"
              stroke="#6287f8"
              strokeWidth="1.2"
              strokeOpacity="0.85"
            />
            <path d="M9.5 10.5L12 8.5L14.5 10.5L12 14L9.5 10.5Z" fill="#ff6e27" />
          </svg>
          <div
            style={{
              display: "flex",
              fontSize: "64px",
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            <span>RELIQUARY&nbsp;</span>
            <span style={{ color: "#73fffe" }}>TOWER</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            fontSize: "28px",
            color: "#b7c1e6",
            textAlign: "center",
            maxWidth: "880px",
            lineHeight: 1.4,
          }}
        >
          Magic: The Gathering Deck Builder &amp; Collection Tracker
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            marginTop: "40px",
            fontSize: "18px",
            letterSpacing: "0.16em",
            textTransform: "uppercase",
          }}
        >
          <span
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: "1px solid #ff6e27",
              color: "#ff6e27",
            }}
          >
            Commander
          </span>
          <span
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: "1px solid #73fffe",
              color: "#73fffe",
            }}
          >
            Standard
          </span>
          <span
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: "1px solid #6287f8",
              color: "#9eb5ff",
            }}
          >
            Collection Vault
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
