import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const WIDTH = 3.65;
const DEPTH = 2.82;
const layers = [
  { y: -1.2, width: WIDTH, depth: DEPTH, height: 0.23, finish: 'base' },
  { y: -0.60, width: 3.54, depth: 2.74, height: 0.14, finish: 'sink' },
  { y: -0.04, width: 3.48, depth: 2.68, height: 0.14, finish: 'amber' },
  { y: 0.51, width: 3.52, depth: 2.7, height: 0.12, finish: 'board' },
  { y: 1.15, width: WIDTH, depth: DEPTH, height: 0.22, finish: 'cover' },
];

// 4 seamless scroll environments: Obsidian -> Cobalt Blueprint -> Titanium Studio -> Thermal Audit
const MOODS = [
  { fog: new THREE.Color(0x0d0e0c), key: new THREE.Color(0xfff5e5), rim: new THREE.Color(0xb8cff2), keyInt: 2.3, rimInt: 2.0, amberInt: 3.0 },
  { fog: new THREE.Color(0x0a1017), key: new THREE.Color(0xedf4ff), rim: new THREE.Color(0x6ea8ff), keyInt: 2.45, rimInt: 2.7, amberInt: 3.7 },
  { fog: new THREE.Color(0x101318), key: new THREE.Color(0xf4f7ff), rim: new THREE.Color(0x9bc4ff), keyInt: 2.6, rimInt: 2.5, amberInt: 3.1 },
  { fog: new THREE.Color(0x140f0c), key: new THREE.Color(0xffe7ca), rim: new THREE.Color(0xd7bfa6), keyInt: 2.55, rimInt: 1.95, amberInt: 4.3 },
];

const WATERFALL_BARS = [
  { x: -1.20, base: 0.0, height: 1.18, color: 0xe6e5de, emissive: 0x000000, emissiveInt: 0, label: 'Sales' },
  { x: -0.72, base: 0.94, height: 0.24, color: 0x8a8f96, emissive: 0x000000, emissiveInt: 0, label: 'Refunds' },
  { x: -0.24, base: 0.84, height: 0.10, color: 0x62666b, emissive: 0x000000, emissiveInt: 0, label: 'Fees' },
  { x: 0.24, base: 0.0, height: 0.84, color: 0x8cc9a0, emissive: 0x26633a, emissiveInt: 0.48, label: 'Expected' },
  { x: 0.72, base: 0.0, height: 0.68, color: 0xbac0c8, emissive: 0x000000, emissiveInt: 0, label: 'Reported' },
  { x: 1.20, base: 0.68, height: 0.19, color: 0xff8032, emissive: 0xff5a08, emissiveInt: 2.2, label: 'Gap' },
];

const clamp01 = v => Math.max(0, Math.min(1, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, tgt, lambda, dt) => cur + (tgt - cur) * (1 - Math.exp(-lambda * dt));

function roundedRectangle(width, depth, radius) {
  const x = width / 2, z = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + radius, -z);
  shape.lineTo(x - radius, -z);
  shape.quadraticCurveTo(x, -z, x, -z + radius);
  shape.lineTo(x, z - radius);
  shape.quadraticCurveTo(x, z, x - radius, z);
  shape.lineTo(-x + radius, z);
  shape.quadraticCurveTo(-x, z, -x, z - radius);
  shape.lineTo(-x, -z + radius);
  shape.quadraticCurveTo(-x, -z, -x + radius, -z);
  return shape;
}

function makeGlowSpriteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 206, 145, 0.96)');
  g.addColorStop(0.28, 'rgba(255, 126, 36, 0.58)');
  g.addColorStop(0.65, 'rgba(255, 92, 12, 0.15)');
  g.addColorStop(1, 'rgba(255, 92, 12, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Draw the faceplate artwork once and map it onto the top machined housing.
function makeFaceplate() {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 958;
  const c = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  c.beginPath();
  c.roundRect(0, 0, w, h, 54);
  c.clip();
  const shade = c.createLinearGradient(40, 0, w, h);
  shade.addColorStop(0, '#4a4c50');
  shade.addColorStop(0.4, '#3e4044');
  shade.addColorStop(0.66, '#323438');
  shade.addColorStop(1, '#46484d');
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  let seed = 15431;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 2600; i++) {
    const x = rand() * w, y = rand() * h;
    c.fillStyle = rand() > 0.48 ? 'rgba(246,246,244,.045)' : 'rgba(0,0,0,.075)';
    c.fillRect(x, y, 22 + rand() * 280, .6 + rand());
  }
  function stroke(points, color, weight = 2) {
    c.beginPath();
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.stroke();
  }
  for (const [inset, color, thickness] of [[15, '#989a9c', 2], [24, '#17181a', 4], [31, '#6f7173', 2], [60, '#292b2d', 2]]) {
    c.beginPath();
    c.roundRect(inset, inset, w - inset * 2, h - inset * 2, 46 - inset / 2);
    c.strokeStyle = color;
    c.lineWidth = thickness;
    c.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const offset = i * 9;
    const points = [[104, 136 + offset], [276 + offset * .12, 136 + offset],
      [408 + offset * .12, 268 + offset], [700 + offset * .6, 268 + offset],
      [836 + offset * .6, 132 + offset], [1131, 132 + offset]];
    stroke(points, '#202123', 4);
    stroke(points.map(([x, y]) => [x, y + 2.4]), '#646567', 1.7);
  }
  for (let i = 0; i < 13; i++) {
    const offset = i * 9;
    stroke([[102, 687 + offset], [224 + offset * .5, 687 + offset],
      [303 + offset * .5, 766 + offset], [666, 766 + offset]], '#222427', 4);
    stroke([[102, 690 + offset], [223 + offset * .5, 690 + offset],
      [302 + offset * .5, 769 + offset], [666, 769 + offset]], '#595b5c', 1.4);
  }
  c.fillStyle = '#d4d4ce';
  c.font = 'bold 108px Arial,sans-serif';
  c.fillText('SF—01', 107, 593);
  c.font = 'bold 23px monospace';
  c.fillStyle = '#aeb0af';
  c.fillText('SETTLEFORM   /   RECONCILIATION CORE', 112, 637);
  c.fillStyle = '#ef7c29';
  c.fillRect(110, 468, 56, 8);
  c.fillStyle = '#b9bab6';
  c.font = '18px monospace';
  c.fillText('ASSEMBLY  ·  REV.03', 788, 808);
  for (let i = 0; i < 44; i++) {
    c.fillRect(787 + i * 6, 833, 1 + Math.floor(rand() * 3), 26);
  }
  for (let i = 0; i < 13; i++) {
    stroke([[919 + i * 12, 573], [949 + i * 12, 543]], '#797b7b', 3);
  }
  return canvas;
}

