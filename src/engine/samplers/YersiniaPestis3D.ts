import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import type {
  LiveSlideController,
  ParticleSampleData,
  PointCloudData,
  SlideDescriptor,
} from '../../types/presentation';

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;
const ASPECT = 16 / 9;
const FOV_DEG = 45;
const CAM_Z = 1 / Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5));
const SURFACE_POINT_COUNT = 28000;

const FONT_DISPLAY =
  '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "SF Pro Display", system-ui, sans-serif';
const FONT_MONO = '"SF Mono", "JetBrains Mono", ui-monospace, monospace';

// 3D 模型舞台位置（右側視覺焦點區，與 WebGL 粒子場透視相機 100% 同座標系）
const MODEL_OFFSET = new THREE.Vector3(0.56, -0.02, 0.0);

interface CalloutSpec {
  localPos: THREE.Vector3;
  label: string;
  sub: string;
  color: string;
  targetX: number;
  targetY: number;
  align: CanvasTextAlign;
}

const CALLOUTS: readonly CalloutSpec[] = [
  {
    localPos: new THREE.Vector3(0.06, 0.42, 0.14),
    label: '兩極濃染端',
    sub: '安全別針狀染色特徵',
    color: '#d87654',
    targetX: 1626,
    targetY: 204,
    align: 'left',
  },
  {
    localPos: new THREE.Vector3(0.28, 0.12, 0.08),
    label: 'F1 莢膜層',
    sub: '37°C 抗吞噬凝膠外殼',
    color: '#7ed1ba',
    targetX: 1656,
    targetY: 424,
    align: 'left',
  },
  {
    localPos: new THREE.Vector3(0.26, -0.2, 0.14),
    label: 'T3SS 針狀複合體',
    sub: '注入毒力蛋白之分子針',
    color: '#e5c176',
    targetX: 1642,
    targetY: 668,
    align: 'left',
  },
  {
    localPos: new THREE.Vector3(-0.46, -0.26, -0.22),
    label: '成對球桿菌（無鞭毛）',
    sub: '不具運動性 · 單獨或成對排列',
    color: '#d8cfb8',
    targetX: 1084,
    targetY: 862,
    align: 'left',
  },
];

interface BuiltBacteriumRig {
  root: THREE.Group;
  heroMesh: THREE.Mesh;
  companionMeshA: THREE.Mesh;
  companionMeshB: THREE.Mesh;
  capsuleMesh: THREE.Mesh;
  dispose(): void;
}

