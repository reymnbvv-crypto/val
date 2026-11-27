import type { IMotionClip, MotionClipContext } from '../MotionClip';

const FONT_DISPLAY =
  '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "SF Pro Display", system-ui, sans-serif';
const FONT_MONO = '"SF Mono", "JetBrains Mono", ui-monospace, monospace';

interface StreamParticle {
  lane: number;
  phase: number;
  speed: number;
  radius: number;
  tone: 'amber' | 'teal' | 'ivory';
}

/**
 * 內建程式碼動畫短片範例 #1：即時訊號流與粒子管線動態演進（1920×1080 Canvas）
 * - 純程式碼繪製（僅約 6 KB），4K 放大永不失真
 * - 離開此頁瞬間會自動將當下動態畫面送進 WebGL 粒子場變形為下一頁
 */
export class DataWaveClip implements IMotionClip {
  public readonly id = 'data-wave';
  public readonly title = '即時程式碼短片 — 粒子管線動態資料流';
  public readonly posterTimeSec = 1.6;

  private ctx: CanvasRenderingContext2D | null = null;
  private width = 1920;
  private height = 1080;
  private titleOverride = '';
  private subtitleOverride = '';
  private readonly packets: StreamParticle[] = [];

  public mount(canvas: HTMLCanvasElement, clipCtx: MotionClipContext): void {
    this.width = clipCtx.width;
    this.height = clipCtx.height;
    this.ctx = canvas.getContext('2d');
    this.titleOverride =
      typeof clipCtx.options?.title === 'string' ? clipCtx.options.title : '程式碼即時生成短片';
    this.subtitleOverride =
      typeof clipCtx.options?.subtitle === 'string'
        ? clipCtx.options.subtitle
        : '零肥大影片檔 · 4K 向量銳利 · 換頁瞬間即刻打散為粒子';

    this.packets.length = 0;
    const tones: StreamParticle['tone'][] = ['amber', 'teal', 'ivory'];
    for (let i = 0; i < 46; i++) {
      this.packets.push({
        lane: i % 5,
        phase: (i * 0.137) % 1,
        speed: 0.14 + (i % 7) * 0.024,
        radius: i % 4 === 0 ? 7.5 : 4.5,
        tone: tones[i % tones.length],
      });
    }
  }

  public render(timeSec: number, _deltaSec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const W = this.width;
    const H = this.height;

    // 1. 深炭夜色基底（無紫光）
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, W, H);

