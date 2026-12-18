export type CustomElementType =
  | 'text'
  | 'shape'
  | 'graphic'
  | 'image'
  | 'video'
  | 'frame';

export type CustomTextEffectType =
  | 'none'
  | 'shadow'
  | 'lift'
  | 'hollow'
  | 'splice'
  | 'outline'
  | 'echo'
  | 'neon'
  | 'background'
  | 'glitch'
  | 'double-outline';

export type CustomAnimationType =
  | 'none'
  | 'fade'
  | 'rise'
  | 'pop'
  | 'slide'
  | 'bounce'
  | 'pulse'
  | 'float'
  | 'spin';

export type CustomSidebarTab =
  | 'templates'
  | 'elements'
  | 'text'
  | 'uploads'
  | 'design';

export type CustomShapeCategoryId =
  | 'lines'
  | 'basic'
  | 'polygons'
  | 'stars'
  | 'arrows'
  | 'flowchart'
  | 'speech'
  | 'clouds'
  | 'hearts'
  | 'banners'
  | 'teardrops'
  | 'cogs'
  | 'square-stars'
  | 'organic'
  | 'abstract';

export type CustomDownloadFileType =
  | 'png'
  | 'jpg'
  | 'pdf'
  | 'svg'
  | 'webp'
  | 'gif'
  | 'mp4'
  | 'pptx';

export type CustomDownloadQualityMode = 'compress' | 'high' | 'limit';
export type CustomDownloadPageScope = 'all' | 'current' | 'custom';

export interface CustomDownloadSettings {
  fileType: CustomDownloadFileType;
  scaleMultiplier: number; // 0.5 .. 4
  qualityMode: CustomDownloadQualityMode;
  limitSizeValue: number;
  limitSizeUnit: 'KB' | 'MB';
  transparentBg: boolean;
  saveSettings: boolean;
  pageScope: CustomDownloadPageScope;
  customPagesInput: string;
}

export type CustomImageSelectTarget = 'all' | 'foreground' | 'background';

export type CustomImageFilterId =
  | 'none'
  | 'natural'
  | 'warm'
  | 'vivid'
  | 'mono'
  | 'color-pop'
  | 'duotone'
  | 'vintage'
  | 'cinema'
  | 'soft-glow'
  | 'cool'
  | 'dramatic';

export type CustomStyleMatchId =
  | 'none'
  | 'scrapbook'
  | 'etching'
  | 'comic'
  | 'watercolor'
  | 'pop-art';

export type CustomImageEditSubView =
  | null
  | 'home'
  | 'adjust'
  | 'bg-generator'
  | 'magic-edit';

export interface CustomColorEditEntry {
  hueShift: number; // -180..180
  satShift: number; // -100..100
  lightShift: number; // -100..100
  replaceHex?: string;
}

export interface CustomImageAdjustments {
  selectTarget?: CustomImageSelectTarget;
  temperature?: number; // -100..100
  tint?: number; // -100..100
  brightness?: number; // -100..100
  contrast?: number; // -100..100
  highlights?: number; // -100..100
  shadows?: number; // -100..100
  whites?: number; // -100..100
  blacks?: number; // -100..100
  vibrance?: number; // -100..100
  saturation?: number; // -100..100
  invert?: boolean;
  sharpness?: number; // 0..100
  clarity?: number; // -100..100
  vignette?: number; // 0..100
  colorEdits?: Record<string, CustomColorEditEntry>;
}

export interface CustomTemplateDefinition {
  id: string;
  nameEn: string;
  nameBn: string;
  category: 'poster' | 'card' | 'certificate' | 'social' | 'notice';
  presetId: string;
  background: string;
  accentHex: string;
  secondaryHex: string;
  elements: Omit<CustomCanvasElement, 'id'>[];
}

export type CustomColorTarget =
  | { kind: 'text'; elementId: string }
  | { kind: 'fill'; elementId: string }
  | { kind: 'stroke'; elementId: string }
  | { kind: 'effect'; elementId: string }
  | { kind: 'page-bg'; pageId: string }
  | null;

export interface CustomCanvasElement {
  id: string;
  type: CustomElementType;
  /** Position & dimensions stored in canvas logical pixels */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  locked?: boolean;
  flipH?: boolean;
  flipV?: boolean;
  animation?: CustomAnimationType;
  animReplayNonce?: number;

  // Text properties
  text?: string;
  isPageNumber?: boolean;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through' | 'underline line-through';
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  listStyle?: 'none' | 'disc' | 'decimal';
  letterSpacing?: number; // px
  lineHeight?: number; // unitless
  color?: string;
  textEffect?: CustomTextEffectType;
  effectColor?: string;

  // Shape / Graphic / Frame / Image / Video styling
  shapeId?: string;
  graphicId?: string;
  frameId?: string;
  fill?: string; // hex or css linear-gradient(...)
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  borderRadius?: number;

  // Media references
  src?: string; // Active rendered DataURL for image or ObjectURL for video
  baseSrc?: string; // Base un-adjusted photo DataURL (after destructive BG remove / eraser / upscale)
  originalSrc?: string; // Original untouched uploaded photo DataURL for full reset
  cutoutSrc?: string; // Cached transparent cutout DataURL for Foreground/Background targeting & BG Generator
  extractedColors?: string[]; // Dominant hex swatches sampled from image
  imageAdjustments?: CustomImageAdjustments;
  imageFilter?: CustomImageFilterId;
  imageFilterIntensity?: number; // 0..100
  styleMatch?: CustomStyleMatchId;
  mediaAssetId?: string; // Reference to uploaded photo/video asset
  muted?: boolean;
  loop?: boolean;
  /** Photo grid / frame sub-slot sources when type === 'frame' */
  frameImages?: (string | null)[];
  objectFit?: 'cover' | 'contain';
  /** Non-destructive edge crop fractions (0..0.92 relative to full uncropped media) */
  cropTop?: number;
  cropRight?: number;
  cropBottom?: number;
  cropLeft?: number;
}

export interface CustomPage {
  id: string;
  title: string;
  background: string; // hex or gradient
  hidden?: boolean;
  locked?: boolean;
  elements: CustomCanvasElement[];
}

export interface CustomUploadedAsset {
  id: string;
  kind: 'image' | 'video';
  name: string;
  src: string; // DataURL for image, blob URL (hydrated from Blob) for video
  mimeType: string;
  width?: number;
  height?: number;
  extractedColors?: string[];
  createdAt: number;
}

export interface CustomFontAsset {
  id: string;
  familyName: string;
  fileName: string;
  dataUrl: string; // base64 font data URL for offline FontFace persistence
}

export interface CustomCanvasPreset {
  id: string;
  nameEn: string;
  nameBn: string;
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
}

export interface CustomStudioState {
  presetId: string;
  canvasWidthPx: number;
  canvasHeightPx: number;
  canvasWidthMm: number;
  canvasHeightMm: number;
  pages: CustomPage[];
  activePageId: string;
  uploadedAssets: CustomUploadedAsset[];
  customFonts: CustomFontAsset[];
  recentElementIds: string[];
}
