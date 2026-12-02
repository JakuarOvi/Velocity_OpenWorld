// ============================================================================
// world.js — 2400x2400 Interconnected Open World, Districts, Landmarks, Roads
// ============================================================================
import { GeoBuilder, clamp, lerp, mat4TRS } from './engine3d.js';

export const WATER_LEVEL = 0.0;
export const CITY_Y = 1.8;

export const DISTRICTS = [
  { name: 'DOWNTOWN', x: 60, z: -20, r: 230 },
  { name: 'RESIDENTIAL SUBURBS', x: -480, z: -80, r: 210 },
  { name: 'SHOPPING MALL', x: -240, z: 180, r: 150 },
  { name: 'INDUSTRIAL DISTRICT', x: -500, z: 420, r: 220 },
  { name: 'INTERNATIONAL AIRPORT', x: -680, z: 140, r: 240 },
  { name: 'FORT VANCE MILITARY BASE', x: -660, z: -430, r: 190 },
  { name: 'VCPD POLICE HQ', x: 220, z: 0, r: 95 },
  { name: 'MERCY HOSPITAL', x: 110, z: 220, r: 95 },
  { name: 'HARBOR & SHIPYARD', x: 280, z: 470, r: 160 },
  { name: 'EAGLE PEAK MOUNTAINS', x: -80, z: -690, r: 290 },
  { name: 'PINEWOOD FOREST', x: 190, z: -560, r: 210 },
  { name: 'GOLDEN BEACH', x: 350, z: 160, r: 120 },
  { name: 'LIGHTHOUSE ISLAND', x: 640, z: -180, r: 150 },
  { name: 'PALM COVE ISLAND', x: 680, z: 360, r: 160 },
  { name: 'SMUGGLER ISLAND', x: -160, z: 840, r: 145 },
];

export const LANDMARKS = [
  { id: 'gun_dt', type: 'gunshop', name: 'Ironworks Gun Shop', x: -25, z: 95, interior: 'gunshop' },
  { id: 'gun_ind', type: 'gunshop', name: 'Dockside Arms', x: -430, z: 390, interior: 'gunshop' },
  { id: 'garage_dt', type: 'garage', name: 'Velocity Customs Garage', x: 85, z: -135, interior: 'garage' },
  { id: 'garage_ind', type: 'garage', name: 'Southside Mod Garage', x: -510, z: 345, interior: 'garage' },
  { id: 'hosp', type: 'hospital', name: 'Mercy General Hospital', x: 110, z: 220, interior: 'hospital' },
  { id: 'police', type: 'police', name: 'VCPD Police Station', x: 220, z: 0, interior: 'police' },
  { id: 'mall', type: 'shop', name: 'Metro Shopping Mall', x: -240, z: 180, interior: 'shop' },
  { id: 'rest_dt', type: 'restaurant', name: 'Neon Diner & Grill', x: -120, z: -145, interior: 'restaurant' },
  { id: 'rest_beach', type: 'restaurant', name: 'Sunset Boardwalk Cafe', x: 325, z: 165, interior: 'restaurant' },
  { id: 'gas_1', type: 'gas', name: 'TurboFuel Station', x: -250, z: -20, interior: null },
  { id: 'gas_2', type: 'gas', name: 'Harbor Fuel & Repair', x: 215, z: 360, interior: null },
  { id: 'gas_3', type: 'gas', name: 'Mountain Pass Station', x: -180, z: -380, interior: null },
  { id: 'house_1', type: 'property', name: 'Suburban Safe House', x: -480, z: -60, price: 3500, interior: 'house' },
  { id: 'apt_1', type: 'property', name: 'Downtown Skyline Loft', x: 45, z: -220, price: 8500, interior: 'apartment' },
  { id: 'wh_1', type: 'property', name: 'Industrial Warehouse', x: -480, z: 480, price: 6000, interior: 'warehouse' },
  { id: 'palm_villa', type: 'property', name: 'Palm Cove Villa', x: 675, z: 345, price: 12000, interior: 'house' },
];

