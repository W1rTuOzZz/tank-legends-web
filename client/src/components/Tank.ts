import * as THREE from "three";

/**
 * Tank built from Three.js primitives.
 *  - Hull  : wide flat box
 *  - Turret: smaller box on top (rotates toward cursor)
 *  - Barrel: cylinder extending from turret
 */

const ARMY_GREEN = 0x4b5320;

/* ---------- Movement constants ---------- */
const MAX_SPEED = 8;
const ACCELERATION = 18;
const FRICTION = 8; // deceleration when no key pressed
const TURRET_LERP_SPEED = 6;

export default class Tank {
  group: THREE.Group;       // root (hull + turret group)
  turretGroup: THREE.Group; // turret + barrel — rotates on Y

  private velocity = new THREE.Vector3();
  private inputDir = new THREE.Vector3();

  constructor(color: number = ARMY_GREEN) {
    this.group = new THREE.Group();

    const tankMaterialOpts = { color, metalness: 0.6, roughness: 0.35 };

    /* ---- Hull ---- */
    const hullGeo = new THREE.BoxGeometry(2, 0.6, 3);
    const hullMat = new THREE.MeshStandardMaterial(tankMaterialOpts);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    hull.position.y = 0.3; // lift half-height above ground
    this.group.add(hull);

    /* ---- Track accents (left + right) ---- */
    const trackGeo = new THREE.BoxGeometry(0.3, 0.4, 3.1);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.7, roughness: 0.5 });
    const trackL = new THREE.Mesh(trackGeo, trackMat);
    trackL.position.set(-1.05, 0.2, 0);
    trackL.castShadow = true;
    this.group.add(trackL);

    const trackR = trackL.clone();
    trackR.position.x = 1.05;
    this.group.add(trackR);

    /* ---- Turret group (rotates independently) ---- */
    this.turretGroup = new THREE.Group();
    this.turretGroup.position.y = 0.6; // on top of hull

    // Turret body
    // Slightly darken the base color for the turret
    const baseColor = new THREE.Color(color);
    const turretGeo = new THREE.BoxGeometry(1.2, 0.5, 1.4);
    const turretMat = new THREE.MeshStandardMaterial({
      ...tankMaterialOpts,
      color: baseColor.clone().multiplyScalar(1.2), // slightly lighter
    });
    const turret = new THREE.Mesh(turretGeo, turretMat);
    turret.position.y = 0.25;
    turret.castShadow = true;
    this.turretGroup.add(turret);

    // Barrel
    const barrelGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.4, 12);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x3b3b3b, metalness: 0.8, roughness: 0.3 });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.rotation.x = Math.PI / 2; // point forward (along -Z)
    barrel.position.set(0, 0.3, -1.8);
    barrel.castShadow = true;
    this.turretGroup.add(barrel);

    this.group.add(this.turretGroup);
  }

  /* ---------- Input ---------- */

  setInput(forward: number, right: number) {
    this.inputDir.set(right, 0, forward).normalize();
  }

  /* ---------- Turret look-at ---------- */

  rotateTurretToward(worldTarget: THREE.Vector3, dt: number) {
    // Work in local hull space: turret rotates on Y only
    const localTarget = this.group.worldToLocal(worldTarget.clone());
    const targetAngle = Math.atan2(localTarget.x, localTarget.z);

    // Smooth shortest-angle lerp
    let current = this.turretGroup.rotation.y;
    let diff = targetAngle - current;

    // Wrap to [-PI, PI]
    diff = ((diff + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;

    this.turretGroup.rotation.y += diff * Math.min(1, TURRET_LERP_SPEED * dt);
  }

  /* ---------- Physics update ---------- */

  update(dt: number) {
    if (this.inputDir.lengthSq() > 0) {
      // Accelerate
      this.velocity.x += this.inputDir.x * ACCELERATION * dt;
      this.velocity.z += this.inputDir.z * ACCELERATION * dt;
    } else {
      // Friction deceleration
      const speed = this.velocity.length();
      if (speed > 0.01) {
        const drop = FRICTION * dt;
        const factor = Math.max(0, speed - drop) / speed;
        this.velocity.multiplyScalar(factor);
      } else {
        this.velocity.set(0, 0, 0);
      }
    }

    // Clamp speed
    if (this.velocity.length() > MAX_SPEED) {
      this.velocity.normalize().multiplyScalar(MAX_SPEED);
    }

    // Move
    this.group.position.addScaledVector(this.velocity, dt);

    // Rotate hull toward movement direction (if moving)
    const speed = this.velocity.length();
    if (speed > 0.5) {
      const targetAngle = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = targetAngle - this.group.rotation.y;
      diff = ((diff + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1, 8 * dt);
    }
  }
}
