// ============================================================================
// player.js — Third-Person Character, Animations, Swim/Dive, Camera Controller
// ============================================================================
import { GeoBuilder, clamp, lerp, mat4TRS, wrapAngle } from './engine3d.js';
import { WATER_LEVEL, CITY_Y, getGroundHeight } from './world.js';

export class PlayerController {
  constructor(engine, world, weapons) {
    this.engine = engine;
    this.world = world;
    this.weapons = weapons;
    this.gl = engine.gl;

    this.x = 0;
    this.y = CITY_Y;
    this.z = 0;
    this.vy = 0;
    this.yaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.camMode = 0; // 0: 3rd person, 1: close/first-person, 2: high chase
    this.recoilPitch = 0;

    this.health = 100;
    this.maxHealth = 100;
    this.armor = 50;
    this.maxArmor = 100;
    this.stamina = 100;
    this.oxygen = 100;
    this.money = 2500;
    this.bestDistance = 0;
    this.totalDistance = 0;

    this.grounded = true;
    this.crouching = false;
    this.sprinting = false;
    this.swimming = false;
    this.underwater = false;
    this.aiming = false;
    this.animPhase = 0;

    this.fireCd = 0;
    this.reloadTimer = 0;
    this.reloadWeaponId = null;

    this.vehicle = null;
    this.boat = null;
    this.inventory = weapons.createDefaultInventory();
    this.ownedVehicles = ['aurora_gt'];
    this.vehicleColors = {};
    this.vehicleUpgrades = {};
    this.ownedBoats = ['jetrunner'];
    this.ownedProperties = [];
    this.foodCount = 2;

    this._buildCharacterGeos();
  }

  _buildCharacterGeos() {
    const gl = this.gl;
    this.headGeo = new GeoBuilder().addBox(0, 0, 0, 0.38, 0.4, 0.38, 0.92, 0.74, 0.62).build(gl);
    this.torsoGeo = new GeoBuilder().addBox(0, 0, 0, 0.56, 0.68, 0.32, 0.14, 0.52, 0.88).build(gl);
    this.limbGeo = new GeoBuilder().addBox(0, -0.32, 0, 0.19, 0.64, 0.2, 1, 1, 1).build(gl);
    this.shadowGeo = new GeoBuilder().addCylinder(0, 0.03, 0, 0.45, 0.45, 0.04, 10, 0.04, 0.04, 0.05).build(gl);
  }

  takeDamage(dmg) {
    if (this.armor > 0) {
      const absorb = Math.min(this.armor, dmg * 0.7);
      this.armor -= absorb;
      dmg -= absorb;
    }
    this.health = Math.max(0, this.health - dmg);
    const vig = document.getElementById('damage-vignette');
    if (vig) {
      vig.style.opacity = '1';
      setTimeout(() => { vig.style.opacity = '0'; }, 180);
    }
  }

  respawnAtHospital() {
    this.vehicle = null;
    this.boat = null;
    this.x = 110;
    this.z = 192;
    this.y = getGroundHeight(this.x, this.z);
    this.vy = 0;
    this.health = 100;
    this.oxygen = 100;
    this.money = Math.max(0, this.money - 150);
  }

