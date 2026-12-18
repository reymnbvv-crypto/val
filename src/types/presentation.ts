import type * as THREE from 'three';

export type SlideKind = 'image' | 'pdf-page' | 'clip' | 'video' | 'html' | 'svg' | 'mesh3d';

export type TransitionPresetId =
  | 'sweep'
  | 'curl-wind'
  | 'depth-burst'
  | 'pixel-grid'
  | 'vortex-spiral'
  | 'sphere-morph'
  | 'wave-ripple'
  | 'prism-flip'
  | 'warp-tunnel';

export type TransitionCategory = 'classic' | '3d';

export type QualityLevel = 'medium' | 'high' | 'ultra';

export type CurtainMode = 'none' | 'black' | 'white';

export type RenderEngineMode = 'webgl' | 'fallback';

export type AppStatus = 'idle' | 'loading' | 'presenting' | 'transitioning';

export interface PointCloudData {
  /** World-space 3D coordinates (x in [-1.778, 1.778], y in [-1, 1], z in [-1.5, 1.5]), length = count * 3 */
  positions: Float32Array;
  /** Normalized RGB colors in [0, 1], length = count * 3 */
  colors: Float32Array;
  count: number;
}

export interface VideoSlideOptions {
  /** 進入投影片時是否自動播放（預設 true，可於 manifest 單支或全場自訂） */
  autoplay?: boolean;
  /** 是否循環播放（預設 false，播完停在最後一幀） */
  loop?: boolean;
  /** 是否預設靜音（預設 false；若瀏覽器阻擋有聲自動播放則自動降級靜音並提示按 U 開聲） */
  muted?: boolean;
  /** 進場粒子預載擷取的畫面秒數（預設 0.15s，避開 0.0s 黑幀） */
  posterTimeSec?: number;
}

export interface LiveSlideController {
  mount(containerEl: HTMLElement): void;
  unmount(): void;
  togglePause?(): boolean;
  restart?(): void;
  toggleMute?(): boolean;
  pauseForCurtain?(): void;
  resumeFromCurtain?(): void;
  captureLiveFrame(): Promise<void> | void;
}

export interface DeckCatalogEntry {
  id: string;
  title: string;
  description?: string;
  manifestUrl?: string;
  builtIn?: boolean;
  /** 是否固定置頂於選單最前（如「效果demo」） */
  pinned?: boolean;
  /** ISO 8601 最後修改時間（非置頂項目依此由新到舊排序） */
  updatedAt?: string;
}

/** 圖片簡報的選用導覽。座標與寬高皆為原圖的百分比，page 從 1 起算。 */
export interface ImageGuideConfig {
  links?: { label: string; page: number; box: [number, number, number, number] }[];
  focus?: { label: string; box: [number, number, number, number] }[];
}

export interface SlideDescriptor {
  id: string;
  kind: SlideKind;
  guide?: ImageGuideConfig;
  title?: string;
  src?: string;
  canvas?: HTMLCanvasElement;
  pdfPageIndex?: number;
  clipId?: string;
  clipOptions?: Record<string, unknown>;
  videoOptions?: VideoSlideOptions;
  svgMarkup?: string;
  meshPreset?: 'torus-knot' | 'icosahedron' | 'orbital-rings' | 'yersinia-pestis';
  htmlElement?: HTMLElement;
  htmlFactory?: () => HTMLElement;
  presetOverride?: TransitionPresetId;
  durationMsOverride?: number;
}

export interface ParticleSampleData {
  texture: THREE.Texture | null;
  salienceTexture?: THREE.Texture | null;
  pointCloud?: PointCloudData | null;
  dominantBgColor: { r: number; g: number; b: number };
  aspectRatio: number;
  sourceWidth: number;
  sourceHeight: number;
  previewElement: HTMLCanvasElement | HTMLImageElement;
  liveController?: LiveSlideController;
  dispose(): void;
}

export interface ISlideSampler {
  readonly supportedKinds: readonly SlideKind[];
  sample(slide: SlideDescriptor): Promise<ParticleSampleData>;
}

export interface TransitionOptions {
  preset: TransitionPresetId;
  durationMs: number;
  direction: 1 | -1;
  origin?: { x: number; y: number };
}

