/**
 * spatialIcons.tsx — inline SVG emblems, tribe symbols, and Christ Aureole
 * for the G09 SVG-first Spatial Atlas.
 *
 * Adapted with provenance from `scripts/genealogy-build/lib/icons.mjs`,
 * `palette.mjs`, and `christ-halo.mjs` — converted cleanly to pure TypeScript/JSX
 * without external assets or runtime dependencies.
 */

import type { ReactNode } from 'react';

export type SpatialIconId =
  | 'person'
  | 'people'
  | 'ark'
  | 'tent'
  | 'ladder'
  | 'lion'
  | 'crown'
  | 'cross'
  | 'tree'
  | 'scroll'
  | 'book'
  | 'temple'
  | 'menorah'
  | 'camel'
  | 'ram'
  | 'mountain'
  | 'gate'
  | 'tribes'
  | 'globe'
  | 'tribe-reuben'
  | 'tribe-simeon'
  | 'tribe-levi'
  | 'tribe-judah'
  | 'tribe-dan'
  | 'tribe-naphtali'
  | 'tribe-gad'
  | 'tribe-asher'
  | 'tribe-issachar'
  | 'tribe-zebulun'
  | 'tribe-joseph'
  | 'tribe-benjamin';

export interface SpatialPalette {
  paper0: string;
  paper1: string;
  paperEdge: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  gold: string;
  goldLo: string;
  goldHi: string;
  goldGlow: string;
  cardTop: string;
  cardBot: string;
  cardBorder: string;
  megaTop: string;
  megaBot: string;
  megaBorder: string;
  messianic: string;
  matthew: string;
  luke: string;
  patriarch: string;
  cainite: string;
  relation: string;
  priest: string;
}

export const SPATIAL_PALETTE_LIGHT: SpatialPalette = {
  paper0: '#fffdf7',
  paper1: '#faf6ec',
  paperEdge: '#f0e8d8',
  ink: '#382c1b',
  inkSoft: '#6a583b',
  inkFaint: '#76654a',
  gold: '#b89038',
  goldLo: '#78521d',
  goldHi: '#e4c46e',
  goldGlow: '#f2d98e',
  cardTop: '#fffcf3',
  cardBot: '#fdf6e3',
  cardBorder: '#c8a65a',
  megaTop: '#fcf7ea',
  megaBot: '#faf7ef',
  megaBorder: '#c6b084',
  messianic: '#c19638',
  matthew: '#7657a0',
  luke: '#368090',
  patriarch: '#678246',
  cainite: '#9c503c',
  relation: '#9d8558',
  priest: '#416996',
};

export const SPATIAL_PALETTE_DARK: SpatialPalette = {
  paper0: '#211b13',
  paper1: '#18140e',
  paperEdge: '#100d09',
  ink: '#efe4ca',
  inkSoft: '#c9b790',
  inkFaint: '#92805b',
  gold: '#d5b05c',
  goldLo: '#b38d39',
  goldHi: '#f3d98b',
  goldGlow: '#f5df96',
  cardTop: '#2e2618',
  cardBot: '#241d12',
  cardBorder: '#8c7036',
  megaTop: '#272014',
  megaBot: '#1d1810',
  megaBorder: '#64522d',
  messianic: '#d8b35e',
  matthew: '#ad90ce',
  luke: '#64b4c4',
  patriarch: '#93b26a',
  cainite: '#cb8368',
  relation: '#c3ad78',
  priest: '#7aa4d6',
};

export function getSpatialPalette(dark: boolean): SpatialPalette {
  return dark ? SPATIAL_PALETTE_DARK : SPATIAL_PALETTE_LIGHT;
}