  update(dt, input) {
    this.recoilPitch = lerp(this.recoilPitch, 0, dt * 10);
    this.camYaw = wrapAngle(this.camYaw - input.lookX);
    this.camPitch = clamp(this.camPitch + input.lookY, -0.55, 1.15);

    if (this.vehicle) {
      this.x = this.vehicle.x;
      this.y = this.vehicle.y + 0.5;
      this.z = this.vehicle.z;
      this.totalDistance += Math.abs(this.vehicle.speed) * dt;
      if (this.totalDistance > this.bestDistance) this.bestDistance = this.totalDistance;
      this._updateCamera(dt, true);
      return;
    }

    if (this.boat) {
      this.x = this.boat.x;
      this.y = this.boat.y + 0.8;
      this.z = this.boat.z;
      this.totalDistance += Math.abs(this.boat.speed) * dt;
      this._updateCamera(dt, true);
      return;
    }

    // On-foot movement relative to camera yaw
    this.crouching = input.crouch && !this.swimming;
    this.aiming = input.aim && !this.swimming;
    const moveMag = Math.hypot(input.moveX, input.moveY);
    const wantsSprint = input.sprint && moveMag > 0.2 && !this.crouching && !this.aiming && this.stamina > 3;
    this.sprinting = wantsSprint;

    if (wantsSprint) this.stamina = Math.max(0, this.stamina - dt * 22);
    else this.stamina = Math.min(100, this.stamina + dt * 15);

    const speed = this.swimming ? 6.5 : this.crouching ? 3.5 : wantsSprint ? 12.2 : this.aiming ? 4.8 : 7.4;

    if (moveMag > 0.05) {
      const fwdX = -Math.sin(this.camYaw), fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw), rightZ = -Math.sin(this.camYaw);
      const wx = fwdX * input.moveY + rightX * input.moveX;
      const wz = fwdZ * input.moveY + rightZ * input.moveX;
      const wl = Math.hypot(wx, wz) || 1;
      const vx = (wx / wl) * speed * Math.min(1, moveMag);
      const vz = (wz / wl) * speed * Math.min(1, moveMag);

      const nx = this.x + vx * dt;
      const nz = this.z + vz * dt;
      const [rx, rz] = this.world.resolveHorizontalCollision(nx, nz, this.y, 0.55);
      this.x = rx;
      this.z = rz;
      this.totalDistance += Math.hypot(vx, vz) * dt;
      if (this.totalDistance > this.bestDistance) this.bestDistance = this.totalDistance;

      if (!this.aiming) {
        const targetYaw = Math.atan2(wx, wz);
        this.yaw = wrapAngle(this.yaw + wrapAngle(targetYaw - this.yaw) * Math.min(1, dt * 12));
      }
      this.animPhase += dt * (wantsSprint ? 14 : 9);
    } else {
      this.animPhase = lerp(this.animPhase, 0, dt * 8);
    }

    if (this.aiming) {
      this.yaw = wrapAngle(this.camYaw + Math.PI);
    }

    const gy = getGroundHeight(this.x, this.z);
    this.swimming = gy < WATER_LEVEL - 0.65 && this.y <= WATER_LEVEL + 0.35;

    if (this.swimming) {
      this.grounded = false;
      const diveTarget = input.crouch ? -4.5 : input.jump ? 0.3 : -0.35;
      this.y = lerp(this.y, Math.max(gy + 0.3, WATER_LEVEL + diveTarget), dt * 4);
      this.vy = 0;
      this.underwater = this.y < WATER_LEVEL - 0.8;
      if (this.underwater) {
        this.oxygen = Math.max(0, this.oxygen - dt * 11);
        if (this.oxygen <= 0) this.takeDamage(dt * 12);
      } else {
        this.oxygen = Math.min(100, this.oxygen + dt * 25);
      }
    } else {
      this.underwater = false;
      this.oxygen = Math.min(100, this.oxygen + dt * 30);
      if (input.jump && this.grounded) {
        this.vy = 9.2;
        this.grounded = false;
      }
      this.vy -= 24 * dt;
      this.y += this.vy * dt;
      if (this.y <= gy) {
        this.y = gy;
        this.vy = 0;
        this.grounded = true;
      }
    }

