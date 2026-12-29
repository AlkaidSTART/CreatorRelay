export interface BrandLogoProps {
  /** Pixel width and height of the logo tile. */
  size?: number;
  className?: string;
  /** Accessible label; omit for decorative usage alongside the wordmark. */
  title?: string;
}

/**
 * CreatorRelay brand mark rendered inside a theme-adaptive squircle tile.
 * Preserves the exact geometric emblem paths while adapting the tile
 * background, border, highlight, and stroke ink to light/dark themes.
 */
export function BrandLogo({ size = 24, className = "", title }: BrandLogoProps) {
  const isDecorative = !title;

  return (
    <span
      className={`cr-brand-tile relative inline-grid shrink-0 place-items-center overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: `${Math.round(size * 0.27 * 10) / 10}px`,
      }}
      role={isDecorative ? undefined : "img"}
      aria-label={title}
      aria-hidden={isDecorative ? true : undefined}
    >
      <svg
        viewBox="171 196 640 640"
        width="100%"
        height="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block"
      >
        <g
          fill="none"
          stroke="var(--logo-ink)"
          strokeWidth="25"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Open Circular Arc (Creator / Local Workspace) */}
          <path d="M 668.1 459.8 A 204 204 0 1 1 567.8 335.9" />
          {/* Upper Relay Arc */}
          <path d="M 530 568 C 512 458, 578 340, 714 336" />
          {/* Lower Parallel Relay S-Arc */}
          <path d="M 474 636 C 550 632, 594 584, 596 516 C 598 448, 646 414, 714 412" />
        </g>

        {/* Focal Origin Dot */}
        <circle cx="472" cy="516" r="18" fill="var(--logo-ink)" />
      </svg>
    </span>
  );
}