export interface ITransitionRenderer {
  readonly mode: RenderEngineMode;
  readonly isTransitioning: boolean;
  transition(
    from: ParticleSampleData,
    to: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void;
  interruptTo(
    newTarget: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void;
  cancel(): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

export interface ViewportMetrics {
  cssWidth: number;
  cssHeight: number;
  renderWidth: number;
  renderHeight: number;
  pixelRatio: number;
}

export interface PresentationState {
  status: AppStatus;
  currentIndex: number;
  totalSlides: number;
  preset: TransitionPresetId;
  quality: QualityLevel;
  engineMode: RenderEngineMode;
  curtain: CurtainMode;
  isFullscreen: boolean;
  jumpBuffer: string;
  deckTitle: string;
}

export interface QualityConfig {
  id: QualityLevel;
  label: string;
  gridWidth: number;
  gridHeight: number;
  particleCount: number;
}

export const QUALITY_CONFIGS: Record<QualityLevel, QualityConfig> = {
  medium: {
    id: 'medium',
    label: '中',
    gridWidth: 240,
    gridHeight: 135,
    particleCount: 240 * 135,
  },
  high: {
    id: 'high',
    label: '高',
    gridWidth: 360,
    gridHeight: 202,
    particleCount: 360 * 202,
  },
  ultra: {
    id: 'ultra',
    label: '超高',
    gridWidth: 480,
    gridHeight: 270,
    particleCount: 480 * 270,
  },
};

export const QUALITY_ORDER: readonly QualityLevel[] = ['medium', 'high', 'ultra'];

export interface PresetMeta {
  id: TransitionPresetId;
  category: TransitionCategory;
  label: string;
  shortLabel: string;
  description: string;
  defaultDurationMs: number;
}

export const PRESET_CATEGORY_ORDER: readonly TransitionCategory[] = ['classic', '3d'];

export const PRESET_CATEGORY_LABELS: Record<TransitionCategory, string> = {
  classic: '經典粒子',
  '3d': '進階 3D 粒子',
};

export const PRESET_LIST: readonly PresetMeta[] = [
  {
    id: 'sweep',
    category: 'classic',
    label: '方向性掃描解構',
    shortLabel: '掃描',
    description: '順應前後翻頁方向波浪掃描重組，俐落專業',
    defaultDurationMs: 900,
  },
  {
    id: 'curl-wind',
    category: 'classic',
    label: '微風流體飄散',
    shortLabel: '微風',
    description: '3D Curl Noise 柔和空氣流場，電影感過渡',
    defaultDurationMs: 1150,
  },
  {
    id: 'depth-burst',
    category: 'classic',
    label: '3D 景深爆發重組',
    shortLabel: '3D 爆發',
    description: '立體透視與景深柔焦散開再凝聚',
    defaultDurationMs: 1050,
  },
  {
    id: 'pixel-grid',
    category: 'classic',
    label: '高密度像素格點',
    shortLabel: '像素',
    description: '區塊階梯波紋與銳利數位像素重組',
    defaultDurationMs: 880,
  },
  {
    id: 'vortex-spiral',
    category: '3d',
    label: '3D 螺旋星系',
    shortLabel: '3D 旋渦',
    description: '粒子沿 3D 螺旋力場捲入深空旋轉再展開重組',
    defaultDurationMs: 1180,
  },
  {
    id: 'sphere-morph',
    category: '3d',
    label: '3D 球面旋轉',
    shortLabel: '3D 球體',
    description: '畫面捲曲包覆成立體全像球體自轉半圈後攤平',
    defaultDurationMs: 1200,
  },
  {
    id: 'wave-ripple',
    category: '3d',
    label: '3D 波浪布幕',
    shortLabel: '3D 波浪',
    description: '整面粒子化為立體絲綢水波在深度軸起伏過渡',
    defaultDurationMs: 1080,
  },
  {
    id: 'prism-flip',
    category: '3d',
    label: '3D 百葉稜柱翻轉',
    shortLabel: '3D 百葉',
    description: '畫面切分為八根立體條柱依序 180° 翻轉並帶光澤',
    defaultDurationMs: 1020,
  },
  {
    id: 'warp-tunnel',
    category: '3d',
    label: '3D 星際穿梭',
    shortLabel: '3D 穿梭',
    description: '粒子擴張為 3D 光流圓柱隧道迎面飛掠切換新頁',
    defaultDurationMs: 1100,
  },
];

export const PRESET_MAP: Record<TransitionPresetId, PresetMeta> = Object.fromEntries(
  PRESET_LIST.map((preset) => [preset.id, preset]),
) as Record<TransitionPresetId, PresetMeta>;