const ICON_PATHS: Record<SpatialIconId, ReactNode> = {
  person: (
    <>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.5 19c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
    </>
  ),
  people: (
    <>
      <circle cx="8.5" cy="8.6" r="2.7" />
      <circle cx="15.8" cy="9.2" r="2.3" />
      <path d="M3.5 18.5c0-2.9 2.2-4.9 5-4.9 1.4 0 2.6.5 3.5 1.3" />
      <path d="M12.6 18.5c.2-2.4 2-4 4.2-4 2.3 0 4.1 1.8 4.1 4.4" />
    </>
  ),
  ark: (
    <>
      <path d="M3 12.5c1.6 3 5 4.7 9 4.7s7.4-1.7 9-4.7" />
      <path d="M6.2 12.4V8.8h11.6v3.6" />
      <path d="M9.4 8.8V6.4h5.2v2.4" />
      <path d="M12 6.4V4.6" />
    </>
  ),
  tent: (
    <>
      <path d="M3 18.5 12 4l9 14.5" />
      <path d="M12 4v14.5" />
      <path d="M9.6 18.5c.3-2 1.1-3.4 2.4-3.4s2.1 1.4 2.4 3.4" />
    </>
  ),
  ladder: (
    <>
      <path d="M8 3.5 6.5 20.5M16 3.5 17.5 20.5" />
      <path d="M7.3 7.5h9.1M7.1 11.2h9.5M6.9 14.9h9.9" />
    </>
  ),
  lion: (
    <>
      <path d="M16.62 10.09 Q19 12 16.62 13.91 Q16.95 16.95 13.91 16.62 Q12 19 10.09 16.62 Q7.05 16.95 7.38 13.91 Q5 12 7.38 10.09 Q7.05 7.05 10.09 7.38 Q12 5 13.91 7.38 Q16.95 7.05 16.62 10.09 Z" />
      <circle cx="12" cy="12.3" r="3.5" />
      <circle cx="10.7" cy="11.7" r=".55" fill="currentColor" stroke="none" />
      <circle cx="13.3" cy="11.7" r=".55" fill="currentColor" stroke="none" />
      <path d="M11.2 13.1h1.6l-.8 1z" fill="currentColor" stroke="none" />
      <path d="M12 14.1v.7M10.8 15c.7.5 1.7.5 2.4 0" />
    </>
  ),
  crown: (
    <>
      <path d="M4 16.5 3 7l5 4 4-6.5 4 6.5 5-4-1 9.5z" />
      <path d="M4 16.5h16" />
    </>
  ),
  cross: <path d="M12 3.2v17.6M6.6 9.2h10.8" />,
  tree: (
    <>
      <path d="M12 21v-6.4" />
      <path d="M9.2 15c-2.3 0-4-1.6-4-3.7 0-1.4.8-2.6 2-3.2-.1-.3-.1-.5-.1-.8 0-1.9 1.5-3.4 3.4-3.4 1.2 0 2.3.6 2.9 1.6.5-.3 1.1-.5 1.7-.5 1.9 0 3.4 1.5 3.4 3.4 0 .3 0 .5-.1.8 1.1.5 1.9 1.7 1.9 3.1 0 2.1-1.7 3.7-4 3.7z" />
      <path d="M12 15.2 9.9 13M12 12.6l2-2" />
    </>
  ),
  scroll: (
    <>
      <path d="M7 5.5h10.5v11a2.5 2.5 0 0 1-2.5 2.5H6.5" />
      <path d="M9.5 9h5.5M9.5 12h5.5" />
      <path d="M7 5.5A2 2 0 0 0 5 7.5 2 2 0 0 0 7 9.5M6.5 19a2.2 2.2 0 0 0 2.2-2.2V7.5" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.2v13" />
      <path d="M12 6.2C10.4 5 8.4 4.6 5.5 4.6v12.6c2.9 0 4.9.4 6.5 1.6 1.6-1.2 3.6-1.6 6.5-1.6V4.6c-2.9 0-4.9.4-6.5 1.6z" />
    </>
  ),
  temple: (
    <>
      <path d="M3.5 8 12 3.5 20.5 8z" />
      <path d="M4.5 8v8.5M9 8v8.5M15 8v8.5M19.5 8v8.5" />
      <path d="M3 20h18M3.5 16.5h17" />
    </>
  ),
  menorah: (
    <>
      <path d="M12 16.5V7" />
      <path d="M12 12.4c0-2.1-1-3.4-2.9-3.4M9.1 9V7" />
      <path d="M12 13.1c0-2.9-1.8-4.6-4.4-4.6M7.6 8.5V7" />
      <path d="M12 13.8c0-3.7-2.6-5.8-5.9-5.8M6.1 8V7" />
      <path d="M12 12.4c0-2.1 1-3.4 2.9-3.4M14.9 9V7" />
      <path d="M12 13.1c0-2.9 1.8-4.6 4.4-4.6M16.4 8.5V7" />
      <path d="M12 13.8c0-3.7 2.6-5.8 5.9-5.8M17.9 8V7" />
      <path d="M9.5 16.5h5M10.7 18.6h2.6M12 16.5v2.1" />
    </>
  ),
  camel: (
    <>
      <path d="M3.6 15c-.4-1.9.4-3.4 1.6-3.4.8 0 1.4.7 1.7 1.9.5-2.3 1.5-3.8 2.8-3.8 1.1 0 1.9 1.2 2.4 3.1" />
      <path d="M12.1 12.8c.4-2.3 1.4-3.9 2.8-3.9.8 0 1.4.5 1.8 1.2l.8 1.6c.3.6-.1 1.3-.6 1.6" />
      <path d="M5.6 15.2 6 19M8.4 14.1l.2 5.3M12.2 13.1l.2 6.3M15.4 14.6l.2 4.8" />
    </>
  ),
  ram: (
    <>
      <path d="M12 10.4c-1.5 0-2.6 1.2-2.6 2.9 0 2 1.2 3.5 2.6 3.5s2.6-1.5 2.6-3.5c0-1.7-1.1-2.9-2.6-2.9z" />
      <circle cx="11" cy="12.9" r=".5" fill="currentColor" stroke="none" />
      <circle cx="13" cy="12.9" r=".5" fill="currentColor" stroke="none" />
      <path d="M12 14.5v.9M11.2 15.7c.5.4 1.1.4 1.6 0" />
      <path d="M9.5 11C9 8.8 7.2 7.4 5.4 8.1 3.7 8.7 3.1 10.7 4 12.3c.7 1.3 2.2 1.7 3.2.9.8-.65.9-1.9.1-2.6-.6-.55-1.6-.35-1.9.45" />
      <path d="M14.5 11c.5-2.2 2.3-3.6 4.1-2.9 1.7.6 2.3 2.6 1.4 4.2-.7 1.3-2.2 1.7-3.2.9-.8-.65-.9-1.9-.1-2.6.6-.55 1.6-.35 1.9.45" />
    </>
  ),
  mountain: (
    <>
      <path d="M2.5 18.5 9 8l3.2 4.8L15 8.5l6.5 10z" />
      <path d="M7.4 10.4 9 8l1.6 2.4" />
    </>
  ),
  gate: (
    <>
      <path d="M5 20V9a7 7 0 0 1 14 0v11" />
      <path d="M5 20h14" />
      <path d="M9 20v-7a3 3 0 0 1 6 0v7" />
    </>
  ),
  tribes: (
    <>
      <rect x="4.5" y="4.5" width="4" height="4" rx=".8" />
      <rect x="10" y="4.5" width="4" height="4" rx=".8" />
      <rect x="15.5" y="4.5" width="4" height="4" rx=".8" />
      <rect x="4.5" y="10" width="4" height="4" rx=".8" />
      <rect x="10" y="10" width="4" height="4" rx=".8" />
      <rect x="15.5" y="10" width="4" height="4" rx=".8" />
      <rect x="4.5" y="15.5" width="4" height="4" rx=".8" />
      <rect x="10" y="15.5" width="4" height="4" rx=".8" />
      <rect x="15.5" y="15.5" width="4" height="4" rx=".8" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M3.8 12h16.4M12 3.8v16.4" />
      <path d="M12 3.8c2.6 2.3 4 5.2 4 8.2s-1.4 5.9-4 8.2c-2.6-2.3-4-5.2-4-8.2s1.4-5.9 4-8.2z" />
    </>
  ),
  // 12 symbolic emblems for Jacob's sons (REF06)
  'tribe-reuben': (
    <>
      <path d="M4 9.5c2-1.8 4-1.8 6 0s4 1.8 6 0 2-1.3 4 0" />
      <path d="M4 14.5c2-1.8 4-1.8 6 0s4 1.8 6 0 2-1.3 4 0" />
    </>
  ),
  'tribe-simeon': (
    <>
      <path d="M7 18 17 6M14.5 6H17v2.5" />
      <path d="M17 18 7 6M9.5 6H7v2.5" />
    </>
  ),
  'tribe-levi': (
    <>
      <path d="M12 16.5V7" />
      <path d="M12 12.6c0-2.1-1.2-3.4-3-3.4V7M12 12.6c0-2.1 1.2-3.4 3-3.4V7" />
      <path d="M12 14c0-3.2-2.4-5-5.2-5V7M12 14c0-3.2 2.4-5 5.2-5V7" />
      <path d="M9 17.5h6" />
    </>
  ),
  'tribe-judah': (
    <>
      <path d="M4.5 16.5 3.8 8l4.7 3.5L12 5.5l3.5 6L20.2 8l-.7 8.5z" />
      <path d="M5.5 18.5h13" />
    </>
  ),
  'tribe-dan': (
    <>
      <path d="M12 5v14M6 9h12M7.5 19h9" />
      <path d="M6 9l-2 5h4zM18 9l-2 5h4z" />
    </>
  ),
  'tribe-naphtali': (
    <>
      <path d="M8 17.5V12l4-3.5 4 3.5v5.5" />
      <path d="M9 8.5 7 5M15 8.5 17 5M12 8.5V4.5" />
    </>
  ),
  'tribe-gad': (
    <>
      <path d="M12 4.5 18 7v5.2c0 3.7-2.6 6.2-6 7.3-3.4-1.1-6-3.6-6-7.3V7z" />
      <path d="M12 8v7M9 11.5h6" />
    </>
  ),
  'tribe-asher': (
    <>
      <path d="M12 19.5V6.5" />
      <path d="M12 14.5c-2.5 0-4-1.4-4-3.2 2 0 4 1.2 4 3.2zM12 12c2.5 0 4-1.4 4-3.2-2 0-4 1.2-4 3.2z" />
      <path d="M12 9.5c-2 0-3.3-1.1-3.3-2.5 1.7 0 3.3.9 3.3 2.5z" />
    </>
  ),
  'tribe-issachar': (
    <>
      <path d="M5 12h14M7 7.5l2 4.5-2 4.5M17 7.5l-2 4.5 2 4.5" />
      <circle cx="12" cy="7.5" r="2" />
    </>
  ),
  'tribe-zebulun': (
    <>
      <path d="M12 5v11M8 9.5h8" />
      <path d="M5 15.5c2 2.5 4.5 3.5 7 3.5s5-1 7-3.5" />
      <path d="M12 6.5 16.5 12H12z" />
    </>
  ),
  'tribe-joseph': (
    <>
      <path d="M12 19V5.5" />
      <path d="M8.5 17.5c0-3 1.5-5.5 3.5-7 2 1.5 3.5 4 3.5 7" />
      <path d="M6.5 13h11" />
    </>
  ),
  'tribe-benjamin': (
    <>
      <path d="M5 17c1.8-6.5 6-10 12-10-1.5 4.5-5.5 8.5-12 10z" />
      <path d="M5 17 17 7M14.5 7H17v2.5" />
    </>
  ),
};