export const ROAD_X = [-500, -250, 0, 220];
export const ROAD_Z = [-360, -180, 0, 180, 360];

export function getDistrictName(x, z) {
  let best = 'OPEN OCEAN';
  let bestD = 9999;
  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.x, z - d.z);
    if (dist < d.r && dist < bestD) {
      bestD = dist;
      best = d.name;
    }
  }
  if (best === 'OPEN OCEAN' && getGroundHeight(x, z) > 0.3) return 'HIGHWAY & COUNTRYSIDE';
  return best;
}

export function getGroundHeight(x, z) {
  // Island 1: Lighthouse Island (640, -180)
  const d1 = Math.hypot(x - 640, z + 180);
  if (d1 < 145) {
    const t = clamp(1 - d1 / 145, 0, 1);
    return lerp(-4, 6.5, Math.pow(t, 0.55));
  }
  // Island 2: Palm Cove (680, 360)
  const d2 = Math.hypot(x - 680, z - 360);
  if (d2 < 155) {
    const t = clamp(1 - d2 / 155, 0, 1);
    return lerp(-4, 4.5, Math.pow(t, 0.55));
  }
  // Island 3: Smuggler Island (-160, 840)
  const d3 = Math.hypot(x + 160, z - 840);
  if (d3 < 140) {
    const t = clamp(1 - d3 / 140, 0, 1);
    return lerp(-4, 7.0, Math.pow(t, 0.55));
  }

  // East Bridge (x: 330..535, z: -180 +- 11)
  if (x >= 325 && x <= 535 && Math.abs(z + 180) <= 11) {
    const arch = Math.sin(((x - 325) / 210) * Math.PI) * 7.5;
    return CITY_Y + arch;
  }

  // Harbor concrete pier (x: 240..395, z: 430..530)
  if (x >= 240 && x <= 395 && z >= 430 && z <= 530) {
    return CITY_Y;
  }

  // Coastline drop-off to ocean on East (x > 340) and South (z > 555)
  const eastEdge = clamp((x - 335) / 70, 0, 1);
  const southEdge = clamp((z - 550) / 70, 0, 1);
  const westEdge = clamp((-860 - x) / 70, 0, 1);
  const northEdge = clamp((-930 - z) / 70, 0, 1);
  const oceanBlend = Math.max(eastEdge, southEdge, westEdge, northEdge);

  if (oceanBlend >= 1) return -9.0;

  // Base city elevation
  let h = CITY_Y;

  // Northern Mountain Range (z < -410, x > -460)
  if (z < -410 && x > -480) {
    const mz = clamp((-410 - z) / 360, 0, 1);
    const mx = 1 - clamp(Math.abs(x - (-40)) / 420, 0, 1);
    let mtn = Math.pow(mz * mx, 1.15) * 56.0;
    mtn += (Math.sin(x * 0.022) * Math.cos(z * 0.025) + 1) * 3.5 * mz;
    // Carve smooth mountain switchback road up to Eagle Peak (-80, -700)
    const roadCenter = -80 + Math.sin((z + 410) * 0.015) * 110;
    const dRoad = Math.abs(x - roadCenter);
    if (dRoad < 14 && z > -760) {
      mtn = lerp(mz * 34, mtn, clamp((dRoad - 8) / 6, 0, 1));
    }
    h += mtn;
  }

  if (oceanBlend > 0) {
    h = lerp(h, -9.0, oceanBlend);
  }
  return h;
}

export class GameWorld {
  constructor(engine) {
    this.engine = engine;
    this.gl = engine.gl;
    this.colliders = []; // { minX, maxX, minZ, maxZ, maxY }
    this.trafficLights = [];
    this.streetLights = [];
    this.ramps = [];
    this.pickups = []; // { x, y, z, type, amount, weaponId, collected, timer }

    this._buildTerrain();
    this._buildRoadsAndBridges();
    this._buildCityAndLandmarks();
    this._buildNatureAndProps();
    this._buildPickups();
  }