function buildOrganicCapsuleGeometry(
  radius: number,
  length: number,
  capSegments: number,
  radialSegments: number,
  bumpAmp: number,
  bendAmp: number,
  applyBipolarColors: boolean,
): THREE.BufferGeometry {
  const geo = new THREE.CapsuleGeometry(radius, length, capSegments, radialSegments);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfTotal = length * 0.5 + radius;
  const colors = applyBipolarColors ? new Float32Array(pos.count * 3) : null;

  const poleColor = new THREE.Color('#9e372e'); // 兩極濃染深赭紅
  const midPoleColor = new THREE.Color('#c86848'); // 過渡暖陶色
  const waistColor = new THREE.Color('#c2bfa0'); // 中央較淡的革蘭氏陰性菌體
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const normY = Math.max(-1, Math.min(1, y / Math.max(0.001, halfTotal)));
    const theta = Math.atan2(z, x);

    // 細緻有機 LPS 外膜微起伏（避免塑膠光滑感）
    const organic =
      Math.sin(y * 19.0 + theta * 5.0) * 0.45 +
      Math.cos(y * 31.0 - theta * 8.0) * 0.35 +
      Math.sin(x * 27.0 + z * 23.0 + y * 13.0) * 0.2;
    const radialScale = 1.0 + organic * bumpAmp;
    x *= radialScale;
    z *= radialScale;

    // 輕微自然彎曲（真實桿菌微弧形態）
    x += Math.sin(normY * Math.PI * 0.85) * bendAmp;
    pos.setXYZ(i, x, y, z);

    if (colors) {
      const absY = Math.abs(normY);
      // 兩極濃染曲線：中央 [0..0.42] 偏淡，兩極 [0.55..1.0] 迅速濃染加深
      const poleFactor = THREE.MathUtils.smoothstep(absY, 0.36, 0.86);
      const deepPole = THREE.MathUtils.smoothstep(absY, 0.68, 0.98);
      tmpColor.copy(waistColor).lerp(midPoleColor, poleFactor).lerp(poleColor, deepPole);

      // 外膜微顆粒色彩變化
      const grain = 0.94 + organic * 0.06;
      colors[i * 3] = Math.min(1, tmpColor.r * grain);
      colors[i * 3 + 1] = Math.min(1, tmpColor.g * grain);
      colors[i * 3 + 2] = Math.min(1, tmpColor.b * grain);
    }
  }

  if (colors) {
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 建構高還原度 3D 鼠疫桿菌（Yersinia pestis）：
 * - 短小肥圓革蘭氏陰性球桿菌（無鞭毛）＋ 兩極濃染（安全別針狀）
 * - 37°C 誘導形成之半透明 Fresnel 發光 F1 莢膜層
 * - 外膜表面放射狀分布之第三型分泌系統（T3SS）分子針與底座
 * - 鄰近一組正在二分裂的成對副菌體（Diplobacillus）呈現自然多形態與景深
 */
function buildYersiniaPestisRig(): BuiltBacteriumRig {
  const disposables: { dispose(): void }[] = [];
  const root = new THREE.Group();

  // 1. 主要鼠疫桿菌球桿本體（長寬比 ~1.9:1，真實 0.5–0.8 × 1–2 μm 比例）
  const heroGeo = buildOrganicCapsuleGeometry(0.23, 0.42, 28, 56, 0.032, 0.022, true);
  const heroMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.06,
    emissive: new THREE.Color('#22100d'),
    emissiveIntensity: 0.25,
  });
  const heroMesh = new THREE.Mesh(heroGeo, heroMat);
  root.add(heroMesh);
  disposables.push(heroGeo, heroMat);

  // 2. 兩端濃染內部密集核質微光（透射出經典「別針兩端」深厚感）
  const poleCoreGeo = new THREE.SphereGeometry(0.145, 20, 16);
  const poleCoreMat = new THREE.MeshStandardMaterial({
    color: '#7e201b',
    emissive: '#591612',
    emissiveIntensity: 0.5,
    roughness: 0.6,
    transparent: true,
    opacity: 0.65,
  });
  const poleTop = new THREE.Mesh(poleCoreGeo, poleCoreMat);
  poleTop.position.set(0.015, 0.26, 0);
  const poleBot = new THREE.Mesh(poleCoreGeo, poleCoreMat);
  poleBot.position.set(-0.015, -0.26, 0);
  root.add(poleTop, poleBot);
  disposables.push(poleCoreGeo, poleCoreMat);

  // 3. F1 莢膜抗原凝膠層（Fresnel 邊緣透光外殼，重現 37°C 抗吞噬保護層）
  const capsuleGeo = buildOrganicCapsuleGeometry(0.285, 0.47, 24, 48, 0.045, 0.022, false);
  const capsuleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRimColor: { value: new THREE.Color('#7ed1ba') },
      uCoreColor: { value: new THREE.Color('#c8a86a') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimColor;
      uniform vec3 uCoreColor;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.35);
        vec3 col = mix(uCoreColor, uRimColor, fresnel);
        float alpha = 0.06 + fresnel * 0.52;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const capsuleMesh = new THREE.Mesh(capsuleGeo, capsuleMat);
  root.add(capsuleMesh);
  disposables.push(capsuleGeo, capsuleMat);

  // 4. 第三型分泌系統（T3SS / Ysc 分子針狀複合體）— 還原 ~60 nm 細緻分子針比例，絕無長鞭毛
  const needleCount = 96;
  const needleGeo = new THREE.CylinderGeometry(0.0022, 0.0052, 0.068, 6);
  needleGeo.translate(0, 0.034, 0);
  const needleMat = new THREE.MeshStandardMaterial({
    color: '#e5c47c',
    emissive: '#5a4319',
    emissiveIntensity: 0.28,
    roughness: 0.38,
    metalness: 0.18,
  });
  const needleInst = new THREE.InstancedMesh(needleGeo, needleMat, needleCount);

  const baseRingGeo = new THREE.TorusGeometry(0.01, 0.0032, 6, 10);
  baseRingGeo.rotateX(Math.PI / 2);
  const baseRingMat = new THREE.MeshStandardMaterial({
    color: '#9e4736',
    roughness: 0.45,
  });
  const baseRingInst = new THREE.InstancedMesh(baseRingGeo, baseRingMat, needleCount);

  const needleSampler = new MeshSurfaceSampler(heroMesh).build();
  const sPos = new THREE.Vector3();
  const sNorm = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < needleCount; i++) {
    needleSampler.sample(sPos, sNorm);
    sNorm.normalize();
    dummy.position.copy(sPos);
    dummy.quaternion.setFromUnitVectors(upVec, sNorm);
    const scaleVar = 0.82 + ((i * 37) % 10) * 0.04;
    dummy.scale.set(1, scaleVar, 1);
    dummy.updateMatrix();
    needleInst.setMatrixAt(i, dummy.matrix);

    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    baseRingInst.setMatrixAt(i, dummy.matrix);
  }
  needleInst.instanceMatrix.needsUpdate = true;
  baseRingInst.instanceMatrix.needsUpdate = true;
  root.add(needleInst, baseRingInst);
  disposables.push(needleGeo, needleMat, baseRingGeo, baseRingMat);

  // 5. 表面極細微 PsaA / F1 纖絲光暈短刺（120 根極短細絲，凸顯莢膜纖維感但絕非長鞭毛）
  const fibrilCount = 120;
  const fibrilPositions = new Float32Array(fibrilCount * 6);
  for (let i = 0; i < fibrilCount; i++) {
    needleSampler.sample(sPos, sNorm);
    sNorm.normalize();
    const len = 0.042 + ((i * 53) % 10) * 0.0032;
    fibrilPositions[i * 6] = sPos.x;
    fibrilPositions[i * 6 + 1] = sPos.y;
    fibrilPositions[i * 6 + 2] = sPos.z;
    fibrilPositions[i * 6 + 3] = sPos.x + sNorm.x * len;
    fibrilPositions[i * 6 + 4] = sPos.y + sNorm.y * len;
    fibrilPositions[i * 6 + 5] = sPos.z + sNorm.z * len;
  }
  const fibrilGeo = new THREE.BufferGeometry();
  fibrilGeo.setAttribute('position', new THREE.BufferAttribute(fibrilPositions, 3));
  const fibrilMat = new THREE.LineBasicMaterial({
    color: '#9ee0cc',
    transparent: true,
    opacity: 0.28,
  });
  const fibrils = new THREE.LineSegments(fibrilGeo, fibrilMat);
  root.add(fibrils);
  disposables.push(fibrilGeo, fibrilMat);

  // 6. 鄰近成對分裂球桿菌（Diplobacillus，呈現顯微鏡下鼠疫桿菌成對/短鏈特徵，與主菌體清晰分離）
  const compGroup = new THREE.Group();
  compGroup.position.set(-0.46, -0.26, -0.24);
  compGroup.rotation.set(0.48, -0.35, 0.72);

  const compGeo = buildOrganicCapsuleGeometry(0.11, 0.18, 16, 28, 0.03, 0.01, true);
  const compMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.05,
  });
  const companionMeshA = new THREE.Mesh(compGeo, compMat);
  companionMeshA.position.set(0, 0.185, 0);
  const companionMeshB = new THREE.Mesh(compGeo, compMat);
  companionMeshB.position.set(0, -0.185, 0);
  compGroup.add(companionMeshA, companionMeshB);

  const compCapGeo = buildOrganicCapsuleGeometry(0.138, 0.54, 14, 24, 0.03, 0.008, false);
  const compCapMesh = new THREE.Mesh(compCapGeo, capsuleMat);
  compGroup.add(compCapMesh);
  root.add(compGroup);
  disposables.push(compGeo, compMat, compCapGeo);

  // 7. 背景微細懸浮顯微粒子（營造立體液相景深）
  const moteCount = 90;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const angle = i * 2.39996;
    const rad = 0.52 + ((i * 19) % 100) / 115;
    motePos[i * 3] = Math.cos(angle) * rad;
    motePos[i * 3 + 1] = (((i * 31) % 100) / 50 - 1) * 0.85;
    motePos[i * 3 + 2] = Math.sin(angle) * rad * 0.7 - 0.15;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#c4b68c',
    size: 0.018,
    transparent: true,
    opacity: 0.35,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  root.add(motes);
  disposables.push(moteGeo, moteMat);

  return {
    root,
    heroMesh,
    companionMeshA,
    companionMeshB,
    capsuleMesh,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 使用 Three.js MeshSurfaceSampler 從真實 3D 鼠疫桿菌本體、F1 莢膜與分裂副菌體採樣 28,000 個表面點雲，
 * 供進出本頁時與 2D 投影片無縫共用 WebGL 粒子池變形。
 */
function sampleYersiniaPointCloud(rig: BuiltBacteriumRig, totalCount: number): PointCloudData {
  rig.root.updateMatrixWorld(true);

  const heroQuota = Math.round(totalCount * 0.64);
  const capsuleQuota = Math.round(totalCount * 0.2);
  const compQuota = totalCount - heroQuota - capsuleQuota;

  const positions = new Float32Array(totalCount * 3);
  const colors = new Float32Array(totalCount * 3);
  const pos = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const col = new THREE.Color();
  const lightDir = new THREE.Vector3(0.55, 0.72, 0.82).normalize();
  let cursor = 0;

  const sampleInto = (
    mesh: THREE.Mesh,
    quota: number,
    fixedColor?: THREE.Color,
    worldTransform = false,
  ): void => {
    const sampler = new MeshSurfaceSampler(mesh).build();
    const hasVertexColor = Boolean(mesh.geometry.attributes.color);
    const matWorld = mesh.matrixWorld;
    const normalMat = new THREE.Matrix3().getNormalMatrix(matWorld);

    for (let i = 0; i < quota && cursor < totalCount; i++) {
      sampler.sample(pos, norm, hasVertexColor ? col : undefined);
      if (worldTransform) {
        pos.applyMatrix4(matWorld);
        norm.applyMatrix3(normalMat).normalize();
      }
      const p3 = cursor * 3;
      positions[p3] = pos.x;
      positions[p3 + 1] = pos.y;
      positions[p3 + 2] = pos.z;

      const shade = 0.55 + 0.55 * Math.max(0, norm.dot(lightDir));
      const base = fixedColor ?? col;
      colors[p3] = Math.min(1, base.r * shade);
      colors[p3 + 1] = Math.min(1, base.g * shade);
      colors[p3 + 2] = Math.min(1, base.b * shade);
      cursor += 1;
    }
  };

  sampleInto(rig.heroMesh, heroQuota, undefined, false);
  sampleInto(rig.capsuleMesh, capsuleQuota, new THREE.Color('#7ed1ba'), false);

  const halfComp = Math.floor(compQuota / 2);
  sampleInto(rig.companionMeshA, halfComp, undefined, true);
  sampleInto(rig.companionMeshB, compQuota - halfComp, undefined, true);

  return { positions, colors, count: cursor };
}

function drawEditorialPanelAndCallouts(
  ctx: CanvasRenderingContext2D,
  webglCanvas: HTMLCanvasElement | null,
  root: THREE.Group,
  camera: THREE.PerspectiveCamera,
): void {
  // 1. 深松綠底色（與黑死病簡報第 1 頁、第 7 頁完全一致）
  ctx.fillStyle = '#162620';
  ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

  // 右側顯微鏡景深微光暈
  const glow = ctx.createRadialGradient(1320, 540, 40, 1320, 540, 560);
  glow.addColorStop(0, 'rgba(126, 209, 186, 0.14)');
  glow.addColorStop(0.55, 'rgba(196, 166, 107, 0.07)');
  glow.addColorStop(1, 'rgba(22, 38, 32, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

  // 2. 合成即時 WebGL 3D 鼠疫桿菌渲染畫面
  if (webglCanvas && webglCanvas.width > 0 && webglCanvas.height > 0) {
    ctx.drawImage(webglCanvas, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
  }

  // 3. 左側簡明文字講解排版（呼應簡報原稿風格）
  ctx.fillStyle = '#c4a66b';
  ctx.font = `600 22px ${FONT_MONO}`;
  ctx.fillText('3D MICROBIOLOGY MODEL  ·  YERSINIA PESTIS', 92, 112);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = `700 62px ${FONT_DISPLAY}`;
  ctx.fillText('鼠疫桿菌 3D 結構展示', 92, 194);

  ctx.fillStyle = 'rgba(244, 241, 234, 0.66)';
  ctx.font = `500 26px ${FONT_DISPLAY}`;
  ctx.fillText('Yersinia pestis · 革蘭氏陰性短小球桿菌', 92, 246);

  const notes = [
    {
      accent: '#d87654',
      heading: '01｜球桿狀、無鞭毛',
      body: '長約 1–2 μm、寬 0.5–0.8 μm，不具鞭毛與運動性，顯微鏡下常呈單獨或成對短鏈排列。',
    },
    {
      accent: '#c85a44',
      heading: '02｜兩極濃染特徵（安全別針狀）',
      body: '特殊染色後兩端濃染、中央較淡，呈「安全別針」外觀為經典辨識特徵。',
    },
    {
      accent: '#7ed1ba',
      heading: '03｜F1 莢膜保護層（37°C 誘導）',
      body: '進入哺乳類體溫環境後於外圍形成凝膠狀莢膜，可減少宿主免疫細胞的吞噬清除。',
    },
    {
      accent: '#e5c176',
      heading: '04｜第三型分泌系統（T3SS 分子針）',
      body: '外膜表面分布微細針狀構造，接觸宿主細胞時直接注入毒力蛋白以抑制免疫反應。',
    },
  ];

  let y = 314;
  for (const item of notes) {
    ctx.fillStyle = 'rgba(244, 241, 234, 0.048)';
    drawRoundedRect(ctx, 92, y, 742, 134, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 241, 234, 0.1)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = item.accent;
    ctx.fillRect(92, y + 18, 5, 98);

    ctx.fillStyle = '#f4f1ea';
    ctx.font = `700 25px ${FONT_DISPLAY}`;
    ctx.fillText(item.heading, 118, y + 46);

    ctx.fillStyle = 'rgba(244, 241, 234, 0.78)';
    ctx.font = `400 21px ${FONT_DISPLAY}`;
    drawWrappedText(ctx, item.body, 118, y + 84, 692, 32);

    y += 154;
  }

  // 4. 即時 3D 投影跟隨之解剖結構指向標註線
  root.updateMatrixWorld(true);
  const worldPt = new THREE.Vector3();

  for (const callout of CALLOUTS) {
    worldPt.copy(callout.localPos).applyMatrix4(root.matrixWorld);
    const projected = worldPt.clone().project(camera);
    const sx = (projected.x * 0.5 + 0.5) * TARGET_WIDTH;
    const sy = (0.5 - projected.y * 0.5) * TARGET_HEIGHT;

    const elbowX = sx < callout.targetX ? callout.targetX - 36 : callout.targetX + 36;

    // 柔和折線引導
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(elbowX, callout.targetY);
    ctx.lineTo(callout.targetX - 10, callout.targetY);
    ctx.strokeStyle = callout.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // 錨定在 3D 結構上的發光定位點
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#162620';
    ctx.fill();
    ctx.strokeStyle = callout.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 標註文字
    ctx.textAlign = callout.align;
    ctx.fillStyle = callout.color;
    ctx.font = `700 22px ${FONT_DISPLAY}`;
    ctx.fillText(callout.label, callout.targetX, callout.targetY - 4);

    ctx.fillStyle = 'rgba(244, 241, 234, 0.76)';
    ctx.font = `400 17.5px ${FONT_DISPLAY}`;
    ctx.fillText(callout.sub, callout.targetX, callout.targetY + 22);
  }
  ctx.textAlign = 'left';

  // 5. 底部比例尺與操作提示
  const scaleX = 1120;
  const scaleY = 988;
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.7)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(scaleX, scaleY - 8);
  ctx.lineTo(scaleX, scaleY);
  ctx.lineTo(scaleX + 180, scaleY);
  ctx.lineTo(scaleX + 180, scaleY - 8);
  ctx.stroke();

  ctx.fillStyle = 'rgba(244, 241, 234, 0.72)';
  ctx.font = `500 19px ${FONT_MONO}`;
  ctx.fillText('≈ 0.5 μm', scaleX + 46, scaleY - 12);

  ctx.fillStyle = 'rgba(244, 241, 234, 0.45)';
  ctx.font = `400 19px ${FONT_DISPLAY}`;
  ctx.fillText('3D 結構重建示意（整合顯微形態、F1 莢膜與 T3SS 構造）', 92, 1022);

  ctx.textAlign = 'right';
  ctx.font = `500 19px ${FONT_MONO}`;
  ctx.fillText('右側拖曳 360° 旋轉 · P 暫停 · R 重置', TARGET_WIDTH - 76, 1022);
  ctx.textAlign = 'left';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): void {
  let line = '';
  let cy = y;
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, cy);
      line = ch;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line.length > 0) ctx.fillText(line, x, cy);
}

