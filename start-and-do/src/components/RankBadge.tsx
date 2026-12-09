import { useId } from "react";
import type { RankId } from "@/lib/ranks";

type RankBadgeProps = {
  id: RankId;
  size?: "sm" | "md";
  impact?: boolean;
  reveal?: boolean;
  sheen?: boolean;
};

export function RankBadge({ id, size = "md", impact = false, reveal = false, sheen = false }: RankBadgeProps) {
  const sheenId = useId();
  const shape = shapeFor(id);
  const className = ["rank-badge", impact ? "is-impact" : "", reveal ? "is-reveal" : ""].filter(Boolean).join(" ");

  return (
    <span className={className} data-size={size} data-rank={id}>
      <svg viewBox="0 0 72 72" aria-hidden="true">
        {sheen && <defs>
          <mask id={`${sheenId}-mask`} style={{ maskType: "alpha" }}>{shape}</mask>
          <linearGradient id={`${sheenId}-light`} x2="100%" y2="50%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="48%" stopColor="#fff" stopOpacity=".78" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>}
        {shape}
        {sheen && <g mask={`url(#${sheenId}-mask)`}>
          <rect className="rank-badge__sheen" x="-40" y="-10" width="36" height="92" fill={`url(#${sheenId}-light)`} />
        </g>}
      </svg>
    </span>
  );
}

function shapeFor(id: RankId) {
  switch (id) {
    case "bronze":
      return (
        <>
          <circle cx="36" cy="36" r="27" fill="#c47b3a" stroke="#3a2412" strokeWidth="3" />
          <circle cx="36" cy="36" r="14" fill="none" stroke="#3a2412" strokeWidth="3" />
        </>
      );
    case "silver":
      return (
        <>
          <polygon points="36,6 62,21 62,51 36,66 10,51 10,21" fill="#d5dde6" stroke="#243041" strokeWidth="3" />
          <polygon points="36,18 50,26 50,44 36,52 22,44 22,26" fill="none" stroke="#243041" strokeWidth="3" />
        </>
      );
    case "gold":
      return (
        <>
          <path d="M36 6 L62 16 V34 C62 50 36 66 36 66 C36 66 10 50 10 34 V16 Z" fill="#f0c14a" stroke="#5a3e08" strokeWidth="3" />
          <path d="M36 18 L50 24 V34 C50 43 36 54 36 54 C36 54 22 43 22 34 V24 Z" fill="none" stroke="#5a3e08" strokeWidth="3" />
        </>
      );
    case "platinum":
      return (
        <>
          <polygon points="16,20 56,20 66,36 56,52 16,52 6,36" fill="#d8fff6" stroke="#0e3a36" strokeWidth="3" />
          <polygon points="24,28 48,28 54,36 48,44 24,44 18,36" fill="none" stroke="#0e3a36" strokeWidth="3" />
        </>
      );
    case "diamond":
      return (
        <>
          <polygon points="36,4 66,36 36,68 6,36" fill="#7ec8ff" stroke="#12324a" strokeWidth="3" />
          <polygon points="36,16 54,36 36,56 18,36" fill="none" stroke="#12324a" strokeWidth="3" />
        </>
      );
    case "titanium":
      return (
        <>
          <polygon points="24,8 48,8 64,24 64,48 48,64 24,64 8,48 8,24" fill="#8b97a6" stroke="#1c2430" strokeWidth="3" />
          <polygon points="30,18 42,18 54,30 54,42 42,54 30,54 18,42 18,30" fill="none" stroke="#1c2430" strokeWidth="3" />
        </>
      );
    case "vibranium":
      return (
        <>
          <polygon points="36,4 62,30 52,66 20,66 10,30" fill="#b388ff" stroke="#2a1450" strokeWidth="3" />
          <polygon points="36,16 50,32 44,56 28,56 22,32" fill="none" stroke="#2a1450" strokeWidth="3" />
        </>
      );
    case "adamantium":
      return (
        <>
          <polygon
            points="36,2 44,26 68,26 48,42 56,66 36,52 16,66 24,42 4,26 28,26"
            fill="#e7eef7"
            stroke="#1b2430"
            strokeWidth="3"
          />
          <circle cx="36" cy="38" r="7" fill="#d6ff3f" stroke="#1b2430" strokeWidth="3" />
        </>
      );
    default:
      return (
        <circle cx="36" cy="36" r="26" fill="none" stroke="#f4efe4" strokeWidth="3" strokeDasharray="5 6" />
      );
  }
}