    // 柔和雙側環境光
    const g1 = ctx.createRadialGradient(420, 620, 20, 420, 620, 640);
    g1.addColorStop(0, 'rgba(88, 184, 168, 0.14)');
    g1.addColorStop(1, 'rgba(11, 15, 20, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(1520, 460, 20, 1520, 460, 580);
    g2.addColorStop(0, 'rgba(223, 177, 102, 0.15)');
    g2.addColorStop(1, 'rgba(11, 15, 20, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // 2. 頁首標題區
    ctx.fillStyle = '#58b8a8';
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.fillText('LIVE CODE MOTION CLIP  ·  PRESS P PAUSE / R RESTART', 112, 118);

    ctx.fillStyle = '#f4f2ec';
    ctx.font = `700 66px ${FONT_DISPLAY}`;
    ctx.fillText(this.titleOverride, 112, 204);

    ctx.fillStyle = 'rgba(244, 242, 236, 0.68)';
    ctx.font = `400 28px ${FONT_DISPLAY}`;
    ctx.fillText(this.subtitleOverride, 112, 260);

    // 3. 中央五條流動訊號波形軌道
    const laneCount = 5;
    const leftX = 112;
    const rightX = W - 112;
    const spanX = rightX - leftX;
    const baseY = 580;

    for (let lane = 0; lane < laneCount; lane++) {
      const laneOffset = (lane - 2) * 58;
      ctx.beginPath();
      for (let step = 0; step <= 80; step++) {
        const u = step / 80;
        const x = leftX + u * spanX;
        const y = this.evaluateWaveY(u, lane, baseY + laneOffset, timeSec);
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle =
        lane === 2
          ? 'rgba(223, 177, 102, 0.48)'
          : lane % 2 === 0
            ? 'rgba(88, 184, 168, 0.28)'
            : 'rgba(244, 242, 236, 0.15)';
      ctx.lineWidth = lane === 2 ? 3 : 1.75;
      ctx.stroke();
    }

    // 4. 三個管線處理節點（擷取 → GPU 計算 → 粒子成像）
    const nodes = [
      { u: 0.16, label: '01 擷取影格', sub: 'Canvas / PDF / SVG', color: '#58b8a8' },
      { u: 0.5, label: '02 GLSL 計算', sub: 'Curl Noise + FBO', color: '#dfb166' },
      { u: 0.84, label: '03 粒子重組', sub: '60–120 FPS Morph', color: '#f4f2ec' },
    ];

    for (const node of nodes) {
      const nx = leftX + node.u * spanX;
      const ny = this.evaluateWaveY(node.u, 2, baseY, timeSec);
      const pulse = 1 + Math.sin(timeSec * 3.2 + node.u * 6) * 0.12;

      ctx.beginPath();
      ctx.arc(nx, ny, 44 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(11, 15, 20, 0.88)';
      ctx.fill();
      ctx.strokeStyle = node.color;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(nx, ny, 11, 0, Math.PI * 2);
      ctx.fillStyle = node.color;
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f4f2ec';
      ctx.font = `700 26px ${FONT_DISPLAY}`;
      ctx.fillText(node.label, nx, ny - 64);

      ctx.fillStyle = 'rgba(244, 242, 236, 0.56)';
      ctx.font = `500 20px ${FONT_MONO}`;
      ctx.fillText(node.sub, nx, ny + 82);
    }
    ctx.textAlign = 'left';

    // 5. 沿波道穿梭的發光訊號封包
    for (const pkt of this.packets) {
      const u = (pkt.phase + timeSec * pkt.speed) % 1;
      const px = leftX + u * spanX;
      const py = this.evaluateWaveY(u, pkt.lane, baseY + (pkt.lane - 2) * 58, timeSec);
      const edgeFade = Math.sin(u * Math.PI);

      const color =
        pkt.tone === 'amber'
          ? `rgba(223, 177, 102, ${0.92 * edgeFade})`
          : pkt.tone === 'teal'
            ? `rgba(88, 184, 168, ${0.9 * edgeFade})`
            : `rgba(244, 242, 236, ${0.85 * edgeFade})`;

      ctx.beginPath();
      ctx.arc(px, py, pkt.radius * 2.2, 0, Math.PI * 2);
      ctx.fillStyle =
        pkt.tone === 'amber'
          ? `rgba(223, 177, 102, ${0.18 * edgeFade})`
          : `rgba(88, 184, 168, ${0.15 * edgeFade})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, pkt.radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    // 6. 底部動態即時遙測數據與時間軸
    const cycleProgress = (timeSec % 12) / 12;
    const throughput = Math.round(72000 + Math.sin(timeSec * 1.4) * 1800 + Math.cos(timeSec * 2.7) * 600);
    const frameMs = (0.14 + Math.abs(Math.sin(timeSec * 1.9)) * 0.05).toFixed(2);

    ctx.fillStyle = 'rgba(244, 242, 236, 0.06)';
    ctx.fillRect(112, H - 186, W - 224, 2);

    ctx.fillStyle = '#dfb166';
    ctx.fillRect(112, H - 186, (W - 224) * cycleProgress, 3);

    ctx.font = `600 24px ${FONT_MONO}`;
    ctx.fillStyle = '#dfb166';
    ctx.fillText(`PARTICLE POOL: ${throughput.toLocaleString()} PTS`, 112, H - 122);

    ctx.fillStyle = '#58b8a8';
    ctx.fillText(`LIVE CAPTURE: ${frameMs} ms`, 660, H - 122);

    ctx.fillStyle = 'rgba(244, 242, 236, 0.65)';
    ctx.textAlign = 'right';
    ctx.fillText(`T = ${timeSec.toFixed(1)}s`, W - 112, H - 122);
    ctx.textAlign = 'left';
  }

  public dispose(): void {
    this.ctx = null;
    this.packets.length = 0;
  }

  private evaluateWaveY(u: number, lane: number, centerY: number, timeSec: number): number {
    const envelope = Math.sin(u * Math.PI);
    const primary = Math.sin(u * Math.PI * 3.0 - timeSec * 1.65 + lane * 0.65) * 44;
    const secondary = Math.cos(u * Math.PI * 5.0 + timeSec * 1.15 - lane * 0.9) * 18;
    return centerY + (primary + secondary) * (0.35 + 0.65 * envelope);
  }
}
