// ============================================================================
// interiors.js — Seamless 3D Explorable Building Interiors
// ============================================================================
import { GeoBuilder, mat4TRS } from './engine3d.js';

const INTERIOR_Y = 300.0; // Dedicated interior elevation above city sky

export class InteriorManager {
  constructor(engine) {
    this.engine = engine;
    this.gl = engine.gl;
    this.active = null; // { landmark, returnX, returnY, returnZ }

    this.roomGeo = new GeoBuilder()
      .addBox(0, -0.2, 0, 22, 0.4, 22, 0.36, 0.38, 0.44) // floor
      .addBox(0, 6.2, 0, 22, 0.4, 22, 0.82, 0.84, 0.88) // ceiling
      .addBox(0, 3, -10.8, 22, 6, 0.4, 0.72, 0.75, 0.8) // back wall
      .addBox(-10.8, 3, 0, 0.4, 6, 22, 0.68, 0.72, 0.78) // left wall
      .addBox(10.8, 3, 0, 0.4, 6, 22, 0.68, 0.72, 0.78) // right wall
      .addBox(0, 3, 10.8, 22, 6, 0.4, 0.65, 0.68, 0.74) // front wall
      .build(this.gl);

    this.counterGeo = new GeoBuilder()
      .addBox(0, 0.65, -4, 8, 1.3, 1.6, 0.48, 0.32, 0.22)
      .addBox(-5, 0.5, 2, 3, 1.0, 3, 0.25, 0.55, 0.75)
      .addBox(5, 0.5, 2, 3, 1.0, 3, 0.65, 0.3, 0.28)
      .build(this.gl);

    this.doorGeo = new GeoBuilder().addBox(0, 1.4, 9.6, 2.6, 2.8, 0.4, 0.15, 0.95, 0.45).build(this.gl);
    this.keeperGeo = new GeoBuilder()
      .addBox(0, 1.0, -5.8, 0.6, 1.2, 0.35, 0.2, 0.65, 0.9)
      .addBox(0, 1.85, -5.8, 0.4, 0.4, 0.4, 0.92, 0.74, 0.62)
      .build(this.gl);
  }

  enter(landmark, player) {
    this.active = {
      landmark,
      returnX: player.x,
      returnY: player.y,
      returnZ: player.z,
    };
    player.vehicle = null;
    player.boat = null;
    player.x = 0;
    player.y = INTERIOR_Y + 0.1;
    player.z = 6;
    player.yaw = Math.PI;
  }

  exit(player) {
    if (!this.active) return;
    player.x = this.active.returnX;
    player.y = this.active.returnY + 0.2;
    player.z = this.active.returnZ;
    player.vy = 0;
    this.active = null;
  }

  update(player) {
    if (!this.active) return null;
    // Clamp player inside 20x20 room
    player.x = Math.max(-9.2, Math.min(9.2, player.x));
    player.z = Math.max(-9.2, Math.min(9.2, player.z));
    player.y = INTERIOR_Y;
    player.vy = 0;
    player.grounded = true;

    if (player.z > 7.6 && Math.abs(player.x) < 2.4) {
      return { type: 'exit', label: 'Exit to Street (E / Tap)' };
    }
    if (player.z < -1.2 && Math.abs(player.x) < 4.5) {
      const t = this.active.landmark.interior;
      if (t === 'gunshop') return { type: 'shop_weapons', label: 'Open Gun Store Counter (E)' };
      if (t === 'garage') return { type: 'garage', label: 'Open Garage & Mod Shop (E)' };
      if (t === 'hospital') return { type: 'heal', label: 'Hospital Treatment - $100 (E)' };
      if (t === 'restaurant') return { type: 'food', label: 'Buy Meal +50 HP - $40 (E)' };
      if (t === 'shop') return { type: 'shop_gear', label: 'Open Mall Store (E)' };
      if (t === 'police') return { type: 'police_desk', label: 'Pay Bribe / Clear Wanted - $300 (E)' };
      return { type: 'save_rest', label: 'Rest & Save Game (E)' };
    }
    return null;
  }

  render() {
    if (!this.active) return;
    const e = this.engine;
    const m = e.tmpM;
    mat4TRS(m, 0, INTERIOR_Y, 0, 0, 0, 0, 1, 1, 1);
    const tint =
      this.active.landmark.interior === 'hospital' ? [0.92, 0.98, 0.96] :
      this.active.landmark.interior === 'gunshop' ? [0.85, 0.76, 0.72] : [0.88, 0.88, 0.94];
    e.drawMesh(this.roomGeo, m, tint);
    e.drawMesh(this.counterGeo, m);
    e.drawMesh(this.doorGeo, m, [0.2, 0.95, 0.45], null, 0.75);
    e.drawMesh(this.keeperGeo, m);
  }
}