function createAssembly(faceCanvas) {
  const assembly = new THREE.Group();
  const plates = [];
  let amberGlowMat = null;
  let busTracesMesh = null;
  const busTraceCount = 38;
  const metal = (color, roughness, metalness = .88, envMapIntensity = 1.1) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity });
  const mats = {
    shell: new THREE.MeshStandardMaterial({
      color: 0x565a60, roughness: .22, metalness: .88, envMapIntensity: 1.3,
    }),
    base: metal(0x45484b, .3),
    sink: metal(0x25282b, .38),
    board: metal(0x313437, .36),
    silver: new THREE.MeshStandardMaterial({
      color: 0xb4b5b2, roughness: .18, metalness: .95, envMapIntensity: 1.4,
    }),
    dark: metal(0x1e2022, .42),
    etch: metal(0x666965, .29),
    copper: metal(0xa4693f, .32),
    amber: new THREE.MeshStandardMaterial({
      color: 0xef4e03, metalness: .32, roughness: .2,
      emissive: 0xff4c00, emissiveIntensity: 1.1, envMapIntensity: 1.25,
    }),
    filament: new THREE.MeshStandardMaterial({
      color: 0xff9d32, emissive: 0xff6e0a, emissiveIntensity: 2.0, roughness: .26, toneMapped: false,
    }),
    trace: new THREE.MeshStandardMaterial({
      color: 0xff8c28, emissive: 0xff5e00, emissiveIntensity: 1.4, roughness: .24, metalness: .4,
    }),
  };
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 4;
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTexture, metalness: .62, roughness: .36,
    alphaTest: .45, transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  function slab(parent, w, d, h, y, mat, bevel = .027, radius = .18) {
    const shape = roundedRectangle(w - 2 * bevel, d - 2 * bevel, radius);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(.001, h - 2 * bevel),
      bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: bevel,
      bevelThickness: bevel, curveSegments: 6,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.y = y - h / 2 + bevel;
    parent.add(mesh);
  }

  function instances(parent, geo, mat, transforms, castShadow = false) {
    const object = new THREE.InstancedMesh(geo, mat, transforms.length);
    object.castShadow = castShadow;
    object.receiveShadow = true;
    const dummy = new THREE.Object3D();
    transforms.forEach(([x, y, z, sx = 1, sy = 1, sz = 1, angle = 0], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      object.setMatrixAt(i, dummy.matrix);
    });
    parent.add(object);
    return object;
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  const hex = new THREE.CylinderGeometry(1, 1, 1, 6);
  function screwPattern(parent, w, d, y) {
    const positions = [-1, 1].flatMap(i => [-1, 1].map(j => [i * (w / 2 - .21), j * (d / 2 - .21)]));
    instances(parent, cylinder, mats.dark, positions.map(([x, z]) => [x, y + .003, z, .091, .018, .091]));
    instances(parent, cylinder, mats.silver, positions.map(([x, z]) => [x, y + .017, z, .066, .018, .066]));
    instances(parent, hex, mats.dark, positions.map(([x, z]) => [x, y + .029, z, .028, .006, .028]));
  }

  layers.forEach(({ y, width: w, depth: d, height: h, finish }, index) => {
    const part = new THREE.Group();
    assembly.add(part);
    part.position.y = y;
    plates.push(part);
    if (finish === 'cover') {
      slab(part, w, d, h, 0, mats.shell, .046);
      slab(part, w - .038, d - .038, .035, -h / 2 - .01, mats.silver, .009);
      slab(part, w - .19, d - .19, .071, -h / 2 - .055, mats.dark, .014);
      const artwork = new THREE.Mesh(new THREE.PlaneGeometry(w - .105, d - .105), faceMat);
      artwork.rotation.x = -Math.PI / 2;
      artwork.position.y = h / 2 + .0018;
      part.add(artwork);
      screwPattern(part, w, d, h / 2);
    } else if (finish === 'amber') {
      slab(part, w, d, h, 0, mats.amber, .038);
      slab(part, w + .018, d + .018, .024, -.015, mats.filament, .008);
      slab(part, w - .28, d - .28, .035, h / 2, mats.copper, .014);
      const halo = document.createElement('canvas');
      halo.width = 512;
      halo.height = 420;
      const g = halo.getContext('2d');
      g.shadowColor = '#ff7214';
      g.shadowBlur = 32;
      g.strokeStyle = '#ff8a24';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(48, 42, 416, 336, 24);
      g.stroke();
      const glowTexture = new THREE.CanvasTexture(halo);
      glowTexture.colorSpace = THREE.SRGBColorSpace;
      amberGlowMat = new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, opacity: .88,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.32, d * 1.34), amberGlowMat);
      glow.rotation.x = -Math.PI / 2;
      part.add(glow);
      const paths = [];
      for (let i = 0; i < busTraceCount; i++) {
        paths.push([i * .082 - 1.52, h / 2 + .025, 0, .013, .009, d - .53]);
      }
      busTracesMesh = instances(part, box, mats.trace, paths);
    } else if (finish === 'board') {
      slab(part, w, d, h, 0, mats.board);
      slab(part, w + .006, d + .006, .014, -.015, mats.etch, .004);
      const pins = [];
      for (let i = 0; i < 32; i++) {
        const x = (i - 15.5) * .085;
        pins.push([x, h / 2 + .007, d / 2 - .17, .043, .017, .24],
          [x, h / 2 + .007, -d / 2 + .17, .043, .017, .24]);
      }
      instances(part, box, mats.copper, pins);
      screwPattern(part, w, d, h / 2);
    } else if (finish === 'sink') {
      slab(part, w, d, h, 0, mats.sink);
      const fins = [];
      for (let i = 0; i < 32; i++) {
        fins.push([(i - 15.5) * .097, .109, 0, .04, .12, d - .25]);
      }
      instances(part, box, mats.etch, fins);
      slab(part, w - .08, d - .08, .043, -.087, mats.silver, .012);
    } else {
      slab(part, w, d, h, 0, mats.base, .06);
      slab(part, w - .15, d - .15, .066, h / 2, mats.dark, .017);
      slab(part, w - .24, d - .24, .033, h / 2 + .042, mats.sink, .011);
      slab(part, w - .16, d - .16, .06, -h / 2 - .018, mats.dark, .02);
      screwPattern(part, w, d, h / 2 + .05);
    }
    if (index < layers.length - 1 && finish !== 'amber') {
      const pins = [-1, 1].flatMap(x => [-1, 1].map(z =>
        [x * (w / 2 - .31), h / 2 + .139, z * (d / 2 - .29), .043, .25, .043]));
      instances(part, cylinder, mats.silver, pins);
    }
  });
  return { assembly, plates, mats, amberGlowMat, busTracesMesh, busTraceCount, busDepth: DEPTH - .53 };
}

