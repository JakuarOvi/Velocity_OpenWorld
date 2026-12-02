// ============================================================================
// weapons.js — Complete 8-Weapon Arsenal, Shooting, Recoil, Reload, Grenades
// ============================================================================
import { GeoBuilder, mat4TRS } from './engine3d.js';
import { getGroundHeight } from './world.js';

export const WEAPON_CATALOG = [
  { id: 'pistol', name: '9mm Pistol', price: 250, ammoPrice: 40, dmg: 24, rate: 0.28, mag: 12, reload: 1.1, spread: 0.02, recoil: 0.03, range: 95, pellets: 1, kind: 'pistol', col: [0.22, 0.24, 0.28] },
  { id: 'revolver', name: '.357 Revolver', price: 650, ammoPrice: 60, dmg: 52, rate: 0.52, mag: 6, reload: 1.5, spread: 0.012, recoil: 0.07, range: 115, pellets: 1, kind: 'sniper', col: [0.75, 0.78, 0.82] },
  { id: 'smg', name: 'MP-Rush SMG', price: 1100, ammoPrice: 70, dmg: 17, rate: 0.09, mag: 32, reload: 1.3, spread: 0.045, recoil: 0.025, range: 85, pellets: 1, kind: 'smg', col: [0.16, 0.18, 0.22] },
  { id: 'rifle', name: 'M4 Assault Rifle', price: 1900, ammoPrice: 90, dmg: 28, rate: 0.11, mag: 30, reload: 1.6, spread: 0.022, recoil: 0.035, range: 145, pellets: 1, kind: 'rifle', col: [0.24, 0.28, 0.24] },
  { id: 'shotgun', name: 'Combat Shotgun', price: 1500, ammoPrice: 80, dmg: 18, rate: 0.72, mag: 8, reload: 1.9, spread: 0.085, recoil: 0.09, range: 52, pellets: 6, kind: 'shotgun', col: [0.35, 0.24, 0.16] },
  { id: 'sniper', name: 'Longshot .50 Sniper', price: 3200, ammoPrice: 120, dmg: 115, rate: 1.05, mag: 5, reload: 2.2, spread: 0.002, recoil: 0.11, range: 260, pellets: 1, kind: 'sniper', col: [0.2, 0.25, 0.2] },
  { id: 'lmg', name: 'M249 Machine Gun', price: 4200, ammoPrice: 150, dmg: 30, rate: 0.08, mag: 80, reload: 2.6, spread: 0.04, recoil: 0.045, range: 155, pellets: 1, kind: 'rifle', col: [0.28, 0.30, 0.32] },
  { id: 'grenade', name: 'Frag Grenade', price: 350, ammoPrice: 150, dmg: 140, rate: 0.8, mag: 1, reload: 0.6, spread: 0.01, recoil: 0.02, range: 45, pellets: 1, isThrown: true, kind: 'grenade', col: [0.22, 0.44, 0.22] },
];

export class WeaponSystem {
  constructor(engine, world) {
    this.engine = engine;
    this.world = world;
    this.gl = engine.gl;
    this.tracers = [];
    this.grenades = [];
    this.tracerGeo = new GeoBuilder().addBox(0, 0, 0, 0.07, 0.07, 1.4, 1, 0.88, 0.35).build(this.gl);
    this.grenadeGeo = new GeoBuilder().addSphere(0, 0, 0, 0.22, 8, 6, 0.25, 0.45, 0.22).build(this.gl);
    this.gunGeo = new GeoBuilder().addBox(0, 0, 0.22, 0.12, 0.16, 0.65, 1, 1, 1).build(this.gl);
  }

  createDefaultInventory() {
    return {
      owned: ['pistol'],
      activeIndex: 0,
      mag: { pistol: 12 },
      reserve: { pistol: 72 },
    };
  }

  getSpec(id) {
    return WEAPON_CATALOG.find((w) => w.id === id) || WEAPON_CATALOG[0];
  }

  fire(player, camDir, onHitNpc, onHitVehicle, audio, hapticFn) {
    const inv = player.inventory;
    const id = inv.owned[inv.activeIndex];
    if (!id) return false;
    const spec = this.getSpec(id);
    if (player.fireCd > 0 || player.reloadTimer > 0) return false;

    const mag = inv.mag[id] || 0;
    if (mag <= 0) {
      this.startReload(player, audio);
      return false;
    }

    inv.mag[id] = mag - 1;
    player.fireCd = spec.rate;

    // Throw Grenade
    if (spec.isThrown) {
      const ox = player.x + camDir[0] * 0.9;
      const oy = player.y + 1.5;
      const oz = player.z + camDir[2] * 0.9;
      this.grenades.push({
        x: ox, y: oy, z: oz,
        vx: camDir[0] * 22, vy: camDir[1] * 18 + 6, vz: camDir[2] * 22,
        fuse: 2.1,
        dmg: spec.dmg,
      });
      if ((inv.reserve[id] || 0) > 0) {
        inv.reserve[id]--;
        inv.mag[id] = 1;
      }
      audio?.playTone(240, 0.1, 'sine', 0.18);
      return true;
    }

    // Gunfire
    audio?.playGunshot(spec.kind);
    hapticFn?.(18, 90);
    player.recoilPitch += spec.recoil;

    const muzzleX = player.x + Math.sin(player.yaw) * 0.85;
    const muzzleY = player.y + (player.crouching ? 1.0 : 1.45);
    const muzzleZ = player.z + Math.cos(player.yaw) * 0.85;

    // Muzzle flash particles
    for (let i = 0; i < 5; i++) {
      this.engine.spawnParticle(
        muzzleX, muzzleY, muzzleZ,
        camDir[0] * 8 + (Math.random() - 0.5) * 2,
        camDir[1] * 8 + (Math.random() - 0.5) * 2,
        camDir[2] * 8 + (Math.random() - 0.5) * 2,
        1.0, 0.78, 0.22, 0.95, 11, 0.09
      );
    }

    const spreadMult = (player.aiming ? 0.35 : 1.0) * (player.crouching ? 0.6 : 1.0);
    for (let p = 0; p < spec.pellets; p++) {
      const dx = camDir[0] + (Math.random() - 0.5) * spec.spread * spreadMult;
      const dy = camDir[1] + (Math.random() - 0.5) * spec.spread * spreadMult;
      const dz = camDir[2] + (Math.random() - 0.5) * spec.spread * spreadMult;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dir = [dx / len, dy / len, dz / len];

      this.tracers.push({
        x: muzzleX, y: muzzleY, z: muzzleZ,
        vx: dir[0] * 145, vy: dir[1] * 145, vz: dir[2] * 145,
        yaw: Math.atan2(dir[0], dir[2]),
        life: 0.25,
      });

      // Instant hitscan step along ray
      this._raycastShot([muzzleX, muzzleY, muzzleZ], dir, spec.range, spec.dmg, onHitNpc, onHitVehicle);
    }
    return true;
  }