export function SpatialIcon({
  id,
  x,
  y,
  size = 20,
  color,
  strokeWidth = 1.65,
}: {
  id: SpatialIconId;
  x: number;
  y: number;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[id] ?? ICON_PATHS.person}
    </svg>
  );
}

/** Radiant multi-ray Christ Aureole rendered behind the Messiah card on L0. */
export function ChristAureole({
  cx,
  cy,
  radius,
  palette,
  dark,
}: {
  cx: number;
  cy: number;
  radius: number;
  palette: SpatialPalette;
  dark: boolean;
}) {
  const sy = 0.68;
  const pt = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy];
  const rays = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const long = i % 2 === 0;
    const r1 = radius * 0.8;
    const r2 = long ? radius * 1.72 : radius * 1.22;
    const dth = long ? 0.032 : 0.022;
    const [tx, ty] = pt(a, r2);
    const [b1x, b1y] = pt(a - dth, r1);
    const [b2x, b2y] = pt(a + dth, r1);
    return (
      <path
        key={i}
        d={`M${b1x.toFixed(1)} ${b1y.toFixed(1)} L${tx.toFixed(1)} ${ty.toFixed(1)} L${b2x.toFixed(1)} ${b2y.toFixed(1)} Z`}
        fill="url(#g09-christ-ray)"
        opacity={long ? 0.62 : 0.34}
      />
    );
  });
  const crossRays = [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => {
    const [tx, ty] = pt(a, radius * 1.98);
    const [b1x, b1y] = pt(a - 0.055, radius * 0.78);
    const [b2x, b2y] = pt(a + 0.055, radius * 0.78);
    return (
      <path
        key={`c-${i}`}
        d={`M${b1x.toFixed(1)} ${b1y.toFixed(1)} L${tx.toFixed(1)} ${ty.toFixed(1)} L${b2x.toFixed(1)} ${b2y.toFixed(1)} Z`}
        fill="url(#g09-christ-ray)"
        opacity={0.72}
      />
    );
  });

  return (
    <g aria-hidden="true" pointerEvents="none">
      <ellipse
        cx={cx}
        cy={cy}
        rx={radius * 2.45}
        ry={radius * 2.45 * sy}
        fill="url(#g09-christ-bloom)"
      />
      <ellipse
        cx={cx}
        cy={cy}
        rx={radius * 1.56}
        ry={radius * 1.56 * sy}
        fill="none"
        stroke={dark ? palette.goldHi : palette.gold}
        strokeWidth="0.85"
        opacity={dark ? 0.22 : 0.14}
      />
      {rays}
      {crossRays}
      <ellipse
        cx={cx}
        cy={cy}
        rx={radius * 0.92}
        ry={radius * 0.92 * sy}
        fill="none"
        stroke={palette.goldHi}
        strokeWidth="1.2"
        opacity="0.55"
      />
    </g>
  );
}

