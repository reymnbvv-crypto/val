import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import type {
  ISlideSampler,
  LiveSlideController,
  ParticleSampleData,
  PointCloudData,
  SlideDescriptor,
  SlideKind,
} from '../../types/presentation';
import { createYersiniaPestisSample } from './YersiniaPestis3D';

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;
const ASPECT = 16 / 9;
const FOV_DEG = 45;
const CAM_Z = 1 / Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5));
const SURFACE_POINT_COUNT = 26000;

const FONT_DISPLAY =
  '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "SF Pro Display", system-ui, sans-serif';
const FONT_MONO = '"SF Mono", "JetBrains Mono", ui-monospace, monospace';

/**
 * 3D 網格表面點雲取樣器（MeshSurfaceSamplerAdapter）：
 * - 使用 Three.js 官方 `MeshSurfaceSampler` 在 3D 幾何網格表面均勻撒點，輸出 `PointCloudData`
 *   與 2D 頁面共用同一顆 WebGL 粒子池，達成「2D 簡報 ↔ 3D 立體模型」真實 3D 空間變形
 * - 靜止於本頁時以柔和旋轉的 3D 點雲即時互動展示（支援滑鼠拖曳轉動視角、P 暫停、R 重置）
 * - 離開本頁瞬間即時套用當前旋轉四元數至點雲座標，讓粒子從 3D 模型此刻角度直接飛散重組
 */
