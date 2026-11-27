import * as THREE from 'three';
import {
  QUALITY_CONFIGS,
  type ITransitionRenderer,
  type ParticleSampleData,
  type PointCloudData,
  type QualityLevel,
  type TransitionOptions,
  type TransitionPresetId,
} from '../../types/presentation';
import { PARTICLE_VERTEX_SHADER } from '../shaders/particle.vert.glsl';
import { PARTICLE_FRAGMENT_SHADER } from '../shaders/particle.frag.glsl';
import { BACKDROP_FRAGMENT_SHADER, BACKDROP_VERTEX_SHADER } from '../shaders/backdrop.glsl';
import { CAPTURE_FRAGMENT_SHADER, CAPTURE_VERTEX_SHADER } from '../shaders/capture.frag.glsl';

const ASPECT = 16 / 9;
const FOV_DEG = 45;
const CAM_Z = 1 / Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5));

const PRESET_INDEX: Record<TransitionPresetId, number> = {
  sweep: 0,
  'curl-wind': 1,
  'depth-burst': 2,
  'pixel-grid': 3,
  'vortex-spiral': 4,
  'sphere-morph': 5,
  'wave-ripple': 6,
  'prism-flip': 7,
  'warp-tunnel': 8,
};

export interface WebGLRendererHooks {
  onContextLost?(): void;
  onLowFpsDetected?(avgFps: number): void;
}

/**
 * WebGL / Three.js 粒子轉場渲染引擎：
 * - 透過單一 uniform `uProgress` 在 GPU 驅動 3.2 萬～13 萬顆粒子（零 CPU 逐顆迴圈）
 * - 雙層渲染：底層平滑背景與銳利端點交接 + 頂層前景顯著度粒子場
 * - 支援 FBO 雙緩衝（Ping-Pong）狀態快照：連按中斷時 < 0.2ms 捕捉空中粒子座標與顏色，立即無縫轉向新目標
 * - 開演前 Shader 預熱（Warm-up），消除第一下換頁之 GLSL 首次編譯卡頓
 */
export class WebGLParticleRenderer implements ITransitionRenderer {
  public readonly mode = 'webgl' as const;

  private readonly hostEl: HTMLElement;
  private readonly hooks: WebGLRendererHooks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly captureScene: THREE.Scene;
  private readonly captureCamera: THREE.OrthographicCamera;
  private readonly dummyTexture: THREE.DataTexture;
  private readonly useHalfFloatCapture: boolean;

  private backdropMaterial: THREE.ShaderMaterial;
  private backdropMesh: THREE.Mesh;
  private particleMaterial: THREE.ShaderMaterial;
  private particleGeometry: THREE.BufferGeometry;
  private particlePoints: THREE.Points;
  private captureMaterial: THREE.ShaderMaterial;
  private captureQuad: THREE.Mesh;

  // Ping-Pong FBO 目標（連按多次中斷絕不發生讀寫回饋衝突）
  private posCaptureRTs: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private colorCaptureRTs: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private activeCaptureSlot: 0 | 1 = 0;

  // 共用粒子池點雲資料貼圖（供 SVG 輪廓與 3D 網格表面點雲與 2D 頁面直接互轉）
  private fromCloudPosTex: THREE.DataTexture;
  private fromCloudColorTex: THREE.DataTexture;
  private toCloudPosTex: THREE.DataTexture;
  private toCloudColorTex: THREE.DataTexture;

  private quality: QualityLevel;
  private gridW: number;
  private gridH: number;
  private active = false;
  private rafId: number | null = null;
  private startTime = 0;
  private durationMs = 900;
  private currentProgress = 0;
  private currentTimeSec = 0;
  private currentPresetIdx = 0;
  private currentDirection: 1 | -1 = 1;
  private currentOrigin = new THREE.Vector2(0.5, 0.5);
  private currentFromBg = new THREE.Color(0.05, 0.06, 0.08);
  private currentToBg = new THREE.Color(0.05, 0.06, 0.08);
  private useCapturedStart = false;
  private useFromCloud = false;
  private useToCloud = false;
  private onCompleteCb: (() => void) | null = null;
  private contextLost = false;

