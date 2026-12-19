import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { VRMHumanBoneName } from '@pixiv/three-vrm';

export type VrmPresetId = 'ronin_zero' | 'valkyrie_nova' | 'iron_titan' | 'arcane_shade';

export interface VrmPresetDef {
  id: VrmPresetId;
  name: string;
  subtitle: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  skinColor: number;
  visorStyle: 'band' | 'visor' | 'horns' | 'hood';
  bulk: number;
}

export const VRM_PRESETS: Record<VrmPresetId, VrmPresetDef> = {
  ronin_zero: {
    id: 'ronin_zero',
    name: 'Ronin Zero',
    subtitle: 'Cyber Striker · Balanced',
    primaryColor: 0x1e2538,
    secondaryColor: 0xe6edf7,
    accentColor: 0x45d2ff,
    skinColor: 0xf1c7a6,
    visorStyle: 'band',
    bulk: 1.0,
  },
  valkyrie_nova: {
    id: 'valkyrie_nova',
    name: 'Valkyrie Nova',
    subtitle: 'Aero Duelist · Agile',
    primaryColor: 0xf0eef6,
    secondaryColor: 0x2d243b,
    accentColor: 0xff5a9d,
    skinColor: 0xf5cfb4,
    visorStyle: 'visor',
    bulk: 0.9,
  },
  iron_titan: {
    id: 'iron_titan',
    name: 'Iron Titan',
    subtitle: 'Heavy Brawler · Armored',
    primaryColor: 0x3b2220,
    secondaryColor: 0xd49b3c,
    accentColor: 0xff6b35,
    skinColor: 0xcf946e,
    visorStyle: 'horns',
    bulk: 1.18,
  },
  arcane_shade: {
    id: 'arcane_shade',
    name: 'Arcane Shade',
    subtitle: 'Void Mystic · Hooded',
    primaryColor: 0x1c1430,
    secondaryColor: 0x6f3fd6,
    accentColor: 0xc084fc,
    skinColor: 0xdec4b0,
    visorStyle: 'hood',
    bulk: 0.96,
  },
};

export const VRM_PRESET_ORDER: VrmPresetId[] = [
  'ronin_zero',
  'valkyrie_nova',
  'iron_titan',
  'arcane_shade',
];

const BONE_NAMES: VRMHumanBoneName[] = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftShoulder',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightShoulder',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot',
];

interface PartSpec {
  geo: THREE.BufferGeometry;
  boneIndex: number;
  color: number;
  offset: [number, number, number];
  rot?: [number, number, number];
}

/**
 * Merges multiple sub-geometries with rigid skinning weights bound to their
 * respective humanoid bones so GLTFExporter outputs a single optimized SkinnedMesh.
 */
