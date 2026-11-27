import { NOISE_GLSL } from './noise.glsl';
import { TRAJECTORY_GLSL } from './trajectory.glsl';

export const PARTICLE_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec2 aGridUv;

uniform float uProgress;
uniform float uTime;
uniform float uPreset;
uniform float uDirection;
uniform vec2 uOrigin;
uniform float uUseCapturedStart;
uniform float uPacked8Bit;
uniform float uUseFromCloud;
uniform float uUseToCloud;
uniform float uViewportHeight;
uniform float uGridHeight;
uniform float uCamZ;

uniform sampler2D uFromTex;
uniform sampler2D uToTex;
uniform sampler2D uCapturedPosTex;
uniform sampler2D uCapturedColorTex;
uniform sampler2D uFromCloudPosTex;
uniform sampler2D uFromCloudColorTex;
uniform sampler2D uToCloudPosTex;
uniform sampler2D uToCloudColorTex;
uniform vec3 uFromBgColor;
uniform vec3 uToBgColor;

varying vec3 vColor;
varying float vAlpha;
varying float vLocalT;
varying float vDepthOffset;
varying float vPreset;
varying float vUseCaptured;

${NOISE_GLSL}
${TRAJECTORY_GLSL}

void main() {
  ParticleState st = computeParticleState(
    aGridUv,
    uProgress,
    uTime,
    uPreset,
    uDirection,
    uOrigin,
    uUseCapturedStart,
    uPacked8Bit,
    uUseFromCloud,
    uUseToCloud,
    uFromTex,
    uToTex,
    uCapturedPosTex,
    uCapturedColorTex,
    uFromCloudPosTex,
    uFromCloudColorTex,
    uToCloudPosTex,
    uToCloudColorTex,
    uFromBgColor,
    uToBgColor
  );

  vec4 mvPosition = modelViewMatrix * vec4(st.position, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // 依據實體畫布高度與網格列數計算基礎粒點大小，搭配透視景深縮放
  float cellPx = (uViewportHeight / max(1.0, uGridHeight)) * 1.32;
  float persp = uCamZ / max(0.35, -mvPosition.z);
  float ptSize = cellPx * st.sizeScale * persp;
  gl_PointSize = clamp(ptSize, 1.0, 28.0);

  vColor = st.color;
  vAlpha = st.alpha;
  vLocalT = st.localT;
  vDepthOffset = st.position.z;
  vPreset = uPreset;
  vUseCaptured = uUseCapturedStart;
}
`;