  // 低幀率監測（連續 3 次轉場平均低於 34 FPS 時觸發一次溫和建議）
  private frameCount = 0;
  private lowFpsStreak = 0;
  private lowFpsNotified = false;

  constructor(hostEl: HTMLElement, initialQuality: QualityLevel, hooks: WebGLRendererHooks = {}) {
    this.hostEl = hostEl;
    this.hooks = hooks;
    this.quality = initialQuality;

    const qCfg = QUALITY_CONFIGS[initialQuality];
    this.gridW = qCfg.gridWidth;
    this.gridH = qCfg.gridHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      depth: false,
      stencil: false,
    });

    const gl = this.renderer.getContext();
    const maxVertexTex = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) as number;
    if (!Number.isFinite(maxVertexTex) || maxVertexTex < 8) {
      this.renderer.dispose();
      throw new Error('GPU 頂點著色器貼圖單元不足，已改用降級渲染器');
    }

    this.useHalfFloatCapture = this.probeHalfFloatRenderTargetSupport();
    this.renderer.autoClear = true;
    this.renderer.setClearColor(0x000000, 1);

    this.canvas = this.renderer.domElement;
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'none';
    this.canvas.style.pointerEvents = 'none';
    this.hostEl.appendChild(this.canvas);

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // 1x1 預設貼圖避免尚未綁定時產生 WebGL 警告
    this.dummyTexture = new THREE.DataTexture(new Uint8Array([14, 16, 20, 255]), 1, 1);
    this.dummyTexture.needsUpdate = true;

    this.fromCloudPosTex = this.createCloudDataTexture(this.gridW, this.gridH);
    this.fromCloudColorTex = this.createCloudDataTexture(this.gridW, this.gridH);
    this.toCloudPosTex = this.createCloudDataTexture(this.gridW, this.gridH);
    this.toCloudColorTex = this.createCloudDataTexture(this.gridW, this.gridH);

    // 透視相機精準對齊 16:9 投影片（Z=0 平面完整鋪滿視口）
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV_DEG, ASPECT, 0.1, 20);
    this.camera.position.set(0, 0, CAM_Z);
    this.camera.lookAt(0, 0, 0);

    // 離屏快照場景
    this.captureScene = new THREE.Scene();
    this.captureCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const packed8BitFlag = this.useHalfFloatCapture ? 0.0 : 1.0;

    // 建立 Ping-Pong FBO 緩衝
    const [pos0, pos1] = this.createPositionRenderTargets(this.gridW, this.gridH);
    const [col0, col1] = this.createColorRenderTargets(this.gridW, this.gridH);
    this.posCaptureRTs = [pos0, pos1];
    this.colorCaptureRTs = [col0, col1];

    // 1. 底層背景平滑與銳利端點交接平面
    this.backdropMaterial = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uProgress: { value: 0 },
        uPreset: { value: 0 },
        uDirection: { value: 1 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.5) },
        uUseCapturedStart: { value: 0 },
        uFromTex: { value: this.dummyTexture },
        uToTex: { value: this.dummyTexture },
        uFromBgColor: { value: new THREE.Color(0.05, 0.06, 0.08) },
        uToBgColor: { value: new THREE.Color(0.05, 0.06, 0.08) },
      },
    });
    this.backdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.backdropMaterial);
    this.backdropMesh.frustumCulled = false;
    this.backdropMesh.renderOrder = 0;
    this.scene.add(this.backdropMesh);

    // 2. 粒子場 Points
    this.particleGeometry = this.buildParticleGeometry(this.gridW, this.gridH);
    this.particleMaterial = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uPreset: { value: 0 },
        uDirection: { value: 1 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.5) },
        uUseCapturedStart: { value: 0 },
        uPacked8Bit: { value: packed8BitFlag },
        uUseFromCloud: { value: 0 },
        uUseToCloud: { value: 0 },
        uViewportHeight: { value: 720 },
        uGridHeight: { value: this.gridH },
        uCamZ: { value: CAM_Z },
        uFromTex: { value: this.dummyTexture },
        uToTex: { value: this.dummyTexture },
        uCapturedPosTex: { value: this.posCaptureRTs[0].texture },
        uCapturedColorTex: { value: this.colorCaptureRTs[0].texture },
        uFromCloudPosTex: { value: this.fromCloudPosTex },
        uFromCloudColorTex: { value: this.fromCloudColorTex },
        uToCloudPosTex: { value: this.toCloudPosTex },
        uToCloudColorTex: { value: this.toCloudColorTex },
        uFromBgColor: { value: new THREE.Color(0.05, 0.06, 0.08) },
        uToBgColor: { value: new THREE.Color(0.05, 0.06, 0.08) },
      },
    });
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.particlePoints.frustumCulled = false;
    this.particlePoints.renderOrder = 1;
    this.scene.add(this.particlePoints);

    // 3. FBO 狀態快照 Quad
    this.captureMaterial = new THREE.ShaderMaterial({
      vertexShader: CAPTURE_VERTEX_SHADER,
      fragmentShader: CAPTURE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uPreset: { value: 0 },
        uDirection: { value: 1 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.5) },
        uUseCapturedStart: { value: 0 },
        uPacked8Bit: { value: packed8BitFlag },
        uUseFromCloud: { value: 0 },
        uUseToCloud: { value: 0 },
        uCaptureMode: { value: 0 },
        uFromTex: { value: this.dummyTexture },
        uToTex: { value: this.dummyTexture },
        uCapturedPosTex: { value: this.posCaptureRTs[0].texture },
        uCapturedColorTex: { value: this.colorCaptureRTs[0].texture },
        uFromCloudPosTex: { value: this.fromCloudPosTex },
        uFromCloudColorTex: { value: this.fromCloudColorTex },
        uToCloudPosTex: { value: this.toCloudPosTex },
        uToCloudColorTex: { value: this.toCloudColorTex },
        uFromBgColor: { value: new THREE.Color(0.05, 0.06, 0.08) },
        uToBgColor: { value: new THREE.Color(0.05, 0.06, 0.08) },
      },
    });
    this.captureQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.captureMaterial);
    this.captureQuad.frustumCulled = false;
    this.captureScene.add(this.captureQuad);

    this.warmUp();
  }

  public get isTransitioning(): boolean {
    return this.active;
  }

  public get isContextLost(): boolean {
    return this.contextLost;
  }

  public getQuality(): QualityLevel {
    return this.quality;
  }

  /**
   * 預熱編譯主場景與快照著色器，避免首次換頁出現 300–600ms 編譯卡頓。
   */
  public warmUp(): void {
    if (this.contextLost) return;
    this.renderer.compile(this.scene, this.camera);
    this.renderer.compile(this.captureScene, this.captureCamera);
    const warmWriteSlot: 0 | 1 = this.activeCaptureSlot === 0 ? 1 : 0;
    this.renderer.setRenderTarget(this.posCaptureRTs[warmWriteSlot]);
    this.renderer.render(this.captureScene, this.captureCamera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * 即時切換粒子細緻度檔位並重建頂點網格與 FBO 緩衝。
   */
  public setQuality(nextQuality: QualityLevel): void {
    if (nextQuality === this.quality) return;
    this.cancel();

    this.quality = nextQuality;
    const qCfg = QUALITY_CONFIGS[nextQuality];
    this.gridW = qCfg.gridWidth;
    this.gridH = qCfg.gridHeight;

    // 重建粒子幾何網格
    const newGeo = this.buildParticleGeometry(this.gridW, this.gridH);
    this.particlePoints.geometry = newGeo;
    this.particleGeometry.dispose();
    this.particleGeometry = newGeo;
    this.particleMaterial.uniforms.uGridHeight.value = this.gridH;

    // 重建對應尺寸之 Ping-Pong FBO 與點雲貼圖
    this.disposeCaptureTargets();
    this.disposeCloudTextures();
    const [pos0, pos1] = this.createPositionRenderTargets(this.gridW, this.gridH);
    const [col0, col1] = this.createColorRenderTargets(this.gridW, this.gridH);
    this.posCaptureRTs = [pos0, pos1];
    this.colorCaptureRTs = [col0, col1];
    this.activeCaptureSlot = 0;

    this.fromCloudPosTex = this.createCloudDataTexture(this.gridW, this.gridH);
    this.fromCloudColorTex = this.createCloudDataTexture(this.gridW, this.gridH);
    this.toCloudPosTex = this.createCloudDataTexture(this.gridW, this.gridH);
    this.toCloudColorTex = this.createCloudDataTexture(this.gridW, this.gridH);

    this.particleMaterial.uniforms.uCapturedPosTex.value = this.posCaptureRTs[0].texture;
    this.particleMaterial.uniforms.uCapturedColorTex.value = this.colorCaptureRTs[0].texture;
    this.captureMaterial.uniforms.uCapturedPosTex.value = this.posCaptureRTs[0].texture;
    this.captureMaterial.uniforms.uCapturedColorTex.value = this.colorCaptureRTs[0].texture;

    this.particleMaterial.uniforms.uFromCloudPosTex.value = this.fromCloudPosTex;
    this.particleMaterial.uniforms.uFromCloudColorTex.value = this.fromCloudColorTex;
    this.particleMaterial.uniforms.uToCloudPosTex.value = this.toCloudPosTex;
    this.particleMaterial.uniforms.uToCloudColorTex.value = this.toCloudColorTex;
    this.captureMaterial.uniforms.uFromCloudPosTex.value = this.fromCloudPosTex;
    this.captureMaterial.uniforms.uFromCloudColorTex.value = this.fromCloudColorTex;
    this.captureMaterial.uniforms.uToCloudPosTex.value = this.toCloudPosTex;
    this.captureMaterial.uniforms.uToCloudColorTex.value = this.toCloudColorTex;

    this.warmUp();
  }

  public transition(
    from: ParticleSampleData,
    to: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void {
    if (this.contextLost) {
      onComplete();
      return;
    }

    this.stopRaf();
    this.useCapturedStart = false;
    this.useFromCloud = Boolean(from.pointCloud && from.pointCloud.count > 0);
    this.useToCloud = Boolean(to.pointCloud && to.pointCloud.count > 0);
    if (this.useFromCloud && from.pointCloud) {
      this.uploadPointCloudToPair(from.pointCloud, this.fromCloudPosTex, this.fromCloudColorTex);
    }
    if (this.useToCloud && to.pointCloud) {
      this.uploadPointCloudToPair(to.pointCloud, this.toCloudPosTex, this.toCloudColorTex);
    }

    this.currentProgress = 0;
    this.currentTimeSec = 0;
    this.currentPresetIdx = PRESET_INDEX[options.preset];
    this.currentDirection = options.direction;
    this.currentOrigin.set(options.origin?.x ?? 0.5, 1.0 - (options.origin?.y ?? 0.5));
    this.currentFromBg.setRGB(
      from.dominantBgColor.r,
      from.dominantBgColor.g,
      from.dominantBgColor.b,
    );
    this.currentToBg.setRGB(to.dominantBgColor.r, to.dominantBgColor.g, to.dominantBgColor.b);

    const fromTex = from.texture ?? this.dummyTexture;
    const toTex = to.texture ?? this.dummyTexture;

    this.bindTexturesAndUniforms(fromTex, toTex);
    this.durationMs = Math.max(250, options.durationMs);
    this.startTime = performance.now();
    this.frameCount = 0;
    this.onCompleteCb = onComplete;
    this.active = true;

    this.canvas.style.display = 'block';
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  }

  /**
   * 轉場中途收到新換頁指令時：
   * 透過 Ping-Pong FBO 立即捕捉所有空中粒子當前 3D 座標與顏色，
   * 不跳幀、不鎖鍵，讓粒子直接平滑改道飛往新目標頁。
   */
  public interruptTo(
    newTarget: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void {
    if (this.contextLost) {
      onComplete();
      return;
    }

    this.stopRaf();

    // 步驟 1：將當前瞬間的粒子座標與顏色渲染至下一個 Ping-Pong FBO 插槽
    const writeSlot: 0 | 1 = this.activeCaptureSlot === 0 ? 1 : 0;
    this.syncCaptureUniformsFromCurrent();

    this.captureMaterial.uniforms.uCaptureMode.value = 0.0;
    this.renderer.setRenderTarget(this.posCaptureRTs[writeSlot]);
    this.renderer.render(this.captureScene, this.captureCamera);

    this.captureMaterial.uniforms.uCaptureMode.value = 1.0;
    this.renderer.setRenderTarget(this.colorCaptureRTs[writeSlot]);
    this.renderer.render(this.captureScene, this.captureCamera);
    this.renderer.setRenderTarget(null);

    this.activeCaptureSlot = writeSlot;

    // 計算中斷當下的背景融合色作為新背景起點
    const blendedBg = this.currentFromBg.clone().lerp(this.currentToBg, this.currentProgress);
    this.currentFromBg.copy(blendedBg);
    this.currentToBg.setRGB(
      newTarget.dominantBgColor.r,
      newTarget.dominantBgColor.g,
      newTarget.dominantBgColor.b,
    );

    // 步驟 2：切換起點為剛捕捉之快照，立即飛向新目標頁（略縮短時長讓連按更跟手）
    this.useCapturedStart = true;
    this.useFromCloud = false;
    this.useToCloud = Boolean(newTarget.pointCloud && newTarget.pointCloud.count > 0);
    if (this.useToCloud && newTarget.pointCloud) {
      this.uploadPointCloudToPair(newTarget.pointCloud, this.toCloudPosTex, this.toCloudColorTex);
    }

    this.currentProgress = 0;
    this.currentPresetIdx = PRESET_INDEX[options.preset];
    this.currentDirection = options.direction;
    this.currentOrigin.set(options.origin?.x ?? 0.5, 1.0 - (options.origin?.y ?? 0.5));

    const toTex = newTarget.texture ?? this.dummyTexture;
    this.bindTexturesAndUniforms(toTex, toTex);
    this.particleMaterial.uniforms.uCapturedPosTex.value = this.posCaptureRTs[writeSlot].texture;
    this.particleMaterial.uniforms.uCapturedColorTex.value =
      this.colorCaptureRTs[writeSlot].texture;
    this.captureMaterial.uniforms.uCapturedPosTex.value = this.posCaptureRTs[writeSlot].texture;
    this.captureMaterial.uniforms.uCapturedColorTex.value =
      this.colorCaptureRTs[writeSlot].texture;

    this.durationMs = Math.max(360, Math.round(options.durationMs * 0.72));
    this.startTime = performance.now();
    this.frameCount = 0;
    this.onCompleteCb = onComplete;
    this.active = true;

    this.canvas.style.display = 'block';
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  }

  public cancel(): void {
    this.stopRaf();
    this.active = false;
    this.useCapturedStart = false;
    this.useFromCloud = false;
    this.useToCloud = false;
    this.onCompleteCb = null;
    this.canvas.style.display = 'none';
  }

  public resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    if (this.contextLost) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(cssWidth, cssHeight, false);
    this.particleMaterial.uniforms.uViewportHeight.value = Math.max(
      1,
      Math.round(cssHeight * pixelRatio),
    );

    if (this.active) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.cancel();
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
    this.backdropMesh.geometry.dispose();
    this.backdropMaterial.dispose();
    this.captureQuad.geometry.dispose();
    this.captureMaterial.dispose();
    this.dummyTexture.dispose();
    this.disposeCloudTextures();
    this.disposeCaptureTargets();
    this.renderer.dispose();
    this.canvas.remove();
  }

  private readonly tick = (now: number): void => {
    if (!this.active || this.contextLost) return;

    const elapsed = now - this.startTime;
    const rawProgress = Math.min(1, elapsed / this.durationMs);
    this.currentProgress = rawProgress;
    this.currentTimeSec = elapsed * 0.001;
    this.frameCount += 1;

    this.particleMaterial.uniforms.uProgress.value = rawProgress;
    this.particleMaterial.uniforms.uTime.value = this.currentTimeSec;
    this.backdropMaterial.uniforms.uProgress.value = rawProgress;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);

    if (rawProgress >= 1) {
      this.evaluateTransitionFps(elapsed);
      const done = this.onCompleteCb;
      this.cancel();
      done?.();
      return;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private evaluateTransitionFps(elapsedMs: number): void {
    if (elapsedMs < 300 || this.frameCount < 4) return;
    const avgFps = (this.frameCount / elapsedMs) * 1000;
    if (avgFps < 34) {
      this.lowFpsStreak += 1;
      if (this.lowFpsStreak >= 3 && !this.lowFpsNotified) {
        this.lowFpsNotified = true;
        this.hooks.onLowFpsDetected?.(Math.round(avgFps));
      }
    } else {
      this.lowFpsStreak = 0;
    }
  }

  private bindTexturesAndUniforms(fromTex: THREE.Texture, toTex: THREE.Texture): void {
    const capFlag = this.useCapturedStart ? 1.0 : 0.0;
    const fromCloudFlag = this.useFromCloud ? 1.0 : 0.0;
    const toCloudFlag = this.useToCloud ? 1.0 : 0.0;

    const pU = this.particleMaterial.uniforms;
    pU.uProgress.value = 0;
    pU.uTime.value = 0;
    pU.uPreset.value = this.currentPresetIdx;
    pU.uDirection.value = this.currentDirection;
    (pU.uOrigin.value as THREE.Vector2).copy(this.currentOrigin);
    pU.uUseCapturedStart.value = capFlag;
    pU.uUseFromCloud.value = fromCloudFlag;
    pU.uUseToCloud.value = toCloudFlag;
    pU.uFromTex.value = fromTex;
    pU.uToTex.value = toTex;
    (pU.uFromBgColor.value as THREE.Color).copy(this.currentFromBg);
    (pU.uToBgColor.value as THREE.Color).copy(this.currentToBg);

    const bU = this.backdropMaterial.uniforms;
    bU.uProgress.value = 0;
    bU.uPreset.value = this.currentPresetIdx;
    bU.uDirection.value = this.currentDirection;
    (bU.uOrigin.value as THREE.Vector2).copy(this.currentOrigin);
    bU.uUseCapturedStart.value = capFlag;
    bU.uFromTex.value = fromTex;
    bU.uToTex.value = toTex;
    (bU.uFromBgColor.value as THREE.Color).copy(this.currentFromBg);
    (bU.uToBgColor.value as THREE.Color).copy(this.currentToBg);
  }

  private syncCaptureUniformsFromCurrent(): void {
    const pU = this.particleMaterial.uniforms;
    const cU = this.captureMaterial.uniforms;
    cU.uProgress.value = this.currentProgress;
    cU.uTime.value = this.currentTimeSec;
    cU.uPreset.value = pU.uPreset.value;
    cU.uDirection.value = pU.uDirection.value;
    (cU.uOrigin.value as THREE.Vector2).copy(pU.uOrigin.value as THREE.Vector2);
    cU.uUseCapturedStart.value = pU.uUseCapturedStart.value;
    cU.uUseFromCloud.value = pU.uUseFromCloud.value;
    cU.uUseToCloud.value = pU.uUseToCloud.value;
    cU.uFromTex.value = pU.uFromTex.value;
    cU.uToTex.value = pU.uToTex.value;
    cU.uCapturedPosTex.value = pU.uCapturedPosTex.value;
    cU.uCapturedColorTex.value = pU.uCapturedColorTex.value;
    (cU.uFromBgColor.value as THREE.Color).copy(pU.uFromBgColor.value as THREE.Color);
    (cU.uToBgColor.value as THREE.Color).copy(pU.uToBgColor.value as THREE.Color);
  }

  private createCloudDataTexture(w: number, h: number): THREE.DataTexture {
    const tex = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * 將任意數量的 SVG 輪廓／3D 表面點雲，透過循環取模配對對齊至共用粒子池尺寸（避免殘點與空洞）。
   * 座標編碼與 trajectory.glsl.ts 內 POS_MIN/POS_MAX 完全一致。
   */
  private uploadPointCloudToPair(
    cloud: PointCloudData,
    posTex: THREE.DataTexture,
    colorTex: THREE.DataTexture,
  ): void {
    const total = this.gridW * this.gridH;
    const posBuf = posTex.image.data as Uint8Array;
    const colBuf = colorTex.image.data as Uint8Array;
    const srcCount = cloud.count;
    const srcPos = cloud.positions;
    const srcCol = cloud.colors;

    const minX = -4.5;
    const invSpanX = 1 / 9.0;
    const minY = -3.2;
    const invSpanY = 1 / 6.4;
    const minZ = -4.2;
    const invSpanZ = 1 / 8.4;

    for (let i = 0; i < total; i++) {
      const srcIdx = i % srcCount;
      const p3 = srcIdx * 3;
      const dst4 = i * 4;

      // 重複配對分裂時給予極細微偏移（0.004），讓輪廓與曲面更飽滿均勻
      const dupPass = Math.floor(i / srcCount);
      const jitter = dupPass === 0 ? 0 : (((i * 2654435761) & 255) / 255 - 0.5) * 0.006;

      const nx = Math.max(0, Math.min(1, (srcPos[p3] + jitter - minX) * invSpanX));
      const ny = Math.max(0, Math.min(1, (srcPos[p3 + 1] - jitter - minY) * invSpanY));
      const nz = Math.max(0, Math.min(1, (srcPos[p3 + 2] - minZ) * invSpanZ));

      posBuf[dst4] = Math.round(nx * 255);
      posBuf[dst4 + 1] = Math.round(ny * 255);
      posBuf[dst4 + 2] = Math.round(nz * 255);
      posBuf[dst4 + 3] = 85; // normScale = 1.0 / 3.0

      colBuf[dst4] = Math.round(Math.max(0, Math.min(1, srcCol[p3])) * 255);
      colBuf[dst4 + 1] = Math.round(Math.max(0, Math.min(1, srcCol[p3 + 1])) * 255);
      colBuf[dst4 + 2] = Math.round(Math.max(0, Math.min(1, srcCol[p3 + 2])) * 255);
      colBuf[dst4 + 3] = 255;
    }

    posTex.needsUpdate = true;
    colorTex.needsUpdate = true;
  }

  private disposeCloudTextures(): void {
    this.fromCloudPosTex.dispose();
    this.fromCloudColorTex.dispose();
    this.toCloudPosTex.dispose();
    this.toCloudColorTex.dispose();
  }

  private buildParticleGeometry(gridW: number, gridH: number): THREE.BufferGeometry {
    const count = gridW * gridH;
    const positions = new Float32Array(count * 3);
    const gridUvs = new Float32Array(count * 2);

    let ptr3 = 0;
    let ptr2 = 0;
    for (let y = 0; y < gridH; y++) {
      const v = (y + 0.5) / gridH;
      const worldY = (v - 0.5) * 2.0;
      for (let x = 0; x < gridW; x++) {
        const u = (x + 0.5) / gridW;
        positions[ptr3++] = (u - 0.5) * 2.0 * ASPECT;
        positions[ptr3++] = worldY;
        positions[ptr3++] = 0;

        gridUvs[ptr2++] = u;
        gridUvs[ptr2++] = v;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aGridUv', new THREE.BufferAttribute(gridUvs, 2));
    return geometry;
  }

  private createPositionRenderTargets(
    w: number,
    h: number,
  ): [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] {
    const opts: THREE.RenderTargetOptions = {
      type: this.useHalfFloatCapture ? THREE.HalfFloatType : THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    };
    return [new THREE.WebGLRenderTarget(w, h, opts), new THREE.WebGLRenderTarget(w, h, opts)];
  }

  private createColorRenderTargets(
    w: number,
    h: number,
  ): [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] {
    const opts: THREE.RenderTargetOptions = {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    };
    return [new THREE.WebGLRenderTarget(w, h, opts), new THREE.WebGLRenderTarget(w, h, opts)];
  }

  private probeHalfFloatRenderTargetSupport(): boolean {
    const gl = this.renderer.getContext();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    if (isWebGL2) {
      gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('EXT_color_buffer_half_float');
    } else {
      const halfFloatExt = gl.getExtension('OES_texture_half_float');
      const renderExt = gl.getExtension('EXT_color_buffer_half_float');
      if (!halfFloatExt || !renderExt) return false;
    }

    const probe = new THREE.WebGLRenderTarget(2, 2, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    try {
      this.renderer.setRenderTarget(probe);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      this.renderer.setRenderTarget(null);
      return status === gl.FRAMEBUFFER_COMPLETE;
    } catch {
      this.renderer.setRenderTarget(null);
      return false;
    } finally {
      probe.dispose();
    }
  }

  private disposeCaptureTargets(): void {
    this.posCaptureRTs[0].dispose();
    this.posCaptureRTs[1].dispose();
    this.colorCaptureRTs[0].dispose();
    this.colorCaptureRTs[1].dispose();
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.cancel();
    this.hooks.onContextLost?.();
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.warmUp();
  };
}
