export interface MotionClipContext {
  width: number;
  height: number;
  options?: Record<string, unknown>;
}

/**
 * 程式碼生成動畫短片標準契約（IMotionClip）：
 * 專為 LLM 直接生成或手寫輕量 16:9 動態簡報短片而設計。
 * 實作者只需負責在 1920×1080 Canvas 上繪製時間函式 render(timeSec, deltaSec)，
 * 播放、暫停、重播與換頁瞬間擷取進 WebGL 粒子場全由播放器自動處理。
 */
export interface IMotionClip {
  readonly id: string;
  readonly title: string;
  /** 預載首幀的取樣時間（秒），讓粒子進場凝聚時直接呈現有視覺焦點的畫面 */
  readonly posterTimeSec?: number;
  mount(canvas: HTMLCanvasElement, ctx: MotionClipContext): void | Promise<void>;
  render(timeSec: number, deltaSec: number): void;
  reset?(): void;
  dispose(): void;
}

export type MotionClipFactory = () => IMotionClip;

export class MotionClipRegistry {
  private readonly factories = new Map<string, MotionClipFactory>();

  public register(id: string, factory: MotionClipFactory): void {
    this.factories.set(id, factory);
  }

  public create(id: string): IMotionClip | null {
    const factory = this.factories.get(id);
    return factory ? factory() : null;
  }

  public listIds(): string[] {
    return Array.from(this.factories.keys());
  }
}

/** 獨立 HTML 程式碼短片可實作的全域控制介面（放置於 public/clips/*.html） */
export interface StandaloneHtmlClipBridge {
  captureCanvas?: () => HTMLCanvasElement | null;
  renderAt?: (timeSec: number) => void;
  togglePause?: () => boolean;
  restart?: () => void;
}