  _raycastShot(origin, dir, range, dmg, onHitNpc, onHitVehicle) {
    const step = 2.0;
    for (let d = 2; d <= range; d += step) {
      const px = origin[0] + dir[0] * d;
      const py = origin[1] + dir[1] * d;
      const pz = origin[2] + dir[2] * d;

      if (onHitNpc && onHitNpc(px, py, pz, dmg)) {
        this._spawnSparks(px, py, pz, [0.95, 0.2, 0.2]);
        return;
      }
      if (onHitVehicle && onHitVehicle(px, py, pz, dmg)) {
        this._spawnSparks(px, py, pz, [1.0, 0.85, 0.3]);
        return;
      }
      // Building/Ground hit
      const [rx, rz] = this.world.resolveHorizontalCollision(px, pz, py, 0.15);
      if (Math.hypot(rx - px, rz - pz) > 0.05 || py <= getGroundHeight(px, pz)) {
        this._spawnSparks(px, py, pz, [0.9, 0.85, 0.65]);
        return;
      }
    }
  }

  _spawnSparks(x, y, z, col) {
    for (let i = 0; i < 6; i++) {
      this.engine.spawnParticle(
        x, y, z,
        (Math.random() - 0.5) * 7, 2 + Math.random() * 5, (Math.random() - 0.5) * 7,
        col[0], col[1], col[2], 0.9, 7, 0.28
      );
    }
  }

  startReload(player, audio) {
    const inv = player.inventory;
    const id = inv.owned[inv.activeIndex];
    if (!id || player.reloadTimer > 0) return;
    const spec = this.getSpec(id);
    const curMag = inv.mag[id] || 0;
    const res = inv.reserve[id] || 0;
    if (curMag >= spec.mag || res <= 0) return;
    player.reloadTimer = spec.reload;
    player.reloadWeaponId = id;
    audio?.playTone(320, 0.08, 'square', 0.12);
  }

  update(dt, player, onExplosion, audio) {
    if (player.fireCd > 0) player.fireCd = Math.max(0, player.fireCd - dt);
    if (player.reloadTimer > 0) {
      player.reloadTimer -= dt;
      if (player.reloadTimer <= 0) {
        const id = player.reloadWeaponId;
        const spec = this.getSpec(id);
        const need = spec.mag - (player.inventory.mag[id] || 0);
        const take = Math.min(need, player.inventory.reserve[id] || 0);
        player.inventory.mag[id] = (player.inventory.mag[id] || 0) + take;
        player.inventory.reserve[id] = (player.inventory.reserve[id] || 0) - take;
        audio?.playTone(540, 0.08, 'triangle', 0.15);
      }
    }

    // Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) { this.tracers.splice(i, 1); continue; }
      tr.x += tr.vx * dt;
      tr.y += tr.vy * dt;
      tr.z += tr.vz * dt;
    }

    // Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vy -= 24 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      const gy = getGroundHeight(g.x, g.z) + 0.22;
      if (g.y < gy) {
        g.y = gy;
        g.vy = -g.vy * 0.45;
        g.vx *= 0.65;
        g.vz *= 0.65;
      }
      if (g.fuse <= 0) {
        this.grenades.splice(i, 1);
        audio?.playExplosion();
        for (let k = 0; k < 42; k++) {
          this.engine.spawnParticle(
            g.x, g.y + 0.5, g.z,
            (Math.random() - 0.5) * 18, 3 + Math.random() * 14, (Math.random() - 0.5) * 18,
            1.0, 0.35 + Math.random() * 0.5, 0.08, 0.95, 28, 0.75
          );
        }
        onExplosion?.(g.x, g.y, g.z, 13.0, g.dmg);
      }
    }
  }

  render() {
    const e = this.engine;
    const m = e.tmpM;
    for (const tr of this.tracers) {
      mat4TRS(m, tr.x, tr.y, tr.z, 0, tr.yaw, 0, 1, 1, 1);
      e.drawMesh(this.tracerGeo, m, [1, 0.9, 0.4], null, 1.0);
    }
    for (const g of this.grenades) {
      mat4TRS(m, g.x, g.y, g.z, 0, 0, 0, 1, 1, 1);
      e.drawMesh(this.grenadeGeo, m);
    }
  }
}
