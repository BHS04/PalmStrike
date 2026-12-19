import * as THREE from 'three';

export interface FingertipPoint {
  x: number; // mirrored normalized [0, 1]
  y: number; // normalized [0, 1]
  z: number; // subtle relative depth
  speed: number;
}

export interface TrackedHandsFrame {
  left: FingertipPoint[] | null;
  right: FingertipPoint[] | null;
  boostColor?: number | null;
}

interface RibbonSlot {
  side: 'Left' | 'Right';
  fingerIndex: number;
  active: boolean;
  fade: number;
  speed: number;
  baseColor: THREE.Color;
  tipColor: THREE.Color;
  target: THREE.Vector3;
  current: THREE.Vector3;
  history: THREE.Vector3[];
  historyCount: number;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  posArr: Float32Array;
  colArr: Float32Array;
  orb: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  sparkAccum: number;
}

interface TrailSpark {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  color: THREE.Color;
}

const TRAIL_SEGMENTS = 18;
const MAX_SPARKS = 140;
const PLANE_DIST = 1.45;

/**
 * Renders glowing additive 3D ribbons and trailing particle sparks behind
 * all 10 tracked MediaPipe fingertips in camera space.
 */
export class HandFingertipTrails {
  public readonly group = new THREE.Group();
  private readonly ribbons: RibbonSlot[] = [];
  private readonly sparks: TrailSpark[] = [];
  private readonly sparkMesh: THREE.InstancedMesh<
    THREE.OctahedronGeometry,
    THREE.MeshBasicMaterial
  >;
  private readonly sharedOrbGeo = new THREE.SphereGeometry(0.017, 10, 8);
  private readonly dummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly _prev = new THREE.Vector3();
  private readonly _curr = new THREE.Vector3();
  private readonly _next = new THREE.Vector3();
  private readonly _tan = new THREE.Vector3();
  private readonly _perp = new THREE.Vector3();
  private readonly _color = new THREE.Color();
  private readonly _white = new THREE.Color(0xffffff);
  private readonly _boostColorObj = new THREE.Color();
  private boostColor: THREE.Color | null = null;

