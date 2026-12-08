import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "full" | "compact" | "mark";
  theme?: "light" | "dark";
  className?: string;
}

/**
 * Official GROWTH A vector logo respecting the exact Brand Identity PDF:
 * - Primary Green: #0F3E2E (or Warm White #F8F6F0 on dark green sidebar)
 * - Gold accents: #D4AF57 (lightbulb base bars under O, vertical divider, ascending arrow on A, H·B·S rules)
 * - Subtitle: Business development & marketing agency
 * - Signature: — H · B · S —
 */
export function BrandLogo({
  variant = "full",
  theme = "light",
  className,
}: BrandLogoProps) {
  const primary = theme === "dark" ? "#F8F6F0" : "#0F3E2E";
  const gold = "#D4AF57";

  if (variant === "mark") {
    return (
      <svg
        viewBox="0 0 88 76"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="GROWTH A"
        className={cn("h-9 w-auto shrink-0 select-none", className)}
      >
        {/* Stylized 'A' */}
        <path
          d="M44 10L16 68H27.5L44 31.5L60.5 68H72L44 10Z"
          fill={primary}
        />
        {/* Golden ascending growth swoosh + arrowhead */}
        <path
          d="M13 53.5C26 63 51 56 71 31"
          stroke={gold}
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <path d="M78 19L59 25.5L73.5 39L78 19Z" fill={gold} />
      </svg>
    );
  }

  if (variant === "compact") {
    return (
      <svg
        viewBox="0 0 540 112"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="GROWTH A"
        className={cn("h-9 w-auto shrink-0 select-none [direction:ltr]", className)}
      >
        <WordmarkPaths primary={primary} gold={gold} />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 540 176"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="GROWTH A — Business development & marketing agency"
      className={cn("h-20 w-auto shrink-0 select-none [direction:ltr]", className)}
    >
      <WordmarkPaths primary={primary} gold={gold} />
      <text
        x="270"
        y="134"
        textAnchor="middle"
        fill={primary}
        fontFamily="'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif"
        fontSize="18.5"
        fontWeight="600"
        letterSpacing="0.3"
      >
        Business development &amp; marketing agency
      </text>
      <line x1="176" y1="158" x2="216" y2="158" stroke={gold} strokeWidth="1.6" />
      <text
        x="270"
        y="164"
        textAnchor="middle"
        fill={primary}
        fontFamily="'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif"
        fontSize="17"
        fontWeight="600"
        letterSpacing="5"
      >
        H · B · S
      </text>
      <line x1="324" y1="158" x2="364" y2="158" stroke={gold} strokeWidth="1.6" />
    </svg>
  );
}

function WordmarkPaths({ primary, gold }: { primary: string; gold: string }) {
  return (
    <g>
      {/* G — rounded capsule left, horizontal crossbar */}
      <path
        d="M72 22H38C22.5 22 12 32.5 12 49C12 65.5 22.5 76 38 76H72V47H43V56.5H61.5V66.5H38.5C28 66.5 22.5 60 22.5 49C22.5 38 28 31.5 38.5 31.5H72V22Z"
        fill={primary}
      />
      {/* R */}
      <path
        d="M86 76V22H123C135.5 22 143.5 28.8 143.5 39.5C143.5 48.6 137.8 54.8 127.8 56.4L145 76H132L116.2 57H96.5V76H86ZM96.5 48H121.8C129 48 133 44.8 133 39.5C133 34.2 129 31.2 121.8 31.2H96.5V48Z"
        fill={primary}
      />
      {/* O — rounded stadium capsule */}
      <rect
        x="156"
        y="26.5"
        width="54"
        height="45"
        rx="19"
        stroke={primary}
        strokeWidth="10.2"
      />
      {/* Gold lightbulb base bars under O */}
      <rect x="170" y="79" width="26" height="6" rx="3" fill={gold} />
      <rect x="175" y="88" width="16" height="5.5" rx="2.75" fill={gold} />
      {/* W */}
      <path
        d="M220 22H231.2L247.5 60.5L263 24H272.5L288 60.5L304.3 22H315.5L292.5 76H283.2L267.7 40.5L252.2 76H242.9L220 22Z"
        fill={primary}
      />
      {/* T */}
      <path d="M322 22H376V31.5H354.3V76H343.7V31.5H322V22Z" fill={primary} />
      {/* H */}
      <path
        d="M387 22H397.6V44.2H433.4V22H444V76H433.4V53.8H397.6V76H387V22Z"
        fill={primary}
      />
      {/* Vertical Gold Divider */}
      <rect x="464" y="24" width="2.8" height="52" rx="1.4" fill={gold} />
      {/* A */}
      <path
        d="M506 21L480 76H491.2L506 42.5L520.8 76H532L506 21Z"
        fill={primary}
      />
      {/* Gold ascending growth swoosh across A */}
      <path
        d="M477 61.5C489.5 70 512 63.5 529.5 41"
        stroke={gold}
        strokeWidth="6.8"
        strokeLinecap="round"
      />
      <path d="M536 29.5L518.5 35.5L531.8 48L536 29.5Z" fill={gold} />
    </g>
  );
}
