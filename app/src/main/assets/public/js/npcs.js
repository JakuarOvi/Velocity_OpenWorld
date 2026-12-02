// ============================================================================
// npcs.js — Pedestrians, Traffic Cars, Guards, Enemy Gangs, Mission NPCs
// ============================================================================
import { GeoBuilder, mat4TRS, wrapAngle } from './engine3d.js';
import { ROAD_X, ROAD_Z, getGroundHeight } from './world.js';

export class NpcManager {
  constructor(engine, world, vehicles) {
    this.engine = engine;
    this.world = world;
    this.vehicles = vehicles;
    this.gl = engine.gl;
    this.npcs = [];
    this.traffic = [];

    this._buildGeos();
    this._spawnInitial();
  }

  _buildGeos() {
    const gl = this.gl;
    this.headGeo = new GeoBuilder().addBox(0, 0, 0, 0.36, 0.38, 0.36, 0.9, 0.72, 0.6).build(gl);
    this.bodyGeo = new GeoBuilder().addBox(0, 0, 0, 0.54, 0.66, 0.3, 1, 1, 1).build(gl);
    this.legGeo = new GeoBuilder().addBox(0, -0.3, 0, 0.2, 0.62, 0.2, 0.18, 0.2, 0.28).build(gl);
  }

  spawnNpc(role, x, z, opts = {}) {
    const colors = {
      ped: [0.65, 0.48, 0.82],
      guard: [0.15, 0.25, 0.45],
      gang: [0.78, 0.16, 0.22],
      police: [0.14, 0.30, 0.68],
      swat: [0.14, 0.16, 0.20],
      military: [0.32, 0.38, 0.24],
      ally: [0.22, 0.82, 0.45],
    };
    const npc = {
      id: Math.random().toString(36).slice(2, 9),
      role,
      x,
      y: getGroundHeight(x, z),
      z,
      yaw: Math.random() * Math.PI * 2,
      hp: opts.hp || (role === 'swat' || role === 'military' ? 140 : role === 'gang' ? 85 : 55),
      color: opts.color || colors[role] || [0.6, 0.6, 0.7],
      hostile: Boolean(opts.hostile || role === 'gang' || role === 'police' || role === 'swat' || role === 'military'),
      aggro: Boolean(opts.aggro),
      fleeTimer: 0,
      fireCd: 1 + Math.random(),
      phase: Math.random() * 6,
      missionTag: opts.missionTag || null,
      dead: false,
      respawn: 0,
    };
    this.npcs.push(npc);
    return npc;
  }

  _spawnInitial() {
    // City Pedestrians
    const pedColors = [[0.85, 0.4, 0.4], [0.35, 0.72, 0.88], [0.88, 0.76, 0.32], [0.65, 0.48, 0.82]];
    for (let i = 0; i < 26; i++) {
      const rx = ROAD_X[i % ROAD_X.length] + (i % 2 === 0 ? 11 : -11);
      const rz = -320 + ((i * 53) % 640);
      this.spawnNpc('ped', rx, rz, { color: pedColors[i % pedColors.length] });
    }
    // Security Guards at Mall & Military Base
    this.spawnNpc('guard', -225, 145, { aggro: false });
    this.spawnNpc('guard', -640, -370, { aggro: true });
    this.spawnNpc('guard', -670, -420, { aggro: true });

    // Gang Territory in Industrial & Harbor
    for (let i = 0; i < 7; i++) {
      this.spawnNpc('gang', -470 + (i - 3) * 18, 430 + (i % 3) * 14, { aggro: false });
    }

    // Road Traffic Cars
    const types = ['aurora_gt', 'bison_x', 'rancher', 'falcon_rs', 'sovereign'];
    for (let i = 0; i < 10; i++) {
      const onX = i % 2 === 0;
      const x = onX ? -350 + i * 65 : ROAD_X[i % ROAD_X.length] + 4;
      const z = onX ? ROAD_Z[i % ROAD_Z.length] + 4 : -260 + i * 55;
      const v = this.vehicles.spawnVehicle(types[i % types.length], x, z, onX ? Math.PI * 0.5 : 0);
      v.driver = 'npc';
      this.traffic.push({ vehicle: v, axis: onX ? 'x' : 'z', dir: 1, speed: 14 + (i % 4) * 3 });
    }
  }

  alertNearby(px, pz, radius = 55) {
    for (const n of this.npcs) {
      if (n.dead) continue;
      const d = Math.hypot(n.x - px, n.z - pz);
      if (d < radius) {
        if (n.role === 'ped') n.fleeTimer = 8;
        if (n.role === 'gang' || n.role === 'guard') n.aggro = true;
      }
    }
  }