export function FitViewIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style={{ display: 'block' }}>
      <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" />
      <path d="M8 1v2.2M8 12.8V15M1 8h2.2M12.8 8H15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function SparkStarIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" style={{ display: 'inline-block', verticalAlign: '-2px' }}>
      <path d="M8 1.5l1.65 4.85L14.5 8l-4.85 1.65L8 14.5l-1.65-4.85L1.5 8l4.85-1.65z" fill="currentColor" />
    </svg>
  );
}

/** Centered editorial stage crest divider rendered inside SVG scene headers. */
export function EditorialOrnament({
  cx,
  y,
  span = 160,
  color,
}: {
  cx: number;
  y: number;
  span?: number;
  color: string;
}) {
  return (
    <g aria-hidden="true" pointerEvents="none" opacity="0.82">
      <line x1={cx - span} y1={y} x2={cx - 18} y2={y} stroke={color} strokeWidth="1" strokeOpacity="0.45" />
      <line x1={cx + 18} y1={y} x2={cx + span} y2={y} stroke={color} strokeWidth="1" strokeOpacity="0.45" />
      <path
        d={`M${cx} ${y - 6} L${cx + 5} ${y} L${cx} ${y + 6} L${cx - 5} ${y} Z`}
        fill={color}
        fillOpacity="0.22"
        stroke={color}
        strokeWidth="1.2"
      />
      <circle cx={cx - 12} cy={y} r="1.8" fill={color} />
      <circle cx={cx + 12} cy={y} r="1.8" fill={color} />
    </g>
  );
}

