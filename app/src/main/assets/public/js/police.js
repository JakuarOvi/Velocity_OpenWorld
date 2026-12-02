// ============================================================================
// police.js — 5-Star Wanted System, Patrols, Chases, Roadblocks & Escape
// ============================================================================
import { clamp } from './engine3d.js';
import { getGroundHeight } from './world.js';

export class PoliceSystem {
  constructor(engine, world, vehicles, npcs) {
    this.engine = engine;
    this.world = world;
    this.vehicles = vehicles;
    this.npcs = npcs;

    this.stars = 0;
    this.heat = 0;
    this.searching = false;
    this.escapeTimer = 0;
    this.spawnTimer = 2;
    this.policeCars = [];
    this.roadblockSpawned = false;
  }

  addCrime(amount, minStars = 1) {
    this.heat = clamp(this.heat + amount, 0, 500);
    const calc = Math.min(5, Math.max(minStars, Math.ceil(this.heat / 90)));
    if (calc > this.stars) this.stars = calc;
    this.searching = false;
    this.escapeTimer = 14 + this.stars * 3;
  }

  clearWanted() {
    this.stars = 0;
    this.heat = 0;
    this.searching = false;
    this.roadblockSpawned = false;
    for (const c of this.policeCars) {
      c.sirenOn = false;
      c.driver = null;
    }
    this.policeCars = [];
    for (const n of this.npcs.npcs) {
      if (n.role === 'police' || n.role === 'swat' || n.role === 'military') {
        n.dead = true;
      }
    }
  }

  update(dt, player) {
    // Restricted Military Base trespass check
    if (Math.hypot(player.x + 660, player.z + 430) < 120 && this.stars < 3) {
      this.addCrime(260, 3);
    }

    if (this.stars === 0) return;

    // Spawn pursuit units up to star cap
    this.spawnTimer -= dt;
    const desiredCars = this.stars >= 2 ? Math.min(4, this.stars) : 0;
    if (this.spawnTimer <= 0 && this.policeCars.length < desiredCars) {
      this.spawnTimer = 4.5;
      const ang = Math.random() * Math.PI * 2;
      const sx = clamp(player.x + Math.cos(ang) * 75, -900, 320);
      const sz = clamp(player.z + Math.sin(ang) * 75, -750, 500);
      if (getGroundHeight(sx, sz) > 0.8) {
        const car = this.vehicles.spawnVehicle('vcpd', sx, sz, 0, { sirenOn: true });
        car.driver = 'police';
        this.policeCars.push(car);
        const role = this.stars >= 5 ? 'military' : this.stars >= 4 ? 'swat' : 'police';
        this.npcs.spawnNpc(role, sx + 2, sz, { aggro: true });
      }
    }

    // 3+ stars roadblock ahead of player
    if (this.stars >= 3 && !this.roadblockSpawned && this.policeCars.length < 5) {
      this.roadblockSpawned = true;
      const fx = clamp(player.x + Math.sin(player.yaw) * 65, -750, 290);
      const fz = clamp(player.z + Math.cos(player.yaw) * 65, -600, 480);
      if (getGroundHeight(fx, fz) > 0.8) {
        const rb = this.vehicles.spawnVehicle('vcpd', fx, fz, player.yaw + Math.PI * 0.5, { sirenOn: true });
        rb.driver = 'police';
        this.policeCars.push(rb);
        this.npcs.spawnNpc(this.stars >= 4 ? 'swat' : 'police', fx + 3, fz, { aggro: true });
        this.npcs.spawnNpc(this.stars >= 4 ? 'swat' : 'police', fx - 3, fz, { aggro: true });
      }
    }

    // Chase AI for police cruisers
    let closeCop = false;
    for (let i = this.policeCars.length - 1; i >= 0; i--) {
      const c = this.policeCars[i];
      if (c.destroyed || c.driver !== 'police') {
        this.policeCars.splice(i, 1);
        continue;
      }
      const dx = player.x - c.x;
      const dz = player.z - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 62) closeCop = true;
      if (dist > 220) {
        c.x = clamp(player.x + (Math.random() - 0.5) * 90, -850, 310);
        c.z = clamp(player.z + (Math.random() - 0.5) * 90, -700, 480);
        c.y = getGroundHeight(c.x, c.z);
        continue;
      }
      c.yaw = Math.atan2(dx, dz);
      const chaseSpd = dist > 14 ? 26 + this.stars * 2.5 : 0;
      c.speed = chaseSpd;
      c.wheelRot += chaseSpd * dt * 2.2;
      if (chaseSpd > 0) {
        const nx = c.x + Math.sin(c.yaw) * chaseSpd * dt;
        const nz = c.z + Math.cos(c.yaw) * chaseSpd * dt;
        const [rx, rz] = this.world.resolveHorizontalCollision(nx, nz, c.y, 1.5);
        if (getGroundHeight(rx, rz) > 0.5) {
          c.x = rx;
          c.z = rz;
          c.y = getGroundHeight(rx, rz);
        }
      }
    }

    // Foot cops proximity check
    for (const n of this.npcs.npcs) {
      if (!n.dead && (n.role === 'police' || n.role === 'swat' || n.role === 'military')) {
        if (Math.hypot(n.x - player.x, n.z - player.z) < 58) closeCop = true;
      }
    }

    // Search & Escape cooldown when out of sight
    if (closeCop) {
      this.searching = false;
      this.escapeTimer = 14 + this.stars * 2;
    } else {
      this.searching = true;
      this.escapeTimer -= dt;
      if (this.escapeTimer <= 0) {
        this.clearWanted();
      }
    }
  }
}
