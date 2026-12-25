import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BackgroundTemplate, ThemeMode } from '../types/family';
import { NODE_HEIGHT, NODE_WIDTH } from '../utils/layout';
import type { PersonFlowNode } from './PersonNode';

export interface SvgBackdropBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Computes the dynamic padded bounding box around all current cards so both the live
 * background SVG and PNG export frame the entire family tree cleanly.
 */
export function computeBackgroundBounds(
  nodes: Pick<PersonFlowNode, 'position' | 'measured'>[],
  template: BackgroundTemplate
): SvgBackdropBounds | null {
  if (nodes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    const w = node.measured?.width ?? NODE_WIDTH;
    const h = node.measured?.height ?? NODE_HEIGHT;
    if (node.position.x < minX) minX = node.position.x;
    if (node.position.y < minY) minY = node.position.y;
    if (node.position.x + w > maxX) maxX = node.position.x + w;
    if (node.position.y + h > maxY) maxY = node.position.y + h;
  }

  const contentW = Math.max(NODE_WIDTH, maxX - minX);
  const contentH = Math.max(NODE_HEIGHT, maxY - minY);

  let padX = 110;
  let padTop = 95;
  let padBottom = 105;

  if (template === 'forest') {
    padX = Math.max(175, Math.round(contentW * 0.22));
    padTop = Math.max(180, Math.round(contentH * 0.22));
    padBottom = Math.max(150, Math.round(contentH * 0.18));
  } else if (template === 'botanical') {
    padX = Math.max(155, Math.round(contentW * 0.16));
    padTop = Math.max(125, Math.round(contentH * 0.14));
    padBottom = Math.max(125, Math.round(contentH * 0.14));
  } else if (template === 'parchment') {
    padX = 104;
    padTop = 88;
    padBottom = 88;
  }

  const x = Math.round(minX - padX);
  const y = Math.round(minY - padTop);
  const width = Math.round(contentW + padX * 2);
  const height = Math.round(contentH + padTop + padBottom);

  return { x, y, width, height, minX, maxX, minY, maxY };
}

interface TreeBackgroundSvgProps {
  nodes: PersonFlowNode[];
  template: BackgroundTemplate;
  theme: ThemeMode;
}

/**
 * Portals lightweight, pure-vector dynamic SVG templates directly inside React Flow's
 * `.react-flow__viewport` layer underneath edges & nodes so they pan, zoom, adapt live
 * to card changes, and render cleanly inside PNG exports.
 */