  hitAt(px, py, pz, dmg, onKill) {
    for (const n of this.npcs) {
      if (n.dead) continue;
      if (Math.hypot(n.x - px, n.z - pz) < 0.9 && py >= n.y && py <= n.y + 2.1) {
        n.hp -= dmg;
        if (n.role === 'ped') n.fleeTimer = 10;
        else if (n.hostile) n.aggro = true;
        if (n.hp <= 0) {
          n.dead = true;
          n.respawn = n.missionTag ? 9999 : 25;
          onKill?.(n);
        }
        return true;
      }
    }
    return false;
  }

  update(dt, player, audio) {
    const t = this.engine.env.time;
    // Update NPCs
    for (const n of this.npcs) {
      if (n.dead) {
        n.respawn -= dt;
        if (n.respawn <= 0 && !n.missionTag && n.role !== 'police' && n.role !== 'swat' && n.role !== 'military') {
          n.dead = false;
          n.hp = 60;
          n.aggro = false;
        }
        continue;
      }

      const dx = player.x - n.x;
      const dz = player.z - n.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 260 && !n.missionTag) continue;

      let spd = 2.1;
      if (n.fleeTimer > 0) {
        n.fleeTimer -= dt;
        n.yaw = Math.atan2(-dx, -dz);
        spd = 6.4;
      } else if (n.aggro && dist < 85) {
        n.yaw = Math.atan2(dx, dz);
        spd = dist > 18 ? 4.6 : 0;
        n.fireCd -= dt;
        if (n.fireCd <= 0 && dist < 52) {
          n.fireCd = n.role === 'swat' || n.role === 'military' ? 0.55 : 1.05;
          audio?.playGunshot('pistol');
          this.engine.spawnParticle(
            n.x + Math.sin(n.yaw) * 0.6, n.y + 1.4, n.z + Math.cos(n.yaw) * 0.6,
            0, 0, 0, 1, 0.8, 0.2, 0.9, 10, 0.08
          );
          if (Math.random() < (player.vehicle ? 0.35 : 0.65)) {
            if (player.vehicle) this.vehicles.damageVehicle(player.vehicle, 6);
            else player.takeDamage(n.role === 'military' ? 11 : 7);
          }
        }
      } else {
        if (Math.random() < dt * 0.4) n.yaw = wrapAngle(n.yaw + (Math.random() - 0.5) * 1.4);
      }

      if (spd > 0) {
        const nx = n.x + Math.sin(n.yaw) * spd * dt;
        const nz = n.z + Math.cos(n.yaw) * spd * dt;
        const [rx, rz] = this.world.resolveHorizontalCollision(nx, nz, n.y, 0.45);
        if (Math.hypot(rx - nx, rz - nz) > 0.05) n.yaw += Math.PI * 0.7;
        const gy = getGroundHeight(rx, rz);
        if (gy > 0.4) {
          n.x = rx;
          n.z = rz;
          n.y = gy;
        } else {
          n.yaw += Math.PI;
        }
        n.phase += dt * spd * 2.2;
      }
    }

    // Update Road Traffic
    for (const tr of this.traffic) {
      const v = tr.vehicle;
      if (v.driver !== 'npc' || v.destroyed) continue;
      const distP = Math.hypot(v.x - player.x, v.z - player.z);
      const stopRed = this.world.isRedLight(v.x, v.z, tr.axis, t);
      const nearPlayer = distP < 10;
      const curSpd = (stopRed || nearPlayer) ? 0 : tr.speed;
      v.speed = curSpd;
      v.wheelRot += curSpd * dt * 2.2;
      if (curSpd > 0) {
        if (tr.axis === 'x') {
          v.x += tr.dir * curSpd * dt;
          v.yaw = tr.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          if (v.x > 260) tr.dir = -1;
          if (v.x < -560) tr.dir = 1;
        } else {
          v.z += tr.dir * curSpd * dt;
          v.yaw = tr.dir > 0 ? 0 : Math.PI;
          if (v.z > 390) tr.dir = -1;
          if (v.z < -380) tr.dir = 1;
        }
        v.y = getGroundHeight(v.x, v.z);
      }
    }
  }

  render() {
    const e = this.engine;
    const m = e.tmpM;
    for (const n of this.npcs) {
      if (n.dead) continue;
      if (Math.hypot(n.x - e.camPos[0], n.z - e.camPos[2]) > 220) continue;
      const swing = Math.sin(n.phase) * 0.45;
      const cy = Math.cos(n.yaw), sy = Math.sin(n.yaw);
      mat4TRS(m, n.x, n.y + 1.0, n.z, 0, n.yaw, 0, 1, 1, 1);
      e.drawMesh(this.bodyGeo, m, n.color);
      mat4TRS(m, n.x, n.y + 1.52, n.z, 0, n.yaw, 0, 1, 1, 1);
      e.drawMesh(this.headGeo, m);
      for (const s of [-0.14, 0.14]) {
        mat4TRS(m, n.x + s * cy, n.y + 0.65, n.z - s * sy, s < 0 ? swing : -swing, n.yaw, 0, 1, 1, 1);
        e.drawMesh(this.legGeo, m);
      }
    }
  }
}
