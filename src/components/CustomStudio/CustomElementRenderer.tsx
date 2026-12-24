import React from 'react';
import { ImagePlus, Play, Volume2, VolumeX } from 'lucide-react';
import { CustomCanvasElement } from '../../types';
import { buildTextEffectStyle } from '../../utils/customStudioData';

interface ShapeVisualProps {
  shapeId: string;
  fill: string;
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  borderRadius?: number;
  gradIdPrefix?: string;
}

function buildPolygonPts(sides: number, outerR = 46, startAngleDeg = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((startAngleDeg + (360 / sides) * i) * Math.PI) / 180;
    pts.push(`${(50 + outerR * Math.cos(a)).toFixed(2)},${(50 + outerR * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function buildStarPts(
  points: number,
  outerR = 47,
  innerR = 20,
  startAngleDeg = -90
): string {
  const pts: string[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = ((startAngleDeg + (360 / total) * i) * Math.PI) / 180;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function buildCogOuterPath(
  teeth: number,
  outerR: number,
  rootR: number,
  toothSpanRatio = 0.42
): string {
  const step = (Math.PI * 2) / teeth;
  const cmds: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const base = -Math.PI / 2 + i * step;
    const tHalf = step * toothSpanRatio * 0.5;
    const bHalf = step * (toothSpanRatio * 0.72) * 0.5;
    const p1x = 50 + rootR * Math.cos(base - bHalf);
    const p1y = 50 + rootR * Math.sin(base - bHalf);
    const p2x = 50 + outerR * Math.cos(base - tHalf);
    const p2y = 50 + outerR * Math.sin(base - tHalf);
    const p3x = 50 + outerR * Math.cos(base + tHalf);
    const p3y = 50 + outerR * Math.sin(base + tHalf);
    const p4x = 50 + rootR * Math.cos(base + bHalf);
    const p4y = 50 + rootR * Math.sin(base + bHalf);
    cmds.push(`${i === 0 ? 'M' : 'L'} ${p1x.toFixed(2)},${p1y.toFixed(2)}`);
    cmds.push(`L ${p2x.toFixed(2)},${p2y.toFixed(2)}`);
    cmds.push(`L ${p3x.toFixed(2)},${p3y.toFixed(2)}`);
    cmds.push(`L ${p4x.toFixed(2)},${p4y.toFixed(2)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

function buildCircleHoleSubpath(holeR: number): string {
  // Counter-clockwise circle for evenodd cutout
  return ` M ${(50 + holeR).toFixed(2)},50 A ${holeR},${holeR} 0 1,0 ${(50 - holeR).toFixed(2)},50 A ${holeR},${holeR} 0 1,0 ${(50 + holeR).toFixed(2)},50 Z`;
}

export const CustomShapeSvg: React.FC<ShapeVisualProps> = ({
  shapeId,
  fill,
  strokeColor = 'transparent',
  strokeWidth = 0,
  strokeStyle = 'solid',
  borderRadius = 0,
  gradIdPrefix = 'cs',
}) => {
  const dashArray =
    strokeStyle === 'dashed' ? '8 5' : strokeStyle === 'dotted' ? '2 4' : undefined;

  const isGradient = fill.startsWith('linear-gradient');
  let gradStops: [string, string] = ['#E58D00', '#111827'];
  if (isGradient) {
    const matches = fill.match(/#[0-9a-fA-F]{3,8}/g);
    if (matches && matches.length >= 2) {
      gradStops = [matches[0], matches[1]];
    }
  }
  const gradId = `${gradIdPrefix}-grad`;
  const effectiveFill = isGradient ? `url(#${gradId})` : fill;
  const lineCol = isGradient ? gradStops[0] : fill || '#111827';

  const commonProps = {
    fill: effectiveFill,
    stroke: strokeWidth > 0 ? strokeColor || '#0f172a' : 'none',
    strokeWidth: strokeWidth || 0,
    strokeDasharray: dashArray,
    vectorEffect: 'non-scaling-stroke' as const,
  };

  const lineSw = Math.max(4, strokeWidth || 6);

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio={shapeId.startsWith('line') ? 'none' : 'xMidYMid meet'}
      className="w-full h-full overflow-visible block"
    >
      {isGradient && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={gradStops[0]} />
            <stop offset="100%" stopColor={gradStops[1]} />
          </linearGradient>
        </defs>
      )}

      {/* ==================== 1. LINES ==================== */}
      {(shapeId === 'line' || shapeId === 'line-dashed' || shapeId === 'line-dotted') && (
        <line
          x1="4"
          y1="50"
          x2="96"
          y2="50"
          stroke={lineCol}
          strokeWidth={lineSw}
          strokeDasharray={
            shapeId === 'line-dashed'
              ? '10 6'
              : shapeId === 'line-dotted'
              ? '2 7'
              : dashArray
          }
          strokeLinecap="round"
        />
      )}
      {shapeId === 'line-wave-s' && (
        <path
          d="M4,52 Q27,76 50,50 T96,48"
          fill="none"
          stroke={lineCol}
          strokeWidth={Math.max(10, lineSw * 1.8)}
          strokeLinecap="butt"
        />
      )}
      {shapeId === 'line-wave-multi' && (
        <path
          d="M4,50 Q15,24 26,50 T48,50 T70,50 T92,50"
          fill="none"
          stroke={lineCol}
          strokeWidth={Math.max(9, lineSw * 1.6)}
          strokeLinecap="butt"
        />
      )}
      {(shapeId === 'line-square-outline' || shapeId === 'line-square-solid') && (
        <g stroke={lineCol} strokeWidth={Math.max(3.5, lineSw * 0.6)}>
          <line x1="14" y1="50" x2="86" y2="50" />
          <rect
            x="4"
            y="40"
            width="10"
            height="20"
            fill={shapeId === 'line-square-solid' ? lineCol : '#FFFFFF'}
          />
          <rect
            x="86"
            y="40"
            width="10"
            height="20"
            fill={shapeId === 'line-square-solid' ? lineCol : '#FFFFFF'}
          />
        </g>
      )}
      {(shapeId === 'line-circle-outline' || shapeId === 'line-circle-solid') && (
        <g stroke={lineCol} strokeWidth={Math.max(3.5, lineSw * 0.6)}>
          <line x1="14" y1="50" x2="86" y2="50" />
          <ellipse
            cx="9"
            cy="50"
            rx="5"
            ry="11"
            fill={shapeId === 'line-circle-solid' ? lineCol : '#FFFFFF'}
          />
          <ellipse
            cx="91"
            cy="50"
            rx="5"
            ry="11"
            fill={shapeId === 'line-circle-solid' ? lineCol : '#FFFFFF'}
          />
        </g>
      )}
      {(shapeId === 'line-diamond-outline' || shapeId === 'line-diamond-solid') && (
        <g stroke={lineCol} strokeWidth={Math.max(3.5, lineSw * 0.6)}>
          <line x1="15" y1="50" x2="85" y2="50" />
          <polygon
            points="3,50 9,36 15,50 9,64"
            fill={shapeId === 'line-diamond-solid' ? lineCol : '#FFFFFF'}
          />
          <polygon
            points="85,50 91,36 97,50 91,64"
            fill={shapeId === 'line-diamond-solid' ? lineCol : '#FFFFFF'}
          />
        </g>
      )}
      {shapeId === 'line-bar-ends' && (
        <g stroke={lineCol} strokeWidth={Math.max(3.5, lineSw * 0.6)} strokeLinecap="round">
          <line x1="5" y1="50" x2="95" y2="50" />
          <line x1="5" y1="34" x2="5" y2="66" />
          <line x1="95" y1="34" x2="95" y2="66" />
        </g>
      )}
      {shapeId === 'line-arrow-right' && (
        <g>
          <line x1="4" y1="50" x2="84" y2="50" stroke={lineCol} strokeWidth={Math.max(4, lineSw * 0.7)} />
          <polygon points="82,34 97,50 82,66" fill={lineCol} />
        </g>
      )}
      {shapeId === 'line-dotted-arrow-right' && (
        <g stroke={lineCol} strokeWidth={Math.max(4, lineSw * 0.65)} strokeLinecap="round" fill="none">
          <line x1="4" y1="50" x2="88" y2="50" strokeDasharray="2 7" />
          <polyline points="83,35 95,50 83,65" />
        </g>
      )}
      {shapeId === 'line-dotted-arrow-both' && (
        <g stroke={lineCol} strokeWidth={Math.max(4, lineSw * 0.65)} fill="none">
          <line x1="15" y1="50" x2="85" y2="50" strokeDasharray="2 6" strokeLinecap="round" />
          <polygon points="16,35 4,50 16,65" fill={lineCol} stroke="none" />
          <polygon points="84,35 96,50 84,65" fill={lineCol} stroke="none" />
        </g>
      )}
      {shapeId === 'line-open-arrow-both' && (
        <g stroke={lineCol} strokeWidth={Math.max(4, lineSw * 0.65)} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1="8" y1="50" x2="92" y2="50" />
          <polyline points="17,34 5,50 17,66" />
          <polyline points="83,34 95,50 83,66" />
        </g>
      )}
      {shapeId === 'line-open-arrow-right' && (
        <g stroke={lineCol} strokeWidth={Math.max(4, lineSw * 0.65)} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1="4" y1="50" x2="92" y2="50" />
          <polyline points="83,34 95,50 83,66" />
        </g>
      )}

      {/* ==================== 2. BASIC SHAPES ==================== */}
      {shapeId === 'square' && (
        <rect x="4" y="4" width="92" height="92" rx={Math.min(46, borderRadius)} {...commonProps} />
      )}
      {shapeId === 'rounded-rect' && (
        <rect
          x="4"
          y="4"
          width="92"
          height="92"
          rx={Math.max(14, Math.min(46, borderRadius || 16))}
          {...commonProps}
        />
      )}
      {shapeId === 'circle' && <circle cx="50" cy="50" r="46" {...commonProps} />}
      {shapeId === 'triangle' && <polygon points="50,5 96,94 4,94" {...commonProps} />}
      {shapeId === 'triangle-down' && <polygon points="4,6 96,6 50,95" {...commonProps} />}
      {shapeId === 'diamond' && <polygon points="50,4 96,50 50,96 4,50" {...commonProps} />}
      {shapeId === 'plus-cross' && (
        <polygon
          points="36,5 64,5 64,36 95,36 95,64 64,64 64,95 36,95 36,64 5,64 5,36 36,36"
          {...commonProps}
        />
      )}
      {shapeId === 'wide-hexagon' && (
        <polygon points="50,12 96,22 96,78 50,88 4,78 4,22" {...commonProps} />
      )}
      {shapeId === 'concave-square' && (
        <path
          d="M16,4 H84 A12,12 0 0 0 96,16 V84 A12,12 0 0 0 84,96 H16 A12,12 0 0 0 4,84 V16 A12,12 0 0 0 16,4 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'parallelogram' && (
        <polygon points="22,12 96,12 78,88 4,88" {...commonProps} />
      )}
      {shapeId === 'parallelogram-left' && (
        <polygon points="4,12 78,12 96,88 22,88" {...commonProps} />
      )}
      {shapeId === 'trapezoid' && (
        <polygon points="24,10 76,10 96,90 4,90" {...commonProps} />
      )}
      {shapeId === 'trapezoid-down' && (
        <polygon points="4,10 96,10 76,90 24,90" {...commonProps} />
      )}
      {shapeId === 'u-shape' && (
        <path d="M12,6 H88 V54 A38,38 0 0 1 12,54 Z" {...commonProps} />
      )}
      {shapeId === 'arch-shape' && (
        <path d="M12,94 V46 A38,38 0 0 1 88,46 V94 Z" {...commonProps} />
      )}
      {shapeId === 'right-triangle' && (
        <polygon points="6,6 94,94 6,94" {...commonProps} />
      )}
      {shapeId === 'semi-circle' && (
        <path d="M4,74 A46,46 0 0 1 96,74 Z" {...commonProps} />
      )}
      {shapeId === 'quarter-circle' && (
        <path d="M8,92 L8,8 A84,84 0 0 1 92,92 Z" {...commonProps} />
      )}
      {shapeId === 'quarter-ring' && (
        <path
          d="M8,8 A84,84 0 0 1 92,92 H52 A44,44 0 0 0 8,48 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'half-ring' && (
        <path
          d="M4,74 A46,46 0 0 1 96,74 H72 A22,22 0 0 0 28,74 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 3. POLYGONS ==================== */}
      {shapeId === 'pentagon' && <polygon points={buildPolygonPts(5, 46, -90)} {...commonProps} />}
      {shapeId === 'hexagon' && <polygon points={buildPolygonPts(6, 46, -90)} {...commonProps} />}
      {shapeId === 'hexagon-flat' && (
        <polygon points={buildPolygonPts(6, 46, 0)} {...commonProps} />
      )}
      {shapeId === 'octagon' && <polygon points={buildPolygonPts(8, 47, -67.5)} {...commonProps} />}
      {shapeId === 'chamfer-square' && (
        <polygon points="20,4 80,4 96,20 96,80 80,96 20,96 4,80 4,20" {...commonProps} />
      )}
      {shapeId === 'heptagon' && <polygon points={buildPolygonPts(7, 46, -90)} {...commonProps} />}
      {shapeId === 'decagon' && <polygon points={buildPolygonPts(10, 46, -90)} {...commonProps} />}

      {/* ==================== 4. STARS ==================== */}
      {shapeId === 'star-4' && <polygon points={buildStarPts(4, 47, 17, -90)} {...commonProps} />}
      {shapeId === 'star' && <polygon points={buildStarPts(5, 47, 19, -90)} {...commonProps} />}
      {shapeId === 'star-6' && <polygon points={buildStarPts(6, 47, 29, -90)} {...commonProps} />}
      {shapeId === 'star-7' && <polygon points={buildStarPts(7, 47, 25, -90)} {...commonProps} />}
      {shapeId === 'star-8' && <polygon points={buildStarPts(8, 47, 32, -90)} {...commonProps} />}
      {shapeId === 'star-10' && <polygon points={buildStarPts(10, 47, 40, -90)} {...commonProps} />}
      {shapeId === 'star-12' && <polygon points={buildStarPts(12, 47, 33, -90)} {...commonProps} />}
      {shapeId === 'star-16' && <polygon points={buildStarPts(16, 47, 36, -90)} {...commonProps} />}
      {shapeId === 'star-20' && <polygon points={buildStarPts(20, 47, 41, -90)} {...commonProps} />}
      {shapeId === 'burst' && <polygon points={buildStarPts(24, 47, 41, -90)} {...commonProps} />}
      {shapeId === 'star-spiky-10' && (
        <polygon points={buildStarPts(10, 48, 9, -90)} {...commonProps} />
      )}
      {shapeId === 'star-sun-12' && (
        <polygon points={buildStarPts(12, 48, 17, -90)} {...commonProps} />
      )}
      {shapeId === 'star-spiky-14' && (
        <polygon points={buildStarPts(14, 48, 15, -90)} {...commonProps} />
      )}
      {shapeId === 'star-seal-32' && (
        <polygon points={buildStarPts(32, 47, 43, -90)} {...commonProps} />
      )}

      {/* ==================== 5. ARROWS ==================== */}
      {shapeId === 'arrow-right' && (
        <polygon points="4,26 54,26 54,6 96,50 54,94 54,74 4,74" {...commonProps} />
      )}
      {shapeId === 'arrow-left' && (
        <polygon points="96,26 46,26 46,6 4,50 46,94 46,74 96,74" {...commonProps} />
      )}
      {shapeId === 'arrow-up' && (
        <polygon points="50,4 94,46 74,46 74,96 26,96 26,46 6,46" {...commonProps} />
      )}
      {shapeId === 'arrow-down' && (
        <polygon points="26,4 74,4 74,54 94,54 50,96 6,54 26,54" {...commonProps} />
      )}
      {shapeId === 'arrow-both' && (
        <polygon
          points="4,50 32,16 32,34 68,34 68,16 96,50 68,84 68,66 32,66 32,84"
          {...commonProps}
        />
      )}
      {shapeId === 'arrow-vertical' && (
        <polygon
          points="50,4 84,32 66,32 66,68 84,68 50,96 16,68 34,68 34,32 16,32"
          {...commonProps}
        />
      )}
      {shapeId === 'arrow-pentagon' && (
        <polygon points="4,22 72,22 96,50 72,78 4,78" {...commonProps} />
      )}
      {shapeId === 'arrow-chevron' && (
        <polygon points="4,22 72,22 96,50 72,78 4,78 24,50" {...commonProps} />
      )}
      {shapeId === 'arrow-notched-left' && (
        <polygon points="4,50 42,16 34,38 96,38 96,62 34,62 42,84" {...commonProps} />
      )}
      {shapeId === 'arrow-flared-both' && (
        <polygon
          points="4,50 34,18 28,38 72,38 66,18 96,50 66,82 72,62 28,62 34,82"
          {...commonProps}
        />
      )}

      {/* ==================== 6. FLOWCHART SHAPES ==================== */}
      {shapeId === 'flow-preparation' && (
        <polygon points="24,18 76,18 96,50 76,82 24,82 4,50" {...commonProps} />
      )}
      {shapeId === 'pill' && (
        <rect x="4" y="18" width="92" height="64" rx="32" {...commonProps} />
      )}
      {shapeId === 'flow-process' && (
        <rect x="4" y="12" width="92" height="76" rx="8" {...commonProps} />
      )}
      {shapeId === 'flow-decision' && (
        <path
          d="M46,8 Q50,4 54,8 L92,46 Q96,50 92,54 L54,92 Q50,96 46,92 L8,54 Q4,50 8,46 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'flow-document' && (
        <path
          d="M12,12 H88 A8,8 0 0 1 96,20 V82 Q72,66 50,82 T4,82 V20 A8,8 0 0 1 12,12 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'flow-data' && (
        <path
          d="M28,12 H88 Q96,12 92,20 L74,80 Q71,88 62,88 H12 Q4,88 8,80 L22,20 Q24,12 28,12 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'flow-manual-op' && (
        <path
          d="M12,12 H88 Q95,12 93,20 L82,80 Q80,88 72,88 H28 Q20,88 18,80 L7,20 Q5,12 12,12 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'flow-delay' && (
        <path
          d="M12,14 H58 A36,36 0 0 1 58,86 H12 A8,8 0 0 1 4,78 V22 A8,8 0 0 1 12,14 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'flow-merge' && (
        <path
          d="M12,12 H88 Q95,12 91,19 L55,86 Q50,94 45,86 L9,19 Q5,12 12,12 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'flow-display' && (
        <path
          d="M26,14 H80 C94,14 96,86 80,86 H26 L4,50 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 7. SPEECH BUBBLES ==================== */}
      {shapeId === 'speech-bubble-rect' && (
        <path d="M4,8 H96 V76 H50 L20,94 L24,76 H4 Z" {...commonProps} />
      )}
      {shapeId === 'speech-bubble-oval' && (
        <path
          d="M42,10 H58 A36,33 0 0 1 58,76 H38 L16,92 L22,72 A36,33 0 0 1 42,10 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'thought-bubble' && (
        <path
          d="M26,72 A15,15 0 0 1 20,42 A18,18 0 0 1 50,24 A20,20 0 0 1 82,42 A15,15 0 0 1 74,74 A18,18 0 0 1 48,76 L26,90 L34,74 A16,16 0 0 1 26,72 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'speech-bubble' && (
        <path
          d="M16,10 H84 A12,12 0 0 1 96,22 V64 A12,12 0 0 1 84,76 H42 L20,92 L24,76 H16 A12,12 0 0 1 4,64 V22 A12,12 0 0 1 16,10 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'speech-bubble-curved' && (
        <path
          d="M36,12 H64 C84,12 96,26 96,46 C96,66 84,78 64,78 H38 Q26,88 18,90 Q24,80 22,72 C10,66 4,56 4,46 C4,26 16,12 36,12 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 8. CLOUDS ==================== */}
      {shapeId === 'cloud' && (
        <path
          d="M24,78 A16,16 0 0 1 18,46 A20,20 0 0 1 44,24 A20,20 0 0 1 76,34 A16,16 0 0 1 86,62 A18,18 0 0 1 58,78 A18,18 0 0 1 24,78 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'cloud-cumulus' && (
        <path
          d="M18,74 H82 A14,14 0 0 0 82,46 A18,18 0 0 0 40,34 A18,18 0 0 0 18,50 A12,12 0 0 0 18,74 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'cloud-twin' && (
        <path
          d="M18,74 H84 A13,13 0 0 0 82,48 A14,14 0 0 0 60,40 A24,24 0 0 0 18,48 A13,13 0 0 0 18,74 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'cloud-billow' && (
        <path
          d="M20,76 H82 A14,14 0 0 0 74,48 A24,24 0 0 0 26,44 A16,16 0 0 0 20,76 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'cloud-dome' && (
        <path
          d="M22,82 H80 A14,14 0 0 0 76,54 A26,26 0 0 0 24,48 A17,17 0 0 0 22,82 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 9. HEARTS ==================== */}
      {shapeId === 'heart' && (
        <path
          d="M50,90 C44,85 8,58 8,33 C8,18 20,8 34,8 C43,8 48,13 50,19 C52,13 57,8 66,8 C80,8 92,18 92,33 C92,58 56,85 50,90 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'heart-wide' && (
        <path
          d="M50,92 C40,84 4,58 4,32 C4,15 17,6 32,6 C42,6 47,12 50,18 C53,12 58,6 68,6 C83,6 96,15 96,32 C96,58 60,84 50,92 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'heart-round' && (
        <path
          d="M50,88 C36,82 8,62 8,34 C8,16 22,8 35,8 C44,8 48,14 50,20 C52,14 56,8 65,8 C78,8 92,16 92,34 C92,62 64,82 50,88 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'heart-tall' && (
        <path
          d="M50,95 C42,84 14,56 14,30 C14,14 25,6 37,6 C44,6 48,11 50,17 C52,11 56,6 63,6 C75,6 86,14 86,30 C86,56 58,84 50,95 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'heart-notch' && (
        <path
          d="M50,95 C42,84 14,56 14,30 C14,14 25,6 36,6 C45,6 48,16 50,25 C52,16 55,6 64,6 C75,6 86,14 86,30 C86,56 58,84 50,95 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 10. BANNERS ==================== */}
      {shapeId === 'ribbon' && (
        <polygon points="4,18 96,18 86,50 96,82 4,82 14,50" {...commonProps} />
      )}
      {shapeId === 'banner-point' && (
        <polygon points="14,4 86,4 86,80 50,96 14,80" {...commonProps} />
      )}
      {shapeId === 'bookmark' && (
        <polygon points="14,4 86,4 86,96 50,78 14,96" {...commonProps} />
      )}
      {shapeId === 'banner-rounded-point' && (
        <path
          d="M24,4 H76 A10,10 0 0 1 86,14 V68 L50,96 L14,68 V14 A10,10 0 0 1 24,4 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'banner-rounded-notch' && (
        <path
          d="M24,4 H76 A10,10 0 0 1 86,14 V96 L50,76 L14,96 V14 A10,10 0 0 1 24,4 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 11. TEARDROPS ==================== */}
      {shapeId === 'drop-narrow' && (
        <path d="M50,4 C66,34 74,56 74,70 A24,24 0 1 1 26,70 C26,56 34,34 50,4 Z" {...commonProps} />
      )}
      {shapeId === 'drop-classic' && (
        <path d="M50,5 C72,34 78,56 78,68 A28,28 0 1 1 22,68 C22,56 28,34 50,5 Z" {...commonProps} />
      )}
      {shapeId === 'drop-wide' && (
        <path d="M50,6 C76,34 84,54 84,65 A34,34 0 1 1 16,65 C16,54 24,34 50,6 Z" {...commonProps} />
      )}
      {shapeId === 'drop-round' && (
        <path d="M50,6 C78,34 88,50 88,62 A38,38 0 1 1 12,62 C12,50 22,34 50,6 Z" {...commonProps} />
      )}
      {shapeId === 'drop-flame' && (
        <path
          d="M52,4 C66,24 44,44 34,60 C24,78 36,96 54,96 C74,96 82,78 78,56 C74,34 62,18 52,4 Z"
          {...commonProps}
        />
      )}

      {/* ==================== 12. COGS ==================== */}
      {shapeId === 'cog-ring-12' && (
        <path d={buildCogOuterPath(16, 47, 39, 0.48) + buildCircleHoleSubpath(28)} fillRule="evenodd" {...commonProps} />
      )}
      {shapeId === 'cog-12' && (
        <path d={buildCogOuterPath(12, 47, 37, 0.46) + buildCircleHoleSubpath(22)} fillRule="evenodd" {...commonProps} />
      )}
      {shapeId === 'cog-sun-12' && (
        <path d={buildCogOuterPath(12, 48, 30, 0.34) + buildCircleHoleSubpath(15)} fillRule="evenodd" {...commonProps} />
      )}
      {shapeId === 'cog-med-12' && (
        <path d={buildCogOuterPath(12, 48, 33, 0.36) + buildCircleHoleSubpath(21)} fillRule="evenodd" {...commonProps} />
      )}
      {shapeId === 'cog-pin-12' && (
        <path d={buildCogOuterPath(14, 47, 38, 0.45) + buildCircleHoleSubpath(9)} fillRule="evenodd" {...commonProps} />
      )}
      {shapeId === 'cog-hub-12' && (
        <path d={buildCogOuterPath(12, 47, 34, 0.42) + buildCircleHoleSubpath(14)} fillRule="evenodd" {...commonProps} />
      )}

      {/* ==================== 13. SQUARE STARS ==================== */}
      {shapeId === 'sqstar-8-thin' && (
        <g fill={effectiveFill}>
          {[0, 45, 90, 135].map((deg) => (
            <rect
              key={deg}
              x="44"
              y="4"
              width="12"
              height="92"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}
      {shapeId === 'sqstar-8-chunky' && (
        <g fill={effectiveFill}>
          {[0, 45, 90, 135].map((deg) => (
            <rect
              key={deg}
              x="38"
              y="6"
              width="24"
              height="88"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}
      {shapeId === 'sqstar-5-block' && (
        <g fill={effectiveFill}>
          {[0, 72, 144, 216, 288].map((deg) => (
            <rect
              key={deg}
              x="37"
              y="50"
              width="26"
              height="44"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="22" />
        </g>
      )}
      {shapeId === 'sqstar-5-asterisk' && (
        <g fill={effectiveFill}>
          {[0, 72, 144, 216, 288].map((deg) => (
            <rect
              key={deg}
              x="42"
              y="50"
              width="16"
              height="44"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="14" />
        </g>
      )}
      {shapeId === 'sqstar-6-asterisk' && (
        <g fill={effectiveFill}>
          {[0, 60, 120].map((deg) => (
            <rect
              key={deg}
              x="42"
              y="5"
              width="16"
              height="90"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}

      {/* ==================== 14. ORGANIC SHAPES ==================== */}
      {shapeId === 'org-flower-8' && (
        <g fill={effectiveFill}>
          {[0, 45, 90, 135].map((deg) => (
            <ellipse
              key={deg}
              cx="50"
              cy="50"
              rx="8"
              ry="45"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}
      {shapeId === 'org-flower-6' && (
        <g fill={effectiveFill}>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse
              key={deg}
              cx="50"
              cy="28"
              rx="12"
              ry="23"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}
      {shapeId === 'org-daisy-8' && (
        <g fill={effectiveFill}>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <ellipse
              key={deg}
              cx="50"
              cy="26"
              rx="11"
              ry="22"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="16" />
        </g>
      )}
      {shapeId === 'org-flower-ring' && (
        <g>
          <g fill={effectiveFill}>
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <ellipse
                key={deg}
                cx="50"
                cy="24"
                rx="13"
                ry="21"
                transform={`rotate(${deg} 50 50)`}
              />
            ))}
            <circle cx="50" cy="50" r="22" />
          </g>
          <circle cx="50" cy="50" r="9" fill="#FFFFFF" />
        </g>
      )}
      {shapeId === 'org-clover-4' && (
        <g fill={effectiveFill}>
          <path d="M50,50 C34,26 10,36 22,52 C10,68 34,76 50,50 Z" transform="rotate(90 50 50)" />
          <path d="M50,50 C34,26 10,36 22,52 C10,68 34,76 50,50 Z" transform="rotate(180 50 50)" />
          <path d="M50,50 C34,26 10,36 22,52 C10,68 34,76 50,50 Z" transform="rotate(270 50 50)" />
          <path d="M50,50 C34,26 10,36 22,52 C10,68 34,76 50,50 Z" />
          <circle cx="50" cy="50" r="16" />
        </g>
      )}
      {shapeId === 'org-petal-4' && (
        <g fill={effectiveFill}>
          {[45, 135, 225, 315].map((deg) => (
            <path
              key={deg}
              d="M50,50 C34,34 34,14 50,4 C66,14 66,34 50,50 Z"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}
      {shapeId === 'org-leaf' && (
        <path d="M8,8 H50 A44,44 0 0 1 94,52 V92 H50 A44,44 0 0 1 8,48 Z" {...commonProps} />
      )}
      {shapeId === 'org-wave-multi' && (
        <path
          d="M4,50 Q15,34 27,50 T50,50 T73,50 T96,50"
          fill="none"
          stroke={lineCol}
          strokeWidth="16"
          strokeLinecap="butt"
        />
      )}
      {shapeId === 'org-wave-s' && (
        <path
          d="M4,52 Q27,68 50,50 T96,48"
          fill="none"
          stroke={lineCol}
          strokeWidth="16"
          strokeLinecap="butt"
        />
      )}

      {/* ==================== 15. ABSTRACT SHAPES ==================== */}
      {shapeId === 'abs-wavy-4' && (
        <path
          d="M16,12 C28,4 42,16 50,16 C58,16 72,4 84,12 C96,20 84,38 84,50 C84,62 96,80 84,88 C72,96 58,84 50,84 C42,84 28,96 16,88 C4,80 16,62 16,50 C16,38 4,20 16,12 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'abs-hourglass' && (
        <path
          d="M8,16 H92 C92,38 72,44 72,46 C72,48 92,54 92,70 C92,84 78,90 50,90 C22,90 8,84 8,70 C8,54 28,48 28,46 C28,44 8,38 8,16 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'abs-semis-3' && (
        <g fill={effectiveFill}>
          <path d="M36,10 A36,40 0 0 0 36,90 Z" />
          <path d="M68,10 A36,40 0 0 0 68,90 Z" />
          <path d="M96,10 A36,40 0 0 0 96,90 Z" />
        </g>
      )}
      {shapeId === 'abs-pills-2' && (
        <g fill={effectiveFill}>
          <path d="M6,10 H72 A20,20 0 0 1 72,50 H6 Z" />
          <path d="M94,52 H28 A20,20 0 0 0 28,92 H94 Z" />
        </g>
      )}
      {shapeId === 'abs-chamfer-diag' && (
        <polygon points="48,6 94,6 94,52 52,94 6,94 6,48" {...commonProps} />
      )}
      {shapeId === 'abs-pinwheel' && (
        <g fill={effectiveFill}>
          {[0, 90, 180, 270].map((deg) => (
            <path
              key={deg}
              d="M50,50 L28,12 C48,8 68,26 56,50 Z"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="18" />
        </g>
      )}
      {shapeId === 'abs-twin-spark' && (
        <g fill={effectiveFill}>
          <path d="M28,6 C32,34 42,46 50,50 C42,54 32,66 28,94 C24,66 14,54 4,50 C14,46 24,34 28,6 Z" />
          <path d="M72,6 C76,34 86,46 96,50 C86,54 76,66 72,94 C68,66 58,54 50,50 C58,46 68,34 72,6 Z" />
        </g>
      )}
      {shapeId === 'abs-clover-hole' && (
        <path
          d="M50,6 A22,22 0 0 1 72,28 A22,22 0 0 1 94,50 A22,22 0 0 1 72,72 A22,22 0 0 1 50,94 A22,22 0 0 1 28,72 A22,22 0 0 1 6,50 A22,22 0 0 1 28,28 A22,22 0 0 1 50,6 Z M38,38 V62 H62 V38 Z"
          fillRule="evenodd"
          {...commonProps}
        />
      )}
      {shapeId === 'shield' && (
        <path d="M50,4 L90,18 V48 C90,72 72,88 50,96 C28,88 10,72 10,48 V18 Z" {...commonProps} />
      )}
    </svg>
  );
};

export const CustomGraphicSvg: React.FC<{
  graphicId: string;
  accentColor?: string;
}> = ({ graphicId, accentColor }) => {
  switch (graphicId) {
    case 'verified-badge':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <polygon
            points="50,4 61,14 75,10 80,24 94,29 89,43 96,56 85,66 87,80 73,83 65,95 50,89 35,95 27,83 13,80 15,66 4,56 11,43 6,29 20,24 25,10 39,14"
            fill={accentColor || '#1D9BF0'}
          />
          <polyline
            points="32,52 45,65 70,36"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'offer-tag':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <polygon
            points="50,3 63,14 80,10 84,26 97,36 89,50 97,64 84,74 80,90 63,86 50,97 37,86 20,90 16,74 3,64 11,50 3,36 16,26 20,10 37,14"
            fill={accentColor || '#EF4444'}
          />
          <circle cx="50" cy="50" r="30" fill="#FEF08A" />
          <text
            x="50"
            y="55"
            textAnchor="middle"
            fontSize="18"
            fontWeight="900"
            fill="#B91C1C"
            fontFamily="sans-serif"
          >
            OFFER
          </text>
        </svg>
      );
    case 'sale-50':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="46" fill={accentColor || '#111827'} />
          <circle cx="50" cy="50" r="40" fill="none" stroke="#F59E0B" strokeWidth="3" strokeDasharray="5 3" />
          <text x="50" y="48" textAnchor="middle" fontSize="26" fontWeight="900" fill="#FDE047" fontFamily="sans-serif">
            50%
          </text>
          <text x="50" y="69" textAnchor="middle" fontSize="14" fontWeight="800" fill="#FFFFFF" fontFamily="sans-serif">
            OFF SALE
          </text>
        </svg>
      );
    case 'golden-laurel':
      return (
        <svg viewBox="0 0 120 100" className="w-full h-full">
          <path
            d="M36,84 C18,70 12,42 26,18 M36,84 C26,65 24,42 36,24"
            fill="none"
            stroke="#D97706"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M84,84 C102,70 108,42 94,18 M84,84 C94,65 96,42 84,24"
            fill="none"
            stroke="#D97706"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {[22, 36, 52, 68].map((y, i) => (
            <React.Fragment key={y}>
              <ellipse cx={20 + i * 3} cy={y} rx="7" ry="4" transform={`rotate(-30 ${20 + i * 3} ${y})`} fill="#F59E0B" />
              <ellipse cx={100 - i * 3} cy={y} rx="7" ry="4" transform={`rotate(30 ${100 - i * 3} ${y})`} fill="#F59E0B" />
            </React.Fragment>
          ))}
          <polygon
            points="60,22 66,38 83,38 69,48 74,64 60,54 46,64 51,48 37,38 54,38"
            fill={accentColor || '#F59E0B'}
          />
        </svg>
      );
    case 'gold-medal':
      return (
        <svg viewBox="0 0 90 115" className="w-full h-full">
          <polygon points="24,6 42,6 50,42 34,42" fill="#DC2626" />
          <polygon points="66,6 48,6 40,42 56,42" fill="#B91C1C" />
          <circle cx="45" cy="70" r="34" fill={accentColor || '#F59E0B'} stroke="#B45309" strokeWidth="4" />
          <circle cx="45" cy="70" r="25" fill="#FDE047" />
          <polygon
            points="45,51 49,63 62,63 52,71 56,83 45,75 34,83 38,71 28,63 41,63"
            fill="#B45309"
          />
        </svg>
      );
    case 'sunflower-sticker':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse
              key={i}
              cx="50"
              cy="18"
              rx="8"
              ry="16"
              fill={i % 2 === 0 ? '#FACC15' : '#F59E0B'}
              transform={`rotate(${i * 30} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="22" fill="#78350F" />
          <circle cx="50" cy="50" r="15" fill="#92400E" />
        </svg>
      );
    case 'sparkle-duo':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <path
            d="M42,8 Q45,42 78,45 Q45,48 42,82 Q39,48 6,45 Q39,42 42,8 Z"
            fill={accentColor || '#FBBF24'}
          />
          <path
            d="M78,60 Q80,75 94,77 Q80,79 78,94 Q76,79 62,77 Q76,75 78,60 Z"
            fill="#F59E0B"
          />
          <circle cx="22" cy="20" r="5" fill="#111827" />
        </svg>
      );
    case 'crescent-lantern':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <path
            d="M62,14 A36,36 0 1,0 82,78 A28,28 0 1,1 62,14 Z"
            fill={accentColor || '#F59E0B'}
          />
          <polygon
            points="66,34 70,44 80,44 72,50 75,60 66,54 57,60 60,50 52,44 62,44"
            fill="#FDE047"
          />
        </svg>
      );
    case 'crown-gold':
      return (
        <svg viewBox="0 0 100 80" className="w-full h-full">
          <polygon
            points="10,64 16,22 36,44 50,14 64,44 84,22 90,64"
            fill={accentColor || '#F59E0B'}
            stroke="#B45309"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="10" y="64" width="80" height="10" rx="4" fill="#D97706" />
          <circle cx="16" cy="18" r="5" fill="#FDE047" />
          <circle cx="50" cy="10" r="6" fill="#FDE047" />
          <circle cx="84" cy="18" r="5" fill="#FDE047" />
        </svg>
      );
    case 'trophy-cup':
      return (
        <svg viewBox="0 0 100 110" className="w-full h-full">
          <path d="M26,18 H74 V46 C74,64 64,74 50,74 C36,74 26,64 26,46 Z" fill={accentColor || '#F59E0B'} />
          <path d="M26,24 H12 C12,46 22,52 28,50" fill="none" stroke="#D97706" strokeWidth="6" />
          <path d="M74,24 H88 C88,46 78,52 72,50" fill="none" stroke="#D97706" strokeWidth="6" />
          <rect x="44" y="72" width="12" height="18" fill="#D97706" />
          <rect x="30" y="88" width="40" height="12" rx="4" fill="#92400E" />
        </svg>
      );
    case 'ribbon-banner-blue':
      return (
        <svg viewBox="0 0 200 70" className="w-full h-full">
          <polygon points="8,20 34,20 34,62 8,62 18,41" fill="#B45309" />
          <polygon points="192,20 166,20 166,62 192,62 182,41" fill="#B45309" />
          <rect x="26" y="10" width="148" height="44" rx="6" fill={accentColor || '#E58D00'} />
        </svg>
      );
    case 'graduation-cap':
      return (
        <svg viewBox="0 0 110 90" className="w-full h-full">
          <polygon points="55,10 102,32 55,54 8,32" fill={accentColor || '#1E293B'} />
          <path d="M28,44 V66 C28,74 82,74 82,66 V44 L55,56 Z" fill="#334155" />
          <line x1="92" y1="36" x2="92" y2="68" stroke="#F59E0B" strokeWidth="4" />
          <circle cx="92" cy="70" r="5" fill="#F59E0B" />
        </svg>
      );
    case 'camera-badge':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <rect x="10" y="24" width="80" height="58" rx="12" fill={accentColor || '#E58D00'} />
          <polygon points="34,24 40,12 60,12 66,24" fill={accentColor || '#E58D00'} />
          <circle cx="50" cy="53" r="18" fill="#FFFFFF" />
          <circle cx="50" cy="53" r="11" fill="#111827" />
          <circle cx="76" cy="36" r="4" fill="#FDE047" />
        </svg>
      );
    case 'location-pin':
      return (
        <svg viewBox="0 0 90 110" className="w-full h-full">
          <path
            d="M45,8 C24,8 8,24 8,44 C8,70 45,102 45,102 C45,102 82,70 82,44 C82,24 66,8 45,8 Z"
            fill={accentColor || '#EF4444'}
          />
          <circle cx="45" cy="43" r="15" fill="#FFFFFF" />
        </svg>
      );
    case 'phone-icon':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="46" fill={accentColor || '#10B981'} />
          <path
            d="M36,28 C34,28 28,32 28,38 C28,55 45,72 62,72 C68,72 72,66 72,64 L63,56 C61,55 58,56 56,58 C51,56 44,49 42,44 C44,42 45,39 44,37 Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'mail-badge':
      return (
        <svg viewBox="0 0 110 86" className="w-full h-full">
          <rect x="6" y="10" width="98" height="66" rx="10" fill={accentColor || '#E58D00'} />
          <polyline
            points="10,16 55,48 100,16"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'globe-web':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="42" fill={accentColor || '#0284C7'} />
          <ellipse cx="50" cy="50" rx="20" ry="42" fill="none" stroke="#FFFFFF" strokeWidth="5" />
          <line x1="8" y1="50" x2="92" y2="50" stroke="#FFFFFF" strokeWidth="5" />
          <line x1="16" y1="30" x2="84" y2="30" stroke="#FFFFFF" strokeWidth="4" />
          <line x1="16" y1="70" x2="84" y2="70" stroke="#FFFFFF" strokeWidth="4" />
        </svg>
      );
    case 'megaphone':
      return (
        <svg viewBox="0 0 100 90" className="w-full h-full">
          <polygon points="18,36 74,14 74,66 18,48" fill={accentColor || '#E58D00'} />
          <rect x="10" y="34" width="12" height="18" rx="4" fill="#111827" />
          <polygon points="28,50 38,52 34,76 22,74" fill="#111827" />
          <line x1="82" y1="28" x2="94" y2="20" stroke="#DC2626" strokeWidth="5" strokeLinecap="round" />
          <line x1="84" y1="40" x2="96" y2="40" stroke="#DC2626" strokeWidth="5" strokeLinecap="round" />
          <line x1="82" y1="52" x2="94" y2="60" stroke="#DC2626" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    case 'shopping-bag':
      return (
        <svg viewBox="0 0 100 110" className="w-full h-full">
          <path d="M34,34 V24 A16,16 0 0 1 66,24 V34" fill="none" stroke="#111827" strokeWidth="6" strokeLinecap="round" />
          <polygon points="18,34 82,34 88,96 12,96" fill={accentColor || '#E58D00'} />
          <circle cx="36" cy="46" r="4" fill="#FFFFFF" />
          <circle cx="64" cy="46" r="4" fill="#FFFFFF" />
        </svg>
      );
    case 'coffee-cup':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <path d="M22,36 H70 V68 A20,20 0 0 1 50,86 H42 A20,20 0 0 1 22,68 Z" fill={accentColor || '#78350F'} />
          <path d="M70,42 H80 A8,8 0 0 1 80,62 H70" fill="none" stroke={accentColor || '#78350F'} strokeWidth="6" />
          <rect x="14" y="86" width="64" height="7" rx="3.5" fill="#D97706" />
          <path d="M36,14 Q32,22 38,28 M50,10 Q46,20 52,28" fill="none" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'calendar-icon':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <rect x="12" y="20" width="76" height="68" rx="10" fill="#FFFFFF" stroke="#111827" strokeWidth="5" />
          <path d="M12,30 A10,10 0 0 1 22,20 H78 A10,10 0 0 1 88,30 V40 H12 Z" fill={accentColor || '#E58D00'} />
          <rect x="28" y="10" width="8" height="18" rx="4" fill="#111827" />
          <rect x="64" y="10" width="8" height="18" rx="4" fill="#111827" />
          <text x="50" y="72" textAnchor="middle" fontSize="28" fontWeight="900" fill="#111827" fontFamily="sans-serif">
            25
          </text>
        </svg>
      );
    case 'clock-icon':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <circle cx="50" cy="50" r="44" fill={accentColor || '#111827'} />
          <circle cx="50" cy="50" r="35" fill="#F4F7FC" />
          <polyline points="50,24 50,50 68,58" fill="none" stroke="#D97706" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="50" cy="50" r="4.5" fill="#111827" />
        </svg>
      );
    case 'book-pen':
      return (
        <svg viewBox="0 0 110 100" className="w-full h-full">
          <path d="M12,24 Q34,16 55,26 Q76,16 98,24 V82 Q76,74 55,84 Q34,74 12,82 Z" fill={accentColor || '#1E3A8A'} />
          <line x1="55" y1="26" x2="55" y2="84" stroke="#FFFFFF" strokeWidth="4" />
          <line x1="22" y1="40" x2="45" y2="38" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
          <line x1="22" y1="54" x2="45" y2="52" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="65" y1="38" x2="88" y2="40" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
          <line x1="65" y1="52" x2="88" y2="54" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'star-rating':
      return (
        <svg viewBox="0 0 250 56" className="w-full h-full">
          {[25, 75, 125, 175, 225].map((cx) => (
            <polygon
              key={cx}
              points={`${cx},6 ${cx + 6},20 ${cx + 21},21 ${cx + 10},31 ${cx + 13},46 ${cx},38 ${cx - 13},46 ${cx - 10},31 ${cx - 21},21 ${cx - 6},20`}
              fill={accentColor || '#F59E0B'}
            />
          ))}
        </svg>
      );
    case 'heart-sticker':
      return (
        <svg viewBox="0 0 100 95" className="w-full h-full">
          <path
            d="M50 88 C45 84, 8 58, 8 33 C8 17, 20 8, 34 8 C43 8, 48 13, 50 19 C52 13, 57 8, 66 8 C80 8, 92 17, 92 33 C92 58, 55 84, 50 88 Z"
            fill={accentColor || '#E11D48'}
          />
          <ellipse cx="30" cy="25" rx="7" ry="4" transform="rotate(-35 30 25)" fill="#FFE4E6" opacity="0.7" />
        </svg>
      );
    case 'gift-box':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <rect x="16" y="42" width="68" height="48" rx="6" fill={accentColor || '#E11D48'} />
          <rect x="12" y="28" width="76" height="16" rx="4" fill="#FB7185" />
          <rect x="44" y="28" width="12" height="62" fill="#FDE047" />
          <path d="M50,28 C36,10 22,16 32,28 Z" fill="#FACC15" />
          <path d="M50,28 C64,10 78,16 68,28 Z" fill="#FACC15" />
        </svg>
      );
    case 'leaf-branch':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <path d="M16,86 Q44,50 86,14" fill="none" stroke="#15803D" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="42" cy="46" rx="14" ry="7" transform="rotate(-45 42 46)" fill={accentColor || '#22C55E'} />
          <ellipse cx="64" cy="36" rx="13" ry="6" transform="rotate(20 64 36)" fill="#16A34A" />
          <ellipse cx="48" cy="68" rx="14" ry="7" transform="rotate(15 48 68)" fill="#4ADE80" />
          <ellipse cx="76" cy="20" rx="10" ry="5" transform="rotate(-30 76 20)" fill="#22C55E" />
        </svg>
      );
    case 'confetti-burst':
    default:
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <polygon points="18,84 36,38 62,64" fill="#F59E0B" />
          <circle cx="58" cy="24" r="6" fill="#EF4444" />
          <circle cx="78" cy="42" r="5" fill="#111827" />
          <rect x="42" y="14" width="10" height="10" transform="rotate(25 47 19)" fill="#10B981" />
          <rect x="70" y="64" width="10" height="10" transform="rotate(40 75 69)" fill="#D97706" />
          <path d="M54,44 Q68,30 82,22" fill="none" stroke="#E11D48" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
  }
};

/**
 * Illustrated SVG miniature thumbnails for every Frame & Photo Grid inside the sidebar
 * (replaces generic "1x" text boxes with Canva-style geometric previews).
 */
export const FramePreviewThumb: React.FC<{ frameId: string }> = ({ frameId }) => {
  const sky = '#EAF2FF';
  const hillBack = '#F59E0B';
  const hillFront = '#D97706';
  const ink = '#111827';

  const landscapeScene = (
    <g>
      <rect x="0" y="0" width="100" height="100" fill={sky} />
      <circle cx="72" cy="28" r="10" fill="#FBBF24" />
      <path d="M0,74 Q26,46 52,68 T100,60 L100,100 L0,100 Z" fill={hillBack} opacity="0.65" />
      <path d="M0,84 Q36,56 68,78 T100,72 L100,100 L0,100 Z" fill={hillFront} />
    </g>
  );

  const cellThumb = (x: number, y: number, w: number, h: number, rx = 4) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={sky} stroke="#E58D00" strokeWidth="2.5" />
      <circle cx={x + w * 0.7} cy={y + h * 0.32} r={Math.min(w, h) * 0.12} fill="#F59E0B" />
      <path
        d={`M${x + 2},${y + h - 2} L${x + w * 0.38},${y + h * 0.56} L${x + w * 0.68},${y + h * 0.78} L${x + w - 2},${y + h * 0.62} L${x + w - 2},${y + h - 2} Z`}
        fill={hillFront}
        opacity="0.82"
      />
    </g>
  );

  if (frameId === 'frame-circle') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <clipPath id="fp-circle"><circle cx="50" cy="50" r="44" /></clipPath>
        </defs>
        <g clipPath="url(#fp-circle)">{landscapeScene}</g>
        <circle cx="50" cy="50" r="44" fill="none" stroke={ink} strokeWidth="3.5" />
      </svg>
    );
  }

  if (frameId === 'frame-oval') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <clipPath id="fp-oval"><ellipse cx="50" cy="50" rx="34" ry="45" /></clipPath>
        </defs>
        <g clipPath="url(#fp-oval)">{landscapeScene}</g>
        <ellipse cx="50" cy="50" rx="34" ry="45" fill="none" stroke={ink} strokeWidth="3.5" />
      </svg>
    );
  }

  if (frameId === 'frame-arch') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <clipPath id="fp-arch">
            <path d="M16,92 V46 A34,34 0 0 1 84,46 V92 Z" />
          </clipPath>
        </defs>
        <g clipPath="url(#fp-arch)">{landscapeScene}</g>
        <path d="M16,92 V46 A34,34 0 0 1 84,46 V92 Z" fill="none" stroke={ink} strokeWidth="3.5" />
      </svg>
    );
  }

  if (frameId === 'frame-polaroid') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <rect x="14" y="8" width="72" height="84" rx="5" fill="#FFFFFF" stroke="#CBD7EB" strokeWidth="3" />
        <defs>
          <clipPath id="fp-pol"><rect x="21" y="15" width="58" height="52" rx="2" /></clipPath>
        </defs>
        <g clipPath="url(#fp-pol)">{landscapeScene}</g>
        <rect x="21" y="15" width="58" height="52" rx="2" fill="none" stroke="#E58D00" strokeWidth="2" />
      </svg>
    );
  }

  if (frameId === 'frame-hexagon') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <clipPath id="fp-hex"><polygon points="50,6 90,28 90,72 50,94 10,72 10,28" /></clipPath>
        </defs>
        <g clipPath="url(#fp-hex)">{landscapeScene}</g>
        <polygon points="50,6 90,28 90,72 50,94 10,72 10,28" fill="none" stroke={ink} strokeWidth="3.5" />
      </svg>
    );
  }

  if (frameId === 'frame-star') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <clipPath id="fp-star">
            <polygon points="50,6 62,36 94,38 69,59 78,92 50,73 22,92 31,59 6,38 38,36" />
          </clipPath>
        </defs>
        <g clipPath="url(#fp-star)">{landscapeScene}</g>
        <polygon points="50,6 62,36 94,38 69,59 78,92 50,73 22,92 31,59 6,38 38,36" fill="none" stroke={ink} strokeWidth="3.5" />
      </svg>
    );
  }

  if (frameId === 'frame-heart') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <clipPath id="fp-heart">
            <path d="M50 88 C45 84, 8 58, 8 34 C8 18, 20 8, 34 8 C43 8, 48 13, 50 19 C52 13, 57 8, 66 8 C80 8, 92 18, 92 34 C92 58, 55 84, 50 88 Z" />
          </clipPath>
        </defs>
        <g clipPath="url(#fp-heart)">{landscapeScene}</g>
        <path
          d="M50 88 C45 84, 8 58, 8 34 C8 18, 20 8, 34 8 C43 8, 48 13, 50 19 C52 13, 57 8, 66 8 C80 8, 92 18, 92 34 C92 58, 55 84, 50 88 Z"
          fill="none"
          stroke={ink}
          strokeWidth="3.5"
        />
      </svg>
    );
  }

  if (frameId === 'frame-stamp') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <rect x="12" y="8" width="76" height="84" rx="4" fill="#FFFFFF" stroke={ink} strokeWidth="3.5" strokeDasharray="6 4" />
        <defs>
          <clipPath id="fp-stamp"><rect x="20" y="16" width="60" height="68" rx="3" /></clipPath>
        </defs>
        <g clipPath="url(#fp-stamp)">{landscapeScene}</g>
        <rect x="20" y="16" width="60" height="68" rx="3" fill="none" stroke="#E58D00" strokeWidth="2" />
      </svg>
    );
  }

  if (frameId === 'frame-phone') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <rect x="24" y="6" width="52" height="88" rx="10" fill={ink} />
        <defs>
          <clipPath id="fp-phone"><rect x="29" y="13" width="42" height="72" rx="6" /></clipPath>
        </defs>
        <g clipPath="url(#fp-phone)">{landscapeScene}</g>
        <rect x="42" y="10" width="16" height="3.5" rx="1.75" fill="#4B5563" />
      </svg>
    );
  }

  if (frameId === 'grid-2-cols') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {cellThumb(6, 12, 42, 76)}
        {cellThumb(52, 12, 42, 76)}
      </svg>
    );
  }

  if (frameId === 'grid-2-rows') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {cellThumb(10, 8, 80, 40)}
        {cellThumb(10, 52, 80, 40)}
      </svg>
    );
  }

  if (frameId === 'grid-3-bento') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {cellThumb(6, 10, 42, 80)}
        {cellThumb(52, 10, 42, 38)}
        {cellThumb(52, 52, 42, 38)}
      </svg>
    );
  }

  if (frameId === 'grid-3-cols') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {cellThumb(4, 14, 28, 72)}
        {cellThumb(36, 14, 28, 72)}
        {cellThumb(68, 14, 28, 72)}
      </svg>
    );
  }

  if (frameId === 'grid-4-collage') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {cellThumb(8, 8, 40, 40)}
        {cellThumb(52, 8, 40, 40)}
        {cellThumb(8, 52, 40, 40)}
        {cellThumb(52, 52, 40, 40)}
      </svg>
    );
  }

  if (frameId === 'grid-6-mosaic') {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {cellThumb(4, 12, 28, 36)}
        {cellThumb(36, 12, 28, 36)}
        {cellThumb(68, 12, 28, 36)}
        {cellThumb(4, 52, 28, 36)}
        {cellThumb(36, 52, 28, 36)}
        {cellThumb(68, 52, 28, 36)}
      </svg>
    );
  }

  // Default: frame-rounded
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <clipPath id="fp-round"><rect x="8" y="14" width="84" height="72" rx="14" /></clipPath>
      </defs>
      <g clipPath="url(#fp-round)">{landscapeScene}</g>
      <rect x="8" y="14" width="84" height="72" rx="14" fill="none" stroke={ink} strokeWidth="3.5" />
    </svg>
  );
};

interface ElementRendererProps {
  element: CustomCanvasElement;
  pageNumber: number;
  interactive?: boolean;
  isEditing?: boolean;
  onTextChange?: (nextText: string) => void;
  onFinishEdit?: () => void;
  onAssignFrameSlot?: (elementId: string, slotIndex: number) => void;
  onToggleVideoMute?: (elementId: string) => void;
}

export const CustomElementRenderer: React.FC<ElementRendererProps> = ({
  element,
  pageNumber,
  interactive = false,
  isEditing = false,
  onTextChange,
  onFinishEdit,
  onAssignFrameSlot,
  onToggleVideoMute,
}) => {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);

  React.useEffect(() => {
    if (isEditing && textareaRef.current) {
      const ta = textareaRef.current;
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    }
  }, [
    isEditing,
    element.text,
    element.fontSize,
    element.fontFamily,
    element.fontWeight,
    element.letterSpacing,
    element.lineHeight,
    element.width,
  ]);

  const flipTransform = [
    element.flipH ? 'scaleX(-1)' : '',
    element.flipV ? 'scaleY(-1)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const animClass =
    interactive && element.animation && element.animation !== 'none'
      ? `custom-anim-${element.animation}`
      : '';

  const wrapStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    opacity: element.opacity ?? 1,
    transform: flipTransform || undefined,
  };

  if (element.type === 'text') {
    const resolvedText = element.isPageNumber
      ? String(pageNumber)
      : element.text ?? '';

    const rawLines = resolvedText.split('\n');
    const formattedLines =
      element.listStyle === 'disc'
        ? rawLines.map((l) => (l.startsWith('• ') ? l : `• ${l}`))
        : element.listStyle === 'decimal'
        ? rawLines.map((l, idx) => `${idx + 1}. ${l.replace(/^\d+\.\s*/, '')}`)
        : rawLines;

    const textStyle: React.CSSProperties = {
      fontFamily: element.fontFamily || 'Plus Jakarta Sans',
      fontSize: `${element.fontSize || 36}px`,
      fontWeight: element.fontWeight || 'normal',
      fontStyle: element.fontStyle || 'normal',
      textDecoration: element.textDecoration || 'none',
      textTransform: element.textTransform || 'none',
      textAlign: element.textAlign || 'center',
      letterSpacing: `${element.letterSpacing ?? 0}px`,
      lineHeight: element.lineHeight ?? 1.25,
      color: element.color || '#111827',
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
      boxSizing: 'border-box',
      padding: '2px 4px',
      width: '100%',
      ...buildTextEffectStyle(element),
    };

    if (interactive && isEditing && !element.isPageNumber) {
      return (
        <div
          key={element.animReplayNonce || 0}
          style={wrapStyle}
          className={`${animClass} flex items-center justify-center overflow-hidden`}
        >
          <textarea
            ref={textareaRef}
            autoFocus
            rows={Math.max(1, rawLines.length)}
            value={element.text ?? ''}
            onChange={(e) => onTextChange?.(e.target.value)}
            onBlur={() => onFinishEdit?.()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onFinishEdit?.();
              }
              e.stopPropagation();
            }}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              ...textStyle,
              resize: 'none',
              background: 'transparent',
              outline: 'none',
              border: 'none',
              overflow: 'hidden',
              margin: 0,
            }}
          />
        </div>
      );
    }

    return (
      <div
        key={element.animReplayNonce || 0}
        style={wrapStyle}
        className={`${animClass} flex items-center justify-center overflow-hidden`}
      >
        <div style={textStyle} className="select-none">
          {formattedLines.join('\n')}
        </div>
      </div>
    );
  }

  if (element.type === 'shape') {
    return (
      <div key={element.animReplayNonce || 0} style={wrapStyle} className={animClass}>
        <CustomShapeSvg
          shapeId={element.shapeId || 'square'}
          fill={element.fill || '#94A3B8'}
          strokeColor={element.strokeColor}
          strokeWidth={element.strokeWidth}
          strokeStyle={element.strokeStyle}
          borderRadius={element.borderRadius}
          gradIdPrefix={element.id}
        />
      </div>
    );
  }

  if (element.type === 'graphic') {
    return (
      <div key={element.animReplayNonce || 0} style={wrapStyle} className={animClass}>
        <CustomGraphicSvg
          graphicId={element.graphicId || 'verified-badge'}
          accentColor={element.fill}
        />
      </div>
    );
  }

  const cropL = Math.max(0, Math.min(0.88, element.cropLeft || 0));
  const cropT = Math.max(0, Math.min(0.88, element.cropTop || 0));
  const cropR = Math.max(0, Math.min(0.88, element.cropRight || 0));
  const cropB = Math.max(0, Math.min(0.88, element.cropBottom || 0));
  const visW = Math.max(0.08, 1 - cropL - cropR);
  const visH = Math.max(0.08, 1 - cropT - cropB);

  const croppedMediaStyle: React.CSSProperties = {
    position: 'absolute',
    left: `${-(cropL / visW) * 100}%`,
    top: `${-(cropT / visH) * 100}%`,
    width: `${100 / visW}%`,
    height: `${100 / visH}%`,
    maxWidth: 'none',
    maxHeight: 'none',
    objectFit: element.objectFit || 'cover',
    display: 'block',
    userSelect: 'none',
  };

  if (element.type === 'image') {
    return (
      <div
        key={element.animReplayNonce || 0}
        style={{
          ...wrapStyle,
          position: 'relative',
          borderRadius: `${element.borderRadius ?? 0}px`,
          border:
            element.strokeWidth && element.strokeWidth > 0
              ? `${element.strokeWidth}px ${element.strokeStyle || 'solid'} ${element.strokeColor || '#0f172a'}`
              : undefined,
          overflow: 'hidden',
        }}
        className={animClass}
      >
        {element.src && (
          <img
            src={element.src}
            alt=""
            draggable={false}
            style={croppedMediaStyle}
          />
        )}
      </div>
    );
  }

  if (element.type === 'video') {
    return (
      <div
        key={element.animReplayNonce || 0}
        style={{
          ...wrapStyle,
          position: 'relative',
          borderRadius: `${element.borderRadius ?? 8}px`,
          border:
            element.strokeWidth && element.strokeWidth > 0
              ? `${element.strokeWidth}px ${element.strokeStyle || 'solid'} ${element.strokeColor || '#0f172a'}`
              : undefined,
          overflow: 'hidden',
          backgroundColor: '#0f172a',
        }}
        className={`${animClass} group`}
      >
        {element.src ? (
          <video
            ref={videoRef}
            src={element.src}
            loop={element.loop ?? true}
            muted={element.muted ?? true}
            playsInline
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            style={croppedMediaStyle}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-slate-300">
            Video
          </div>
        )}
        {interactive && element.src && (
          <div className="absolute bottom-2 left-2 right-2 z-10 flex items-center justify-between opacity-90 group-hover:opacity-100 pointer-events-auto">
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                const vid = videoRef.current;
                if (!vid) return;
                if (vid.paused) {
                  void vid.play();
                } else {
                  vid.pause();
                }
              }}
              className="w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <span className="w-2.5 h-2.5 bg-white rounded-[1px]" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-white" />
              )}
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleVideoMute?.(element.id);
              }}
              className="w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
              title="Toggle Mute"
            >
              {element.muted ?? true ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}
      </div>
    );
  }

  // Frame / Photo Grid Slots
  const frameId = element.frameId || 'frame-rounded';
  const slots = element.frameImages || [null];

  const renderSlot = (
    slotIdx: number,
    slotClass: string = '',
    extraStyle?: React.CSSProperties
  ) => {
    const imgSrc = slots[slotIdx];
    return (
      <div
        key={slotIdx}
        onDoubleClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onAssignFrameSlot?.(element.id, slotIdx);
        }}
        style={extraStyle}
        className={`relative overflow-hidden bg-gradient-to-b from-[#EAF2FF] via-[#DBEAFE]/60 to-[#93C5FD]/35 flex items-center justify-center ${slotClass}`}
      >
        {imgSrc ? (
          <img src={imgSrc} alt="" draggable={false} className="w-full h-full object-cover block" />
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center text-[#92400E] p-2 text-center select-none pointer-events-none">
            <ImagePlus className="w-6 h-6 mb-1 opacity-80 text-[#2563EB]" />
            {interactive && (
              <span className="text-[10px] font-semibold leading-tight text-[#78350F]">
                Double-click to add photo
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  if (frameId === 'frame-circle' || frameId === 'frame-oval') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full rounded-full border-2 border-[#2563EB]/40')}
      </div>
    );
  }

  if (frameId === 'frame-arch') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full rounded-t-full border-2 border-[#2563EB]/40')}
      </div>
    );
  }

  if (frameId === 'frame-hexagon') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full', {
          clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
        })}
      </div>
    );
  }

  if (frameId === 'frame-star') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full', {
          clipPath:
            'polygon(50% 2%, 62% 35%, 97% 37%, 70% 59%, 79% 94%, 50% 74%, 21% 94%, 30% 59%, 3% 37%, 38% 35%)',
        })}
      </div>
    );
  }

  if (frameId === 'frame-heart') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full', {
          clipPath:
            'polygon(50% 92%, 14% 62%, 5% 42%, 5% 24%, 15% 11%, 30% 6%, 44% 12%, 50% 22%, 56% 12%, 70% 6%, 85% 11%, 95% 24%, 95% 42%, 86% 62%)',
        })}
      </div>
    );
  }

  if (frameId === 'frame-polaroid') {
    return (
      <div
        style={wrapStyle}
        className={`${animClass} bg-white p-3 pb-10 rounded-md shadow-md border border-[#E6EDF7] flex flex-col`}
      >
        {renderSlot(0, 'w-full flex-1 rounded-sm')}
      </div>
    );
  }

  if (frameId === 'frame-stamp') {
    return (
      <div
        style={wrapStyle}
        className={`${animClass} bg-white p-3 rounded-sm shadow-sm border-2 border-dashed border-[#111827] flex flex-col`}
      >
        {renderSlot(0, 'w-full flex-1 rounded-xs')}
      </div>
    );
  }

  if (frameId === 'frame-phone') {
    return (
      <div
        style={wrapStyle}
        className={`${animClass} bg-[#111827] p-2.5 pt-5 pb-3.5 rounded-[26px] shadow-md border-2 border-slate-700 flex flex-col relative`}
      >
        <div className="w-12 h-1 rounded-full bg-slate-600 mx-auto -mt-2.5 mb-2 shrink-0" />
        {renderSlot(0, 'w-full flex-1 rounded-[18px]')}
      </div>
    );
  }

  if (frameId === 'grid-2-cols') {
    return (
      <div style={wrapStyle} className={`${animClass} grid grid-cols-2 gap-1.5 w-full h-full`}>
        {renderSlot(0, 'w-full h-full rounded-md')}
        {renderSlot(1, 'w-full h-full rounded-md')}
      </div>
    );
  }

  if (frameId === 'grid-2-rows') {
    return (
      <div style={wrapStyle} className={`${animClass} grid grid-rows-2 gap-1.5 w-full h-full`}>
        {renderSlot(0, 'w-full h-full rounded-md')}
        {renderSlot(1, 'w-full h-full rounded-md')}
      </div>
    );
  }

  if (frameId === 'grid-3-bento') {
    return (
      <div style={wrapStyle} className={`${animClass} grid grid-cols-2 grid-rows-2 gap-1.5 w-full h-full`}>
        {renderSlot(0, 'row-span-2 w-full h-full rounded-md')}
        {renderSlot(1, 'w-full h-full rounded-md')}
        {renderSlot(2, 'w-full h-full rounded-md')}
      </div>
    );
  }

  if (frameId === 'grid-3-cols') {
    return (
      <div style={wrapStyle} className={`${animClass} grid grid-cols-3 gap-1.5 w-full h-full`}>
        {renderSlot(0, 'w-full h-full rounded-md')}
        {renderSlot(1, 'w-full h-full rounded-md')}
        {renderSlot(2, 'w-full h-full rounded-md')}
      </div>
    );
  }

  if (frameId === 'grid-4-collage') {
    return (
      <div style={wrapStyle} className={`${animClass} grid grid-cols-2 grid-rows-2 gap-1.5 w-full h-full`}>
        {renderSlot(0, 'w-full h-full rounded-md')}
        {renderSlot(1, 'w-full h-full rounded-md')}
        {renderSlot(2, 'w-full h-full rounded-md')}
        {renderSlot(3, 'w-full h-full rounded-md')}
      </div>
    );
  }

  if (frameId === 'grid-6-mosaic') {
    return (
      <div style={wrapStyle} className={`${animClass} grid grid-cols-3 grid-rows-2 gap-1.5 w-full h-full`}>
        {renderSlot(0, 'w-full h-full rounded-md')}
        {renderSlot(1, 'w-full h-full rounded-md')}
        {renderSlot(2, 'w-full h-full rounded-md')}
        {renderSlot(3, 'w-full h-full rounded-md')}
        {renderSlot(4, 'w-full h-full rounded-md')}
        {renderSlot(5, 'w-full h-full rounded-md')}
      </div>
    );
  }

  return (
    <div style={wrapStyle} className={animClass}>
      {renderSlot(0, 'w-full h-full rounded-2xl border-2 border-[#2563EB]/40')}
    </div>
  );
};