function createEnvironmentStage() {
  const stage = new THREE.Group();
  const glowSpriteTex = makeGlowSpriteTexture();

  // Calibrated spatial telemetry rings orbiting the ledger core
  const ringMatOuter = new THREE.LineBasicMaterial({ color: 0x67707e, transparent: true, opacity: .36 });
  const ringMatAmber = new THREE.LineBasicMaterial({ color: 0xff8235, transparent: true, opacity: .64 });
  function makeCircleLoop(radius, segments, mat) {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }
  const outerRing = makeCircleLoop(3.05, 80, ringMatOuter);
  outerRing.rotation.x = .08;
  const innerRing = makeCircleLoop(2.58, 64, ringMatAmber);
  innerRing.rotation.z = -.06;
  stage.add(outerRing, innerRing);

  // 3D transaction flow conduits + instanced luminous capsules
  const conduitCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.3, .95, -1.2),
      new THREE.Vector3(-1.8, .32, -0.35),
      new THREE.Vector3(0, -.04, .4),
      new THREE.Vector3(1.85, -.38, -.1),
      new THREE.Vector3(3.35, -.85, -1.1),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.1, -.65, 1.3),
      new THREE.Vector3(-1.55, -.18, .9),
      new THREE.Vector3(.15, -.02, -.25),
      new THREE.Vector3(1.75, .28, -.95),
      new THREE.Vector3(3.2, .75, -1.45),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -.04, 2.55),
      new THREE.Vector3(2.45, .14, .4),
      new THREE.Vector3(.2, .25, -2.45),
      new THREE.Vector3(-2.45, .08, -.2),
    ], true),
  ];
  const conduitMats = conduitCurves.map((_, idx) => new THREE.MeshBasicMaterial({
    color: idx === 2 ? 0xff8234 : 0x8ea7c9,
    transparent: true,
    opacity: idx === 2 ? .34 : .22,
  }));
  conduitCurves.forEach((curve, idx) => {
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .012, 6, idx === 2), conduitMats[idx]);
    stage.add(tube);
  });

  const packetGeo = new THREE.CapsuleGeometry(.028, .13, 3, 6);
  packetGeo.rotateX(Math.PI / 2);
  const packetMat = new THREE.MeshStandardMaterial({
    color: 0xffa65e,
    emissive: 0xff6e12,
    emissiveIntensity: 2.0,
    roughness: .2,
    metalness: .25,
    toneMapped: false,
  });
  const packetCount = 24;
  const packets = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
  stage.add(packets);

  // Ambiguity Guard beacon + soft additive volumetric halo
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffaa62,
    emissive: 0xff6608,
    emissiveIntensity: 2.35,
    roughness: .18,
    metalness: .3,
    toneMapped: false,
  });
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.13, 0), beaconMat);
  const beaconHaloMat = new THREE.SpriteMaterial({
    map: glowSpriteTex,
    color: 0xff7b24,
    transparent: true,
    opacity: .72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const beaconHalo = new THREE.Sprite(beaconHaloMat);
  beaconHalo.scale.set(1.15, 1.15, 1);
  beacon.add(beaconHalo);
  stage.add(beacon);

  // 3D Settlement Waterfall Bridge emerging in Audit chapter
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 1.15, -.55);
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(3.15, .07, .72),
    new THREE.MeshStandardMaterial({ color: 0x26282a, metalness: .82, roughness: .35 })
  );
  bridgeGroup.add(plinth);
  const barMeshes = WATERFALL_BARS.map(bar => {
    const mat = new THREE.MeshStandardMaterial({
      color: bar.color,
      emissive: bar.emissive,
      emissiveIntensity: bar.emissiveInt,
      metalness: .52,
      roughness: .28,
      toneMapped: bar.label !== 'Gap',
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.34, 1, .34), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bridgeGroup.add(mesh);
    return { mesh, spec: bar };
  });
  const gapHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSpriteTex,
    color: 0xff7824,
    transparent: true,
    opacity: .7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));
  gapHalo.position.set(1.20, .82, 0);
  gapHalo.scale.set(1.1, 1.1, 1);
  bridgeGroup.add(gapHalo);
  stage.add(bridgeGroup);

  // Deep Z-space parallax micro-shards
  const shardGeo = new THREE.BoxGeometry(.11, .035, .18);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x5d636b,
    metalness: .74,
    roughness: .34,
    transparent: true,
    opacity: .68,
  });
  const shardCount = 64;
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  const shardSeeds = [];
  let s = 42197;
  const nextRand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < shardCount; i++) {
    const x = (nextRand() - .5) * 20;
    const y = (nextRand() - .5) * 12;
    const z = -2.8 - nextRand() * 14;
    const scale = .45 + nextRand() * .95;
    const rot = nextRand() * Math.PI * 2;
    const speed = .4 + nextRand() * .9;
    shardSeeds.push({ x, y, z, scale, rot, speed });
  }
  stage.add(shards);

  // Subtle spatial horizon datum plane fading smoothly into scene fog
  const datum = new THREE.GridHelper(34, 34, 0x353732, 0x1d1f1c);
  datum.position.y = -2.85;
  stage.add(datum);

  // Monumental deep-Z 3D chapter watermark planes (real parallax behind the core)
  const wordLabels = ['SETTLEFORM', 'WORKFLOW', 'ENGINE', 'AUDIT'];
  const wordPlanes = wordLabels.map(word => {
    const wc = document.createElement('canvas');
    wc.width = 1600;
    wc.height = 360;
    const g = wc.getContext('2d');
    g.clearRect(0, 0, wc.width, wc.height);
    g.fillStyle = 'rgba(242, 241, 236, 0.065)';
    g.font = '700 220px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(word, wc.width / 2, wc.height / 2);
    const tex = new THREE.CanvasTexture(wc);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: word === 'SETTLEFORM' ? 1 : 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 3.0), mat);
    mesh.position.set(0, .15, -4.6);
    stage.add(mesh);
    return { mesh, mat, tex };
  });

  return {
    stage, glowSpriteTex, outerRing, innerRing, ringMatOuter, ringMatAmber,
    conduitCurves, conduitMats, packets, packetCount, beacon, beaconHaloMat,
    bridgeGroup, barMeshes, gapHalo, shards, shardSeeds, datum, wordPlanes,
  };
}

