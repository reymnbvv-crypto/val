import { NOISE_GLSL } from './noise.glsl';
import { TRAJECTORY_GLSL } from './trajectory.glsl';

export const CAPTURE_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * FBO 狀態快照著色器（單次 Draw Call 捕捉中斷瞬間之全部粒子狀態）：
 * - uCaptureMode < 0.5：輸出 (pos.x, pos.y, pos.z, sizeScale)
 * - uCaptureMode >= 0.5：輸出 (color.r, color.g, color.b, salience)
 */
export const CAPTURE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uProgress;
uniform float uTime;
uniform float uPreset;
uniform float uDirection;
uniform vec2 uOrigin;
uniform float uUseCapturedStart;
uniform float uPacked8Bit;
uniform float uUseFromCloud;
uniform float uUseToCloud;
uniform float uCaptureMode;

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

varying vec2 vUv;

${NOISE_GLSL}
${TRAJECTORY_GLSL}

void main() {
  ParticleState st = computeParticleState(
    vUv,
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

  if (uCaptureMode < 0.5) {
    gl_FragColor = encodeCapturedPosition(st.position, st.sizeScale, uPacked8Bit);
  } else {
    gl_FragColor = vec4(st.color, st.salience);
  }
}
`;
