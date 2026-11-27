import type {
  ISlideSampler,
  ParticleSampleData,
  SlideDescriptor,
  SlideKind,
} from '../../types/presentation';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * 透過投影片四邊邊緣像素分桶投票，快速估測該頁主背景色（O(1) 抽樣成本）。
 * 供雙層渲染的背景平滑層與前景顯著度權重計算使用。
 */
export function extractDominantBorderColor(
  source: HTMLCanvasElement | HTMLImageElement,
): RgbColor {
  const sampleW = 64;
  const sampleH = 36;
  const probe = document.createElement('canvas');
  probe.width = sampleW;
  probe.height = sampleH;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { r: 0.05, g: 0.06, b: 0.08 };
  }

  ctx.drawImage(source, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  // 以 5-bit 量化分桶計算邊框最常出現之主背景色
  const buckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>();

  const pushPixel = (x: number, y: number): void => {
    const idx = (y * sampleW + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const entry = buckets.get(key);
    if (entry) {
      entry.count += 1;
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
    }
  };

  for (let x = 0; x < sampleW; x++) {
    pushPixel(x, 0);
    pushPixel(x, 1);
    pushPixel(x, sampleH - 2);
    pushPixel(x, sampleH - 1);
  }
  for (let y = 2; y < sampleH - 2; y++) {
    pushPixel(0, y);
    pushPixel(1, y);
    pushPixel(sampleW - 2, y);
    pushPixel(sampleW - 1, y);
  }

  let best = { count: 0, rSum: 14, gSum: 16, bSum: 20 };
  for (const bucket of buckets.values()) {
    if (bucket.count > best.count) {
      best = bucket;
    }
  }

  const denom = Math.max(1, best.count) * 255;
  return {
    r: best.rSum / denom,
    g: best.gSum / denom,
    b: best.bSum / denom,
  };
}

/**
 * 擷取器註冊表（Sampler Registry）：
 * 依 SlideDescriptor.kind 分派對應的資料擷取器，達成多元素共用同一粒子管線。
 */
export class SamplerRegistry {
  private readonly samplers = new Map<SlideKind, ISlideSampler>();

  public register(sampler: ISlideSampler): void {
    for (const kind of sampler.supportedKinds) {
      this.samplers.set(kind, sampler);
    }
  }

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    const sampler = this.samplers.get(slide.kind);
    if (!sampler) {
      throw new Error(`找不到支援簡報類型「${slide.kind}」的 Sampler`);
    }
    return sampler.sample(slide);
  }
}
