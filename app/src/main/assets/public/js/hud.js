// ============================================================================
// hud.js — GTA-Style HUD, Live Minimap, Interactive World Map, Shop & Garage UI
// ============================================================================
import { LANDMARKS, ROAD_X, ROAD_Z, getDistrictName } from './world.js';
import { VEHICLE_CATALOG, PAINT_COLORS } from './vehicles.js';
import { BOAT_CATALOG } from './boats.js';
import { WEAPON_CATALOG } from './weapons.js';
import { MISSIONS } from './missions.js';

export class HudManager {
  constructor() {
    this.minimapCtx = document.getElementById('minimap-canvas').getContext('2d');
    this.worldMapCanvas = document.getElementById('worldmap-canvas');
    this.worldMapCtx = this.worldMapCanvas.getContext('2d');
    this.toastTimer = 0;
    this.activeShopTab = 'weapons';
  }

  showToast(msg, dur = 3.0) {
    const el = document.getElementById('toast-msg');
    el.textContent = msg;
    el.classList.remove('hidden');
    this.toastTimer = dur;
  }

  updateHud(dt, state) {
    const { player, police, missions, weather, weapons, interactLabel } = state;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) document.getElementById('toast-msg').classList.add('hidden');
    }

    document.getElementById('hud-district').textContent = state.inInterior
      ? state.inInterior.landmark.name.toUpperCase()
      : getDistrictName(player.x, player.z);
    document.getElementById('hud-clock').textContent = weather.getClockString();
    document.getElementById('hud-money').textContent = Math.floor(player.money);

    document.getElementById('bar-hp').style.width = `${(player.health / player.maxHealth) * 100}%`;
    document.getElementById('bar-armor').style.width = `${(player.armor / player.maxArmor) * 100}%`;

    const stamLbl = document.getElementById('lbl-stam');
    if (player.underwater) {
      stamLbl.textContent = 'O2';
      document.getElementById('bar-stam').style.width = `${player.oxygen}%`;
    } else {
      stamLbl.textContent = 'ST';
      document.getElementById('bar-stam').style.width = `${player.stamina}%`;
    }

    const wepId = player.inventory.owned[player.inventory.activeIndex];
    const spec = weapons.getSpec(wepId);
    document.getElementById('hud-weapon-name').textContent = spec.name.toUpperCase();
    const mag = player.inventory.mag[wepId] || 0;
    const res = player.inventory.reserve[wepId] || 0;
    document.getElementById('hud-ammo').textContent = player.reloadTimer > 0 ? 'RELOAD' : `${mag}/${res}`;

    // Crosshair & Sniper Scope
    const sniperScope = document.getElementById('sniper-scope');
    const crosshair = document.getElementById('crosshair');
    const inRide = Boolean(player.vehicle || player.boat);
    const showScope = !inRide && player.aiming && wepId === 'sniper';
    sniperScope.classList.toggle('hidden', !showScope);
    crosshair.classList.toggle('hidden', inRide || showScope);

    // Wanted Stars
    document.querySelectorAll('#wanted-bar .star').forEach((s) => {
      const idx = parseInt(s.dataset.s, 10);
      s.classList.toggle('active', idx <= police.stars);
      s.classList.toggle('searching', idx <= police.stars && police.searching);
    });
    document.getElementById('wanted-status').textContent =
      police.stars > 0 ? (police.searching ? 'ESCAPING...' : 'WANTED') : '';

    // Mission Box
    const mBox = document.getElementById('mission-box');
    const obj = missions.getObjectiveText();
    if (obj) {
      mBox.classList.remove('hidden');
      document.getElementById('mission-title').textContent = missions.active.title.toUpperCase();
      document.getElementById('mission-obj').textContent = obj;
      const tEl = document.getElementById('mission-timer');
      if (missions.active.timeLimit) {
        tEl.classList.remove('hidden');
        tEl.textContent = `${Math.ceil(missions.timer)}s`;
      } else {
        tEl.classList.add('hidden');
      }
    } else {
      mBox.classList.add('hidden');
    }

    // Speedometer
    const speedo = document.getElementById('speedo-box');
    const ride = player.vehicle || player.boat;
    if (ride) {
      speedo.classList.remove('hidden');
      document.getElementById('speedo-val').textContent = Math.abs(Math.round(ride.speed * 3.6));
      document.getElementById('speedo-gear').textContent = player.vehicle ? `G${ride.gear}` : 'SEA';
      document.getElementById('speedo-veh-name').textContent = ride.spec.name.toUpperCase();
      document.getElementById('bar-veh-hp').style.width = `${(ride.hp / ride.maxHp) * 100}%`;
      document.getElementById('bar-boost').style.width = `${ride.boost}%`;
    } else {
      speedo.classList.add('hidden');
    }

    // Context Interact Prompt & Touch Button
    const ip = document.getElementById('interact-prompt');
    const tcInt = document.getElementById('tc-interact');
    if (interactLabel) {
      ip.classList.remove('hidden');
      document.getElementById('interact-text').textContent = interactLabel;
      tcInt.classList.remove('hidden');
      tcInt.textContent = inRide ? 'EXIT' : 'ACT';
    } else {
      ip.classList.add('hidden');
      tcInt.classList.add('hidden');
    }

    this._drawMinimap(player, police, missions, state.customWaypoint);
  }

  _drawMinimap(player, police, missions, customWp) {
    const ctx = this.minimapCtx;
    const w = 140, h = 140;
    const scale = 0.22;
    ctx.fillStyle = '#09223a';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);

    const toMini = (wx, wz) => [(wx - player.x) * scale, (wz - player.z) * scale];

    // Mainland & Islands silhouette
    ctx.fillStyle = '#1f2c3f';
    const [mlX, mlZ] = toMini(-860, -900);
    ctx.fillRect(mlX, mlZ, 1200 * scale, 1450 * scale);
    ctx.beginPath();
    const [i1x, i1z] = toMini(640, -180);
    ctx.arc(i1x, i1z, 140 * scale, 0, Math.PI * 2);
    const [i2x, i2z] = toMini(680, 360);
    ctx.arc(i2x, i2z, 150 * scale, 0, Math.PI * 2);
    const [i3x, i3z] = toMini(-160, 840);
    ctx.arc(i3x, i3z, 135 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Roads
    ctx.strokeStyle = '#4e5b73';
    ctx.lineWidth = 3;
    for (const rx of ROAD_X) {
      const [x1, z1] = toMini(rx, -420);
      const [x2, z2] = toMini(rx, 520);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }
    for (const rz of ROAD_Z) {
      const [x1, z1] = toMini(-600, rz);
      const [x2, z2] = toMini(320, rz);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }

    // Landmarks
    for (const lm of LANDMARKS) {
      const [lx, lz] = toMini(lm.x, lm.z);
      ctx.fillStyle =
        lm.type === 'gunshop' ? '#ff4757' :
        lm.type === 'garage' ? '#00e5ff' :
        lm.type === 'hospital' ? '#2ed573' :
        lm.type === 'police' ? '#3867d6' :
        lm.type === 'property' ? '#a55eea' : '#ffa502';
      ctx.beginPath(); ctx.arc(lx, lz, 3, 0, Math.PI * 2); ctx.fill();
    }

    // Police cars
    for (const c of police.policeCars) {
      const [cx, cz] = toMini(c.x, c.z);
      ctx.fillStyle = Math.floor(Date.now() / 200) % 2 ? '#ff3b5c' : '#38b6ff';
      ctx.fillRect(cx - 2.5, cz - 2.5, 5, 5);
    }

    // Mission Waypoint & Custom Waypoint
    const wp = missions.waypoint || customWp;
    if (wp) {
      const [wx, wz] = toMini(wp.x, wp.z);
      const ang = Math.atan2(wz, wx);
      const dist = Math.min(58, Math.hypot(wx, wz));
      ctx.fillStyle = missions.waypoint ? '#ffb800' : '#ff00ff';
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Arrow
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  renderWorldMap(player, missions, customWp) {
    const ctx = this.worldMapCtx;
    const W = 560, H = 360;
    const toMap = (x, z) => [((x + 1100) / 2200) * W, ((z + 1100) / 2200) * H];
    ctx.fillStyle = '#09223a';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#203247';
    const [mx, mz] = toMap(-860, -900);
    ctx.fillRect(mx, mz, (1200 / 2200) * W, (1450 / 2200) * H);

    // Islands
    for (const [ix, iz, r] of [[640, -180, 140], [680, 360, 150], [-160, 840, 135]]) {
      const [x, z] = toMap(ix, iz);
      ctx.beginPath(); ctx.arc(x, z, (r / 2200) * W, 0, Math.PI * 2); ctx.fill();
    }

    // Roads
    ctx.strokeStyle = '#53627a';
    ctx.lineWidth = 2;
    for (const rx of ROAD_X) {
      const [x1, z1] = toMap(rx, -420);
      const [x2, z2] = toMap(rx, 520);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }
    for (const rz of ROAD_Z) {
      const [x1, z1] = toMap(-600, rz);
      const [x2, z2] = toMap(320, rz);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }

    // Landmarks
    ctx.font = '9px sans-serif';
    for (const lm of LANDMARKS) {
      const [x, z] = toMap(lm.x, lm.z);
      ctx.fillStyle =
        lm.type === 'gunshop' ? '#ff4757' :
        lm.type === 'garage' ? '#00e5ff' :
        lm.type === 'hospital' ? '#2ed573' :
        lm.type === 'police' ? '#3867d6' :
        lm.type === 'property' ? '#a55eea' : '#ffa502';
      ctx.beginPath(); ctx.arc(x, z, 4.5, 0, Math.PI * 2); ctx.fill();
    }

    const wp = missions.waypoint || customWp;
    if (wp) {
      const [wx, wz] = toMap(wp.x, wp.z);
      ctx.strokeStyle = missions.waypoint ? '#ffb800' : '#ff00ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(wx, wz, 7, 0, Math.PI * 2); ctx.stroke();
    }

    const [px, pz] = toMap(player.x, player.z);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px, pz, 5, 0, Math.PI * 2); ctx.fill();
  }

  renderMissionsModal(missions, onStart) {
    const list = document.getElementById('missions-list');
    list.innerHTML = '';
    for (const m of MISSIONS) {
      const done = missions.completed.includes(m.id);
      const isAct = missions.active?.id === m.id;
      const card = document.createElement('div');
      card.className = `item-card ${isAct ? 'active-card' : ''}`;
      card.innerHTML = `
        <div class="item-title">[${m.category}] ${m.title} ${done ? '✓' : ''}</div>
        <div class="item-desc">${m.desc}</div>
        <div class="item-foot">
          <span style="color:#46e885;font-weight:800;">Reward: $${m.reward}</span>
          <button class="btn-small">${isAct ? 'ACTIVE' : done ? 'REPLAY' : 'START'}</button>
        </div>
      `;
      card.querySelector('button').onclick = () => onStart(m.id);
      list.appendChild(card);
    }
  }

  renderGarageModal(player, onSpawn, onBuy, onColor, onRepair, onUpgrade) {
    document.getElementById('garage-cash').textContent = Math.floor(player.money);
    const sw = document.getElementById('color-swatches');
    sw.innerHTML = '';
    for (const c of PAINT_COLORS) {
      const b = document.createElement('div');
      b.className = 'swatch';
      b.style.background = `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
      b.onclick = () => onColor(c);
      sw.appendChild(b);
    }
    document.getElementById('btn-repair-cur').onclick = onRepair;
    document.getElementById('btn-upgrade-cur').onclick = onUpgrade;

    const list = document.getElementById('garage-list');
    list.innerHTML = '';
    for (const v of VEHICLE_CATALOG) {
      if (v.police && !player.ownedVehicles.includes(v.id)) continue;
      const owned = player.ownedVehicles.includes(v.id);
      const upg = player.vehicleUpgrades[v.id] || 0;
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <div class="item-title">${v.name} (${v.kind})</div>
        <div class="item-desc">Top Speed: ${Math.round(v.vmax * 3.6)} km/h | HP: ${v.hp} | Turbo Lv.${upg}</div>
        <div class="item-foot">
          <span style="color:${owned ? '#00e5ff' : '#46e885'};font-weight:800;">${owned ? 'OWNED' : '$' + v.price}</span>
          <button class="btn-small">${owned ? 'SPAWN' : 'BUY'}</button>
        </div>
      `;
      card.querySelector('button').onclick = () => (owned ? onSpawn(v.id) : onBuy(v));
      list.appendChild(card);
    }
  }

  renderShopModal(player, actions) {
    document.getElementById('shop-cash').textContent = Math.floor(player.money);
    const list = document.getElementById('shop-list');
    list.innerHTML = '';

    if (this.activeShopTab === 'weapons') {
      for (const w of WEAPON_CATALOG) {
        const owned = player.inventory.owned.includes(w.id);
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-title">${w.name}</div>
          <div class="item-desc">DMG: ${w.dmg} | Mag: ${w.mag} | Range: ${w.range}m</div>
          <div class="item-foot">
            <span style="color:#46e885;font-weight:800;">${owned ? 'Ammo $' + w.ammoPrice : '$' + w.price}</span>
            <button class="btn-small">${owned ? '+AMMO' : 'BUY'}</button>
          </div>
        `;
        card.querySelector('button').onclick = () => actions.buyWeapon(w);
        list.appendChild(card);
      }
    } else if (this.activeShopTab === 'gear') {
      const items = [
        { id: 'armor', name: 'Tactical Body Armor (+100 AR)', price: 300 },
        { id: 'medkit', name: 'First Aid Kit (+100 HP)', price: 120 },
        { id: 'food', name: 'Energy Meal (+45 HP)', price: 45 },
      ];
      for (const it of items) {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-title">${it.name}</div>
          <div class="item-desc">Instant equip / consume</div>
          <div class="item-foot">
            <span style="color:#46e885;font-weight:800;">$${it.price}</span>
            <button class="btn-small">BUY</button>
          </div>
        `;
        card.querySelector('button').onclick = () => actions.buyGear(it);
        list.appendChild(card);
      }
    } else if (this.activeShopTab === 'properties') {
      for (const p of LANDMARKS.filter((l) => l.type === 'property')) {
        const owned = player.ownedProperties.includes(p.id);
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-title">${p.name}</div>
          <div class="item-desc">Rest, heal & spawn point</div>
          <div class="item-foot">
            <span style="color:${owned ? '#00e5ff' : '#46e885'};font-weight:800;">${owned ? 'OWNED' : '$' + p.price}</span>
            <button class="btn-small">${owned ? 'FAST TRAVEL' : 'BUY'}</button>
          </div>
        `;
        card.querySelector('button').onclick = () => actions.buyOrTravelProperty(p);
        list.appendChild(card);
      }
    } else if (this.activeShopTab === 'boats') {
      for (const b of BOAT_CATALOG) {
        const owned = player.ownedBoats.includes(b.id);
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-title">${b.name}</div>
          <div class="item-desc">Max Speed: ${Math.round(b.vmax * 3.6)} km/h</div>
          <div class="item-foot">
            <span style="color:${owned ? '#00e5ff' : '#46e885'};font-weight:800;">${owned ? 'OWNED' : '$' + b.price}</span>
            <button class="btn-small">${owned ? 'SPAWN AT HARBOR' : 'BUY'}</button>
          </div>
        `;
        card.querySelector('button').onclick = () => actions.buyOrSpawnBoat(b);
        list.appendChild(card);
      }
    }
  }
}