  _addBoxCollider(cx, cz, w, d, h) {
    this.colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      maxY: h,
    });
  }

  _buildTerrain() {
    const gb = new GeoBuilder();
    const segs = 110;
    const min = -1150, max = 1150, step = (max - min) / segs;
    for (let iz = 0; iz <= segs; iz++) {
      for (let ix = 0; ix <= segs; ix++) {
        const x = min + ix * step;
        const z = min + iz * step;
        const y = getGroundHeight(x, z);
        // Color by biome
        let r = 0.28, g = 0.52, b = 0.24;
        if (y < 0.8) { r = 0.82; g = 0.75; b = 0.54; } // Beach sand
        else if (y > 22) { r = 0.45; g = 0.43; b = 0.41; } // Mountain rock
        else if (y > 42) { r = 0.88; g = 0.90; b = 0.94; } // Alpine peak
        else if (x > -580 && x < 310 && z > -400 && z < 520) {
          r = 0.34; g = 0.37; b = 0.39; // Urban concrete base
        }
        gb.v.push(x, y, z, 0, 1, 0, x * 0.04, z * 0.04, r, g, b);
      }
    }
    const stride = segs + 1;
    for (let iz = 0; iz < segs; iz++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = iz * stride + ix, b = a + stride;
        gb.idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    this.terrainGeo = gb.build(this.gl);
    this.terrainMat = mat4TRS(new Float32Array(16), 0, 0, 0, 0, 0, 0, 1, 1, 1);
  }

  _buildRoadsAndBridges() {
    const gb = new GeoBuilder();
    const y = CITY_Y + 0.06;

    // North-South Avenues
    for (const rx of ROAD_X) {
      gb.addBox(rx, y, 60, 16, 0.14, 980, 0.85, 0.87, 0.9, 0.06);
    }
    // East-West Streets
    for (const rz of ROAD_Z) {
      gb.addBox(-140, y + 0.01, rz, 920, 0.14, 16, 0.85, 0.87, 0.9, 0.06);
    }
    // Connector to Airport & Military Base
    gb.addBox(-640, y, -130, 16, 0.14, 620, 0.85, 0.87, 0.9, 0.06);
    gb.addBox(-570, y + 0.01, -360, 180, 0.14, 16, 0.85, 0.87, 0.9, 0.06);

    // Mountain Road Segments
    for (let z = -390; z >= -740; z -= 22) {
      const x1 = -80 + Math.sin((z + 410) * 0.015) * 110;
      const y1 = getGroundHeight(x1, z) + 0.18;
      gb.addBox(x1, y1, z, 15, 0.25, 25, 0.72, 0.74, 0.76, 0.05);
    }

    // East Suspension Bridge deck & towers
    for (let i = 0; i < 14; i++) {
      const x = 325 + (i + 0.5) * (210 / 14);
      const hy = getGroundHeight(x, -180);
      gb.addBox(x, hy - 0.15, -180, 16, 0.5, 18, 0.7, 0.74, 0.8, 0.05);
    }
    this.roadGeo = gb.build(this.gl);

    // Bridge Towers & Harbor Pier (non-road texture)
    const sb = new GeoBuilder();
    for (const tx of [380, 480]) {
      sb.addBox(tx, 14, -189, 2.5, 28, 2.5, 0.82, 0.28, 0.22);
      sb.addBox(tx, 14, -171, 2.5, 28, 2.5, 0.82, 0.28, 0.22);
      sb.addBox(tx, 26, -180, 2.2, 2.2, 20, 0.82, 0.28, 0.22);
    }
    // Harbor Pier & Docks
    sb.addBox(318, CITY_Y - 0.5, 480, 155, 2.2, 100, 0.52, 0.54, 0.58);
    // Wooden Boat Docks
    sb.addBox(405, 0.85, 470, 32, 0.4, 8, 0.55, 0.36, 0.2);
    sb.addBox(575, 0.85, 360, 26, 0.4, 8, 0.55, 0.36, 0.2);
    sb.addBox(-160, 0.85, 705, 8, 0.4, 28, 0.55, 0.36, 0.2);

    // Airport Runway
    const rb = new GeoBuilder();
    rb.addBox(-700, CITY_Y + 0.08, 130, 38, 0.16, 440, 0.9, 0.9, 0.9, 0.04);
    this.runwayGeo = rb.build(this.gl);

    // Stunt Ramps
    const rampSpots = [
      [-640, CITY_Y, 260, 0],
      [140, CITY_Y, 320, Math.PI * 0.5],
      [-100, CITY_Y, -320, 0],
    ];
    for (const [rx, ry, rz] of rampSpots) {
      sb.addBox(rx, ry + 1.4, rz, 10, 2.8, 14, 0.95, 0.58, 0.12);
      this.ramps.push({ x: rx, y: ry, z: rz, r: 9 });
    }
    this.structGeo = sb.build(this.gl);

    // Traffic lights at key intersections
    for (const tx of [-250, 0, 220]) {
      for (const tz of [-180, 0, 180]) {
        this.trafficLights.push({ x: tx + 11, z: tz + 11, phaseOffset: (tx + tz) * 0.02 });
      }
    }
    this.tlPoleGeo = new GeoBuilder().addBox(0, 3.2, 0, 0.35, 6.4, 0.35, 0.22, 0.24, 0.28).build(this.gl);
    this.tlLampGeo = new GeoBuilder().addBox(0, 6.0, 0, 0.8, 1.4, 0.8, 1, 1, 1).build(this.gl);
  }

  _buildCityAndLandmarks() {
    const bMats = [];
    const bCols = [];
    const gl = this.gl;

    const pushBld = (x, z, w, h, d, r, g, b, collidable = true) => {
      const y = getGroundHeight(x, z);
      const m = mat4TRS(new Float32Array(16), x, y + h * 0.5, z, 0, 0, 0, w, h, d);
      for (let i = 0; i < 16; i++) bMats.push(m[i]);
      bCols.push(r, g, b);
      if (collidable) this._addBoxCollider(x, z, w, d, y + h);
    };

    // Downtown Skyscrapers
    const dtCoords = [
      [-120, -90, 32, 82, 32], [-55, -90, 28, 64, 26], [65, -80, 34, 96, 34],
      [140, -90, 28, 72, 28], [-125, 85, 30, 58, 30], [70, 90, 36, 110, 34],
      [150, 90, 26, 62, 26], [-185, -265, 28, 52, 28], [65, -265, 30, 68, 30],
      [145, -265, 24, 48, 24], [-120, 275, 28, 45, 28],
    ];
    for (const [x, z, w, h, d] of dtCoords) {
      pushBld(x, z, w, h, d, 0.72, 0.8, 0.92);
    }

    // Residential Houses
    for (let x = -590; x <= -340; x += 65) {
      for (let z = -260; z <= 40; z += 75) {
        if (Math.abs(x + 500) < 18 || Math.abs(z + 180) < 18 || Math.abs(z) < 18) continue;
        const hue = ((x * 7 + z * 13) & 3);
        const cols = [[0.85, 0.76, 0.65], [0.76, 0.84, 0.74], [0.84, 0.72, 0.72], [0.78, 0.80, 0.88]];
        pushBld(x, z, 20, 10 + (hue * 2), 18, ...cols[hue]);
      }
    }

    // Shopping Mall
    pushBld(-240, 180, 72, 20, 52, 0.88, 0.82, 0.74);

    // Industrial Warehouses & Smokestacks
    pushBld(-560, 420, 48, 18, 34, 0.56, 0.45, 0.38);
    pushBld(-430, 480, 52, 20, 36, 0.48, 0.52, 0.56);
    pushBld(-370, 405, 38, 16, 30, 0.62, 0.5, 0.4);

    // Airport Hangars & Control Tower
    pushBld(-775, 80, 42, 16, 52, 0.72, 0.75, 0.78);
    pushBld(-775, 200, 42, 16, 52, 0.68, 0.72, 0.76);
    pushBld(-640, 110, 14, 46, 14, 0.85, 0.88, 0.92);

    // Military Base Fort Vance (Barracks + Watchtowers + Perimeter)
    pushBld(-710, -450, 40, 14, 24, 0.42, 0.46, 0.36);
    pushBld(-630, -450, 36, 14, 24, 0.42, 0.46, 0.36);
    pushBld(-670, -370, 26, 20, 26, 0.45, 0.48, 0.40);

    // Harbor Cranes & Containers
    pushBld(330, 455, 16, 8, 8, 0.82, 0.25, 0.22);
    pushBld(330, 470, 16, 8, 8, 0.22, 0.52, 0.82);
    pushBld(355, 505, 16, 8, 8, 0.85, 0.65, 0.18);

    // Landmark Signature Buildings
    pushBld(220, 0, 36, 22, 32, 0.28, 0.45, 0.78); // Police HQ
    pushBld(110, 220, 44, 24, 36, 0.92, 0.94, 0.96); // Hospital
    pushBld(85, -135, 26, 11, 22, 0.25, 0.65, 0.72); // DT Garage
    pushBld(-510, 345, 26, 11, 22, 0.75, 0.42, 0.22); // Ind Garage
    pushBld(-25, 95, 22, 10, 18, 0.72, 0.22, 0.24); // Gun shop
    pushBld(-120, -145, 22, 10, 18, 0.92, 0.55, 0.22); // Diner
    pushBld(640, -180, 10, 44, 10, 0.95, 0.95, 0.95); // Island Lighthouse
    pushBld(675, 345, 22, 10, 18, 0.92, 0.85, 0.74); // Palm Villa

    // Gas Station Canopies
    for (const g of LANDMARKS.filter((l) => l.type === 'gas')) {
      pushBld(g.x, g.z, 18, 8, 14, 0.92, 0.32, 0.22, false);
    }

    const unitBox = new GeoBuilder().addBox(0, 0, 0, 1, 1, 1, 1, 1, 1, 0.08).build(gl);
    this.buildingsBatch = this.engine.createInstancedBatch(
      unitBox,
      new Float32Array(bMats),
      new Float32Array(bCols),
      this.engine.texBuilding
    );

    // Door / Landmark glowing beacon rings
    this.markerGeo = new GeoBuilder().addCylinder(0, 1.2, 0, 2.0, 2.0, 2.4, 14, 1, 1, 1).build(gl);
  }

  _buildNatureAndProps() {
    const gl = this.gl;
    const tMats = [], tCols = [];
    const lMats = [], lCols = [];

    const addTree = (x, z, scale = 1) => {
      const y = getGroundHeight(x, z);
      if (y < 1.2) return;
      const m = mat4TRS(new Float32Array(16), x, y, z, 0, (x * 0.1) % 6.28, 0, scale, scale, scale);
      for (let i = 0; i < 16; i++) tMats.push(m[i]);
      tCols.push(0.85 + (x % 3) * 0.05, 0.95, 0.85);
    };

    // Forest & Mountain Trees
    for (let i = 0; i < 240; i++) {
      const tx = -420 + ((i * 193) % 720);
      const tz = -820 + ((i * 317) % 410);
      addTree(tx, tz, 0.85 + (i % 5) * 0.22);
    }
    // Park & Island Palm/Green Trees
    for (let i = 0; i < 90; i++) {
      const tx = -620 + ((i * 157) % 920);
      const tz = -330 + ((i * 251) % 820);
      const nearRoad = ROAD_X.some((rx) => Math.abs(tx - rx) < 16) || ROAD_Z.some((rz) => Math.abs(tz - rz) < 16);
      if (!nearRoad) addTree(tx, tz, 0.75 + (i % 4) * 0.15);
    }
    for (let i = 0; i < 25; i++) {
      const a = i * 0.7;
      addTree(680 + Math.cos(a) * (35 + (i % 5) * 16), 360 + Math.sin(a) * (35 + (i % 4) * 16), 1.1);
      addTree(-160 + Math.cos(a) * (30 + (i % 5) * 14), 840 + Math.sin(a) * (30 + (i % 4) * 14), 0.95);
    }

    const treeGeo = new GeoBuilder()
      .addCylinder(0, 2.2, 0, 0.45, 0.65, 4.4, 7, 0.42, 0.28, 0.16)
      .addCylinder(0, 6.0, 0, 0.2, 2.8, 5.2, 8, 0.18, 0.52, 0.22)
      .addCylinder(0, 8.8, 0, 0.1, 2.1, 4.0, 8, 0.22, 0.58, 0.25)
      .build(gl);
    this.treesBatch = this.engine.createInstancedBatch(treeGeo, new Float32Array(tMats), new Float32Array(tCols));

    // Streetlights along main avenues
    for (const rx of ROAD_X) {
      for (let z = -340; z <= 340; z += 65) {
        const y = getGroundHeight(rx + 10, z);
        const m = mat4TRS(new Float32Array(16), rx + 10, y, z, 0, 0, 0, 1, 1, 1);
        for (let i = 0; i < 16; i++) lMats.push(m[i]);
        lCols.push(1, 0.92, 0.72);
        this.streetLights.push({ x: rx + 10, y: y + 6.8, z });
      }
    }
    const lampGeo = new GeoBuilder()
      .addCylinder(0, 3.4, 0, 0.16, 0.22, 6.8, 6, 0.28, 0.30, 0.34)
      .addBox(-0.6, 6.7, 0, 1.4, 0.22, 0.4, 1.0, 0.94, 0.75)
      .build(gl);
    this.lampsBatch = this.engine.createInstancedBatch(lampGeo, new Float32Array(lMats), new Float32Array(lCols));
  }

  _buildPickups() {
    const spots = [
      { x: -160, z: 840, type: 'weapon', weaponId: 'sniper', label: 'Sniper Rifle Pickup' },
      { x: -670, z: -410, type: 'weapon', weaponId: 'lmg', label: 'Machine Gun Pickup' },
      { x: 350, z: 500, type: 'weapon', weaponId: 'shotgun', label: 'Shotgun Pickup' },
      { x: -380, z: 440, type: 'weapon', weaponId: 'smg', label: 'SMG Pickup' },
      { x: 640, z: -155, type: 'cash', amount: 750, label: '$750 Stash' },
      { x: -80, z: -700, type: 'cash', amount: 1000, label: 'Mountain Cache $1000' },
      { x: -700, z: 140, type: 'armor', amount: 50, label: 'Body Armor' },
      { x: 110, z: 195, type: 'health', amount: 50, label: 'Medkit' },
    ];
    for (const s of spots) {
      this.pickups.push({ ...s, y: getGroundHeight(s.x, s.z) + 1.2, collected: false, timer: 0 });
    }
    this.pickupGeo = new GeoBuilder().addBox(0, 0, 0, 1.1, 1.1, 1.1, 1, 1, 1).build(this.gl);
  }

  resolveHorizontalCollision(x, z, y, radius = 0.6) {
    let nx = x, nz = z;
    for (const c of this.colliders) {
      if (y > c.maxY - 0.5) continue;
      const cx = clamp(nx, c.minX, c.maxX);
      const cz = clamp(nz, c.minZ, c.maxZ);
      const dx = nx - cx, dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const push = radius - d;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
        } else {
          // Inside box: push out nearest edge
          const dl = Math.abs(nx - c.minX), dr = Math.abs(c.maxX - nx);
          const dt = Math.abs(nz - c.minZ), db = Math.abs(c.maxZ - nz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) nx = c.minX - radius;
          else if (m === dr) nx = c.maxX + radius;
          else if (m === dt) nz = c.minZ - radius;
          else nz = c.maxZ + radius;
        }
      }
    }
    return [clamp(nx, -1100, 1100), clamp(nz, -1100, 1100)];
  }

  isRedLight(x, z, dirAxis, time) {
    for (const tl of this.trafficLights) {
      if (Math.hypot(x - tl.x + 11, z - tl.z + 11) < 28) {
        const cycle = (time + tl.phaseOffset) % 14;
        const nsGreen = cycle < 6.5;
        return dirAxis === 'z' ? !nsGreen : nsGreen;
      }
    }
    return false;
  }

  render(dt) {
    const e = this.engine;
    const t = e.env.time;
    const mTmp = e.tmpM;

    e.drawMesh(this.terrainGeo, this.terrainMat, [1, 1, 1], e.texGrass);
    e.drawMesh(this.roadGeo, this.terrainMat, [1, 1, 1], e.texRoad);
    e.drawMesh(this.runwayGeo, this.terrainMat, [1, 1, 1], e.texRunway);
    e.drawMesh(this.structGeo, this.terrainMat, [1, 1, 1]);

    e.drawInstanced(this.buildingsBatch, e.env.nightFactor * 0.25);
    e.drawInstanced(this.treesBatch, 0);
    e.drawInstanced(this.lampsBatch, e.env.nightFactor > 0.3 ? 0.45 : 0);

    // Traffic Lights
    for (const tl of this.trafficLights) {
      const gy = getGroundHeight(tl.x, tl.z);
      mat4TRS(mTmp, tl.x, gy, tl.z, 0, 0, 0, 1, 1, 1);
      e.drawMesh(this.tlPoleGeo, mTmp);
      const cycle = (t + tl.phaseOffset) % 14;
      const col = cycle < 6.5 ? [0.15, 0.95, 0.25] : cycle < 7.5 ? [1.0, 0.8, 0.1] : [0.95, 0.15, 0.15];
      e.drawMesh(this.tlLampGeo, mTmp, col, null, 0.9);
    }

    // Landmark Entrance Beacons
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const lm of LANDMARKS) {
      const ly = getGroundHeight(lm.x, lm.z);
      mat4TRS(mTmp, lm.x, ly + 0.1, lm.z + 12, 0, t, 0, 0.7, 0.35, 0.7);
      const c =
        lm.type === 'gunshop' ? [1.0, 0.25, 0.3] :
        lm.type === 'garage' ? [0.0, 0.9, 1.0] :
        lm.type === 'hospital' ? [0.2, 0.95, 0.45] :
        lm.type === 'property' ? [0.72, 0.35, 1.0] : [1.0, 0.75, 0.15];
      e.drawMesh(this.markerGeo, mTmp, c, null, 0.85, 0.55);
    }
    gl.disable(gl.BLEND);

    // Pickups
    for (const p of this.pickups) {
      if (p.collected) {
        p.timer -= dt;
        if (p.timer <= 0) p.collected = false;
        continue;
      }
      mat4TRS(mTmp, p.x, p.y + Math.sin(t * 3 + p.x) * 0.3, p.z, 0, t * 2.2, 0, 1, 1, 1);
      const col =
        p.type === 'weapon' ? [1, 0.35, 0.25] :
        p.type === 'cash' ? [0.25, 0.95, 0.45] :
        p.type === 'armor' ? [0.25, 0.72, 1.0] : [0.25, 1.0, 0.55];
      e.drawMesh(this.pickupGeo, mTmp, col, null, 0.7);
    }
  }
}