function buildSkinnedBodyGeometry(
  parts: PartSpec[],
  boneWorldPositions: THREE.Vector3[],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const indices: number[] = [];

  const vPos = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const c = new THREE.Color();

  let vertOffset = 0;

  for (const part of parts) {
    const nonIdx = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const posAttr = nonIdx.attributes.position;
    let normAttr = nonIdx.attributes.normal;
    if (!normAttr) {
      nonIdx.computeVertexNormals();
      normAttr = nonIdx.attributes.normal;
    }

    const boneOrigin = boneWorldPositions[part.boneIndex];
    if (part.rot) {
      euler.set(part.rot[0], part.rot[1], part.rot[2], 'XYZ');
      quat.setFromEuler(euler);
    } else {
      quat.identity();
    }
    c.setHex(part.color);

    for (let i = 0; i < posAttr.count; i++) {
      vPos.fromBufferAttribute(posAttr, i);
      if (part.rot) vPos.applyQuaternion(quat);
      vPos.x += boneOrigin.x + part.offset[0];
      vPos.y += boneOrigin.y + part.offset[1];
      vPos.z += boneOrigin.z + part.offset[2];

      vNorm.fromBufferAttribute(normAttr, i);
      if (part.rot) vNorm.applyQuaternion(quat);
      vNorm.normalize();

      positions.push(vPos.x, vPos.y, vPos.z);
      normals.push(vNorm.x, vNorm.y, vNorm.z);
      colors.push(c.r, c.g, c.b);
      joints.push(part.boneIndex, 0, 0, 0);
      weights.push(1, 0, 0, 0);
      indices.push(vertOffset + i);
    }

    vertOffset += posAttr.count;
    if (nonIdx !== part.geo) nonIdx.dispose();
    part.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  merged.setIndex(indices);
  return merged;
}

/**
 * Generates a valid VRM 1.0 binary (.vrm / GLB + VRMC_vrm extension) in memory
 * so built-in starter fighters load through @pixiv/three-vrm's VRMLoaderPlugin
 * identically to user-supplied VRoid Studio avatars.
 */
export async function createPresetVrmBuffer(presetId: VrmPresetId): Promise<ArrayBuffer> {
  const def = VRM_PRESETS[presetId] ?? VRM_PRESETS.ronin_zero;
  const b = def.bulk;

  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.name = 'VRMRoot';
  scene.add(root);

  // Build exact VRM 1.0 T-pose humanoid bone hierarchy (+Z forward, +X left arm, -X right arm)
  const boneMap = new Map<VRMHumanBoneName, THREE.Bone>();
  const boneIdxMap = new Map<VRMHumanBoneName, number>();
  const orderedBones: THREE.Bone[] = [];

  const makeBone = (
    name: VRMHumanBoneName,
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    parent.add(bone);
    boneIdxMap.set(name, orderedBones.length);
    orderedBones.push(bone);
    boneMap.set(name, bone);
    return bone;
  };

  const hips = makeBone('hips', root, 0, 0.92, 0);
  const spine = makeBone('spine', hips, 0, 0.14, 0);
  const chest = makeBone('chest', spine, 0, 0.22, 0);
  const neck = makeBone('neck', chest, 0, 0.22, 0);
  makeBone('head', neck, 0, 0.1, 0);

  const lShoulder = makeBone('leftShoulder', chest, 0.06 * b, 0.16, 0);
  const lUpperArm = makeBone('leftUpperArm', lShoulder, 0.12 * b, 0, 0);
  const lLowerArm = makeBone('leftLowerArm', lUpperArm, 0.26, 0, 0);
  makeBone('leftHand', lLowerArm, 0.24, 0, 0);

  const rShoulder = makeBone('rightShoulder', chest, -0.06 * b, 0.16, 0);
  const rUpperArm = makeBone('rightUpperArm', rShoulder, -0.12 * b, 0, 0);
  const rLowerArm = makeBone('rightLowerArm', rUpperArm, -0.26, 0, 0);
  makeBone('rightHand', rLowerArm, -0.24, 0, 0);

  const lUpperLeg = makeBone('leftUpperLeg', hips, 0.11 * b, -0.04, 0);
  const lLowerLeg = makeBone('leftLowerLeg', lUpperLeg, 0, -0.42, 0);
  makeBone('leftFoot', lLowerLeg, 0, -0.4, 0);

  const rUpperLeg = makeBone('rightUpperLeg', hips, -0.11 * b, -0.04, 0);
  const rLowerLeg = makeBone('rightLowerLeg', rUpperLeg, 0, -0.42, 0);
  makeBone('rightFoot', rLowerLeg, 0, -0.4, 0);

  root.updateMatrixWorld(true);
  const boneWorldPositions = orderedBones.map((bn) => {
    const v = new THREE.Vector3();
    bn.getWorldPosition(v);
    return v;
  });

  const idx = (name: VRMHumanBoneName) => boneIdxMap.get(name)!;

  // Sculpted armor / martial silhouette parts bound to their humanoid bones
  const parts: PartSpec[] = [
    // Hips / Waist belt
    {
      geo: new THREE.CylinderGeometry(0.16 * b, 0.18 * b, 0.18, 12),
      boneIndex: idx('hips'),
      color: def.secondaryColor,
      offset: [0, 0.02, 0],
    },
    {
      geo: new THREE.BoxGeometry(0.1, 0.07, 0.05),
      boneIndex: idx('hips'),
      color: def.accentColor,
      offset: [0, 0.03, 0.17 * b],
    },
    // Spine abdomen
    {
      geo: new THREE.CylinderGeometry(0.18 * b, 0.15 * b, 0.24, 12),
      boneIndex: idx('spine'),
      color: def.primaryColor,
      offset: [0, 0.11, 0],
    },
    // Chest armor
    {
      geo: new THREE.CylinderGeometry(0.22 * b, 0.18 * b, 0.26, 12),
      boneIndex: idx('chest'),
      color: def.primaryColor,
      offset: [0, 0.11, 0],
    },
    {
      geo: new THREE.OctahedronGeometry(0.065 * b, 0),
      boneIndex: idx('chest'),
      color: def.accentColor,
      offset: [0, 0.13, 0.19 * b],
    },
    // Neck + Head
    {
      geo: new THREE.CylinderGeometry(0.065, 0.078, 0.12, 10),
      boneIndex: idx('neck'),
      color: def.skinColor,
      offset: [0, 0.05, 0],
    },
    {
      geo: new THREE.SphereGeometry(0.145, 16, 12),
      boneIndex: idx('head'),
      color: def.skinColor,
      offset: [0, 0.13, 0],
    },
    // Glowing eyes facing +Z
    {
      geo: new THREE.BoxGeometry(0.042, 0.022, 0.025),
      boneIndex: idx('head'),
      color: def.accentColor,
      offset: [0.052, 0.14, 0.132],
    },
    {
      geo: new THREE.BoxGeometry(0.042, 0.022, 0.025),
      boneIndex: idx('head'),
      color: def.accentColor,
      offset: [-0.052, 0.14, 0.132],
    },
    // Left Arm (+X in T-pose)
    {
      geo: new THREE.SphereGeometry(0.092 * b, 10, 8),
      boneIndex: idx('leftUpperArm'),
      color: def.secondaryColor,
      offset: [0.02, 0, 0],
    },
    {
      geo: new THREE.CylinderGeometry(0.068 * b, 0.058 * b, 0.24, 10),
      boneIndex: idx('leftUpperArm'),
      color: def.primaryColor,
      offset: [0.13, 0, 0],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.CylinderGeometry(0.06 * b, 0.054 * b, 0.22, 10),
      boneIndex: idx('leftLowerArm'),
      color: def.secondaryColor,
      offset: [0.12, 0, 0],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.BoxGeometry(0.11, 0.08 * b, 0.095 * b),
      boneIndex: idx('leftHand'),
      color: def.accentColor,
      offset: [0.055, 0, 0],
    },
    // Right Arm (-X in T-pose)
    {
      geo: new THREE.SphereGeometry(0.092 * b, 10, 8),
      boneIndex: idx('rightUpperArm'),
      color: def.secondaryColor,
      offset: [-0.02, 0, 0],
    },
    {
      geo: new THREE.CylinderGeometry(0.068 * b, 0.058 * b, 0.24, 10),
      boneIndex: idx('rightUpperArm'),
      color: def.primaryColor,
      offset: [-0.13, 0, 0],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.CylinderGeometry(0.06 * b, 0.054 * b, 0.22, 10),
      boneIndex: idx('rightLowerArm'),
      color: def.secondaryColor,
      offset: [-0.12, 0, 0],
      rot: [0, 0, Math.PI / 2],
    },
    {
      geo: new THREE.BoxGeometry(0.11, 0.08 * b, 0.095 * b),
      boneIndex: idx('rightHand'),
      color: def.accentColor,
      offset: [-0.055, 0, 0],
    },
    // Left Leg
    {
      geo: new THREE.CylinderGeometry(0.088 * b, 0.072 * b, 0.4, 10),
      boneIndex: idx('leftUpperLeg'),
      color: def.primaryColor,
      offset: [0, -0.2, 0],
    },
    {
      geo: new THREE.CylinderGeometry(0.07 * b, 0.058 * b, 0.38, 10),
      boneIndex: idx('leftLowerLeg'),
      color: def.secondaryColor,
      offset: [0, -0.19, 0],
    },
    {
      geo: new THREE.BoxGeometry(0.11 * b, 0.07, 0.22),
      boneIndex: idx('leftFoot'),
      color: def.accentColor,
      offset: [0, -0.025, 0.05],
    },
    // Right Leg
    {
      geo: new THREE.CylinderGeometry(0.088 * b, 0.072 * b, 0.4, 10),
      boneIndex: idx('rightUpperLeg'),
      color: def.primaryColor,
      offset: [0, -0.2, 0],
    },
    {
      geo: new THREE.CylinderGeometry(0.07 * b, 0.058 * b, 0.38, 10),
      boneIndex: idx('rightLowerLeg'),
      color: def.secondaryColor,
      offset: [0, -0.19, 0],
    },
    {
      geo: new THREE.BoxGeometry(0.11 * b, 0.07, 0.22),
      boneIndex: idx('rightFoot'),
      color: def.accentColor,
      offset: [0, -0.025, 0.05],
    },
  ];

  // Distinctive headgear silhouette per preset
  if (def.visorStyle === 'band') {
    parts.push({
      geo: new THREE.CylinderGeometry(0.155, 0.155, 0.06, 14),
      boneIndex: idx('head'),
      color: def.accentColor,
      offset: [0, 0.2, 0],
    });
  } else if (def.visorStyle === 'visor') {
    parts.push({
      geo: new THREE.BoxGeometry(0.24, 0.055, 0.1),
      boneIndex: idx('head'),
      color: def.accentColor,
      offset: [0, 0.15, 0.11],
    });
    parts.push({
      geo: new THREE.ConeGeometry(0.05, 0.18, 6),
      boneIndex: idx('head'),
      color: def.secondaryColor,
      offset: [0.14, 0.22, -0.03],
      rot: [-0.4, 0, -0.5],
    });
    parts.push({
      geo: new THREE.ConeGeometry(0.05, 0.18, 6),
      boneIndex: idx('head'),
      color: def.secondaryColor,
      offset: [-0.14, 0.22, -0.03],
      rot: [-0.4, 0, 0.5],
    });
  } else if (def.visorStyle === 'horns') {
    parts.push({
      geo: new THREE.ConeGeometry(0.04, 0.22, 6),
      boneIndex: idx('head'),
      color: def.secondaryColor,
      offset: [0.12, 0.29, 0.06],
      rot: [0.25, 0, -0.45],
    });
    parts.push({
      geo: new THREE.ConeGeometry(0.04, 0.22, 6),
      boneIndex: idx('head'),
      color: def.secondaryColor,
      offset: [-0.12, 0.29, 0.06],
      rot: [0.25, 0, 0.45],
    });
  } else {
    parts.push({
      geo: new THREE.ConeGeometry(0.19, 0.3, 12),
      boneIndex: idx('head'),
      color: def.secondaryColor,
      offset: [0, 0.22, -0.02],
      rot: [-0.2, 0, 0],
    });
  }

  const geometry = buildSkinnedBodyGeometry(parts, boneWorldPositions);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.22,
  });

  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = `${def.name}_Mesh`;
  const skeleton = new THREE.Skeleton(orderedBones);
  mesh.add(hips);
  root.add(mesh);
  scene.updateMatrixWorld(true);
  mesh.bind(skeleton);

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      scene,
      (res) => {
        if (res instanceof ArrayBuffer) {
          resolve(res);
        } else {
          reject(new Error('Expected binary GLB output'));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
      { binary: true },
    );
  });

  geometry.dispose();
  material.dispose();

  return injectVrm1ExtensionIntoGlb(glbBuffer, def);
}