// Canvas2D retains layer ordering, scroll explosion, parallax shards, and audit bars when WebGL2 is absent.
function fallback(canvas, face, pose) {
  const c = canvas.getContext('2d');
  if (!c) return () => {};
  const finishes = {
    base: ['#919496', '#2c2e31', '#565a60'], sink: ['#66696a', '#202225', '#393d40'],
    amber: ['#ffab41', '#fa6908', '#ff8515'], board: ['#646667', '#242729', '#44484a'],
    cover: ['#85898b', '#3e4043', '#5a5c60'],
  };
  return (width, height, scale) => {
    const pixelsWide = Math.round(width * scale), pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    const unit = Math.min(width / 6.2, height / 5.4);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, width, height);

    c.fillStyle = 'rgba(174, 175, 167, 0.2)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 197 + 70) % width);
      const sy = ((i * 113 + 90 - pose.scroll * 140 * (0.3 + (i % 3) * 0.25)) % height + height) % height;
      c.fillRect(sx, sy, 4, 2);
    }

    const angle = .61 + pose.yaw;
    const ax = Math.cos(angle) * unit, ay = Math.sin(angle) * unit * .45;
    const bx = -Math.sin(angle) * unit, by = Math.cos(angle) * unit * .45;
    const isWide = width > 860;
    const px = isWide ? width * (.5 + pose.shiftX * .22) : width * .5;
    const py = isWide ? height * .52 + unit * pose.bob : Math.min(height * .68, 520) + unit * pose.bob;

    function faceAt(w, d, elev, color, stroke) {
      c.save();
      c.transform(ax, ay, bx, by, px, py - elev * unit * .92);
      c.beginPath();
      c.roundRect(-w / 2, -d / 2, w, d, .16);
      c.fillStyle = color;
      c.fill();
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = .012;
        c.stroke();
      }
      c.restore();
    }

    layers.forEach((layer, i) => {
      const { width: w, depth: d, height: h, finish } = layer;
      const y = layer.y + (i - 2) * pose.gap;
      const colors = finishes[finish];
      if (finish === 'amber') {
        c.shadowColor = 'rgba(255,110,10,.45)';
        c.shadowBlur = unit * .16;
      }
      for (let step = 0; step < 8; step++) {
        faceAt(w, d, y - h / 2 + h * step / 8, step === 0 ? colors[0] : colors[1]);
      }
      c.shadowBlur = 0;
      faceAt(w, d, y + h / 2, colors[2], colors[0]);
      c.save();
      c.transform(ax, ay, bx, by, px, py - (y + h / 2 + .006) * unit * .92);
      if (finish === 'cover') {
        c.drawImage(face, -w / 2 + .05, -d / 2 + .05, w - .1, d - .1);
      } else {
        c.fillStyle = finish === 'amber' ? '#ffbe57' : '#8a8c8b';
        for (let k = -15; k <= 15; k++) {
          c.fillRect(k * .095, -d / 2 + .12, .015, d - .24);
        }
      }
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        c.fillStyle = '#969898';
        c.beginPath(); c.arc(x * (w / 2 - .2), z * (d / 2 - .2), .062, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#232423';
        c.beginPath(); c.arc(x * (w / 2 - .2), z * (d / 2 - .2), .024, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    });
  };
}

