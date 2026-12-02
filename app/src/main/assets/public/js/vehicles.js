// ============================================================================
// vehicles.js — Complete 11-Class Vehicle Fleet, Physics, Damage, Garage
// ============================================================================
import { GeoBuilder, clamp, lerp, mat4TRS } from './engine3d.js';
import { getGroundHeight } from './world.js';

export const VEHICLE_CATALOG = [
  { id: 'aurora_gt', name: 'Aurora GT', kind: 'Sedan', price: 0, vmax: 42, acc: 22, steer: 2.3, hp: 140, color: [0.18, 0.52, 0.92] },
  { id: 'falcon_rs', name: 'Falcon RS', kind: 'Sports Car', price: 2200, vmax: 56, acc: 30, steer: 2.6, hp: 130, color: [0.92, 0.18, 0.22] },
  { id: 'bison_x', name: 'Bison X', kind: 'SUV', price: 1800, vmax: 40, acc: 21, steer: 2.0, hp: 190, color: [0.16, 0.56, 0.42] },
  { id: 'apex_venom', name: 'Apex Venom', kind: 'Supercar', price: 5500, vmax: 68, acc: 38, steer: 2.7, hp: 125, color: [1.0, 0.52, 0.08] },
  { id: 'sovereign', name: 'Sovereign V12', kind: 'Luxury', price: 4200, vmax: 48, acc: 25, steer: 2.2, hp: 165, color: [0.18, 0.20, 0.26] },
  { id: 'vcpd', name: 'VCPD Interceptor', kind: 'Police', price: 0, vmax: 54, acc: 29, steer: 2.5, hp: 170, color: [0.12, 0.22, 0.42], police: true },
  { id: 'rancher', name: 'Rancher 4x4', kind: 'Pickup Truck', price: 1600, vmax: 39, acc: 20, steer: 2.1, hp: 185, color: [0.68, 0.28, 0.16] },
  { id: 'volt_viper', name: 'Volt Viper', kind: 'Motorcycle', price: 1400, vmax: 58, acc: 34, steer: 3.1, hp: 85, color: [0.05, 0.85, 0.95], bike: true },
  { id: 'metro_bus', name: 'Metro Coach', kind: 'Bus', price: 2600, vmax: 32, acc: 14, steer: 1.5, hp: 280, color: [0.85, 0.72, 0.16] },
  { id: 'titan_truck', name: 'Titan Hauler', kind: 'Truck', price: 3200, vmax: 34, acc: 15, steer: 1.6, hp: 310, color: [0.55, 0.58, 0.62] },
  { id: 'dune_crusher', name: 'Dune Crusher', kind: 'Off-Road', price: 2400, vmax: 46, acc: 26, steer: 2.5, hp: 175, color: [0.82, 0.78, 0.22] },
];

export const PAINT_COLORS = [
  [0.92, 0.18, 0.22], [0.18, 0.52, 0.92], [1.0, 0.52, 0.08], [0.16, 0.72, 0.44],
  [0.95, 0.82, 0.16], [0.64, 0.24, 0.92], [0.92, 0.94, 0.96], [0.14, 0.16, 0.20],
  [0.05, 0.85, 0.95], [0.95, 0.22, 0.62],
];

export class VehicleManager {
  constructor(engine, world) {
    this.engine = engine;
    this.world = world;
    this.gl = engine.gl;
    this.vehicles = [];
    this.geos = {};
    this._buildGeos();
    this._spawnInitialFleet();
  }

