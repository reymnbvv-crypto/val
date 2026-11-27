import { NOISE_GLSL } from './noise.glsl';
import { TRAJECTORY_GLSL } from './trajectory.glsl';

export const BACKDROP_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

export const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uProgress;
uniform float uPreset;
uniform float uDirection;
uniform vec2 uOrigin;
uniform float uUseCapturedStart;
uniform sampler2D uFromTex;
uniform sampler2D uToTex;
uniform vec3 uFromBgColor;
uniform vec3 uToBgColor;

varying vec2 vUv;

${NOISE_GLSL}
${TRAJECTORY_GLSL}

void main() {
  float rnd = hash12(vUv * 512.37);
  float staggerSpan = computeStaggerSpan(uPreset, uUseCapturedStart);
  float stagger = computeStagger(vUv, uPreset, uDirection, uOrigin, rnd);
  float localRaw = clamp((uProgress - stagger * staggerSpan) / max(0.001, 1.0 - staggerSpan), 0.0, 1.0);
  float localT = easeInOutCubic(localRaw);

  // 背景平滑過渡層（徹底消除粒子飛散時露出的生硬黑底裂縫）
  vec3 smoothBg = mix(uFromBgColor, uToBgColor, smoothstep(0.12, 0.88, localT));

  // 未剝離區顯示銳利起點原稿；已著陸區顯示銳利目標原稿
  vec3 fromCol = texture2D(uFromTex, vUv).rgb;
  vec3 toCol = texture2D(uToTex, vUv).rgb;

  float fromKeep = uUseCapturedStart > 0.5 ? 0.0 : (1.0 - smoothstep(0.0, 0.065, localT));
  float toReveal = smoothstep(0.92, 0.995, localT);

  vec3 color = mix(smoothBg, fromCol, fromKeep);
  color = mix(color, toCol, toReveal);

  gl_FragColor = vec4(color, 1.0);
}
`;
