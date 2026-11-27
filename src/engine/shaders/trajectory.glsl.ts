/**
 * 粒子物理軌跡核心計算（Vertex Shader 與 FBO 狀態快照 Shader 完全共用）：
 * - 確保連按中斷瞬間捕捉到的座標／顏色與畫面完全一致，實現零跳動即時轉向
 * - 內建 4 大轉場風格（0=掃描解構, 1=微風流體, 2=3D 景深爆發, 3=像素格點）
 * - 透過 sin(πt) 權重包絡線確保頭尾精準貼合原始 16:9 畫面
 */
export const TRAJECTORY_GLSL = /* glsl */ `
const float PI = 3.14159265359;
const float ASPECT = 1.77777778;

// RGBA8 安全備援編碼邊界（僅於不支援浮點 FBO 的舊 GPU 啟用）
const vec3 POS_MIN = vec3(-4.5, -3.2, -4.2);
const vec3 POS_MAX = vec3(4.5, 3.2, 4.2);

struct ParticleState {
  vec3 position;
  vec3 color;
  float alpha;
  float sizeScale;
  float localT;
  float salience;
};

float easeInOutCubic(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
}

float computeStagger(vec2 uv, float preset, float direction, vec2 origin, float rnd) {
  // 0: 方向性掃描解構（順應前後翻頁方向 + 微斜率波浪）
  if (preset < 0.5) {
    float dirX = direction > 0.0 ? uv.x : (1.0 - uv.x);
    float diagonal = dirX * 0.80 + (1.0 - uv.y) * 0.14 + rnd * 0.06;
    return clamp(diagonal, 0.0, 1.0);
  }
  // 1: 微風流體飄散（由側翼帶微擾波紋吹起）
  if (preset < 1.5) {
    float dirX = direction > 0.0 ? uv.x : (1.0 - uv.x);
    float wave = sin(uv.y * 5.0 + dirX * 3.0) * 0.08;
    return clamp(dirX * 0.62 + (1.0 - uv.y) * 0.16 + rnd * 0.22 + wave, 0.0, 1.0);
  }
  // 2: 3D 景深爆發重組（以觸發中心點為核心向外波紋擴散）
  if (preset < 2.5) {
    vec2 delta = (uv - origin) * vec2(ASPECT, 1.0);
    float dist = clamp(length(delta) / 1.45, 0.0, 1.0);
    float radial = direction > 0.0 ? dist : (1.0 - dist);
    return clamp(radial * 0.72 + rnd * 0.28, 0.0, 1.0);
  }
  // 3: 高密度像素格點（區塊階梯式延遲）
  vec2 tile = floor(uv * vec2(24.0, 14.0)) / vec2(24.0, 14.0);
  float tileRnd = hash12(tile * 91.7);
  float dirTileX = direction > 0.0 ? tile.x : (1.0 - tile.x);
  return clamp(dirTileX * 0.64 + tileRnd * 0.36, 0.0, 1.0);
}

vec4 decodeCapturedPosition(vec4 raw, float packed8Bit) {
  if (packed8Bit < 0.5) {
    return raw;
  }
  vec3 pos = mix(POS_MIN, POS_MAX, raw.xyz);
  float scale = raw.w * 3.0;
  return vec4(pos, scale);
}

vec4 encodeCapturedPosition(vec3 pos, float sizeScale, float packed8Bit) {
  if (packed8Bit < 0.5) {
    return vec4(pos, sizeScale);
  }
  vec3 normPos = clamp((pos - POS_MIN) / (POS_MAX - POS_MIN), 0.0, 1.0);
  float normScale = clamp(sizeScale / 3.0, 0.0, 1.0);
  return vec4(normPos, normScale);
}

ParticleState computeParticleState(
  vec2 uv,
  float progress,
  float time,
  float preset,
  float direction,
  vec2 origin,
  float useCapturedStart,
  float packed8Bit,
  float useFromCloud,
  float useToCloud,
  sampler2D fromTex,
  sampler2D toTex,
  sampler2D capturedPosTex,
  sampler2D capturedColorTex,
  sampler2D fromCloudPosTex,
  sampler2D fromCloudColorTex,
  sampler2D toCloudPosTex,
  sampler2D toCloudColorTex,
  vec3 fromBgColor,
  vec3 toBgColor
) {
  vec3 rnd3 = hash32(uv * 512.37);
  float rnd = rnd3.x;

  // 基礎平面座標（完美對齊 16:9 投影片）
  vec3 planePos = vec3((uv.x - 0.5) * 2.0 * ASPECT, (uv.y - 0.5) * 2.0, 0.0);

  vec4 fromSample = texture2D(fromTex, uv);
  vec4 toSample = texture2D(toTex, uv);

  // 前景顯著度計算：文字、圖表、主體遠離邊框背景色 -> 權重接近 1.0
  float fromSalience = smoothstep(0.045, 0.22, length(fromSample.rgb - fromBgColor));
  float toSalience = smoothstep(0.045, 0.22, length(toSample.rgb - toBgColor));

  vec3 startPos = planePos;
  vec3 startColor = fromSample.rgb;
  float startScale = 1.0;
  float startSalience = fromSalience;

  if (useCapturedStart > 0.5) {
    vec4 capPos = decodeCapturedPosition(texture2D(capturedPosTex, uv), packed8Bit);
    vec4 capCol = texture2D(capturedColorTex, uv);
    startPos = capPos.xyz;
    startScale = max(0.25, capPos.w);
    startColor = capCol.rgb;
    startSalience = capCol.a;
  } else if (useFromCloud > 0.5) {
    vec4 cloudPos = decodeCapturedPosition(texture2D(fromCloudPosTex, uv), 1.0);
    vec4 cloudCol = texture2D(fromCloudColorTex, uv);
    startPos = cloudPos.xyz;
    startColor = cloudCol.rgb;
    startSalience = 1.0;
  }

  vec3 targetPos = planePos;
  vec3 targetColor = toSample.rgb;
  if (useToCloud > 0.5) {
    vec4 cloudPos = decodeCapturedPosition(texture2D(toCloudPosTex, uv), 1.0);
    vec4 cloudCol = texture2D(toCloudColorTex, uv);
    targetPos = cloudPos.xyz;
    targetColor = cloudCol.rgb;
    toSalience = 1.0;
  }

  float combinedSalience = max(startSalience, toSalience);

  // 連按中斷時縮小 stagger 跨度，讓全畫面粒子立即同步收斂至新目標
  float staggerSpan = useCapturedStart > 0.5 ? 0.24 : 0.42;
  float stagger = computeStagger(uv, preset, direction, origin, rnd);
  float localRaw = clamp((progress - stagger * staggerSpan) / max(0.001, 1.0 - staggerSpan), 0.0, 1.0);
  float localT = easeInOutCubic(localRaw);

  // sin(πt) 中段擾動包絡線：t=0 與 t=1 必為 0，確保頭尾 100% 精準貼合畫面或 3D 網格／SVG 輪廓
  float midWeight = sin(localT * PI);
  float turbulenceBoost = mix(0.32, 1.0, combinedSalience);

  vec3 basePos = mix(startPos, targetPos, localT);
  vec3 offset = vec3(0.0);
  float midSizeBoost = 1.0;

  // 各預設風格之 3D 物理位移
  if (preset < 0.5) {
    // 0: 方向性掃描解構
    vec3 swirl = curlNoise(vec3(basePos.xy * 1.45, time * 0.45 + rnd * 0.6));
    float arcX = -direction * 0.24 * midWeight * (0.4 + rnd * 0.8);
    float arcY = (rnd3.y - 0.5) * 0.22 * midWeight + swirl.y * 0.16 * midWeight;
    float arcZ = (0.28 + rnd3.z * 0.46) * midWeight + swirl.z * 0.14 * midWeight;
    offset = vec3(arcX + swirl.x * 0.14 * midWeight, arcY, arcZ) * turbulenceBoost;
    midSizeBoost = 1.0 + 0.55 * midWeight * combinedSalience;
  } else if (preset < 1.5) {
    // 1: 微風流體飄散（3D Curl Noise 絲帶渦流）
    vec3 flow = curlNoise(vec3(basePos.xy * 1.18 + vec2(-direction * localT * 0.8, 0.0), time * 0.55));
    vec3 fine = curlNoise(vec3(basePos.xy * 2.75, time * 0.75 + 11.4));
    vec3 breeze = vec3(-direction * 0.36, 0.16 + (rnd3.y - 0.5) * 0.18, 0.22);
    offset = (flow * 0.48 + fine * 0.14 + breeze) * midWeight * turbulenceBoost;
    midSizeBoost = 1.0 + 0.68 * midWeight * combinedSalience;
  } else if (preset < 2.5) {
    // 2: 3D 景深爆發重組（徑向擴張 + 透視前後景深 + 輕微軌道旋轉）
    vec2 radialVec = basePos.xy - vec2((origin.x - 0.5) * 2.0 * ASPECT, (origin.y - 0.5) * 2.0);
    float rLen = length(radialVec) + 0.001;
    vec2 radialDir = radialVec / rLen;
    float spinAngle = midWeight * direction * (0.35 + rnd * 0.45) * turbulenceBoost;
    float cs = cos(spinAngle);
    float sn = sin(spinAngle);
    vec2 spun = mat2(cs, -sn, sn, cs) * (radialDir * (0.32 + rnd3.y * 0.58) * midWeight);
    float depthZ = ((rnd3.z - 0.38) * 2.35) * midWeight * mix(0.45, 1.0, combinedSalience);
    offset = vec3(spun * turbulenceBoost, depthZ);
    midSizeBoost = 1.0 + 0.75 * midWeight * combinedSalience;
  } else {
    // 3: 高密度像素格點重組（區塊階梯與數位 Z 擠出）
    vec2 tile = floor(uv * vec2(24.0, 14.0));
    vec3 tileHash = hash32(tile * 17.31);
    float stepZ = (0.18 + tileHash.z * 0.78) * midWeight;
    vec2 gridStep = (tileHash.xy - 0.5) * vec2(0.42, 0.26) * midWeight;
    offset = vec3(gridStep, stepZ) * mix(0.55, 1.0, combinedSalience);
    midSizeBoost = 1.0 + 0.32 * midWeight;
  }

  vec3 finalPos = basePos + offset;

  // 顏色過渡＋中段極細微高光提亮（像素風格附帶微小數位光澤）
  float colorMix = smoothstep(0.18, 0.82, localT);
  vec3 finalColor = mix(startColor, targetColor, colorMix);
  float shimmer = midWeight * combinedSalience * (preset > 2.5 ? 0.14 : 0.07);
  finalColor = min(vec3(1.0), finalColor + vec3(shimmer));

  // 粒子數／背景對齊：
  float activeMask = mix(startSalience, toSalience, colorMix);
  float endpointLock = 1.0 - smoothstep(0.0, 0.08, localT) * (1.0 - smoothstep(0.92, 1.0, localT));

  float bgVisibility = (preset > 1.5) ? 0.62 : 0.22;
  float midAlpha = mix(bgVisibility, 1.0, smoothstep(0.02, 0.45, activeMask));
  float alpha = mix(midAlpha, 1.0, endpointLock);

  // 零縮放淡入／淡出係數
  float salienceScale = mix(0.48, 1.0, smoothstep(0.0, 0.35, activeMask));
  float targetSizeScale = mix(startScale, 1.0, localT) * midSizeBoost * mix(salienceScale, 1.0, endpointLock);

  ParticleState st;
  st.position = finalPos;
  st.color = finalColor;
  st.alpha = alpha;
  st.sizeScale = targetSizeScale;
  st.localT = localT;
  st.salience = combinedSalience;
  return st;
}
`;
