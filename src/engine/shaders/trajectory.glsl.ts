/**
 * 粒子物理軌跡核心計算（Vertex Shader 與 FBO 狀態快照 Shader 完全共用）：
 * - 確保連按中斷瞬間捕捉到的座標／顏色與畫面完全一致，實現零跳動即時轉向
 * - 內建 9 大轉場風格：
 *   經典粒子：0=掃描解構, 1=微風流體, 2=3D 景深爆發, 3=像素格點
 *   進階 3D：4=3D 螺旋星系, 5=3D 球面旋轉, 6=3D 波浪布幕, 7=3D 百葉稜柱, 8=3D 星際穿梭
 * - 透過 sin(πt) 權重包絡線確保頭尾精準貼合原始 16:9 畫面或 3D 點雲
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

float computeStaggerSpan(float preset, float useCapturedStart) {
  float span = 0.42;
  if (abs(preset - 4.0) < 0.5) {
    span = 0.34;
  } else if (abs(preset - 5.0) < 0.5) {
    // 3D 球面旋轉需要較緊密的時間差，讓整張投影片能同步捲曲成完整立體球體
    span = 0.16;
  } else if (abs(preset - 6.0) < 0.5) {
    span = 0.36;
  } else if (abs(preset - 7.0) < 0.5) {
    span = 0.40;
  } else if (preset > 7.5) {
    span = 0.30;
  }
  if (useCapturedStart > 0.5) {
    return min(span, 0.24);
  }
  return span;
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
  if (preset < 3.5) {
    vec2 tile = floor(uv * vec2(24.0, 14.0)) / vec2(24.0, 14.0);
    float tileRnd = hash12(tile * 91.7);
    float dirTileX = direction > 0.0 ? tile.x : (1.0 - tile.x);
    return clamp(dirTileX * 0.64 + tileRnd * 0.36, 0.0, 1.0);
  }
  // 4: 3D 螺旋星系（雙旋臂角度結合徑向延遲）
  if (preset < 4.5) {
    vec2 rel = (uv - origin) * vec2(ASPECT, 1.0);
    float r = clamp(length(rel) / 1.55, 0.0, 1.0);
    float ang = length(rel) > 0.0001 ? atan(rel.y, rel.x) : 0.0;
    float armWave = 0.5 + 0.5 * sin(ang * 2.0 - r * 5.0 * direction);
    float radial = direction > 0.0 ? r : (1.0 - r);
    return clamp(radial * 0.62 + armWave * 0.24 + rnd * 0.14, 0.0, 1.0);
  }
  // 5: 3D 球面旋轉（由翻頁側與上下緣柔和收捲成球）
  if (preset < 5.5) {
    float dirX = direction > 0.0 ? uv.x : (1.0 - uv.x);
    float latDelay = abs(uv.y - 0.5) * 0.28;
    return clamp(dirX * 0.72 + latDelay, 0.0, 1.0);
  }
  // 6: 3D 波浪布幕（順應翻頁方向推進行進波延遲）
  if (preset < 6.5) {
    float dirX = direction > 0.0 ? uv.x : (1.0 - uv.x);
    float waveLag = sin(uv.y * 6.2831853) * 0.07;
    return clamp(dirX * 0.76 + (1.0 - uv.y) * 0.14 + waveLag + rnd * 0.05, 0.0, 1.0);
  }
  // 7: 3D 百葉稜柱翻轉（八根立體直條柱波浪接力翻轉；同條柱左右對稱零縫隙）
  if (preset < 7.5) {
    float col = floor(clamp(uv.x, 0.0, 0.9999) * 8.0);
    float colNorm = col / 7.0;
    float dirCol = direction > 0.0 ? colNorm : (1.0 - colNorm);
    return clamp(dirCol * 0.90 + (1.0 - uv.y) * 0.10, 0.0, 1.0);
  }
  // 8: 3D 星際穿梭（外圍率先躍入光流隧道，中心緊隨穿越）
  vec2 rel = (uv - origin) * vec2(ASPECT, 1.0);
  float r = clamp(length(rel) / 1.5, 0.0, 1.0);
  float radial = direction > 0.0 ? (1.0 - r) : r;
  return clamp(radial * 0.68 + rnd * 0.32, 0.0, 1.0);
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
  } else if (abs(preset - 7.0) < 0.5) {
    // 3D 百葉稜柱：180° 翻轉後條柱內像素鏡射對位，透過條柱內雙射配對實現零左右顛倒
    float col = floor(clamp(uv.x, 0.0, 0.9999) * 8.0);
    float stripCenterU = (col + 0.5) / 8.0;
    float mirroredU = clamp(stripCenterU * 2.0 - uv.x, 0.0001, 0.9999);
    vec4 mirroredTo = texture2D(toTex, vec2(mirroredU, uv.y));
    targetPos = vec3((mirroredU - 0.5) * 2.0 * ASPECT, planePos.y, 0.0);
    targetColor = mirroredTo.rgb;
    toSalience = smoothstep(0.045, 0.22, length(mirroredTo.rgb - toBgColor));
  }

  float combinedSalience = max(startSalience, toSalience);

  // 連按中斷時縮小 stagger 跨度，讓全畫面粒子立即同步收斂至新目標
  float staggerSpan = computeStaggerSpan(preset, useCapturedStart);
  float stagger = computeStagger(uv, preset, direction, origin, rnd);
  float localRaw = clamp((progress - stagger * staggerSpan) / max(0.001, 1.0 - staggerSpan), 0.0, 1.0);
  float localT = easeInOutCubic(localRaw);

  // sin(πt) 中段擾動包絡線：t=0 與 t=1 必為 0，確保頭尾 100% 精準貼合畫面或 3D 網格／SVG 輪廓
  float midWeight = sin(localT * PI);
  float turbulenceBoost = mix(0.32, 1.0, combinedSalience);

  vec3 basePos = mix(startPos, targetPos, localT);
  vec3 finalPos = basePos;
  float midSizeBoost = 1.0;
  float colorMix = smoothstep(0.18, 0.82, localT);
  float colorShade = 1.0;
  float extraShimmer = midWeight * combinedSalience * 0.07;
  float alphaMod = 1.0;
  float bgVisibility = 0.22;

  // 各預設風格之 3D 物理軌跡與立體光影
  if (preset < 0.5) {
    // 0: 方向性掃描解構
    vec3 swirl = curlNoise(vec3(basePos.xy * 1.45, time * 0.45 + rnd * 0.6));
    float arcX = -direction * 0.24 * midWeight * (0.4 + rnd * 0.8);
    float arcY = (rnd3.y - 0.5) * 0.22 * midWeight + swirl.y * 0.16 * midWeight;
    float arcZ = (0.28 + rnd3.z * 0.46) * midWeight + swirl.z * 0.14 * midWeight;
    finalPos = basePos + vec3(arcX + swirl.x * 0.14 * midWeight, arcY, arcZ) * turbulenceBoost;
    midSizeBoost = 1.0 + 0.55 * midWeight * combinedSalience;
    bgVisibility = 0.22;
  } else if (preset < 1.5) {
    // 1: 微風流體飄散（3D Curl Noise 絲帶渦流）
    vec3 flow = curlNoise(vec3(basePos.xy * 1.18 + vec2(-direction * localT * 0.8, 0.0), time * 0.55));
    vec3 fine = curlNoise(vec3(basePos.xy * 2.75, time * 0.75 + 11.4));
    vec3 breeze = vec3(-direction * 0.36, 0.16 + (rnd3.y - 0.5) * 0.18, 0.22);
    finalPos = basePos + (flow * 0.48 + fine * 0.14 + breeze) * midWeight * turbulenceBoost;
    midSizeBoost = 1.0 + 0.68 * midWeight * combinedSalience;
    bgVisibility = 0.22;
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
    finalPos = basePos + vec3(spun * turbulenceBoost, depthZ);
    midSizeBoost = 1.0 + 0.75 * midWeight * combinedSalience;
    bgVisibility = 0.62;
  } else if (preset < 3.5) {
    // 3: 高密度像素格點重組（區塊階梯與數位 Z 擠出）
    vec2 tile = floor(uv * vec2(24.0, 14.0));
    vec3 tileHash = hash32(tile * 17.31);
    float stepZ = (0.18 + tileHash.z * 0.78) * midWeight;
    vec2 gridStep = (tileHash.xy - 0.5) * vec2(0.42, 0.26) * midWeight;
    finalPos = basePos + vec3(gridStep, stepZ) * mix(0.55, 1.0, combinedSalience);
    midSizeBoost = 1.0 + 0.32 * midWeight;
    extraShimmer = midWeight * combinedSalience * 0.14;
    bgVisibility = 0.62;
  } else if (preset < 4.5) {
    // 4: 3D 螺旋星系（差動螺旋角速度 + 3D 漏斗深空渦流）
    vec2 centerXY = vec2((origin.x - 0.5) * 2.0 * ASPECT, (origin.y - 0.5) * 2.0);
    vec2 relXY = basePos.xy - centerXY;
    float dist = length(relXY);
    float baseAng = dist > 0.0001 ? atan(relXY.y, relXY.x) : 0.0;
    float swirlAngle =
      direction * midWeight * (1.75 + 2.55 / (dist + 0.44)) * mix(0.68, 1.12, combinedSalience);
    float pull = 1.0 - midWeight * (0.28 + 0.14 * (1.0 - clamp(dist / 2.2, 0.0, 1.0)));
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    vec2 twistedXY = centerXY + (mat2(cs, -sn, sn, cs) * relXY) * pull;

    float funnelZ = mix(-2.15, 0.82, clamp(dist / 2.0, 0.0, 1.0)) * midWeight;
    float spiralWaveZ = sin(baseAng * 3.0 - dist * 4.5 + time * 2.4) * 0.24 * midWeight;
    float scatterZ = (rnd3.z - 0.5) * 0.44 * midWeight * turbulenceBoost;
    float finalZ = clamp(basePos.z + funnelZ + spiralWaveZ + scatterZ, -3.6, 1.65);

    finalPos = vec3(twistedXY, finalZ);
    midSizeBoost = 1.0 + 0.68 * midWeight * combinedSalience;
    extraShimmer = midWeight * combinedSalience * 0.14;
    bgVisibility = 0.58;
  } else if (preset < 5.5) {
    // 5: 3D 球面旋轉（整張畫面捲曲為懸浮全像球體、軸傾自轉並帶 3D 立體光影）
    float sphereMorph = midWeight > 0.0001 ? pow(midWeight, 0.78) : 0.0;
    float lon = (uv.x - 0.5) * PI * 1.92;
    float lat = (uv.y - 0.5) * PI * 0.88;
    float spin = direction * (localT - 0.5) * PI * 1.45;
    float cosLat = cos(lat);
    vec3 unitSphere = vec3(
      cosLat * sin(lon + spin),
      sin(lat),
      cosLat * cos(lon + spin)
    );

    // 15° X 軸微傾斜，呈現立體地球儀透視弧線
    float ct = 0.9659258;
    float stTilt = 0.2588190;
    vec3 tiltedNormal = vec3(
      unitSphere.x,
      unitSphere.y * ct - unitSphere.z * stTilt,
      unitSphere.y * stTilt + unitSphere.z * ct
    );

    float radius = 1.06 + 0.04 * combinedSalience * sin(lon * 4.0 + time * 2.5);
    vec3 sphereWorldPos = vec3(0.0, 0.0, -0.35) + tiltedNormal * radius;
    vec3 subtleSpark = vec3(0.0, 0.0, (rnd3.z - 0.5) * 0.03) * midWeight;
    finalPos = mix(basePos, sphereWorldPos, sphereMorph) + subtleSpark;

    // 立體球面主光 + 邊緣光，後半球柔化半透明呈現全像景深且杜絕前後蓋層破面
    vec3 keyLight = normalize(vec3(0.45, 0.55, 0.72));
    float ndl = clamp(dot(tiltedNormal, keyLight), 0.0, 1.0);
    float rimBase = clamp(1.0 - abs(tiltedNormal.z), 0.0, 1.0);
    float rim = (rimBase > 0.0001 ? pow(rimBase, 2.2) : 0.0) * 0.26;
    colorShade = mix(1.0, 0.66 + ndl * 0.44 + rim, sphereMorph);
    float backFade = smoothstep(-0.35, 0.22, tiltedNormal.z);
    alphaMod = mix(1.0, mix(0.20, 1.0, backFade), sphereMorph);

    midSizeBoost = 1.0 + 0.36 * sphereMorph;
    extraShimmer = rim * 0.28 * sphereMorph;
    bgVisibility = 0.88;
  } else if (preset < 6.5) {
    // 6: 3D 波浪布幕（三層行進正弦波 + 解析法線波峰光澤）
    float phase1 = basePos.x * 2.4 - direction * (localT * 7.5 + time * 1.4) + basePos.y * 1.25;
    float phase2 = basePos.x * 4.2 + basePos.y * 3.1 - direction * localT * 10.0;
    float waveZ = (sin(phase1) * 0.58 + cos(phase2) * 0.22) * midWeight;
    float waveY = cos(phase1) * 0.12 * midWeight;
    float waveX = -direction * sin(phase1) * 0.14 * midWeight;
    float crestLift = 0.24 * midWeight;
    finalPos = basePos + vec3(waveX, waveY, waveZ + crestLift) * mix(0.75, 1.0, combinedSalience);

    float slopeX = (cos(phase1) * 1.392 - sin(phase2) * 0.924) * midWeight;
    float slopeY = (cos(phase1) * 0.725 - sin(phase2) * 0.682) * midWeight;
    vec3 waveN = normalize(vec3(-slopeX, -slopeY, 1.0));
    float waveLight = clamp(dot(waveN, normalize(vec3(-0.35 * direction, 0.52, 0.78))), 0.0, 1.0);
    float wl2 = waveLight * waveLight;
    float spec = wl2 * wl2 * waveLight * 0.24 * midWeight;
    colorShade = mix(1.0, 0.78 + waveLight * 0.34, midWeight);
    extraShimmer = spec + midWeight * combinedSalience * 0.06;
    midSizeBoost = 1.0 + 0.32 * midWeight;
    bgVisibility = 0.86;
  } else if (preset < 7.5) {
    // 7: 3D 百葉稜柱翻轉（八根立體直向條柱 180° 實景翻轉 + 鏡面反光）
    float col = floor(clamp(uv.x, 0.0, 0.9999) * 8.0);
    float stripCenterU = (col + 0.5) / 8.0;
    float cx = (stripCenterU - 0.5) * 2.0 * ASPECT;
    float dx = (uv.x - stripCenterU) * 2.0 * ASPECT;
    float theta = localT * PI * direction;
    float popZ = 0.34 * midWeight;
    float midPeak = midWeight * midWeight;
    float edgeSpark = midPeak * (rnd3.z - 0.5) * 0.14 * combinedSalience;

    vec3 flipPos = vec3(
      cx + dx * cos(theta),
      planePos.y + (rnd3.y - 0.5) * 0.03 * midPeak * combinedSalience,
      -dx * sin(theta) * 1.55 + popZ + edgeSpark
    );

    // 同時相容一般 2D 頁面、FBO 空中中斷與 3D 點雲／SVG 輪廓頁
    vec3 mirroredPlanePos = vec3(cx - dx, planePos.y, 0.0);
    vec3 startDelta = (startPos - planePos) * (1.0 - localT);
    vec3 targetDelta = (targetPos - mirroredPlanePos) * localT;
    finalPos = flipPos + startDelta + targetDelta;

    colorMix = smoothstep(0.43, 0.57, localT);
    float faceSign = localT < 0.5 ? 1.0 : -1.0;
    vec3 barNormal = vec3(sin(theta) * faceSign, 0.0, cos(theta) * faceSign);
    float barLight = clamp(dot(barNormal, normalize(vec3(0.38 * direction, 0.25, 0.88))), 0.0, 1.0);
    float bl2 = barLight * barLight;
    float barSpec = bl2 * bl2 * bl2 * 0.22 * midWeight;
    colorShade = mix(1.0, 0.72 + barLight * 0.36, midWeight);
    extraShimmer = barSpec;
    midSizeBoost = 1.0 + 0.26 * midWeight;
    bgVisibility = 0.92;
  } else {
    // 8: 3D 星際穿梭（圓柱光流隧道迎面飛掠 + 深空遠景匯聚）
    vec2 centerXY = vec2((origin.x - 0.5) * 2.0 * ASPECT, (origin.y - 0.5) * 2.0);
    vec2 rel = basePos.xy - centerXY;
    float r = length(rel) + 0.001;
    vec2 dir2 = rel / r;
    float ang = r > 0.0015 ? atan(rel.y, rel.x) : 0.0;

    float tunnelRadius = mix(1.55, 2.35, rnd3.y) + 0.25 * sin(ang * 4.0);
    float radialExpand = max(0.0, tunnelRadius - r) * midWeight;
    float roll = direction * midWeight * 0.42 * (0.5 + 0.5 * rnd);
    float cs = cos(roll);
    float sn = sin(roll);
    vec2 expandedXY =
      centerXY +
      mat2(cs, -sn, sn, cs) * (rel + dir2 * radialExpand * mix(0.55, 1.0, combinedSalience));

    float flyWave = sin(localT * PI * 2.0) * direction;
    float tunnelZ = clamp(
      flyWave * (1.25 + rnd3.z * 0.65) - (1.0 - abs(flyWave)) * midWeight * 1.45,
      -3.7,
      1.72
    );
    finalPos = vec3(expandedXY, basePos.z + tunnelZ * mix(0.65, 1.0, combinedSalience));
    midSizeBoost = 1.0 + 0.85 * midWeight * combinedSalience;
    extraShimmer = midWeight * combinedSalience * 0.16;
    bgVisibility = 0.56;
  }

  // 顏色過渡＋3D 光影與中段高光提亮
  vec3 finalColor = mix(startColor, targetColor, colorMix) * colorShade;
  finalColor = clamp(finalColor + vec3(extraShimmer), vec3(0.0), vec3(1.0));

  // 粒子數／背景對齊：
  float activeMask = mix(startSalience, toSalience, colorMix);
  float endpointLock = 1.0 - smoothstep(0.0, 0.08, localT) * (1.0 - smoothstep(0.92, 1.0, localT));

  float midAlpha = mix(bgVisibility, 1.0, smoothstep(0.02, 0.45, activeMask)) * alphaMod;
  float alpha = mix(midAlpha, 1.0, endpointLock);

  // 零縮放淡入／淡出係數
  float salienceScale = mix(bgVisibility > 0.75 ? 0.88 : 0.48, 1.0, smoothstep(0.0, 0.35, activeMask));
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