export function TreeBackgroundSvg({ nodes, template, theme }: TreeBackgroundSvgProps) {
  const [viewportEl, setViewportEl] = useState<Element | null>(null);

  useEffect(() => {
    const findViewport = () => document.querySelector('.react-flow__viewport');
    const existing = findViewport();
    if (existing) {
      setViewportEl(existing);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      setViewportEl(findViewport());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const bounds = useMemo(
    () => computeBackgroundBounds(nodes, template),
    [nodes, template]
  );

  if (!viewportEl || template === 'minimal' || !bounds) {
    return null;
  }

  const palette =
    theme === 'dark'
      ? {
          greenDark: '#4f8c6e',
          greenMid: '#6ba888',
          brownDark: '#b29175',
          brownMid: '#8f7058',
        }
      : {
          greenDark: '#1f3a2e',
          greenMid: '#2d4c3b',
          brownDark: '#4a3728',
          brownMid: '#6b4f3a',
        };

  return createPortal(
    <div
      className="family-svg-backdrop"
      style={{
        position: 'absolute',
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`,
        pointerEvents: 'none',
        zIndex: 0,
        transition: 'left 260ms ease-out, top 260ms ease-out, width 260ms ease-out, height 260ms ease-out',
      }}
    >
      {template === 'botanical' && (
        <BotanicalCornersSvg width={bounds.width} height={bounds.height} palette={palette} />
      )}
      {template === 'forest' && (
        <ForestTreeOfLifeSvg width={bounds.width} height={bounds.height} palette={palette} />
      )}
      {template === 'parchment' && (
        <ParchmentFrameSvg width={bounds.width} height={bounds.height} palette={palette} />
      )}
    </div>,
    viewportEl
  );
}

interface Palette {
  greenDark: string;
  greenMid: string;
  brownDark: string;
  brownMid: string;
}

/**
 * Template 2: Botanical fine-line corner sprigs (dark bottle green leaves + thin brown stems)
 */
function BotanicalCornersSvg({
  width,
  height,
  palette,
}: {
  width: number;
  height: number;
  palette: Palette;
}) {
  // Reusable delicate botanical branch for top-left corner, mirrored into all 4 corners
  const sprig = (
    <g>
      {/* Main curving brown stem */}
      <path
        d="M 16 18 C 68 24, 128 52, 186 112"
        fill="none"
        stroke={palette.brownDark}
        strokeWidth={1.8}
        strokeLinecap="round"
        opacity={0.18}
      />
      {/* Secondary lower stem */}
      <path
        d="M 22 28 C 36 86, 62 142, 118 196"
        fill="none"
        stroke={palette.brownMid}
        strokeWidth={1.5}
        strokeLinecap="round"
        opacity={0.16}
      />
      {/* Delicate twig offshoot */}
      <path
        d="M 78 44 C 118 28, 162 24, 212 32"
        fill="none"
        stroke={palette.brownMid}
        strokeWidth={1.2}
        strokeLinecap="round"
        opacity={0.15}
      />
      <path
        d="M 44 88 C 30 132, 26 176, 36 226"
        fill="none"
        stroke={palette.brownMid}
        strokeWidth={1.2}
        strokeLinecap="round"
        opacity={0.15}
      />

      {/* Bottle-green fine-line leaves along upper branch */}
      <g fill={palette.greenDark} fillOpacity={0.1} stroke={palette.greenDark} strokeWidth={1.3} strokeOpacity={0.17}>
        <path d="M 68 38 C 78 16, 102 14, 114 28 C 98 38, 80 42, 68 38 Z" />
        <path d="M 118 62 C 134 40, 158 40, 168 56 C 150 66, 132 68, 118 62 Z" />
        <path d="M 152 88 C 170 72, 194 78, 200 96 C 180 100, 164 98, 152 88 Z" />
        <path d="M 110 54 C 96 70, 96 92, 114 98 C 122 82, 122 66, 110 54 Z" />
        <path d="M 158 28 C 174 12, 198 14, 208 26 C 192 34, 174 34, 158 28 Z" />
      </g>

      {/* Bottle-green leaves along vertical branch */}
      <g fill={palette.greenMid} fillOpacity={0.1} stroke={palette.greenMid} strokeWidth={1.3} strokeOpacity={0.17}>
        <path d="M 40 76 C 18 86, 14 110, 28 122 C 38 106, 44 90, 40 76 Z" />
        <path d="M 64 124 C 44 140, 46 164, 62 174 C 70 156, 72 138, 64 124 Z" />
        <path d="M 92 162 C 76 180, 82 204, 100 208 C 104 190, 102 174, 92 162 Z" />
        <path d="M 56 112 C 74 100, 94 104, 100 120 C 84 126, 68 124, 56 112 Z" />
        <path d="M 32 168 C 14 182, 16 206, 28 218 C 36 202, 38 184, 32 168 Z" />
      </g>

      {/* Tiny botanical berries */}
      <g fill={palette.brownDark} fillOpacity={0.18}>
        <circle cx="194" cy="118" r="2.6" />
        <circle cx="124" cy="202" r="2.4" />
        <circle cx="218" cy="34" r="2.2" />
        <circle cx="38" cy="232" r="2.2" />
      </g>
    </g>
  );

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      {/* Top-Left */}
      <g>{sprig}</g>
      {/* Top-Right */}
      <g transform={`translate(${width}, 0) scale(-1, 1)`}>{sprig}</g>
      {/* Bottom-Left */}
      <g transform={`translate(0, ${height}) scale(1, -1)`}>{sprig}</g>
      {/* Bottom-Right */}
      <g transform={`translate(${width}, ${height}) scale(-1, -1)`}>{sprig}</g>
    </svg>
  );
}

/**
 * Template 3: Forest / Tree of Life — dynamic silhouette scaling organically to the bounding box
 * of all existing & newly added family cards.
 */
function ForestTreeOfLifeSvg({
  width,
  height,
  palette,
}: {
  width: number;
  height: number;
  palette: Palette;
}) {
  const cx = width / 2;
  const bottomY = height - 18;
  const trunkTopY = height * 0.44;
  const trunkBaseHalf = Math.min(44, Math.max(22, width * 0.032));
  const trunkNeckHalf = Math.min(18, Math.max(9, width * 0.013));
  const canopySpreadX = width * 0.43;
  const canopyTopY = height * 0.06;
  const canopyMidY = height * 0.36;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      {/* 1. Layered translucent bottle-green canopy embracing all generations */}
      <g>
        {/* Outer soft canopy halo */}
        <ellipse
          cx={cx}
          cy={height * 0.34}
          rx={canopySpreadX * 1.06}
          ry={height * 0.32}
          fill={palette.greenMid}
          fillOpacity={0.07}
        />
        {/* Upper central crown */}
        <ellipse
          cx={cx}
          cy={canopyTopY + height * 0.19}
          rx={canopySpreadX * 0.72}
          ry={height * 0.21}
          fill={palette.greenDark}
          fillOpacity={0.09}
        />
        {/* Left generational crown */}
        <ellipse
          cx={cx - canopySpreadX * 0.56}
          cy={canopyMidY + height * 0.04}
          rx={canopySpreadX * 0.54}
          ry={height * 0.24}
          fill={palette.greenDark}
          fillOpacity={0.08}
        />
        {/* Right generational crown */}
        <ellipse
          cx={cx + canopySpreadX * 0.56}
          cy={canopyMidY + height * 0.04}
          rx={canopySpreadX * 0.54}
          ry={height * 0.24}
          fill={palette.greenDark}
          fillOpacity={0.08}
        />
        {/* Subtle fine-line organic crown contour */}
        <path
          d={`
            M ${cx - canopySpreadX * 0.96} ${height * 0.54}
            C ${cx - canopySpreadX * 1.08} ${height * 0.28},
              ${cx - canopySpreadX * 0.62} ${canopyTopY},
              ${cx} ${canopyTopY}
            C ${cx + canopySpreadX * 0.62} ${canopyTopY},
              ${cx + canopySpreadX * 1.08} ${height * 0.28},
              ${cx + canopySpreadX * 0.96} ${height * 0.54}
          `}
          fill="none"
          stroke={palette.greenDark}
          strokeWidth={1.4}
          strokeDasharray="5 7"
          strokeOpacity={0.14}
        />
      </g>

      {/* 2. Ground line & subtle spreading roots behind the oldest (bottom) generation */}
      <g
        fill="none"
        stroke={palette.brownDark}
        strokeLinecap="round"
        strokeOpacity={0.16}
      >
        <path
          d={`M ${cx - width * 0.28} ${bottomY} Q ${cx} ${bottomY - 14} ${cx + width * 0.28} ${bottomY}`}
          strokeWidth={1.6}
        />
        <path
          d={`M ${cx - trunkBaseHalf * 1.1} ${bottomY - 10} C ${cx - width * 0.12} ${bottomY - 4}, ${cx - width * 0.2} ${bottomY + 2}, ${cx - width * 0.26} ${bottomY + 6}`}
          strokeWidth={1.8}
        />
        <path
          d={`M ${cx + trunkBaseHalf * 1.1} ${bottomY - 10} C ${cx + width * 0.12} ${bottomY - 4}, ${cx + width * 0.2} ${bottomY + 2}, ${cx + width * 0.26} ${bottomY + 6}`}
          strokeWidth={1.8}
        />
      </g>

      {/* 3. Graceful tapered warm-brown trunk & sweeping roots */}
      <path
        d={`
          M ${cx - trunkBaseHalf * 2.1} ${bottomY}
          C ${cx - trunkBaseHalf * 1.1} ${bottomY - 24},
            ${cx - trunkBaseHalf * 0.9} ${height * 0.78},
            ${cx - trunkNeckHalf} ${trunkTopY}
          L ${cx + trunkNeckHalf} ${trunkTopY}
          C ${cx + trunkBaseHalf * 0.9} ${height * 0.78},
            ${cx + trunkBaseHalf * 1.1} ${bottomY - 24},
            ${cx + trunkBaseHalf * 2.1} ${bottomY}
          Z
        `}
        fill={palette.brownDark}
        fillOpacity={0.11}
      />

      {/* 4. Minimalist vector branches arching dynamically to embrace the full tree width */}
      <g
        fill="none"
        stroke={palette.brownDark}
        strokeLinecap="round"
        strokeOpacity={0.15}
      >
        {/* Central spine upward */}
        <path
          d={`M ${cx} ${bottomY - 16} C ${cx - 6} ${height * 0.64}, ${cx + 5} ${height * 0.38}, ${cx} ${height * 0.14}`}
          strokeWidth={3.2}
        />
        {/* Primary Left Bough */}
        <path
          d={`M ${cx - 4} ${height * 0.56} C ${cx - width * 0.14} ${height * 0.48}, ${cx - width * 0.28} ${height * 0.38}, ${cx - width * 0.39} ${height * 0.26}`}
          strokeWidth={2.6}
        />
        {/* Primary Right Bough */}
        <path
          d={`M ${cx + 4} ${height * 0.56} C ${cx + width * 0.14} ${height * 0.48}, ${cx + width * 0.28} ${height * 0.38}, ${cx + width * 0.39} ${height * 0.26}`}
          strokeWidth={2.6}
        />
        {/* Lower Left Bough */}
        <path
          d={`M ${cx - 8} ${height * 0.68} C ${cx - width * 0.16} ${height * 0.64}, ${cx - width * 0.31} ${height * 0.57}, ${cx - width * 0.42} ${height * 0.48}`}
          strokeWidth={2}
        />
        {/* Lower Right Bough */}
        <path
          d={`M ${cx + 8} ${height * 0.68} C ${cx + width * 0.16} ${height * 0.64}, ${cx + width * 0.31} ${height * 0.57}, ${cx + width * 0.42} ${height * 0.48}`}
          strokeWidth={2}
        />
        {/* Upper Crown Forks */}
        <path
          d={`M ${cx} ${height * 0.34} C ${cx - width * 0.1} ${height * 0.24}, ${cx - width * 0.2} ${height * 0.18}, ${cx - width * 0.27} ${height * 0.13}`}
          strokeWidth={1.8}
        />
        <path
          d={`M ${cx} ${height * 0.34} C ${cx + width * 0.1} ${height * 0.24}, ${cx + width * 0.2} ${height * 0.18}, ${cx + width * 0.27} ${height * 0.13}`}
          strokeWidth={1.8}
        />
      </g>

      {/* 5. Delicate botanical leaf accents along branch tips */}
      <g
        fill={palette.greenDark}
        fillOpacity={0.13}
        stroke={palette.greenDark}
        strokeWidth={1}
        strokeOpacity={0.16}
      >
        {[
          { x: cx - width * 0.39, y: height * 0.26, rot: -35 },
          { x: cx + width * 0.39, y: height * 0.26, rot: 35 },
          { x: cx - width * 0.42, y: height * 0.48, rot: -55 },
          { x: cx + width * 0.42, y: height * 0.48, rot: 55 },
          { x: cx - width * 0.27, y: height * 0.13, rot: -20 },
          { x: cx + width * 0.27, y: height * 0.13, rot: 20 },
          { x: cx, y: height * 0.12, rot: 0 },
        ].map((leaf, i) => (
          <g key={i} transform={`translate(${leaf.x}, ${leaf.y}) rotate(${leaf.rot})`}>
            <path d="M 0 0 C -10 -14, -6 -30, 0 -36 C 6 -30, 10 -14, 0 0 Z" />
            <path d="M 0 -6 C -16 -10, -24 -20, -26 -28 C -14 -24, -6 -16, 0 -6 Z" />
            <path d="M 0 -6 C 16 -10, 24 -20, 26 -28 C 14 -24, 6 -16, 0 -6 Z" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Template 4: Parchment / Classic Archival Frame — minimalist double-hairline SVG border
 * with geometric-botanical corner ornaments that dynamically expand around all cards.
 */
function ParchmentFrameSvg({
  width,
  height,
  palette,
}: {
  width: number;
  height: number;
  palette: Palette;
}) {
  const m = 14;
  const inner = 24;
  const cx = width / 2;

  const cornerOrnament = (
    <g>
      {/* Crisp architectural corner bracket */}
      <path
        d="M 14 54 L 14 14 L 54 14"
        fill="none"
        stroke={palette.brownDark}
        strokeWidth={2}
        strokeOpacity={0.22}
      />
      <path
        d="M 24 44 L 24 24 L 44 24"
        fill="none"
        stroke={palette.brownMid}
        strokeWidth={1.2}
        strokeOpacity={0.18}
      />
      {/* Small corner diamond */}
      <path
        d="M 24 19 L 29 24 L 24 29 L 19 24 Z"
        fill={palette.brownDark}
        fillOpacity={0.16}
      />
      {/* Paired bottle-green botanical corner leaves */}
      <path
        d="M 32 32 C 42 26, 54 28, 60 36 C 48 40, 38 38, 32 32 Z"
        fill={palette.greenDark}
        fillOpacity={0.14}
        stroke={palette.greenDark}
        strokeWidth={1}
        strokeOpacity={0.18}
      />
      <path
        d="M 32 32 C 26 42, 28 54, 36 60 C 40 48, 38 38, 32 32 Z"
        fill={palette.greenMid}
        fillOpacity={0.14}
        stroke={palette.greenMid}
        strokeWidth={1}
        strokeOpacity={0.18}
      />
    </g>
  );

  const centerCrest = (
    <g>
      <path
        d="M -28 0 L -8 0 M 8 0 L 28 0"
        stroke={palette.brownDark}
        strokeWidth={1.3}
        strokeOpacity={0.18}
      />
      <path
        d="M 0 -5 L 6 0 L 0 5 L -6 0 Z"
        fill={palette.greenDark}
        fillOpacity={0.16}
        stroke={palette.brownDark}
        strokeWidth={1}
        strokeOpacity={0.2}
      />
      <path
        d="M -10 0 C -15 -5, -22 -5, -26 0 C -22 5, -15 5, -10 0 Z"
        fill={palette.greenMid}
        fillOpacity={0.12}
      />
      <path
        d="M 10 0 C 15 -5, 22 -5, 26 0 C 22 5, 15 5, 10 0 Z"
        fill={palette.greenMid}
        fillOpacity={0.12}
      />
    </g>
  );

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="h-full w-full overflow-visible"
      aria-hidden="true"
    >
      {/* Outer hairline border */}
      <rect
        x={m}
        y={m}
        width={Math.max(0, width - m * 2)}
        height={Math.max(0, height - m * 2)}
        rx={6}
        fill="none"
        stroke={palette.brownDark}
        strokeWidth={1.4}
        strokeOpacity={0.16}
      />

      {/* Inner fine border */}
      <rect
        x={inner}
        y={inner}
        width={Math.max(0, width - inner * 2)}
        height={Math.max(0, height - inner * 2)}
        rx={3}
        fill="none"
        stroke={palette.brownMid}
        strokeWidth={1}
        strokeDasharray="1 0"
        strokeOpacity={0.12}
      />

      {/* Top & bottom center filigree */}
      <g transform={`translate(${cx}, ${m})`}>{centerCrest}</g>
      <g transform={`translate(${cx}, ${height - m})`}>{centerCrest}</g>

      {/* 4 Symmetric Geometric-Botanical Corners */}
      <g>{cornerOrnament}</g>
      <g transform={`translate(${width}, 0) scale(-1, 1)`}>{cornerOrnament}</g>
      <g transform={`translate(0, ${height}) scale(1, -1)`}>{cornerOrnament}</g>
      <g transform={`translate(${width}, ${height}) scale(-1, -1)`}>{cornerOrnament}</g>
    </svg>
  );
}