export function initScene(container, { onFrameTelemetry } = {}) {
  if (!container) return { dispose() {}, setPaused() {}, setPreset() {}, focusLayer() {}, nudgeTrackball() {}, resetTrackball() {} };
  const face = makeFaceplate();
  let canvas = document.createElement('canvas');
  function attachCanvas() {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Interactive three-dimensional Settleform reconciliation core with five machined layers, orbital transaction streams, and settlement waterfall pillars.');
    canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
    container.appendChild(canvas);
  }

  const pose = { yaw: 0, bob: 0, gap: .06, shiftX: 1, scroll: 0 };
  let renderer, composer, bloomPass, outputPass, scene, camera, renderTarget, hardware, envStage, drawFallback;
  let keyLight, rimLight, amberBounce, studioOrbLight, fog;

  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!context) throw new Error('WebGL2 unavailable');
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false, antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x0d0e0c, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    scene = new THREE.Scene();
    fog = new THREE.FogExp2(0x0d0e0c, 0.042);
    scene.fog = fog;
    scene.background = fog.color;

    const environment = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    renderTarget = pmrem.fromScene(environment, 0, .1, 100, { size: 128 });
    scene.environment = renderTarget.texture;
    scene.environmentIntensity = .94;
    pmrem.dispose();
    environment.dispose();

    camera = new THREE.PerspectiveCamera(27, 1.5, .1, 80);
    camera.position.set(5.6, 4.7, 10.6);

    hardware = createAssembly(face);
    envStage = createEnvironmentStage();
    scene.add(hardware.assembly, envStage.stage);

    keyLight = new THREE.DirectionalLight(0xfff5e5, 2.3);
    keyLight.position.set(-3, 7, 3);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    Object.assign(keyLight.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
    keyLight.shadow.camera.updateProjectionMatrix();
    keyLight.shadow.normalBias = .009;
    keyLight.shadow.bias = -.00025;

    rimLight = new THREE.DirectionalLight(0xb8cff2, 2.0);
    rimLight.position.set(5, 3, -4);

    amberBounce = new THREE.PointLight(0xff720e, 3.0, 7.2, 1.7);
    amberBounce.position.set(-1.1, .13, 1.52);

    studioOrbLight = new THREE.PointLight(0x9fc2ff, 1.4, 9, 1.6);
    studioOrbLight.position.set(3.2, 2.2, 3.0);

    scene.add(keyLight, rimLight, amberBounce, studioOrbLight);

    const renderTargetBloom = new THREE.WebGLRenderTarget(800, 600, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    composer = new EffectComposer(renderer, renderTargetBloom);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(400, 300), 0.36, 0.55, 0.85);
    outputPass = new OutputPass();
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    container.dataset.renderer = 'webgl';
  } catch {
    composer?.dispose();
    composer = null;
    renderer?.dispose();
    renderer = null;
    canvas = document.createElement('canvas');
    drawFallback = fallback(canvas, face, pose);
    container.dataset.renderer = 'canvas2d';
  }

  attachCanvas();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pixelScale = Math.min(window.devicePixelRatio || 1, 1.5);
  let width = 0, height = 0, frame = 0, visible = true, stopped = false;
  let scrollRaw = 0, scrollSmooth = 0, targetYaw = 0, yaw = 0, targetPitch = 0, pitch = 0;
  let trackballYaw = 0, trackballPitch = 0, dragYaw = 0, dragPitch = 0, dragActive = false, dragStartX = 0, dragStartY = 0;
  let paused = false, preset = 'auto', activeLayer = -1;
  let elapsed = 0, lastNow = 0;
  const layerOffsets = layers.map(() => 0);

  // Pre-allocated scratch objects for zero-GC 60/120fps frames
  const dummy = new THREE.Object3D();
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const camTargetPos = new THREE.Vector3();
  const camTargetLook = new THREE.Vector3();
  const tmpFog = new THREE.Color();
  const tmpKey = new THREE.Color();
  const tmpRim = new THREE.Color();

  function targetProgress() {
    if (preset === 'core') return 0.0;
    if (preset === 'explode') return 0.36;
    if (preset === 'engine') return 0.68;
    if (preset === 'audit') return 0.98;
    return scrollRaw;
  }

  function draw(time, dt) {
    const isStatic = motion.matches || paused;
    const t = motion.matches ? 0 : time * .001;
    const tgtP = targetProgress();
    scrollSmooth = motion.matches ? tgtP : paused ? scrollSmooth : damp(scrollSmooth, tgtP, 9.5, dt);

    const totalTargetYaw = targetYaw + dragYaw + trackballYaw;
    const totalTargetPitch = targetPitch + dragPitch + trackballPitch;
    yaw = motion.matches ? 0 : paused ? yaw : damp(yaw, totalTargetYaw, 8.0, dt);
    pitch = motion.matches ? 0 : paused ? pitch : damp(pitch, totalTargetPitch, 8.0, dt);
    if (!dragActive && !isStatic) {
      dragYaw = damp(dragYaw, 0, 3.0, dt);
      dragPitch = damp(dragPitch, 0, 3.0, dt);
    }

    const p = scrollSmooth;
    pose.scroll = p;

    // 4-stage horizontal & rotation choreography:
    // 0.00 Overview (Right) -> 0.34 Workflow Exploded (Left) -> 0.68 Engine Studio (Center-Right) -> 1.00 Audit Bridge (Right)
    const toWorkflow = smoothstep(0.08, 0.34, p);
    const toEngine = smoothstep(0.42, 0.68, p);
    const toAudit = smoothstep(0.76, 0.96, p);

    const shiftX = lerp(1, -1, toWorkflow) * (1 - toEngine) + lerp(0.55, 1, toAudit) * toEngine;
    pose.shiftX = shiftX;

    const workflowPeak = Math.sin(clamp01((p - 0.06) / 0.56) * Math.PI);
    const engineSpin = Math.sin(clamp01((p - 0.40) / 0.45) * Math.PI);
    const explodeAmt = motion.matches
      ? .08
      : .085 + Math.sin(t * 1.1) * .015 + workflowPeak * .38 + engineSpin * .10 + (preset === 'explode' ? .14 : 0);
    pose.gap = explodeAmt;
    pose.yaw = motion.matches
      ? -.06
      : -.10 + Math.sin(t * .55) * .14 + Math.sin(t * .27) * .05 + yaw + p * .62 + toEngine * .45;
    pose.bob = motion.matches ? 0 : Math.sin(t * 1.15) * .065;

    if (renderer) {
      const isWide = width > 860;
      const m0 = MOODS[0], m1 = MOODS[1], m2 = MOODS[2], m3 = MOODS[3];
      tmpFog.copy(m0.fog).lerp(m1.fog, toWorkflow).lerp(m2.fog, toEngine).lerp(m3.fog, toAudit);
      fog.color.copy(tmpFog);
      tmpKey.copy(m0.key).lerp(m1.key, toWorkflow).lerp(m2.key, toEngine).lerp(m3.key, toAudit);
      keyLight.color.copy(tmpKey);
      tmpRim.copy(m0.rim).lerp(m1.rim, toWorkflow).lerp(m2.rim, toEngine).lerp(m3.rim, toAudit);
      rimLight.color.copy(tmpRim);

      keyLight.intensity = lerp(lerp(lerp(m0.keyInt, m1.keyInt, toWorkflow), m2.keyInt, toEngine), m3.keyInt, toAudit);
      rimLight.intensity = lerp(lerp(lerp(m0.rimInt, m1.rimInt, toWorkflow), m2.rimInt, toEngine), m3.rimInt, toAudit);
      const pulse = motion.matches ? 0 : Math.sin(t * 2.2) * .32;
      amberBounce.intensity = lerp(lerp(lerp(m0.amberInt, m1.amberInt, toWorkflow), m2.amberInt, toEngine), m3.amberInt, toAudit) + pulse;

      // Orbit studio specular light slowly so brushed bevels shimmer like aerospace hardware
      studioOrbLight.position.set(Math.cos(t * .65 + p * 3) * 4.2, 2.2 + Math.sin(t * .5) * .6, Math.sin(t * .65 + p * 3) * 4.2);

      const coreX = isWide ? shiftX * 2.18 : 0;
      const coreY = isWide ? lerp(.25, .15, toWorkflow) - toEngine * .3 - toAudit * .48 : -.95;
      hardware.assembly.position.set(coreX, coreY + pose.bob, 0);
      hardware.assembly.rotation.y = pose.yaw + (toWorkflow * -.24) + (toAudit * .22);
      hardware.assembly.rotation.x = pitch * .65 + engineSpin * .18 + (motion.matches ? 0 : .025 + Math.cos(t * .65) * .035);
      hardware.assembly.rotation.z = motion.matches ? 0 : Math.sin(t * .72) * .024 + engineSpin * .04;

      hardware.plates.forEach((plate, i) => {
        const targetBoost = i === activeLayer ? .16 : 0;
        layerOffsets[i] = motion.matches ? targetBoost : paused ? layerOffsets[i] : damp(layerOffsets[i], targetBoost, 10.5, dt);
        plate.position.y = layers[i].y + (i - 2) * explodeAmt + layerOffsets[i];
      });

      const amberFocusBoost = activeLayer === 2 ? .55 : 0;
      hardware.mats.amber.emissiveIntensity = 1.1 + workflowPeak * .55 + pulse * .35 + amberFocusBoost;
      hardware.mats.filament.emissiveIntensity = 2.0 + workflowPeak * .6 + pulse * .45;
      if (hardware.amberGlowMat) {
        hardware.amberGlowMat.opacity = .8 + workflowPeak * .2 + (motion.matches ? 0 : Math.sin(t * 2.0) * .09);
      }
      if (hardware.busTracesMesh && !motion.matches) {
        const halfH = layers[2].height / 2 + .025;
        for (let i = 0; i < hardware.busTraceCount; i++) {
          const wave = .85 + .45 * Math.sin(t * 3.2 - i * .34);
          dummy.position.set(i * .082 - 1.52, halfH, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(.013, .009 * wave, hardware.busDepth);
          dummy.updateMatrix();
          hardware.busTracesMesh.setMatrixAt(i, dummy.matrix);
        }
        hardware.busTracesMesh.instanceMatrix.needsUpdate = true;
      }

      // Smooth damped camera position & target
      const camElev = isWide ? lerp(4.6, 5.4, toWorkflow) - toAudit * .55 : 5.4;
      const mobileDist = Math.max(15.8, 9.8 / Math.max(.44, camera.aspect));
      const camDist = isWide ? lerp(11.4, 12.2, toWorkflow) - toEngine * .4 - toAudit * .1 : mobileDist;
      camTargetPos.set(
        Math.sin(pose.yaw * .32) * 3.6 + (isWide ? coreX * .18 : 0),
        camElev + pitch * .9 - p * .45,
        camDist
      );
      camTargetLook.set(0, isWide ? -.05 : 1.75, 0);
      if (motion.matches || camera.position.lengthSq() < 1) {
        camera.position.copy(camTargetPos);
        lookTarget.copy(camTargetLook);
      } else if (!paused) {
        camera.position.lerp(camTargetPos, 1 - Math.exp(-8.5 * dt));
        lookTarget.lerp(camTargetLook, 1 - Math.exp(-8.5 * dt));
      }
      camera.lookAt(lookTarget);

      // Orbital telemetry rings
      envStage.outerRing.position.copy(hardware.assembly.position);
      envStage.innerRing.position.copy(hardware.assembly.position);
      const ringScale = .88 + workflowPeak * .24 + engineSpin * .14;
      envStage.outerRing.scale.setScalar(ringScale);
      envStage.innerRing.scale.setScalar(ringScale);
      envStage.outerRing.rotation.y = t * .28 + p * 1.4;
      envStage.innerRing.rotation.y = -t * .42 - p * 1.1;
      envStage.ringMatOuter.opacity = .22 + workflowPeak * .34 + engineSpin * .15;
      envStage.ringMatAmber.opacity = .30 + workflowPeak * .45 + toAudit * .18;

      // Flowing luminous transaction capsules along conduits
      const flowAlpha = .18 + workflowPeak * .82 + engineSpin * .3;
      envStage.conduitMats.forEach((m, idx) => {
        m.opacity = (idx === 2 ? .32 : .20) * (0.45 + flowAlpha * 0.75);
      });
      envStage.packets.position.set(coreX, coreY, 0);
      for (let i = 0; i < envStage.packetCount; i++) {
        const curve = envStage.conduitCurves[i % envStage.conduitCurves.length];
        const u = ((t * .20 + i / envStage.packetCount) % 1 + 1) % 1;
        curve.getPointAt(u, tmpPt);
        curve.getTangentAt(u, tmpTan);
        tmpLook.copy(tmpPt).add(tmpTan);
        dummy.position.copy(tmpPt);
        dummy.lookAt(tmpLook);
        const endpointFade = (i % 3 === 2) ? 1 : Math.sin(u * Math.PI);
        const s = (.48 + .52 * clamp01(flowAlpha)) * (.35 + .75 * endpointFade);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        envStage.packets.setMatrixAt(i, dummy.matrix);
      }
      envStage.packets.instanceMatrix.needsUpdate = true;

      // Ambiguity Guard beacon orbiting outer rail
      const bAngle = t * .75 + p * 2.8;
      envStage.beacon.position.set(
        coreX + Math.cos(bAngle) * 2.55,
        coreY + .25 + Math.sin(t * 1.4) * .12,
        Math.sin(bAngle) * 2.55
      );
      envStage.beacon.rotation.y = t * 1.5;
      const bScale = .45 + workflowPeak * .78;
      envStage.beacon.scale.setScalar(bScale);
      envStage.beaconHaloMat.opacity = .48 + workflowPeak * .42 + pulse * .15;

      // 3D Settlement Waterfall Bridge rising in Chapter 4 (Audit)
      const auditAmt = smoothstep(.70, .94, p) + (preset === 'audit' ? .4 : 0);
      const bridgeAmt = clamp01(auditAmt);
      envStage.bridgeGroup.visible = bridgeAmt > .02;
      if (envStage.bridgeGroup.visible) {
        envStage.bridgeGroup.position.set(coreX, coreY + 1.15, -.55);
        envStage.barMeshes.forEach(({ mesh, spec }, idx) => {
          const itemT = smoothstep(idx * .08, idx * .08 + .55, bridgeAmt);
          const h = Math.max(.02, spec.height * itemT);
          mesh.scale.y = h;
          mesh.position.set(spec.x, spec.base + h / 2, 0);
        });
        envStage.gapHalo.material.opacity = bridgeAmt * (.65 + pulse * .25);
      }

      // Deep Z-space parallax shards
      envStage.shards.position.y = (p - .5) * 2.2;
      for (let i = 0; i < envStage.shardSeeds.length; i++) {
        const seed = envStage.shardSeeds[i];
        const depthFactor = Math.abs(seed.z) / 10;
        dummy.position.set(
          seed.x - yaw * depthFactor * 2.4,
          seed.y + (p - .5) * depthFactor * 3.1,
          seed.z
        );
        dummy.rotation.set(seed.rot + t * .25 * seed.speed, seed.rot * .7 + t * .3 * seed.speed, 0);
        dummy.scale.setScalar(seed.scale);
        dummy.updateMatrix();
        envStage.shards.setMatrixAt(i, dummy.matrix);
      }
      envStage.shards.instanceMatrix.needsUpdate = true;

      envStage.datum.position.y = -2.85 + p * .35;
      envStage.datum.position.x = coreX * .35;

      // Crossfade monumental deep-Z 3D chapter watermarks
      if (envStage.wordPlanes) {
        const wWeights = [
          1 - toWorkflow,
          toWorkflow * (1 - toEngine),
          toEngine * (1 - toAudit),
          toAudit,
        ];
        envStage.wordPlanes.forEach((wp, idx) => {
          const w = clamp01(wWeights[idx]);
          wp.mesh.visible = w > .01;
          wp.mat.opacity = w;
          wp.mesh.position.x = -yaw * 1.4;
          wp.mesh.position.y = .15 + (p - .5) * .6;
        });
      }

      if (composer) composer.render();
      else renderer.render(scene, camera);

      onFrameTelemetry?.({
        progress: p,
        q: hardware.assembly.quaternion,
      });
    } else {
      drawFallback(width, height, pixelScale);
      onFrameTelemetry?.({ progress: p, q: null });
    }
  }

  function animate(now) {
    frame = 0;
    if (stopped || !visible || document.hidden || !width || !height) return;
    const rawDt = lastNow ? (now - lastNow) / 1000 : 1 / 60;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    lastNow = now;
    if (!paused) elapsed += dt * 1000;
    draw(elapsed, dt);
    if (!motion.matches && !paused) frame = requestAnimationFrame(animate);
  }

  function schedule() {
    if (!frame && !stopped) frame = requestAnimationFrame(animate);
  }

  function measure() {
    width = container.clientWidth;
    height = container.clientHeight;
    if (!width || !height) return;
    if (renderer) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelScale);
      renderer.setSize(width, height, false);
      if (composer) {
        composer.setPixelRatio(pixelScale);
        composer.setSize(width, height);
        bloomPass.setSize(Math.max(256, Math.floor(width * .5)), Math.max(256, Math.floor(height * .5)));
      }
    }
    schedule();
  }

  function scroll() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollRaw = clamp01(window.scrollY / maxScroll);
    schedule();
  }

  function pointerMove(e) {
    targetYaw = (e.clientX / window.innerWidth - .5) * .22;
    targetPitch = (e.clientY / window.innerHeight - .5) * .12;
    if (dragActive) {
      dragYaw = ((e.clientX - dragStartX) / Math.max(300, width)) * 1.25;
      dragPitch = ((e.clientY - dragStartY) / Math.max(300, height)) * .65;
      schedule();
    }
  }

  function pointerDown(e) {
    if (e.button !== 0 || e.target.closest('a, button, input, select, textarea, dialog, .step-card, .receipt, .hud-dock, .trackball-card')) return;
    dragActive = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
  }

  function pointerUp() {
    dragActive = false;
  }

  const onVis = () => { lastNow = 0; schedule(); };
  const sizes = new ResizeObserver(measure);
  sizes.observe(container);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) { lastNow = 0; schedule(); }
  });
  visibility.observe(container);
  window.addEventListener('scroll', scroll, { passive: true });
  window.addEventListener('pointermove', pointerMove, { passive: true });
  window.addEventListener('pointerdown', pointerDown, { passive: true });
  window.addEventListener('pointerup', pointerUp, { passive: true });
  window.addEventListener('pointercancel', pointerUp, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  motion.addEventListener('change', schedule);
  measure();
  scroll();

  function dispose() {
    stopped = true;
    cancelAnimationFrame(frame);
    visibility.disconnect();
    sizes.disconnect();
    window.removeEventListener('scroll', scroll);
    window.removeEventListener('pointermove', pointerMove);
    window.removeEventListener('pointerdown', pointerDown);
    window.removeEventListener('pointerup', pointerUp);
    window.removeEventListener('pointercancel', pointerUp);
    document.removeEventListener('visibilitychange', onVis);
    motion.removeEventListener('change', schedule);
    const disposeGroup = group => {
      if (!group) return;
      const geometries = new Set(), materials = new Set();
      group.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          if (Array.isArray(object.material)) object.material.forEach(m => materials.add(m));
          else materials.add(object.material);
        }
      });
      geometries.forEach(g => g.dispose());
      materials.forEach(m => { m.map?.dispose(); m.dispose(); });
    };
    disposeGroup(hardware?.assembly);
    disposeGroup(envStage?.stage);
    envStage?.glowSpriteTex?.dispose();
    bloomPass?.dispose();
    outputPass?.dispose();
    composer?.dispose();
    renderTarget?.dispose();
    renderer?.dispose();
    canvas.remove();
  }

  function setPaused(value) {
    paused = Boolean(value);
    lastNow = 0;
    schedule();
  }

  function setPreset(mode = 'auto') {
    preset = mode;
    schedule();
  }

  function focusLayer(index = -1) {
    activeLayer = index;
    schedule();
  }

  function nudgeTrackball(dx, dy) {
    trackballYaw = Math.max(-1.6, Math.min(1.6, trackballYaw + dx));
    trackballPitch = Math.max(-.8, Math.min(.8, trackballPitch + dy));
    schedule();
  }

  function resetTrackball() {
    trackballYaw = 0;
    trackballPitch = 0;
    dragYaw = 0;
    dragPitch = 0;
    schedule();
  }

  return { dispose, setPaused, setPreset, focusLayer, nudgeTrackball, resetTrackball };
}