  _buildGeos() {
    const gl = this.gl;
    // Wheel
    this.wheelGeo = new GeoBuilder()
      .addCylinder(0, 0, 0, 0.42, 0.42, 0.3, 12, 0.14, 0.15, 0.17, 'x')
      .addCylinder(0, 0, 0, 0.24, 0.24, 0.32, 8, 0.76, 0.78, 0.82, 'x')
      .build(gl);
    this.shadowGeo = new GeoBuilder().addBox(0, 0, 0, 2.3, 0.05, 4.6, 0.03, 0.03, 0.04).build(gl);
    this.lightGeo = new GeoBuilder().addBox(0, 0, 0, 0.36, 0.2, 0.12, 1, 1, 1).build(gl);
    this.sirenGeo = new GeoBuilder().addBox(0, 0, 0, 0.5, 0.22, 0.3, 1, 1, 1).build(gl);

    for (const spec of VEHICLE_CATALOG) {
      const gb = new GeoBuilder();
      if (spec.bike) {
        gb.addBox(0, 0.55, 0, 0.42, 0.48, 1.8, 1, 1, 1);
        gb.addBox(0, 0.85, 0.45, 0.65, 0.22, 0.35, 0.2, 0.22, 0.25);
        gb.addBox(0, 0.72, -0.35, 0.36, 0.16, 0.65, 0.15, 0.15, 0.18);
      } else if (spec.kind === 'Bus') {
        gb.addBox(0, 1.5, 0, 2.5, 2.3, 8.2, 1, 1, 1);
        gb.addBox(0, 1.85, 0.1, 2.54, 0.9, 7.6, 0.22, 0.34, 0.46);
      } else if (spec.kind === 'Truck') {
        gb.addBox(0, 1.3, 1.6, 2.4, 1.8, 2.3, 1, 1, 1);
        gb.addBox(0, 1.55, -1.6, 2.45, 2.1, 4.2, 0.72, 0.75, 0.8);
      } else if (spec.kind === 'Pickup Truck') {
        gb.addBox(0, 0.78, 0.4, 2.05, 0.75, 3.8, 1, 1, 1);
        gb.addBox(0, 1.35, 0.55, 1.85, 0.72, 1.65, 0.92, 0.94, 0.96);
        gb.addBox(0, 0.82, -1.35, 1.95, 0.65, 1.6, 0.25, 0.27, 0.3);
      } else if (spec.kind === 'SUV' || spec.kind === 'Off-Road') {
        gb.addBox(0, 0.82, 0, 2.1, 0.78, 4.4, 1, 1, 1);
        gb.addBox(0, 1.42, -0.15, 1.88, 0.68, 2.5, 0.88, 0.92, 0.96);
        gb.addBox(0, 1.4, -0.15, 1.92, 0.5, 2.35, 0.15, 0.22, 0.3);
      } else if (spec.kind === 'Supercar' || spec.kind === 'Sports Car') {
        gb.addBox(0, 0.6, 0, 2.05, 0.55, 4.4, 1, 1, 1);
        gb.addBox(0, 1.02, -0.1, 1.65, 0.46, 1.95, 0.15, 0.22, 0.3);
        gb.addBox(0, 1.05, -1.95, 1.95, 0.12, 0.42, 0.15, 0.15, 0.18); // rear wing
      } else {
        // Sedan / Luxury / Police
        gb.addBox(0, 0.68, 0, 2.0, 0.64, 4.4, 1, 1, 1);
        gb.addBox(0, 1.2, -0.15, 1.72, 0.52, 2.2, 0.18, 0.25, 0.34);
        if (spec.police) {
          gb.addBox(0, 1.48, -0.15, 1.68, 0.12, 2.0, 0.95, 0.95, 0.95);
        }
      }
      this.geos[spec.id] = gb.build(gl);
    }
  }

  spawnVehicle(specId, x, z, yaw = 0, options = {}) {
    const spec = VEHICLE_CATALOG.find((v) => v.id === specId) || VEHICLE_CATALOG[0];
    const y = getGroundHeight(x, z);
    const v = {
      id: Math.random().toString(36).slice(2, 9),
      specId: spec.id,
      spec,
      x,
      y,
      z,
      vy: 0,
      yaw,
      speed: 0,
      steerVis: 0,
      wheelRot: 0,
      roll: 0,
      pitch: 0,
      hp: spec.hp,
      maxHp: spec.hp,
      color: options.color ? [...options.color] : [...spec.color],
      turboLevel: options.turboLevel || 0,
      driver: null, // 'player' | 'npc' | 'police' | null
      npcRoute: options.npcRoute || null,
      sirenOn: Boolean(options.sirenOn),
      headlights: false,
      boost: 100,
      gear: 1,
      destroyed: false,
      respawnTimer: 0,
    };
    this.vehicles.push(v);
    return v;
  }

  _spawnInitialFleet() {
    // Player starter Aurora GT & nearby Falcon RS + Volt Viper
    this.spawnVehicle('aurora_gt', 6, -18, 0);
    this.spawnVehicle('falcon_rs', -18, -28, 0.3);
    this.spawnVehicle('volt_viper', 16, -8, -0.4);
    this.spawnVehicle('bison_x', -240, 145, 1.57);
    this.spawnVehicle('apex_venom', -205, 195, 0);
    this.spawnVehicle('sovereign', 55, -205, 0);
    this.spawnVehicle('rancher', -480, -45, 1.57);
    this.spawnVehicle('dune_crusher', -645, 210, 0);
    this.spawnVehicle('titan_truck', -505, 385, 0.6);
    this.spawnVehicle('metro_bus', -4, 140, 0);
    this.spawnVehicle('vcpd', 200, 16, 1.57);
    this.spawnVehicle('vcpd', 200, -16, 1.57);
    // Military Base armored trucks
    this.spawnVehicle('rancher', -655, -395, 0, { color: [0.34, 0.38, 0.28] });
    // Lighthouse island car
    this.spawnVehicle('dune_crusher', 605, -180, -1.57);
  }