/** Delicate golden crown & covenant scroll crest above L0 Atlas title (REF04). */
export function EditorialCrownCrest({
  cx,
  y,
  color,
  hiColor,
}: {
  cx: number;
  y: number;
  color: string;
  hiColor: string;
}) {
  return (
    <g transform={`translate(${cx}, ${y})`} aria-hidden="true" pointerEvents="none">
      <path
        d="M-18 6 L-15 -7 L-7 0 L0 -12 L7 0 L15 -7 L18 6 Z"
        fill={hiColor}
        fillOpacity="0.28"
        stroke={color}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="-19" y="6" width="38" height="4" rx="2" fill={color} fillOpacity="0.35" stroke={color} strokeWidth="1.1" />
      <circle cx="0" cy="-14" r="2" fill={hiColor} stroke={color} strokeWidth="0.9" />
      <circle cx="-15" cy="-9" r="1.4" fill={hiColor} />
      <circle cx="15" cy="-9" r="1.4" fill={hiColor} />
    </g>
  );
}

/** Warm engraving-style patriarch portrait inside Jacob's central medallion (REF06). */
export function JacobPatriarchPortrait({
  palette,
  compact = false,
}: {
  palette: SpatialPalette;
  compact?: boolean;
}) {
  const s = compact ? 0.72 : 1;
  const ty = compact ? -48 : -54;
  return (
    <g transform={`translate(0, ${ty}) scale(${s})`} aria-hidden="true" pointerEvents="none">
      <circle cx="0" cy="0" r="32" fill={palette.paper0} stroke={palette.gold} strokeWidth="1.2" opacity="0.92" />
      <circle cx="0" cy="0" r="28" fill={palette.goldGlow} opacity="0.16" />
      {/* Patriarch headcloth & mantle */}
      <path
        d="M-19 23 C-19 10, -14 2, 0 2 C14 2, 19 10, 19 23"
        fill={palette.gold}
        fillOpacity="0.18"
        stroke={palette.goldLo}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M-13 -4 C-14 -16, -8 -23, 0 -23 C8 -23, 14 -16, 13 -4 L15 8 C12 5, 10 3, 9 1 C7 -5, 5 -10, 0 -10 C-5 -10, -7 -5, -9 1 C-10 3, -12 5, -15 8 Z"
        fill={palette.paper1}
        stroke={palette.goldLo}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Headband */}
      <path d="M-12 -12 Q0 -15 12 -12" fill="none" stroke={palette.gold} strokeWidth="1.6" strokeLinecap="round" />
      {/* Face & beard engraving */}
      <circle cx="0" cy="-4" r="7.5" fill={palette.cardTop} stroke={palette.inkSoft} strokeWidth="1.15" />
      <path d="M-3 -5.5 h1.6 M1.4 -5.5 h1.6" stroke={palette.ink} strokeWidth="1.15" strokeLinecap="round" />
      <path
        d="M-7 -1 C-7 8, -3.5 16, 0 18 C3.5 16, 7 8, 7 -1 C4.5 1.5, -4.5 1.5, -7 -1 Z"
        fill={palette.paper0}
        stroke={palette.inkSoft}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M-3 4 v7 M0 3 v10 M3 4 v7" stroke={palette.inkFaint} strokeWidth="0.8" strokeLinecap="round" />
    </g>
  );
}

