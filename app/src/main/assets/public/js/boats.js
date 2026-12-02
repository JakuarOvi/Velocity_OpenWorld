// ============================================================================
// boats.js — Sea & Boat System (Speedboat, Fishing Boat, Yacht + Buoyancy)
// ============================================================================
import { GeoBuilder, clamp, lerp, mat4TRS } from './engine3d.js';
import { WATER_LEVEL, getGroundHeight } from './world.js';

export const BOAT_CATALOG = [
  { id: 'jetrunner', name: 'JetRunner Speedboat', price: 0, vmax: 44, acc: 24, steer: 2.2, len: 5.5, w: 2.0, color: [0.95, 0.35, 0.15] },
  { id: 'seagull', name: 'SeaGull Fishing Boat', price: 2200, vmax: 28, acc: 14, steer: 1.7, len: 6.8, w: 2.5, color: [0.25, 0.65, 0.85] },
  { id: 'azimut', name: 'Azimut Lux Yacht', price: 9500, vmax: 36, acc: 17, steer: 1.5, len: 11.0, w: 3.6, color: [0.95, 0.96, 0.98] },
];

export class BoatManager {
  constructor(engine) {
    this.engine = engine;
    this.gl = engine.gl;
    this.boats = [];
    this.geos = {};
    this._buildGeos();
    this._spawnInitialBoats();
  }

  _buildGeos() {
    const gl = this.gl;
    for (const spec of BOAT_CATALOG) {
      const gb = new GeoBuilder();
      gb.addBox(0, 0.45, 0, spec.w, 0.9, spec.len, 1, 1, 1);
      gb.addBox(0, 1.1, spec.len * 0.08, spec.w * 0.72, 0.7, spec.len * 0.4, 0.92, 0.95, 0.98);
      if (spec.id === 'azimut') {
        gb.addBox(0, 1.8, -spec.len * 0.08, spec.w * 0.62, 0.65, spec.len * 0.38, 0.2, 0.32, 0.48);
      }
      this.geos[spec.id] = gb.build(gl);
    }
  }

  spawnBoat(specId, x, z, yaw = 0) {
    const spec = BOAT_CATALOG.find((b) => b.id === specId) || BOAT_CATALOG[0];
    const boat = {
      id: Math.random().toString(36).slice(2, 9),
      specId: spec.id,
      spec,
      x,
      y: WATER_LEVEL,
      z,
      yaw,
      speed: 0,
      roll: 0,
      pitch: 0,
      hp: 200,
      maxHp: 200,
      boost: 100,
      driver: null,
    };
    this.boats.push(boat);
    return boat;
  }

  _spawnInitialBoats() {
    // Harbor Docks
    this.spawnBoat('jetrunner', 425, 470, 1.57);
    this.spawnBoat('seagull', 430, 505, 1.2);
    this.spawnBoat('azimut', 450, 440, 1.57);
    // Beach & Islands
    this.spawnBoat('jetrunner', 405, 165, 1.57);
    this.spawnBoat('jetrunner', 555, 360, -1.57);
    this.spawnBoat('seagull', -160, 682, 3.14);
  }

  findNearest(px, pz, maxDist = 7.5) {
    let best = null, bd = maxDist;
    for (const b of this.boats) {
      const d = Math.hypot(b.x - px, b.z - pz);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  updateBoat(b, input, dt) {
    const spec = b.spec;
    const thr = input.gas ? 1 : 0;
    const brk = input.brake ? 1 : 0;
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    if (thr) b.speed += spec.acc * dt;
    else if (brk) b.speed -= spec.acc * 0.9 * dt;
    else b.speed *= Math.max(0, 1 - dt * 1.1);

    const boosting = input.boost && b.boost > 2 && thr > 0;
    if (boosting) b.boost = Math.max(0, b.boost - dt * 25);
    else b.boost = Math.min(100, b.boost + dt * 8);

    b.speed = clamp(b.speed, -spec.vmax * 0.35, boosting ? spec.vmax * 1.25 : spec.vmax);
    b.yaw += steerIn * spec.steer * clamp(Math.abs(b.speed) / 6 + 0.25, 0.25, 1) * dt;

    const nx = clamp(b.x + Math.sin(b.yaw) * b.speed * dt, -1120, 1120);
    const nz = clamp(b.z + Math.cos(b.yaw) * b.speed * dt, -1120, 1120);
    // Keep boats in water (don't beach deeply)
    if (getGroundHeight(nx, nz) < 0.25) {
      b.x = nx;
      b.z = nz;
    } else {
      b.speed *= -0.3;
    }

    const t = this.engine.env.time;
    const wave = Math.sin(b.x * 0.09 + t * 2.1) * 0.35 + Math.cos(b.z * 0.11 + t * 1.7) * 0.30;
    b.y = WATER_LEVEL + wave;
    b.roll = lerp(b.roll, -steerIn * 0.16 + Math.sin(t * 2 + b.x) * 0.05, dt * 6);
    b.pitch = lerp(b.pitch, -clamp(b.speed / spec.vmax, -0.5, 1) * 0.08, dt * 6);

    // Wake foam
    if (Math.abs(b.speed) > 4 && Math.random() < 0.65) {
      this.engine.spawnParticle(
        b.x - Math.sin(b.yaw) * (spec.len * 0.5),
        b.y + 0.2,
        b.z - Math.cos(b.yaw) * (spec.len * 0.5),
        (Math.random() - 0.5) * 3, 1.2, (Math.random() - 0.5) * 3,
        0.88, 0.96, 1.0, 0.75, 14, 0.6
      );
    }
  }

  updateIdle(dt) {
    const t = this.engine.env.time;
    for (const b of this.boats) {
      if (b.driver !== 'player') {
        const wave = Math.sin(b.x * 0.09 + t * 2.1) * 0.3 + Math.cos(b.z * 0.11 + t * 1.7) * 0.25;
        b.y = WATER_LEVEL + wave;
        b.roll = Math.sin(t * 1.5 + b.z) * 0.04;
      }
    }
  }

  render() {
    const e = this.engine;
    const m = e.tmpM;
    for (const b of this.boats) {
      if (Math.hypot(b.x - e.camPos[0], b.z - e.camPos[2]) > 500) continue;
      mat4TRS(m, b.x, b.y, b.z, b.pitch, b.yaw, b.roll, 1, 1, 1);
      e.drawMesh(this.geos[b.specId], m, b.spec.color);
    }
  }
}