/**
 * Injects a compliant VRMC_vrm 1.0 specification extension into a GLB binary buffer
 * so @pixiv/three-vrm VRMLoaderPlugin parses it as a full VRM 1.0 humanoid avatar.
 */
function injectVrm1ExtensionIntoGlb(
  glb: ArrayBuffer,
  def: VrmPresetDef,
): ArrayBuffer {
  const view = new DataView(glb);
  if (view.getUint32(0, true) !== 0x46546c67) {
    throw new Error('Invalid GLB magic header');
  }

  const jsonLen = view.getUint32(12, true);
  const jsonStart = 20;
  const jsonBytes = new Uint8Array(glb, jsonStart, jsonLen);
  const gltfJson = JSON.parse(new TextDecoder().decode(jsonBytes)) as {
    nodes?: Array<{ name?: string }>;
    extensionsUsed?: string[];
    extensions?: Record<string, unknown>;
  };

  const nodeIndexByName = new Map<string, number>();
  (gltfJson.nodes ?? []).forEach((n, index) => {
    if (n.name) nodeIndexByName.set(n.name, index);
  });

  const humanBones: Record<string, { node: number }> = {};
  for (const bName of BONE_NAMES) {
    const nodeIdx = nodeIndexByName.get(bName);
    if (typeof nodeIdx === 'number') {
      humanBones[bName] = { node: nodeIdx };
    }
  }

  const headNodeIdx = nodeIndexByName.get('head') ?? 0;

  if (!gltfJson.extensionsUsed) gltfJson.extensionsUsed = [];
  if (!gltfJson.extensionsUsed.includes('VRMC_vrm')) {
    gltfJson.extensionsUsed.push('VRMC_vrm');
  }
  if (!gltfJson.extensions) gltfJson.extensions = {};
  gltfJson.extensions.VRMC_vrm = {
    specVersion: '1.0',
    meta: {
      name: def.name,
      version: '1.0',
      authors: ['PalmStrike Studio'],
      licenseUrl: 'https://vrm.dev/licenses/1.0/',
      avatarPermission: 'everyone',
      allowRedistribution: true,
      modification: 'allowModificationRedistribution',
    },
    humanoid: {
      humanBones,
    },
    firstPerson: {
      meshAnnotations: [],
    },
    lookAt: {
      offsetFromHeadBone: [0, 0.14, 0],
      type: 'bone',
      rangeMapHorizontalInner: { inputMaxValue: 90, outputScale: 10 },
      rangeMapHorizontalOuter: { inputMaxValue: 90, outputScale: 10 },
      rangeMapVerticalDown: { inputMaxValue: 90, outputScale: 10 },
      rangeMapVerticalUp: { inputMaxValue: 90, outputScale: 10 },
    },
    expressions: {
      preset: {
        happy: { morphTargetBinds: [] },
        angry: { morphTargetBinds: [] },
        surprised: { morphTargetBinds: [] },
        blink: { morphTargetBinds: [] },
      },
    },
  };

  void headNodeIdx;

  const updatedJsonRaw = new TextEncoder().encode(JSON.stringify(gltfJson));
  const paddedJsonLen = Math.ceil(updatedJsonRaw.byteLength / 4) * 4;
  const binChunkOffset = jsonStart + jsonLen;
  const hasBin = binChunkOffset + 8 <= glb.byteLength;
  const binChunkBytes = hasBin
    ? new Uint8Array(glb, binChunkOffset)
    : new Uint8Array(0);

  const totalLen = 12 + 8 + paddedJsonLen + binChunkBytes.byteLength;
  const out = new ArrayBuffer(totalLen);
  const outView = new DataView(out);
  const outBytes = new Uint8Array(out);

  // Header: magic ('glTF'), version (2), total length
  outView.setUint32(0, 0x46546c67, true);
  outView.setUint32(4, 2, true);
  outView.setUint32(8, totalLen, true);

  // JSON chunk
  outView.setUint32(12, paddedJsonLen, true);
  outView.setUint32(16, 0x4e4f534a, true); // 'JSON'
  outBytes.set(updatedJsonRaw, 20);
  for (let i = updatedJsonRaw.byteLength; i < paddedJsonLen; i++) {
    outBytes[20 + i] = 0x20; // space padding per glTF spec
  }

  // BIN chunk
  if (hasBin) {
    outBytes.set(binChunkBytes, 20 + paddedJsonLen);
  }

  return out;
}