/** Small covenant tent & stars vignette for REF09 editorial side panel. */
export function AbrahamCovenantVignette({ palette }: { palette: SpatialPalette }) {
  return (
    <g aria-hidden="true" pointerEvents="none">
      <circle cx="-12" cy="-12" r="1.4" fill={palette.goldHi} />
      <circle cx="4" cy="-16" r="1.7" fill={palette.gold} />
      <circle cx="17" cy="-10" r="1.3" fill={palette.goldHi} />
      <path
        d="M-20 14 L0 -6 L20 14 Z"
        fill={palette.gold}
        fillOpacity="0.16"
        stroke={palette.goldLo}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M0 -6 L-4 14 M0 -6 L4 14" stroke={palette.gold} strokeWidth="1" opacity="0.7" />
      <line x1="-24" y1="14" x2="24" y2="14" stroke={palette.inkFaint} strokeWidth="1" />
    </g>
  );
}

// Editorial miniatures, deliberately symbolic. They carry no historical or
// relationship data. Names, links and sources stay in the surrounding card.
const mantle: Record<string, string> = {
  abram: '#82522e', sarah: '#80514f', bethuel: '#5e6556',
  isaac: '#345765', rebekah: '#486854', jacob: '#825b25',
  esau: '#883b26', leah: '#615379', rachel: '#306663',
};