  findNearestEnterable(px, py, pz, maxDist = 5.5) {
    let best = null, bd = maxDist;
    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      const d = Math.hypot(v.x - px, v.z - pz);
      if (d < bd && Math.abs(v.y - py) < 4) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  damageVehicle(v, dmg) {
    if (v.destroyed) return;
    v.hp = Math.max(0, v.hp - dmg);
    if (v.hp === 0) {
      v.destroyed = true;
      v.respawnTimer = 25;
      for (let i = 0; i < 40; i++) {
        this.engine.spawnParticle(
          v.x + (Math.random() - 0.5) * 2,
          v.y + 1 + Math.random() * 2,
          v.z + (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 14,
          4 + Math.random() * 12,
          (Math.random() - 0.5) * 14,
          1, 0.45 + Math.random() * 0.4, 0.1, 0.95, 26, 0.9
        );
      }
    }
  }

  updatePlayerDriven(v, input, dt, nightFactor, rainFactor, audio) {
    if (v.destroyed) return;
    const spec = v.spec;
    const vmax = spec.vmax * (1 + v.turboLevel * 0.15);
    const acc = spec.acc * (1 + v.turboLevel * 0.18);

    const thr = input.gas ? 1 : 0;
    const brk = input.brake ? 1 : 0;
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const boosting = input.boost && v.boost > 2 && thr > 0;

    if (boosting) {
      v.boost = Math.max(0, v.boost - dt * 28);
      if (Math.random() < 0.7) {
        this.engine.spawnParticle(
          v.x - Math.sin(v.yaw) * 2.2, v.y + 0.5, v.z - Math.cos(v.yaw) * 2.2,
          0, 0.8, 0, 0.2, 0.85, 1.0, 0.85, 12, 0.25
        );
      }
    } else {
      v.boost = Math.min(100, v.boost + dt * 5);
    }

    const effMax = boosting ? vmax * 1.32 : vmax;
    const effAcc = boosting ? acc * 1.55 : acc;

    // Acceleration / Braking / Reverse
    if (thr > 0) {
      v.speed += effAcc * dt;
    } else if (brk > 0) {
      if (v.speed > 1.5) v.speed -= acc * 1.9 * dt;
      else v.speed -= acc * 0.7 * dt;
    } else {
      // Rolling drag
      v.speed *= Math.max(0, 1 - dt * 1.35);
    }

    if (input.handbrake) {
      v.speed *= Math.max(0, 1 - dt * 2.8);
    }

    v.speed = clamp(v.speed, -vmax * 0.38, effMax);

    // Speed-sensitive steering
    const speedNorm = clamp(Math.abs(v.speed) / 8, 0, 1);
    const highSpeedDamp = 1.0 - clamp(Math.abs(v.speed) / effMax, 0, 1) * 0.42;
    const turnDir = v.speed >= -0.2 ? 1 : -1;
    v.yaw += steerIn * spec.steer * highSpeedDamp * speedNorm * turnDir * dt;

    v.steerVis = lerp(v.steerVis, steerIn * 0.5, dt * 10);
    v.wheelRot += v.speed * dt * 2.3;
    const targetRoll = spec.bike ? -steerIn * speedNorm * 0.35 : -steerIn * speedNorm * 0.08;
    const targetPitch = (thr ? -0.04 : brk ? 0.05 : 0) * speedNorm;
    v.roll = lerp(v.roll, targetRoll, dt * 8);
    v.pitch = lerp(v.pitch, targetPitch, dt * 8);

    // Gearbox indicator (1..5)
    const ratio = Math.abs(v.speed) / vmax;
    v.gear = v.speed < -0.5 ? 'R' : clamp(Math.floor(ratio * 5) + 1, 1, 5);

    const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
    const nz = v.z + Math.cos(v.yaw) * v.speed * dt;

    // Stunt ramps launch
    for (const r of this.world.ramps) {
      if (Math.hypot(nx - r.x, nz - r.z) < r.r && Math.abs(v.speed) > 20 && v.vy <= 0.1) {
        v.vy = Math.min(18, Math.abs(v.speed) * 0.35);
      }
    }

    // Collision
    const [rx, rz] = this.world.resolveHorizontalCollision(nx, nz, v.y, spec.bike ? 0.8 : 1.5);
    if (Math.hypot(rx - nx, rz - nz) > 0.08 && Math.abs(v.speed) > 16) {
      this.damageVehicle(v, Math.abs(v.speed) * 0.35);
      v.speed *= -0.25;
      audio?.playTone(110, 0.12, 'sawtooth', 0.25);
    }
    v.x = rx;
    v.z = rz;

    // Gravity & Ground
    const gy = getGroundHeight(v.x, v.z);
    v.vy -= 26 * dt;
    v.y += v.vy * dt;
    if (v.y <= gy) {
      v.y = gy;
      v.vy = 0;
    }

    // Water flood check
    if (v.y < -1.1) {
      v.speed *= 0.85;
      this.damageVehicle(v, dt * 25);
    }

    // Smoke when damaged
    if (v.hp < v.maxHp * 0.45 && Math.random() < 0.35) {
      const dark = v.hp < v.maxHp * 0.2 ? 0.15 : 0.65;
      this.engine.spawnParticle(
        v.x + Math.sin(v.yaw) * 1.6, v.y + 1.2, v.z + Math.cos(v.yaw) * 1.6,
        0, 2.5, 0, dark, v.hp < v.maxHp * 0.2 ? 0.3 : dark, dark, 0.7, 14, 0.7
      );
    }

    v.headlights = v.headlights || nightFactor > 0.35 || rainFactor > 0.3;
  }

  updatePassive(dt) {
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.destroyed) {
        v.respawnTimer -= dt;
        if (v.respawnTimer <= 0 && !v.driver) {
          v.destroyed = false;
          v.hp = v.maxHp;
        }
        continue;
      }
      if (v.driver !== 'player') {
        const gy = getGroundHeight(v.x, v.z);
        v.y = gy;
      }
    }
  }