export class MeshSurfaceSamplerAdapter implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['mesh3d'];

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    const preset = slide.meshPreset ?? 'torus-knot';
    if (preset === 'yersinia-pestis') {
      return createYersiniaPestisSample(slide);
    }
    const baseCloud = this.sampleMeshSurface(preset, SURFACE_POINT_COUNT);

    // 供進退場同步當前旋轉角度的可變世界空間點雲副本
    const worldPositions = new Float32Array(baseCloud.positions.length);
    const worldColors = new Float32Array(baseCloud.colors);
    const pointCloud: PointCloudData = {
      positions: worldPositions,
      colors: worldColors,
      count: baseCloud.count,
    };

    const canvas = document.createElement('canvas');
    canvas.width = TARGET_WIDTH;
    canvas.height = TARGET_HEIGHT;
    const ctx = canvas.getContext('2d');

    const title = slide.title ?? '3D 網格表面點雲 — MeshSurfaceSampler';
    const euler = new THREE.Euler(0.32, 0.55, 0.08, 'YXZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);

    const syncTransformedCloud = (): void => {
      quat.setFromEuler(euler);
      const qx = quat.x;
      const qy = quat.y;
      const qz = quat.z;
      const qw = quat.w;
      const src = baseCloud.positions;
      const count = baseCloud.count;

      // 將 3D 模型置於舞台右側（xOffset = +0.52），左側留白呈現優雅演講排版
      const offsetX = 0.52;
      const offsetY = -0.02;

      for (let i = 0; i < count; i++) {
        const p3 = i * 3;
        const x = src[p3];
        const y = src[p3 + 1];
        const z = src[p3 + 2];

        // Quaternion rotation v' = q * v * q^-1
        const ix = qw * x + qy * z - qz * y;
        const iy = qw * y + qz * x - qx * z;
        const iz = qw * z + qx * y - qy * x;
        const iw = -qx * x - qy * y - qz * z;

        worldPositions[p3] = ix * qw + iw * -qx + iy * -qz - iz * -qy + offsetX;
        worldPositions[p3 + 1] = iy * qw + iw * -qy + iz * -qx - ix * -qz + offsetY;
        worldPositions[p3 + 2] = iz * qw + iw * -qz + ix * -qy - iy * -qx;
      }
    };

    const render2DProjection = (): void => {
      if (!ctx) return;
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

      // 背景微光
      const glow = ctx.createRadialGradient(1320, 540, 40, 1320, 540, 560);
      glow.addColorStop(0, 'rgba(223, 177, 102, 0.14)');
      glow.addColorStop(0.55, 'rgba(88, 184, 168, 0.07)');
      glow.addColorStop(1, 'rgba(11, 14, 20, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

      // 左側資訊排版
      ctx.fillStyle = '#dfb166';
      ctx.font = `600 22px ${FONT_MONO}`;
      ctx.fillText('3D MESH SURFACE SAMPLER  ·  SHARED PARTICLE POOL', 112, 164);

      ctx.fillStyle = '#f4f2ec';
      ctx.font = `700 66px ${FONT_DISPLAY}`;
      ctx.fillText('3D 模型表面採樣', 112, 266);
      ctx.fillText('共用同一粒子池', 112, 354);

      ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
      ctx.font = `400 28px ${FONT_DISPLAY}`;
      ctx.fillText('透過 Three.js MeshSurfaceSampler 採樣 26,000 個', 112, 444);
      ctx.fillText('真實立體表面點雲，與 2D 簡報無縫粒子互轉。', 112, 490);

      ctx.fillStyle = 'rgba(244, 242, 236, 0.48)';
      ctx.font = `500 22px ${FONT_MONO}`;
      ctx.fillText(`PRESET: ${preset.toUpperCase()}  ·  POINTS: ${baseCloud.count.toLocaleString()}`, 112, 580);
      ctx.fillText('可拖曳右側 3D 點雲旋轉視角 · 按 P 暫停 / R 重置', 112, 626);

      ctx.fillStyle = 'rgba(244, 242, 236, 0.4)';
      ctx.font = `500 22px ${FONT_DISPLAY}`;
      ctx.fillText(title, 112, TARGET_HEIGHT - 64);

      // 以與 WebGL 透視相機完全一致的投影矩陣繪製即時 3D 點雲（取步長保證 2D 即時 60 FPS）
      const halfW = TARGET_WIDTH * 0.5;
      const halfH = TARGET_HEIGHT * 0.5;
      const f = CAM_Z;
      const stride = 2;

      for (let i = 0; i < baseCloud.count; i += stride) {
        const p3 = i * 3;
        const wx = worldPositions[p3];
        const wy = worldPositions[p3 + 1];
        const wz = worldPositions[p3 + 2];
        const depth = CAM_Z - wz;
        if (depth <= 0.3) continue;

        const ndcX = (wx * f) / (depth * ASPECT);
        const ndcY = (wy * f) / depth;
        const sx = (ndcX * 0.5 + 0.5) * TARGET_WIDTH;
        const sy = (0.5 - ndcY * 0.5) * TARGET_HEIGHT;
        if (sx < -10 || sx > TARGET_WIDTH + 10 || sy < -10 || sy > TARGET_HEIGHT + 10) continue;

        const depthFade = Math.max(0.22, Math.min(1, 1.15 - (depth - 1.4) * 0.35));
        const r = Math.round(worldColors[p3] * 255);
        const g = Math.round(worldColors[p3 + 1] * 255);
        const b = Math.round(worldColors[p3 + 2] * 255);
        const ptSize = Math.max(1.4, (2.7 * CAM_Z) / depth);

        ctx.fillStyle = `rgba(${r},${g},${b},${depthFade.toFixed(2)})`;
        ctx.fillRect(sx - ptSize * 0.5, sy - ptSize * 0.5, ptSize, ptSize);
      }

      // 微調未使用變數警告保護
      void halfW;
      void halfH;
    };

    syncTransformedCloud();
    render2DProjection();

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;

    let rafId: number | null = null;
    let mounted = false;
    let paused = false;
    let dragging = false;
    let draggedMoved = false;
    let lastX = 0;
    let lastY = 0;
    let lastTs = 0;

    const tick = (now: number): void => {
      if (!mounted) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (!paused && !dragging) {
        euler.y += dt * 0.42;
        euler.x = 0.28 + Math.sin(now * 0.0005) * 0.14;
      }

      syncTransformedCloud();
      render2DProjection();
      rafId = requestAnimationFrame(tick);
    };

    const onPointerDown = (e: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      // 僅右側 3D 模型區啟用拖曳旋轉，左側點擊保留簡報前進手感
      if (relX < 0.42) return;
      dragging = true;
      draggedMoved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        draggedMoved = true;
      }
      lastX = e.clientX;
      lastY = e.clientY;
      euler.y += dx * 0.007;
      euler.x = Math.max(-1.2, Math.min(1.2, euler.x + dy * 0.007));
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (!dragging) return;
      dragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
    };

    const onClick = (e: MouseEvent): void => {
      if (draggedMoved) {
        e.stopPropagation();
        draggedMoved = false;
      }
    };

    const sampleData: ParticleSampleData = {
      texture,
      salienceTexture: null,
      pointCloud,
      dominantBgColor: { r: 0.043, g: 0.055, b: 0.078 },
      aspectRatio: ASPECT,
      sourceWidth: TARGET_WIDTH,
      sourceHeight: TARGET_HEIGHT,
      previewElement: canvas,
      dispose: () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        mounted = false;
        texture.dispose();
      },
    };

    const liveController: LiveSlideController = {
      mount: (containerEl) => {
        canvas.className = 'slide-visual';
        containerEl.replaceChildren(canvas);

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerUp);
        canvas.addEventListener('click', onClick);

        mounted = true;
        paused = false;
        lastTs = performance.now();
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      },
      unmount: () => {
        mounted = false;
        dragging = false;
        draggedMoved = false;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('click', onClick);
      },
      togglePause: () => {
        paused = !paused;
        return paused;
      },
      restart: () => {
        euler.set(0.32, 0.55, 0.08);
        paused = false;
      },
      captureLiveFrame: () => {
        syncTransformedCloud();
        render2DProjection();
        texture.needsUpdate = true;
      },
    };

    sampleData.liveController = liveController;
    return sampleData;
  }

  private sampleMeshSurface(
    preset: 'torus-knot' | 'icosahedron' | 'orbital-rings',
    count: number,
  ): PointCloudData {
    let geometry: THREE.BufferGeometry;
    if (preset === 'icosahedron') {
      geometry = new THREE.IcosahedronGeometry(0.76, 3);
    } else if (preset === 'orbital-rings') {
      geometry = new THREE.TorusGeometry(0.68, 0.22, 32, 96);
    } else {
      geometry = new THREE.TorusKnotGeometry(0.54, 0.18, 160, 28, 2, 3);
    }

    const material = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geometry, material);
    const sampler = new MeshSurfaceSampler(mesh).build();

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const pos = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const lightDir = new THREE.Vector3(0.5, 0.75, 0.85).normalize();

    const colorAmber = new THREE.Color('#e3b668');
    const colorTeal = new THREE.Color('#5bc0af');
    const colorIvory = new THREE.Color('#f4f2ec');
    const tmpColor = new THREE.Color();

    for (let i = 0; i < count; i++) {
      sampler.sample(pos, normal);
      const p3 = i * 3;
      positions[p3] = pos.x;
      positions[p3 + 1] = pos.y;
      positions[p3 + 2] = pos.z;

      // 依表面法線與空間高度混合暖金、青綠與象牙高光，立體層次清晰
      const heightRatio = THREE.MathUtils.clamp((pos.y + 0.8) / 1.6, 0, 1);
      const diffuse = 0.45 + 0.55 * Math.max(0, normal.dot(lightDir));
      tmpColor.copy(colorTeal).lerp(colorAmber, heightRatio);
      if (diffuse > 0.84) {
        tmpColor.lerp(colorIvory, (diffuse - 0.84) * 3.5);
      }

      colors[p3] = Math.min(1, tmpColor.r * diffuse * 1.15);
      colors[p3 + 1] = Math.min(1, tmpColor.g * diffuse * 1.15);
      colors[p3 + 2] = Math.min(1, tmpColor.b * diffuse * 1.15);
    }

    geometry.dispose();
    material.dispose();
    return { positions, colors, count };
  }
}