  constructor() {
    this.group.name = 'HandFingertipTrails';
    this.group.renderOrder = 20;

    // 5 fingertips per hand (Left = azure cyan, Right = warm gold-ember)
    const leftPalette = [0x5fb8ff, 0x70d0ff, 0x92e6ff, 0x4ca8ff, 0x38d9c0];
    const rightPalette = [0xffbe55, 0xffd97a, 0xff8a4a, 0xff6e4a, 0xfff0b3];

    const sides: Array<'Left' | 'Right'> = ['Left', 'Right'];
    for (const side of sides) {
      const pal = side === 'Left' ? leftPalette : rightPalette;
      for (let f = 0; f < 5; f++) {
        const geo = new THREE.BufferGeometry();
        const vertCount = TRAIL_SEGMENTS * 2;
        const posArr = new Float32Array(vertCount * 3);
        const colArr = new Float32Array(vertCount * 3);
        const indices: number[] = [];
        for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        geo.setIndex(indices);

        const mat = new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          depthTest: false,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 20;
        this.group.add(mesh);

        const orbMat = new THREE.MeshBasicMaterial({
          color: pal[f],
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
        });
        const orb = new THREE.Mesh(this.sharedOrbGeo, orbMat);
        orb.visible = false;
        orb.renderOrder = 21;
        this.group.add(orb);

        const history: THREE.Vector3[] = [];
        for (let h = 0; h < TRAIL_SEGMENTS; h++) {
          history.push(new THREE.Vector3());
        }

        this.ribbons.push({
          side,
          fingerIndex: f,
          active: false,
          fade: 0,
          speed: 0,
          baseColor: new THREE.Color(pal[f]),
          tipColor: new THREE.Color(pal[f]),
          target: new THREE.Vector3(),
          current: new THREE.Vector3(),
          history,
          historyCount: 0,
          mesh,
          posArr,
          colArr,
          orb,
          sparkAccum: 0,
        });
      }
    }

    // Pooled trailing particle sparks along fingertip trajectories
    const sparkGeo = new THREE.OctahedronGeometry(0.014, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.renderOrder = 22;

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        active: false,
        life: 0,
        maxLife: 0.4,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
        color: new THREE.Color(0xffffff),
      });
      this.sparkMesh.setMatrixAt(i, this.zeroMatrix);
      this.sparkMesh.setColorAt(i, this._white);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) {
      this.sparkMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.sparkMesh);
  }

  public setTrackedFrame(
    frame: TrackedHandsFrame,
    camera: THREE.Camera,
  ): void {
    const persp = camera instanceof THREE.PerspectiveCamera ? camera : null;
    const fovRad = ((persp?.fov ?? 60) * Math.PI) / 180;
    const aspect = persp?.aspect ?? window.innerWidth / Math.max(1, window.innerHeight);
    const halfH = Math.tan(fovRad * 0.5) * PLANE_DIST * 0.92;
    const halfW = halfH * aspect * 0.92;

    if (typeof frame.boostColor === 'number') {
      this._boostColorObj.setHex(frame.boostColor);
      this.boostColor = this._boostColorObj;
    } else {
      this.boostColor = null;
    }

    for (const slot of this.ribbons) {
      const list = slot.side === 'Left' ? frame.left : frame.right;
      const pt = list?.[slot.fingerIndex];
      if (!pt) {
        slot.active = false;
        continue;
      }

      const tx = (pt.x * 2 - 1) * halfW;
      const ty = (1 - pt.y * 2) * halfH;
      const tz = -PLANE_DIST + Math.max(-0.28, Math.min(0.28, pt.z));
      slot.target.set(tx, ty, tz);
      slot.speed = pt.speed;

      if (!slot.active && slot.fade < 0.05) {
        slot.current.copy(slot.target);
        for (let h = 0; h < TRAIL_SEGMENTS; h++) {
          slot.history[h].copy(slot.target);
        }
        slot.historyCount = 1;
      }
      slot.active = true;
    }
  }

  public clear(): void {
    for (const slot of this.ribbons) {
      slot.active = false;
      slot.fade = 0;
      slot.historyCount = 0;
      slot.orb.visible = false;
      slot.mesh.visible = false;
    }
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks[i].active = false;
      this.sparkMesh.setMatrixAt(i, this.zeroMatrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  private spawnSpark(pos: THREE.Vector3, color: THREE.Color, speed: number): void {
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = this.sparks[i];
      if (sp.active) continue;
      sp.active = true;
      sp.life = 0;
      sp.maxLife = 0.28 + Math.random() * 0.28;
      sp.pos.copy(pos);
      const jitter = 0.24 + Math.min(speed, 1.8) * 0.22;
      sp.vel.set(
        (Math.random() - 0.5) * jitter,
        (Math.random() - 0.35) * jitter + 0.16,
        (Math.random() - 0.5) * jitter * 0.5,
      );
      sp.scale = 0.65 + Math.random() * 0.85;
      sp.color.copy(color);
      this.sparkMesh.setColorAt(i, sp.color);
      if (this.sparkMesh.instanceColor) {
        this.sparkMesh.instanceColor.needsUpdate = true;
      }
      return;
    }
  }

  public update(dt: number, camera: THREE.Camera): void {
    // Anchor camera-space group cleanly to active camera without mutating XR camera children
    this.group.position.copy(camera.position);
    this.group.quaternion.copy(camera.quaternion);

    const smooth = 1 - Math.exp(-24 * dt);

    for (const slot of this.ribbons) {
      if (slot.active) {
        slot.fade = Math.min(1, slot.fade + dt * 6.5);
        this._prev.copy(slot.current);
        slot.current.lerp(slot.target, smooth);

        const stepDist = slot.current.distanceTo(this._prev);
        // Push newest point to front of history ring
        for (let h = TRAIL_SEGMENTS - 1; h > 0; h--) {
          slot.history[h].copy(slot.history[h - 1]);
        }
        slot.history[0].copy(slot.current);
        slot.historyCount = Math.min(TRAIL_SEGMENTS, slot.historyCount + 1);

        // Emit glowing trailing sparks proportional to movement speed (clamped for jumps)
        const clampedStep = Math.min(0.35, stepDist);
        slot.sparkAccum += (clampedStep * 18 + (slot.speed > 0.35 ? dt * 16 : dt * 2.5));
        while (slot.sparkAccum >= 1) {
          slot.sparkAccum -= 1;
          this._color.copy(this.boostColor ?? slot.baseColor).lerp(this._white, 0.25);
          this.spawnSpark(slot.current, this._color, slot.speed);
        }
      } else {
        slot.fade = Math.max(0, slot.fade - dt * 3.8);
        if (slot.fade <= 0.005) {
          slot.mesh.visible = false;
          slot.orb.visible = false;
          continue;
        }
        // Gently collapse ribbon tail when hand leaves frame
        for (let h = TRAIL_SEGMENTS - 1; h > 0; h--) {
          slot.history[h].lerp(slot.history[h - 1], 1 - Math.exp(-14 * dt));
        }
      }

      slot.mesh.visible = true;
      slot.orb.visible = slot.fade > 0.05;
      slot.orb.position.copy(slot.current);
      const orbColor = this.boostColor ?? slot.baseColor;
      slot.orb.material.color.copy(orbColor).lerp(this._white, 0.45);
      slot.orb.material.opacity = slot.fade * 0.9;
      const speedBoost = 1 + Math.min(1.1, slot.speed * 0.65);
      slot.orb.scale.setScalar(speedBoost * (0.7 + slot.fade * 0.3));

      // Rebuild tapered ribbon strip vertices & vertex-color fade
      const maxWidth = (0.015 + Math.min(0.016, slot.speed * 0.012)) * slot.fade;
      slot.tipColor.copy(this.boostColor ?? slot.baseColor);

      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        this._curr.copy(slot.history[i]);
        if (i < TRAIL_SEGMENTS - 1) {
          this._next.copy(slot.history[i + 1]);
          this._tan.subVectors(this._curr, this._next);
        } else {
          this._next.copy(slot.history[i - 1]);
          this._tan.subVectors(this._next, this._curr);
        }
        const len = Math.hypot(this._tan.x, this._tan.y);
        if (len > 0.0001) {
          this._perp.set(-this._tan.y / len, this._tan.x / len, 0);
        } else {
          this._perp.set(1, 0, 0);
        }

        const t = i / (TRAIL_SEGMENTS - 1);
        const taper = Math.pow(1 - t, 1.25);
        const halfW = maxWidth * taper;

        const vi = i * 6;
        // Left edge vertex
        slot.posArr[vi] = this._curr.x + this._perp.x * halfW;
        slot.posArr[vi + 1] = this._curr.y + this._perp.y * halfW;
        slot.posArr[vi + 2] = this._curr.z;
        // Right edge vertex
        slot.posArr[vi + 3] = this._curr.x - this._perp.x * halfW;
        slot.posArr[vi + 4] = this._curr.y - this._perp.y * halfW;
        slot.posArr[vi + 5] = this._curr.z;

        // Additive vertex-color brightness fade (hot white head -> tinted tail -> black)
        const intensity = taper * slot.fade;
        this._color.copy(slot.tipColor).lerp(this._white, Math.max(0, (1 - t * 2.4) * 0.65));
        const r = this._color.r * intensity;
        const g = this._color.g * intensity;
        const b = this._color.b * intensity;
        slot.colArr[vi] = r;
        slot.colArr[vi + 1] = g;
        slot.colArr[vi + 2] = b;
        slot.colArr[vi + 3] = r;
        slot.colArr[vi + 4] = g;
        slot.colArr[vi + 5] = b;
      }

      const posAttr = slot.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = slot.mesh.geometry.attributes.color as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // Update trailing spark particles
    let dirty = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        this.sparkMesh.setMatrixAt(i, this.zeroMatrix);
        dirty = true;
        continue;
      }
      const ratio = 1 - sp.life / sp.maxLife;
      sp.pos.addScaledVector(sp.vel, dt);
      sp.vel.multiplyScalar(Math.exp(-2.8 * dt));
      this.dummy.position.copy(sp.pos);
      this.dummy.rotation.set(sp.life * 6, sp.life * 8, i);
      this.dummy.scale.setScalar(sp.scale * ratio * (0.75 + 0.35 * Math.sin(sp.life * 26 + i)));
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      dirty = true;
    }
    if (dirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const slot of this.ribbons) {
      slot.mesh.geometry.dispose();
      slot.mesh.material.dispose();
      slot.orb.material.dispose();
    }
    this.sharedOrbGeo.dispose();
    this.sparkMesh.geometry.dispose();
    this.sparkMesh.material.dispose();
  }
}
