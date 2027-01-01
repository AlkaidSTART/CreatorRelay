import { memo } from "react";

// Draw each ridge once. Its contours gradually flatten into the surrounding paper.
const ridges = [
  [142, 135, 123, 130, 108, 112, 84, 92, 79, 51, 65, 46, 60, 76, 55, 68, 80, 76, 88, 78, 86],
  [147, 139, 131, 118, 120, 110, 113, 97, 98, 84, 96, 102, 90, 81, 75, 60, 45, 61, 66, 55, 45],
  [
    148, 148, 144, 139, 129, 128, 116, 121, 120, 127, 118, 108, 113, 107, 91, 86, 94, 85, 76, 65,
    72,
  ],
  [
    151, 151, 150, 146, 145, 143, 139, 130, 137, 131, 135, 132, 125, 119, 124, 112, 108, 98, 100,
    83, 87,
  ],
];
function ridgePath(heights: number[], index: number) {
  const points = Array.from({ length: 521 }, (_, x) => {
    const t = x / 26,
      i = Math.min(19, Math.floor(t)),
      f = t - i;
    const h = heights[i] + ((heights[i + 1] - heights[i]) * (1 - Math.cos(Math.PI * f))) / 2;
    const detail = [3, 1.4, 0.8, 0.35].reduce(
      (v, a, j) => v + a * Math.sin(x * 0.24 * 2.31 ** j + index * 7 + j),
      0,
    );
    return (h + detail).toFixed(1);
  });
  return "M" + points.map((y, x) => x + " " + y).join("L") + "V170H0Z";
}
const paths = ridges.map(ridgePath);
export const Landscape = memo(function Landscape() {
  return (
    <svg
      className="desk-landscape"
      aria-hidden="true"
      viewBox="0 0 520 160"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="desk-mist" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".85" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="341" cy="39" r="17" fill="#d97852" />
      {paths.map((path, i) => (
        <g key={i}>
          <path d={path} fill="var(--desk-paper)" />
          <path d={path} fill="url(#desk-mist)" opacity={[0.24, 0.43, 0.68, 0.96][i]} />
        </g>
      ))}
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.3">
        <path d="M142 61q5 -1 8 3q2 -5 8 -6M174 49q4 0 6 3q2 -4 7 -5M169 69q3 -1 5 2q2 -4 6 -4" />
      </g>
    </svg>
  );
});
