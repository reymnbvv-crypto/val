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

  if (abs(vPreset - 3.0) < 0.5) {
    // 3: 像素格點模式：微圓角數位方塊
    vec2 d = abs(p) - vec2(0.36);
    float boxDist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    mask = 1.0 - smoothstep(0.04, 0.12, boxDist);
  } else if (abs(vPreset - 7.0) < 0.5) {
    // 7: 3D 百葉稜柱：緊密柔和圓角方片，強化立體條柱實心感
    vec2 d = abs(p) - vec2(0.39);
    float boxDist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    mask = 1.0 - smoothstep(0.02, 0.13, boxDist);
  } else {
    // 柔焦圓點；3D 爆發／3D 旋渦／3D 穿梭依 Z 軸景深動態調整散景柔和度
    float dist = length(p);
    bool dynamicBokeh =
      abs(vPreset - 2.0) < 0.5 ||
      abs(vPreset - 4.0) < 0.5 ||
      vPreset > 7.5;
    float bokehSoft = dynamicBokeh
      ? clamp(0.14 + abs(vDepthOffset) * 0.17, 0.14, 0.38)
      : (vPreset > 4.5 && vPreset < 6.5)
        ? clamp(0.16 + abs(vDepthOffset) * 0.07, 0.16, 0.25)
        : 0.18;
    mask = 1.0 - smoothstep(0.5 - bokehSoft, 0.5, dist);
  }

  if (mask <= 0.008) {
    discard;
  }

  // 遠景適度柔化，極近鏡頭（z > 1.35）平滑淡出避免遮擋與破面
  float depthAtten = 1.0 - smoothstep(1.3, 2.5, abs(vDepthOffset)) * 0.32;
  float nearLensFade = 1.0 - smoothstep(1.32, 1.88, vDepthOffset) * 0.65;
  float finalAlpha = vAlpha * activeFade * mask * depthAtten * nearLensFade;

  gl_FragColor = vec4(vColor, finalAlpha);
}
`;