export function FamilyMiniature({ personId, x, y, size }: {
  personId: string; x: number; y: number; size: number;
}) {
  const veil = ['sarah', 'rebekah', 'leah', 'rachel'].includes(personId);
  const turned = ['sarah', 'rebekah', 'rachel', 'bethuel', 'esau'].includes(personId);
  const elder = ['abram', 'bethuel', 'sarah'].includes(personId);
  const cloth = mantle[personId] ?? '#635440';
  const hair = elder ? '#e5d7b8' : personId === 'esau' ? '#80361f' : '#42332a';
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 80})`} pointerEvents="none" aria-hidden="true"
      data-g09-miniature={personId} strokeLinejoin="round" strokeLinecap="round">
      <circle r="39" fill="#f3e5c4" stroke={cloth} strokeWidth="1.5" />
      <circle r="35.5" fill="none" stroke="#ad8751" strokeDasharray="1 3" />
      <g transform={turned ? 'scale(-1 1)' : undefined}>
        <path d="M-23 23 Q-21 7 -20 -6 C-19 -37 11 -39 17 -17 L10 12 Q18 18 23 25 Q2 43 -23 23Z"
          fill={cloth} stroke="#563b2a" strokeWidth="1.4" />
        <path d="M-9 -16 Q-2 -26 12 -18 L15 -11 14 -6 20 2 15 4 15 8 12 13 5 14 2 22 -13 14Z"
          fill="#dcac78" stroke="#5d3925" strokeWidth="1.6" />
        <path d="M-8 -14 Q-5 -3 2 1 L9 1 4 11 0 15 -14 11Z" fill="#a36a44" opacity=".8" />
        <path d="M5 -8 Q9 -11 13 -8 M7 -5 L11 -5 M8 6 L14 6" fill="none" stroke="#513122" strokeWidth="1.8" />
        <path d="M0 -12 Q0 -3 5 -1 L-3 5 -9 -9Z" fill={hair} />
        {veil ? (
          <g>
            <path d="M15 -15 C4 -29 -14 -8 -5 5 Q6 21 18 21 L13 27 Q-13 22 -18 7 C-26 -21 -3 -42 15 -20Z"
              fill="#f4e3bf" stroke="#795439" strokeWidth="1.4" />
            <path d="M-17 1 Q-16 -23 4 -23 M-15 6 Q-9 20 11 24" fill="none" stroke="#bd9150" strokeWidth="2" />
            <circle cx="-2" cy="5" r="2.6" fill="#ffda74" stroke="#715229" />
          </g>
        ) : (
          <g>
            <path d="M-2 -4 Q1 3 10 3 L15 5 Q19 17 10 25 Q-6 18 -8 3Z" fill={hair} stroke="#583e2c" strokeWidth="1.5" />
            <path d="M-1 6 Q0 12 8 18 M5 9 L11 16 M12 9 L13 13" fill="none"
              stroke={elder ? '#987356' : '#b79469'} strokeWidth="1.3" />
            <path d="M-19 -3 C-20 -32 2 -38 16 -18 Q-2 -19 -19 -3Z" fill={personId === 'esau' ? hair : '#f6e8c9'}
              stroke="#6b4c36" strokeWidth="1.5" />
            <path d="M-17 -11 Q-6 -22 13 -21" stroke={cloth} strokeWidth="3" fill="none" />
          </g>
        )}
        <path d="M-23 23 Q-16 12 -11 10 L5 28 M-18 25 L-12 18 -5 28" stroke="#d4ae6c" strokeWidth="1.6" fill="none" />
      </g>
    </g>
  );
}
