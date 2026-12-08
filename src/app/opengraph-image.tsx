import { ImageResponse } from "next/og";

export const alt = "GROWTH A — نظام إدارة الأعمال";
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
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#F8F6F0",
          position: "relative",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top & Bottom Official Primary Green Bars */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 22,
            backgroundColor: "#0F3E2E",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 10,
            backgroundColor: "#D4AF57",
            display: "flex",
          }}
        />

        {/* Official GROWTH A Vector Logo */}
        <svg
          width="820"
          height="240"
          viewBox="0 0 540 176"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M72 22H38C22.5 22 12 32.5 12 49C12 65.5 22.5 76 38 76H72V47H43V56.5H61.5V66.5H38.5C28 66.5 22.5 60 22.5 49C22.5 38 28 31.5 38.5 31.5H72V22Z"
            fill="#0F3E2E"
          />
          <path
            d="M86 76V22H123C135.5 22 143.5 28.8 143.5 39.5C143.5 48.6 137.8 54.8 127.8 56.4L145 76H132L116.2 57H96.5V76H86ZM96.5 48H121.8C129 48 133 44.8 133 39.5C133 34.2 129 31.2 121.8 31.2H96.5V48Z"
            fill="#0F3E2E"
          />
          <rect
            x="156"
            y="26.5"
            width="54"
            height="45"
            rx="19"
            stroke="#0F3E2E"
            strokeWidth="10.2"
          />
          <rect x="170" y="79" width="26" height="6" rx="3" fill="#D4AF57" />
          <rect x="175" y="88" width="16" height="5.5" rx="2.75" fill="#D4AF57" />
          <path
            d="M220 22H231.2L247.5 60.5L263 24H272.5L288 60.5L304.3 22H315.5L292.5 76H283.2L267.7 40.5L252.2 76H242.9L220 22Z"
            fill="#0F3E2E"
          />
          <path d="M322 22H376V31.5H354.3V76H343.7V31.5H322V22Z" fill="#0F3E2E" />
          <path
            d="M387 22H397.6V44.2H433.4V22H444V76H433.4V53.8H397.6V76H387V22Z"
            fill="#0F3E2E"
          />
          <rect x="464" y="24" width="2.8" height="52" rx="1.4" fill="#D4AF57" />
          <path
            d="M506 21L480 76H491.2L506 42.5L520.8 76H532L506 21Z"
            fill="#0F3E2E"
          />
          <path
            d="M477 61.5C489.5 70 512 63.5 529.5 41"
            stroke="#D4AF57"
            strokeWidth="6.8"
            strokeLinecap="round"
          />
          <path d="M536 29.5L518.5 35.5L531.8 48L536 29.5Z" fill="#D4AF57" />
        </svg>

        <div
          style={{
            marginTop: -24,
            fontSize: 30,
            fontWeight: 700,
            color: "#0F3E2E",
            letterSpacing: "0.5px",
            display: "flex",
          }}
        >
          Business Development &amp; Marketing Agency
        </div>

        <div
          style={{
            marginTop: 18,
            display: "flex",
            alignItems: "center",
            gap: 18,
          }}
        >
          <div style={{ width: 72, height: 2.5, backgroundColor: "#D4AF57", display: "flex" }} />
          <div style={{ fontSize: 22, fontWeight: 700, color: "#151515", letterSpacing: "8px", display: "flex" }}>
            H · B · S
          </div>
          <div style={{ width: 72, height: 2.5, backgroundColor: "#D4AF57", display: "flex" }} />
        </div>

        <div
          style={{
            marginTop: 36,
            padding: "12px 34px",
            borderRadius: 999,
            backgroundColor: "#0F3E2E",
            color: "#F8F6F0",
            fontSize: 22,
            fontWeight: 600,
            display: "flex",
          }}
        >
          GROWTH A Management Platform
        </div>
      </div>
    ),
    { ...size },
  );
}