/**
 * 建立高還原度互動式 3D 鼠疫桿菌（Yersinia pestis）投影片樣本：
 * - 靜止時以即時三點打光 Three.js WebGL 渲染真實 3D 菌體＋動態跟隨標註線＋左側講解
 * - 進退場時以 MeshSurfaceSampler 28,000 個真實 3D 表面點雲無縫接入共用 WebGL 粒子池
 */
export function createYersiniaPestisSample(_slide: SlideDescriptor): ParticleSampleData {
  const rig = buildYersiniaPestisRig();
  rig.root.position.copy(MODEL_OFFSET);

  const baseCloud = sampleYersiniaPointCloud(rig, SURFACE_POINT_COUNT);
  const worldPositions = new Float32Array(baseCloud.positions.length);
  const worldColors = new Float32Array(baseCloud.colors);
  const pointCloud: PointCloudData = {
    positions: worldPositions,
    colors: worldColors,
    count: baseCloud.count,
  };

  // 與主粒子引擎 100% 一致的 16:9 透視相機
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV_DEG, ASPECT, 0.1, 20);
  camera.position.set(0, 0, CAM_Z);
  camera.lookAt(0, 0, 0);

  // 三點顯微攝影棚打光（暖主光 + 青綠邊緣輪廓光 + 柔和底光）
  const ambient = new THREE.AmbientLight('#c7d4cc', 0.85);
  const keyLight = new THREE.DirectionalLight('#fff2dc', 2.1);
  keyLight.position.set(2.4, 2.8, 3.2);
  const rimLight = new THREE.DirectionalLight('#7ed1ba', 1.65);
  rimLight.position.set(-2.5, 1.2, -1.8);
  const warmFill = new THREE.PointLight('#d87654', 1.2, 8);
  warmFill.position.set(1.2, -1.6, 1.6);
  scene.add(ambient, keyLight, rimLight, warmFill, rig.root);

  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = TARGET_WIDTH;
  displayCanvas.height = TARGET_HEIGHT;
  const displayCtx = displayCanvas.getContext('2d');

  const euler = new THREE.Euler(0.24, -0.42, -0.34, 'YXZ');
  const quat = new THREE.Quaternion();

  const syncPointCloudFromPose = (): void => {
    rig.root.rotation.copy(euler);
    rig.root.updateMatrixWorld(true);
    quat.setFromEuler(euler);
    const qx = quat.x;
    const qy = quat.y;
    const qz = quat.z;
    const qw = quat.w;
    const src = baseCloud.positions;
    const ox = MODEL_OFFSET.x;
    const oy = MODEL_OFFSET.y;
    const oz = MODEL_OFFSET.z;

    for (let i = 0; i < baseCloud.count; i++) {
      const p3 = i * 3;
      const x = src[p3];
      const y = src[p3 + 1];
      const z = src[p3 + 2];

      const ix = qw * x + qy * z - qz * y;
      const iy = qw * y + qz * x - qx * z;
      const iz = qw * z + qx * y - qy * x;
      const iw = -qx * x - qy * y - qz * z;

      worldPositions[p3] = ix * qw + iw * -qx + iy * -qz - iz * -qy + ox;
      worldPositions[p3 + 1] = iy * qw + iw * -qy + iz * -qx - ix * -qz + oy;
      worldPositions[p3 + 2] = iz * qw + iw * -qz + ix * -qy - iy * -qx + oz;
    }
  };

  let liveRenderer: THREE.WebGLRenderer | null = null;

  const ensureRenderer = (): THREE.WebGLRenderer | null => {
    if (liveRenderer) return liveRenderer;
    try {
      const r = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      r.setClearColor(0x000000, 0);
      r.setPixelRatio(1);
      r.setSize(TARGET_WIDTH, TARGET_HEIGHT, false);
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.08;
      liveRenderer = r;
      return r;
    } catch {
      return null;
    }
  };

  const disposeLiveRenderer = (): void => {
    if (liveRenderer) {
      liveRenderer.dispose();
      liveRenderer.forceContextLoss?.();
      liveRenderer = null;
    }
  };

  const renderCompositeFrame = (): void => {
    syncPointCloudFromPose();
    const r = ensureRenderer();
    if (r) {
      r.render(scene, camera);
    }
    if (displayCtx) {
      drawEditorialPanelAndCallouts(displayCtx, r ? r.domElement : null, rig.root, camera);
    }
  };

  // 預載瞬間繪製一張高解析度靜態首幀後即刻釋放臨時 WebGL Context，平時不佔 GPU Context 配額
  renderCompositeFrame();
  disposeLiveRenderer();

  const texture = new THREE.CanvasTexture(displayCanvas);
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
      euler.y += dt * 0.36;
      euler.x = 0.22 + Math.sin(now * 0.00055) * 0.1;
    }

    renderCompositeFrame();
    rafId = requestAnimationFrame(tick);
  };

  const onPointerDown = (e: PointerEvent): void => {
    const rect = displayCanvas.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.44) return;
    dragging = true;
    draggedMoved = false;
    lastX = e.clientX;
    lastY = e.clientY;
    displayCanvas.setPointerCapture?.(e.pointerId);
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
    displayCanvas.releasePointerCapture?.(e.pointerId);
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
    dominantBgColor: { r: 22 / 255, g: 38 / 255, b: 32 / 255 },
    aspectRatio: ASPECT,
    sourceWidth: TARGET_WIDTH,
    sourceHeight: TARGET_HEIGHT,
    previewElement: displayCanvas,
    dispose: () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      mounted = false;
      disposeLiveRenderer();
      rig.dispose();
      texture.dispose();
    },
  };

  const liveController: LiveSlideController = {
    mount: (containerEl) => {
      displayCanvas.className = 'slide-visual';
      containerEl.replaceChildren(displayCanvas);

      displayCanvas.addEventListener('pointerdown', onPointerDown);
      displayCanvas.addEventListener('pointermove', onPointerMove);
      displayCanvas.addEventListener('pointerup', onPointerUp);
      displayCanvas.addEventListener('pointercancel', onPointerUp);
      displayCanvas.addEventListener('click', onClick);

      mounted = true;
      paused = false;
      lastTs = performance.now();
      renderCompositeFrame();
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
      displayCanvas.removeEventListener('pointerdown', onPointerDown);
      displayCanvas.removeEventListener('pointermove', onPointerMove);
      displayCanvas.removeEventListener('pointerup', onPointerUp);
      displayCanvas.removeEventListener('pointercancel', onPointerUp);
      displayCanvas.removeEventListener('click', onClick);
      disposeLiveRenderer();
    },
    togglePause: () => {
      paused = !paused;
      return paused;
    },
    restart: () => {
      euler.set(0.24, -0.42, -0.34);
      paused = false;
    },
    captureLiveFrame: () => {
      renderCompositeFrame();
      texture.needsUpdate = true;
    },
  };

  sampleData.liveController = liveController;
  return sampleData;
}