    this._updateCamera(dt, false);
  }

  getCamForward() {
    const cp = Math.cos(this.camPitch - this.recoilPitch);
    return [
      -Math.sin(this.camYaw) * cp,
      -Math.sin(this.camPitch - this.recoilPitch),
      -Math.cos(this.camYaw) * cp,
    ];
  }

  _updateCamera(dt, inRide) {
    const e = this.engine;
    if (inRide) {
      const target = this.vehicle || this.boat;
      const dist = this.camMode === 1 ? 0.8 : this.camMode === 2 ? 12.5 : 8.2;
      const height = this.camMode === 1 ? 1.6 : this.camMode === 2 ? 4.4 : 2.8;
      if (this.camMode === 1) {
        // First-person dashboard view
        const sy = Math.sin(target.yaw), cy = Math.cos(target.yaw);
        e.camPos = [target.x + sy * 0.4, target.y + 1.45, target.z + cy * 0.4];
        e.camTarget = [target.x + sy * 16, target.y + 1.25, target.z + cy * 16];
      } else {
        const effYaw = this.camYaw;
        const cx = target.x + Math.sin(effYaw) * dist * Math.cos(this.camPitch * 0.5);
        const cz = target.z + Math.cos(effYaw) * dist * Math.cos(this.camPitch * 0.5);
        const cy = Math.max(getGroundHeight(cx, cz) + 0.8, target.y + height + Math.sin(this.camPitch) * 3.5);
        e.camPos = [cx, cy, cz];
        e.camTarget = [target.x, target.y + 1.2, target.z];
      }
      e.fov = (this.vehicle && this.vehicle.speed > 38 ? 72 : 60) * Math.PI / 180;
      return;
    }

    // On-foot Camera
    const curWep = this.inventory.owned[this.inventory.activeIndex];
    const sniperAim = this.aiming && curWep === 'sniper';
    const dist = sniperAim ? 0.3 : this.aiming ? 2.4 : this.camMode === 1 ? 0.4 : 5.2;
    const shoulder = this.aiming ? 0.55 : 0.0;
    const eyeH = this.crouching ? 1.05 : 1.55;
    const pitch = this.camPitch - this.recoilPitch;

    const sx = Math.cos(this.camYaw) * shoulder;
    const sz = -Math.sin(this.camYaw) * shoulder;
    const ox = Math.sin(this.camYaw) * Math.cos(pitch) * dist;
    const oz = Math.cos(this.camYaw) * Math.cos(pitch) * dist;
    const oy = Math.sin(pitch) * dist;

    const cx = this.x + sx + ox;
    const cz = this.z + sz + oz;
    const cy = Math.max(getGroundHeight(cx, cz) + 0.4, this.y + eyeH + oy);

    e.camPos = [cx, cy, cz];
    e.camTarget = [
      this.x + sx - Math.sin(this.camYaw) * 12,
      this.y + eyeH - Math.sin(pitch) * 12,
      this.z + sz - Math.cos(this.camYaw) * 12,
    ];
    e.fov = (sniperAim ? 20 : this.aiming ? 46 : 60) * Math.PI / 180;
  }

  render() {
    if (this.vehicle || this.boat || this.camMode === 1) return;
    const e = this.engine;
    const m = e.tmpM;
    const crouchOffset = this.crouching ? -0.35 : 0;
    const swimPitch = this.swimming ? 1.15 : 0;
    const swing = Math.sin(this.animPhase) * 0.55;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);

    // Shadow
    if (!this.swimming) {
      mat4TRS(m, this.x, getGroundHeight(this.x, this.z) + 0.04, this.z, 0, 0, 0, 1, 1, 1);
      e.drawMesh(this.shadowGeo, m);
    }

    // Torso & Head
    mat4TRS(m, this.x, this.y + 1.05 + crouchOffset, this.z, swimPitch, this.yaw, 0, 1, 1, 1);
    e.drawMesh(this.torsoGeo, m);
    mat4TRS(m, this.x, this.y + 1.58 + crouchOffset, this.z, swimPitch * 0.5, this.yaw, 0, 1, 1, 1);
    e.drawMesh(this.headGeo, m);

    // Legs
    for (const side of [-0.15, 0.15]) {
      const lx = this.x + side * cy;
      const lz = this.z - side * sy;
      const legRot = (side < 0 ? swing : -swing) + swimPitch * 0.8;
      mat4TRS(m, lx, this.y + 0.72 + crouchOffset * 0.5, lz, legRot, this.yaw, 0, 1, 1, 1);
      e.drawMesh(this.limbGeo, m, [0.16, 0.2, 0.32]);
    }

    // Arms & Held Weapon
    for (const side of [-0.36, 0.36]) {
      const ax = this.x + side * cy;
      const az = this.z - side * sy;
      const armRot = side > 0 && (this.aiming || this.fireCd > 0) ? -1.4 : (side < 0 ? -swing : swing) * 0.8;
      mat4TRS(m, ax, this.y + 1.32 + crouchOffset, az, armRot, this.yaw, 0, 1, 1, 1);
      e.drawMesh(this.limbGeo, m, [0.92, 0.74, 0.62]);
    }

    const wepId = this.inventory.owned[this.inventory.activeIndex];
    if (wepId) {
      const spec = this.weapons.getSpec(wepId);
      const wx = this.x + 0.36 * cy + 0.22 * sy;
      const wz = this.z - 0.36 * sy + 0.22 * cy;
      mat4TRS(m, wx, this.y + 1.25 + crouchOffset, wz, 0, this.yaw, 0, 1, 1, 1);
      e.drawMesh(this.weapons.gunGeo, m, spec.col);
    }
  }
}