  render() {
    const e = this.engine;
    const t = e.env.time;
    const m = e.tmpM;
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - e.camPos[0], v.z - e.camPos[2]) > 420) continue;

      // Shadow
      mat4TRS(m, v.x, v.y + 0.06, v.z, 0, v.yaw, 0, v.spec.bike ? 0.5 : 1.0, 1, v.spec.bike ? 0.55 : 1.0);
      e.drawMesh(this.shadowGeo, m, [1, 1, 1], null, 0);

      // Chassis
      const bodyCol = v.destroyed ? [0.15, 0.15, 0.16] : v.color;
      mat4TRS(m, v.x, v.y + 0.12, v.z, v.pitch, v.yaw, v.roll, 1, 1, 1);
      e.drawMesh(this.geos[v.specId], m, bodyCol);

      // Wheels
      const wheelPos = v.spec.bike
        ? [[0, 0.42, 0.65], [0, 0.42, -0.65]]
        : [[-0.95, 0.42, 1.35], [0.95, 0.42, 1.35], [-0.95, 0.42, -1.35], [0.95, 0.42, -1.35]];
      const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw);
      for (let wi = 0; wi < wheelPos.length; wi++) {
        const [lx, ly, lz] = wheelPos[wi];
        const wx = v.x + lx * cy + lz * sy;
        const wz = v.z - lx * sy + lz * cy;
        const front = wi < (v.spec.bike ? 1 : 2);
        mat4TRS(m, wx, v.y + ly, wz, v.wheelRot, v.yaw + (front ? v.steerVis : 0), 0, 1, 1, 1);
        e.drawMesh(this.wheelGeo, m);
      }

      // Headlights & Police Siren
      if (!v.destroyed && (v.headlights || v.driver === 'player')) {
        const hlEm = v.headlights ? 1.0 : 0.2;
        for (const sx of [-0.62, 0.62]) {
          const hx = v.x + sx * cy + 2.18 * sy;
          const hz = v.z - sx * sy + 2.18 * cy;
          mat4TRS(m, hx, v.y + 0.72, hz, 0, v.yaw, 0, 1, 1, 1);
          e.drawMesh(this.lightGeo, m, [1.0, 0.96, 0.8], null, hlEm);
        }
      }
      if (v.spec.police && v.sirenOn && !v.destroyed) {
        const flash = Math.floor(t * 9) % 2 === 0;
        mat4TRS(m, v.x + (-0.35) * cy, v.y + 1.62, v.z - (-0.35) * sy, 0, v.yaw, 0, 1, 1, 1);
        e.drawMesh(this.sirenGeo, m, flash ? [1, 0.1, 0.15] : [0.2, 0.2, 0.3], null, flash ? 1.2 : 0.1);
        mat4TRS(m, v.x + 0.35 * cy, v.y + 1.62, v.z - 0.35 * sy, 0, v.yaw, 0, 1, 1, 1);
        e.drawMesh(this.sirenGeo, m, !flash ? [0.15, 0.5, 1.0] : [0.2, 0.2, 0.3], null, !flash ? 1.2 : 0.1);
      }
    }
  }
}
