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
  // Parse simple linear-gradient(135deg, #c1 0%, #c2 100%)
  let gradStops: [string, string] = ['#8B3DFF', '#00C4CC'];
  if (isGradient) {
    const matches = fill.match(/#[0-9a-fA-F]{3,8}/g);
    if (matches && matches.length >= 2) {
      gradStops = [matches[0], matches[1]];
    }
  }
  const gradId = `${gradIdPrefix}-grad`;
  const effectiveFill = isGradient ? `url(#${gradId})` : fill;

  const commonProps = {
    fill: effectiveFill,
    stroke: strokeWidth > 0 ? strokeColor || '#0f172a' : 'none',
    strokeWidth: strokeWidth || 0,
    strokeDasharray: dashArray,
    vectorEffect: 'non-scaling-stroke' as const,
  };

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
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
      {shapeId === 'square' && (
        <rect x="2" y="2" width="96" height="96" rx={Math.min(48, borderRadius)} {...commonProps} />
      )}
      {shapeId === 'rounded-rect' && (
        <rect
          x="2"
          y="2"
          width="96"
          height="96"
          rx={Math.max(12, Math.min(48, borderRadius || 14))}
          {...commonProps}
        />
      )}
      {shapeId === 'pill' && (
        <rect x="2" y="10" width="96" height="80" rx="40" {...commonProps} />
      )}
      {shapeId === 'circle' && <circle cx="50" cy="50" r="47" {...commonProps} />}
      {shapeId === 'triangle' && <polygon points="50,4 97,94 3,94" {...commonProps} />}
      {shapeId === 'diamond' && <polygon points="50,3 97,50 50,97 3,50" {...commonProps} />}
      {shapeId === 'pentagon' && (
        <polygon points="50,4 96,38 78,94 22,94 4,38" {...commonProps} />
      )}
      {shapeId === 'hexagon' && (
        <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" {...commonProps} />
      )}
      {shapeId === 'star' && (
        <polygon
          points="50,4 62,36 96,38 69,59 78,93 50,74 22,93 31,59 4,38 38,36"
          {...commonProps}
        />
      )}
      {shapeId === 'arrow-right' && (
        <polygon points="4,28 58,28 58,8 96,50 58,92 58,72 4,72" {...commonProps} />
      )}
      {shapeId === 'heart' && (
        <path
          d="M50 90 C46 86, 8 60, 8 34 C8 18, 20 8, 34 8 C43 8, 48 13, 50 19 C52 13, 57 8, 66 8 C80 8, 92 18, 92 34 C92 60, 54 86, 50 90 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'speech-bubble' && (
        <path
          d="M12,10 H88 A8,8 0 0 1 96,18 V66 A8,8 0 0 1 88,74 H40 L18,92 L22,74 H12 A8,8 0 0 1 4,66 V18 A8,8 0 0 1 12,10 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'burst' && (
        <polygon
          points="50,2 60,15 76,8 78,24 95,26 88,42 98,55 85,66 90,82 74,84 70,98 55,89 42,98 34,84 18,86 20,70 4,62 14,48 5,32 21,28 22,12 38,16"
          {...commonProps}
        />
      )}
      {shapeId === 'shield' && (
        <path
          d="M50,4 L90,18 V48 C90,72 72,88 50,96 C28,88 10,72 10,48 V18 Z"
          {...commonProps}
        />
      )}
      {shapeId === 'ribbon' && (
        <polygon points="4,16 96,16 86,50 96,84 4,84 14,50" {...commonProps} />
      )}
      {shapeId === 'line' && (
        <line
          x1="2"
          y1="50"
          x2="98"
          y2="50"
          stroke={fill.startsWith('linear-gradient') ? '#0f172a' : fill}
          strokeWidth={Math.max(4, strokeWidth || 8)}
          strokeDasharray={dashArray}
          strokeLinecap="round"
        />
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
            fill="#A855F7"
          />
          <circle cx="22" cy="20" r="5" fill="#38BDF8" />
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
          <polygon points="8,20 34,20 34,62 8,62 18,41" fill="#4338CA" />
          <polygon points="192,20 166,20 166,62 192,62 182,41" fill="#4338CA" />
          <rect x="26" y="10" width="148" height="44" rx="6" fill={accentColor || '#6366F1'} />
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
          <rect x="10" y="24" width="80" height="58" rx="12" fill={accentColor || '#7D2AE8'} />
          <polygon points="34,24 40,12 60,12 66,24" fill={accentColor || '#7D2AE8'} />
          <circle cx="50" cy="53" r="18" fill="#FFFFFF" />
          <circle cx="50" cy="53" r="11" fill="#38BDF8" />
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
    case 'gift-box':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <rect x="16" y="42" width="68" height="48" rx="6" fill={accentColor || '#EC4899'} />
          <rect x="12" y="28" width="76" height="16" rx="4" fill="#F472B6" />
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
          <circle cx="78" cy="42" r="5" fill="#3B82F6" />
          <rect x="42" y="14" width="10" height="10" transform="rotate(25 47 19)" fill="#10B981" />
          <rect x="70" y="64" width="10" height="10" transform="rotate(40 75 69)" fill="#A855F7" />
          <path d="M54,44 Q68,30 82,22" fill="none" stroke="#EC4899" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
  }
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
    width: `${(100 / visW)}%`,
    height: `${(100 / visH)}%`,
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

  const renderSlot = (slotIdx: number, slotClass: string = '') => {
    const imgSrc = slots[slotIdx];
    return (
      <div
        key={slotIdx}
        onDoubleClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onAssignFrameSlot?.(element.id, slotIdx);
        }}
        className={`relative overflow-hidden bg-sky-100/90 flex items-center justify-center ${slotClass}`}
      >
        {imgSrc ? (
          <img src={imgSrc} alt="" draggable={false} className="w-full h-full object-cover block" />
        ) : (
          <div className="flex flex-col items-center justify-center text-sky-700/70 p-2 text-center select-none pointer-events-none">
            <ImagePlus className="w-6 h-6 mb-1 opacity-75" />
            {interactive && (
              <span className="text-[10px] font-semibold leading-tight">
                Double-click to add photo
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  if (frameId === 'frame-circle') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full rounded-full border-2 border-slate-200')}
      </div>
    );
  }

  if (frameId === 'frame-arch') {
    return (
      <div style={wrapStyle} className={animClass}>
        {renderSlot(0, 'w-full h-full rounded-t-full border-2 border-slate-200')}
      </div>
    );
  }

  if (frameId === 'frame-polaroid') {
    return (
      <div
        style={wrapStyle}
        className={`${animClass} bg-white p-3 pb-10 rounded-md shadow-md border border-slate-200 flex flex-col`}
      >
        {renderSlot(0, 'w-full flex-1 rounded-sm')}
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

  return (
    <div style={wrapStyle} className={animClass}>
      {renderSlot(0, 'w-full h-full rounded-2xl border-2 border-slate-200')}
    </div>
  );
};
