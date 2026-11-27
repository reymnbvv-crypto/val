export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vAlpha;
varying float vLocalT;
varying float vDepthOffset;
varying float vPreset;
varying float vUseCaptured;

void main() {
  // 未剝離前與已著陸後交還給銳利靜態背景層，避免網格鋸齒與重複混合
  float detachFade = vUseCaptured > 0.5 ? 1.0 : smoothstep(0.0, 0.045, vLocalT);
  float landFade = 1.0 - smoothstep(0.945, 1.0, vLocalT);
  float activeFade = detachFade * landFade;

  if (activeFade <= 0.004 || vAlpha <= 0.004) {
    discard;
  }

  vec2 p = gl_PointCoord - vec2(0.5);
  float mask = 1.0;

  if (vPreset > 2.5) {
    // 像素格點模式：微圓角數位方塊
    vec2 d = abs(p) - vec2(0.36);
    float boxDist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    mask = 1.0 - smoothstep(0.04, 0.12, boxDist);
  } else {
    // 柔焦圓點；3D 景深爆發依 Z 軸偏離程度增加散景柔和度
    float dist = length(p);
    float bokehSoft = (vPreset > 1.5 && vPreset < 2.5)
      ? clamp(0.14 + abs(vDepthOffset) * 0.16, 0.14, 0.36)
      : 0.18;
    mask = 1.0 - smoothstep(0.5 - bokehSoft, 0.5, dist);
  }

  if (mask <= 0.008) {
    discard;
  }

  // 3D 爆發過遠或極近時略微柔化透明度避免過曝
  float depthAtten = 1.0 - smoothstep(1.3, 2.4, abs(vDepthOffset)) * 0.32;
  float finalAlpha = vAlpha * activeFade * mask * depthAtten;

  gl_FragColor = vec4(vColor, finalAlpha);
}
`;
