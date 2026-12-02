// ============================================================================
// main.js — Velocity Rush 3D Main Loop, State Integration, Menus & Persistence
// ============================================================================
import { Engine3D } from './engine3d.js';
import { AudioEngine } from './audio.js';
import { WeatherSystem } from './weather.js';
import { GameWorld, LANDMARKS, getGroundHeight } from './world.js';
import { VehicleManager } from './vehicles.js';
import { BoatManager } from './boats.js';
import { WeaponSystem } from './weapons.js';
import { PlayerController } from './player.js';
import { NpcManager } from './npcs.js';
import { PoliceSystem } from './police.js';
import { InteriorManager } from './interiors.js';
import { MissionManager } from './missions.js';
import { InputController } from './controls.js';
import { HudManager } from './hud.js';
import { haptic, hasSavedGame, loadGameData, saveGameData } from './save.js';

class VelocityRushGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.engine = new Engine3D(this.canvas);
    this.audio = new AudioEngine();
    this.weather = new WeatherSystem();
    this.world = new GameWorld(this.engine);
    this.vehicles = new VehicleManager(this.engine, this.world);
    this.boats = new BoatManager(this.engine);
    this.weapons = new WeaponSystem(this.engine, this.world);
    this.player = new PlayerController(this.engine, this.world, this.weapons);
    this.npcs = new NpcManager(this.engine, this.world, this.vehicles);
    this.police = new PoliceSystem(this.engine, this.world, this.vehicles, this.npcs);
    this.interiors = new InteriorManager(this.engine);
    this.missions = new MissionManager(this.engine, this.npcs, this.police, this.audio);
    this.input = new InputController(this.canvas);
    this.hud = new HudManager();

    this.state = 'MENU'; // MENU | PLAY | PAUSE | MODAL
    this.customWaypoint = null;
    this.currentInteract = null;
    this.lastTime = performance.now();

    this._bindUI();
    this._bindInputCallbacks();
    this._refreshMainMenuMeta();

    window.addEventListener('resize', () => this.engine.resize());
    window.addEventListener('androidBack', () => this._handleBackButton());
    window.onAndroidPause = () => { if (this.state === 'PLAY') this._openPause(); };
    window.onAndroidResume = () => { this.lastTime = performance.now(); };

    try { window.AndroidBridge?.onEngineReady?.(); } catch (_) {}
    requestAnimationFrame((t) => this._loop(t));
  }

  _refreshMainMenuMeta() {
    const has = hasSavedGame();
    document.getElementById('btn-continue').classList.toggle('hidden', !has);
    const saved = loadGameData();
    const meta = document.getElementById('menu-save-info');
    if (saved) {
      meta.textContent = `Saved: $${Math.floor(saved.money || 0)} | Missions: ${(saved.completedMissions || []).length}/10 | Best: ${Math.round(saved.bestDistance || 0)}m`;
    } else {
      meta.textContent = 'No saved progress yet';
    }
  }

  _bindUI() {
    const show = (id) => document.getElementById(id).classList.remove('hidden');
    const hide = (id) => document.getElementById(id).classList.add('hidden');

    document.getElementById('btn-new-game').onclick = () => {
      this.audio.unlock();
      this._resetNewGame();
      hide('menu-screen');
      show('hud');
      this.state = 'PLAY';
      this.hud.showToast('Welcome to Velocity Rush 3D! Explore, drive, or open Missions.');
    };

    document.getElementById('btn-continue').onclick = () => {
      this.audio.unlock();
      this._loadProgress();
      hide('menu-screen');
      show('hud');
      this.state = 'PLAY';
      this.hud.showToast('Welcome back!');
    };

    document.getElementById('btn-menu-settings').onclick = () => show('settings-screen');
    document.getElementById('btn-menu-controls').onclick = () => show('controls-screen');
    document.getElementById('btn-pause-settings').onclick = () => show('settings-screen');

    document.getElementById('btn-pause').onclick = () => this._openPause();
    document.getElementById('btn-resume').onclick = () => {
      hide('pause-screen');
      this.state = 'PLAY';
    };

    document.getElementById('btn-save-now').onclick = () => {
      this._saveProgress();
      this.hud.showToast('Game Saved Locally!');
    };

    document.getElementById('btn-quit-menu').onclick = () => {
      this._saveProgress();
      hide('pause-screen');
      hide('hud');
      show('menu-screen');
      this._refreshMainMenuMeta();
      this.state = 'MENU';
    };

    document.getElementById('btn-cam').onclick = () => {
      this.player.camMode = (this.player.camMode + 1) % 3;
    };

    document.getElementById('btn-map').onclick = () => this._openModal('map-screen', () => {
      this.hud.renderWorldMap(this.player, this.missions, this.customWaypoint);
    });
    document.getElementById('btn-open-map').onclick = () => {
      hide('pause-screen');
      this._openModal('map-screen', () => this.hud.renderWorldMap(this.player, this.missions, this.customWaypoint));
    };

    document.getElementById('btn-missions').onclick = () => this._openMissionsModal();
    document.getElementById('btn-open-missions').onclick = () => {
      hide('pause-screen');
      this._openMissionsModal();
    };

    document.getElementById('btn-open-garage').onclick = () => {
      hide('pause-screen');
      this._openGarageModal();
    };
    document.getElementById('btn-open-inventory').onclick = () => {
      hide('pause-screen');
      this._openShopModal('weapons');
    };

    document.querySelectorAll('.btn-close').forEach((btn) => {
      btn.onclick = () => {
        hide(btn.dataset.close);
        if (this.state === 'MODAL') this.state = 'PLAY';
      };
    });

    // World Map click to place GPS waypoint
    document.getElementById('worldmap-canvas').addEventListener('click', (e) => {
      const rect = e.target.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const nz = (e.clientY - rect.top) / rect.height;
      this.customWaypoint = { x: nx * 2200 - 1100, z: nz * 2200 - 1100 };
      this.hud.renderWorldMap(this.player, this.missions, this.customWaypoint);
      this.hud.showToast('GPS Waypoint Set');
    });

    // Shop Tabs
    document.querySelectorAll('.tab-btn').forEach((tb) => {
      tb.onclick = () => {
        document.querySelectorAll('.tab-btn').forEach((x) => x.classList.remove('active'));
        tb.classList.add('active');
        this.hud.activeShopTab = tb.dataset.tab;
        this._renderShop();
      };
    });

    // Settings Controls
    document.getElementById('set-quality').onchange = (e) => this.engine.setQuality(e.target.value);
    document.getElementById('set-weather').onchange = (e) => this.weather.setWeatherMode(e.target.value);
    document.getElementById('set-time').onchange = (e) => this.weather.setTimeMode(e.target.value);
    document.getElementById('set-sens').oninput = (e) => { this.input.sensitivity = parseFloat(e.target.value); };
    document.getElementById('set-vol').oninput = (e) => this.audio.setVolume(parseFloat(e.target.value));
    document.getElementById('set-touch').onchange = (e) => { this.input.touchMode = e.target.value; };
  }

  _bindInputCallbacks() {
    this.input.onAnyGesture = () => this.audio.unlock();
    this.input.onToggleCam = () => { this.player.camMode = (this.player.camMode + 1) % 3; };
    this.input.onToggleLights = () => {
      if (this.player.vehicle) {
        this.player.vehicle.headlights = !this.player.vehicle.headlights;
        this.hud.showToast(`Headlights ${this.player.vehicle.headlights ? 'ON' : 'OFF'}`);
      }
    };
    this.input.onReload = () => this.weapons.startReload(this.player, this.audio);
    this.input.onWeaponSlot = (idx) => {
      if (idx < this.player.inventory.owned.length) {
        this.player.inventory.activeIndex = idx;
      }
    };
    this.input.onWeaponStep = (dir) => {
      const len = this.player.inventory.owned.length;
      if (len > 0) this.player.inventory.activeIndex = (this.player.inventory.activeIndex + dir + len) % len;
    };
    this.input.onToggleMap = () => {
      if (this.state === 'PLAY') {
        this._openModal('map-screen', () => this.hud.renderWorldMap(this.player, this.missions, this.customWaypoint));
      } else if (!document.getElementById('map-screen').classList.contains('hidden')) {
        document.getElementById('map-screen').classList.add('hidden');
        this.state = 'PLAY';
      }
    };
    this.input.onTogglePause = () => this._handleBackButton();
    this.input.onInteract = () => this._performInteract();
  }

  _handleBackButton() {
    if (this.state === 'MENU') return;
    const modals = ['map-screen', 'missions-screen', 'garage-screen', 'shop-screen', 'settings-screen', 'controls-screen'];
    for (const m of modals) {
      const el = document.getElementById(m);
      if (!el.classList.contains('hidden')) {
        el.classList.add('hidden');
        if (this.state === 'MODAL') this.state = 'PLAY';
        return;
      }
    }
    if (this.state === 'PLAY') this._openPause();
    else if (this.state === 'PAUSE') {
      document.getElementById('pause-screen').classList.add('hidden');
      this.state = 'PLAY';
    }
  }

  _openPause() {
    this.state = 'PAUSE';
    document.getElementById('pause-screen').classList.remove('hidden');
    document.exitPointerLock?.();
  }

  _openModal(id, setupFn) {
    this.state = 'MODAL';
    setupFn?.();
    document.getElementById(id).classList.remove('hidden');
    document.exitPointerLock?.();
  }

  _openMissionsModal() {
    this._openModal('missions-screen', () => {
      this.hud.renderMissionsModal(this.missions, (mId) => {
        document.getElementById('missions-screen').classList.add('hidden');
        this.state = 'PLAY';
        this.missions.startMission(mId, this.player, (msg) => this.hud.showToast(msg));
      });
    });
  }

  _openGarageModal() {
    this._openModal('garage-screen', () => {
      const refresh = () => this.hud.renderGarageModal(
        this.player,
        (specId) => {
          const x = this.player.x + Math.sin(this.player.yaw) * 6;
          const z = this.player.z + Math.cos(this.player.yaw) * 6;
          const v = this.vehicles.spawnVehicle(specId, x, z, this.player.yaw, {
            color: this.player.vehicleColors[specId],
            turboLevel: this.player.vehicleUpgrades[specId] || 0,
          });
          if (this.interiors.active) this.interiors.exit(this.player);
          document.getElementById('garage-screen').classList.add('hidden');
          this.state = 'PLAY';
          this.hud.showToast(`Spawned ${v.spec.name}`);
        },
        (spec) => {
          if (this.player.money < spec.price) return this.hud.showToast('Not enough cash!');
          this.player.money -= spec.price;
          this.player.ownedVehicles.push(spec.id);
          this.audio.playCash();
          this._saveProgress();
          refresh();
        },
        (col) => {
          const v = this.player.vehicle || this.vehicles.findNearestEnterable(this.player.x, this.player.y, this.player.z, 12);
          if (v) {
            v.color = [...col];
            this.player.vehicleColors[v.specId] = [...col];
            this.hud.showToast('Paint applied!');
          }
        },
        () => {
          const v = this.player.vehicle || this.vehicles.findNearestEnterable(this.player.x, this.player.y, this.player.z, 12);
          if (!v || this.player.money < 150) return this.hud.showToast('Need nearby vehicle & $150');
          this.player.money -= 150;
          v.hp = v.maxHp;
          this.audio.playCash();
          refresh();
        },
        () => {
          const v = this.player.vehicle || this.vehicles.findNearestEnterable(this.player.x, this.player.y, this.player.z, 12);
          if (!v || this.player.money < 800) return this.hud.showToast('Need nearby vehicle & $800');
          this.player.money -= 800;
          v.turboLevel = Math.min(3, v.turboLevel + 1);
          this.player.vehicleUpgrades[v.specId] = v.turboLevel;
          this.audio.playCash();
          refresh();
        }
      );
      refresh();
    });
  }

  _openShopModal(tab = 'weapons') {
    this.hud.activeShopTab = tab;
    document.querySelectorAll('.tab-btn').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
    this._openModal('shop-screen', () => this._renderShop());
  }

  _renderShop() {
    this.hud.renderShopModal(this.player, {
      buyWeapon: (w) => {
        const owned = this.player.inventory.owned.includes(w.id);
        const cost = owned ? w.ammoPrice : w.price;
        if (this.player.money < cost) return this.hud.showToast('Not enough cash!');
        this.player.money -= cost;
        if (!owned) {
          this.player.inventory.owned.push(w.id);
          this.player.inventory.mag[w.id] = w.mag;
          this.player.inventory.reserve[w.id] = w.mag * 3;
          this.player.inventory.activeIndex = this.player.inventory.owned.length - 1;
        } else {
          this.player.inventory.reserve[w.id] = (this.player.inventory.reserve[w.id] || 0) + w.mag * 2;
        }
        this.audio.playCash();
        this._renderShop();
      },
      buyGear: (it) => {
        if (this.player.money < it.price) return this.hud.showToast('Not enough cash!');
        this.player.money -= it.price;
        if (it.id === 'armor') this.player.armor = this.player.maxArmor;
        else if (it.id === 'medkit') this.player.health = this.player.maxHealth;
        else this.player.health = Math.min(this.player.maxHealth, this.player.health + 45);
        this.audio.playCash();
        this._renderShop();
      },
      buyOrTravelProperty: (p) => {
        if (this.player.ownedProperties.includes(p.id)) {
          if (this.interiors.active) this.interiors.exit(this.player);
          this.player.vehicle = null;
          this.player.boat = null;
          this.player.x = p.x;
          this.player.z = p.z + 15;
          this.player.y = getGroundHeight(this.player.x, this.player.z);
          document.getElementById('shop-screen').classList.add('hidden');
          this.state = 'PLAY';
          this.hud.showToast(`Arrived at ${p.name}`);
          return;
        }
        if (this.player.money < p.price) return this.hud.showToast('Not enough cash!');
        this.player.money -= p.price;
        this.player.ownedProperties.push(p.id);
        this.audio.playCash();
        this._saveProgress();
        this._renderShop();
      },
      buyOrSpawnBoat: (b) => {
        if (!this.player.ownedBoats.includes(b.id)) {
          if (this.player.money < b.price) return this.hud.showToast('Not enough cash!');
          this.player.money -= b.price;
          this.player.ownedBoats.push(b.id);
          this.audio.playCash();
          this._renderShop();
          return;
        }
        this.boats.spawnBoat(b.id, 425, 470, 1.57);
        this.hud.showToast(`${b.name} docked at Harbor Pier!`);
      },
    });
  }

  _resetNewGame() {
    this.player.x = 0;
    this.player.z = 0;
    this.player.y = getGroundHeight(0, 0);
    this.player.health = 100;
    this.player.armor = 50;
    this.player.money = 2500;
    this.player.vehicle = null;
    this.player.boat = null;
    this.player.inventory = this.weapons.createDefaultInventory();
    this.player.ownedVehicles = ['aurora_gt'];
    this.player.ownedProperties = [];
    this.missions.completed = [];
    this.missions.active = null;
    this.police.clearWanted();
    this.interiors.active = null;
  }

  _saveProgress() {
    saveGameData({
      x: this.interiors.active ? this.interiors.active.returnX : this.player.x,
      z: this.interiors.active ? this.interiors.active.returnZ : this.player.z,
      health: this.player.health,
      armor: this.player.armor,
      money: this.player.money,
      bestDistance: this.player.bestDistance,
      inventory: this.player.inventory,
      ownedVehicles: this.player.ownedVehicles,
      vehicleColors: this.player.vehicleColors,
      vehicleUpgrades: this.player.vehicleUpgrades,
      ownedBoats: this.player.ownedBoats,
      ownedProperties: this.player.ownedProperties,
      completedMissions: this.missions.completed,
      timeOfDay: this.weather.timeOfDay,
    });
  }

  _loadProgress() {
    const d = loadGameData();
    if (!d) return;
    this.player.x = d.x ?? 0;
    this.player.z = d.z ?? 0;
    this.player.y = getGroundHeight(this.player.x, this.player.z);
    this.player.health = d.health ?? 100;
    this.player.armor = d.armor ?? 50;
    this.player.money = d.money ?? 2500;
    this.player.bestDistance = d.bestDistance ?? 0;
    if (d.inventory) this.player.inventory = d.inventory;
    if (d.ownedVehicles) this.player.ownedVehicles = d.ownedVehicles;
    if (d.vehicleColors) this.player.vehicleColors = d.vehicleColors;
    if (d.vehicleUpgrades) this.player.vehicleUpgrades = d.vehicleUpgrades;
    if (d.ownedBoats) this.player.ownedBoats = d.ownedBoats;
    if (d.ownedProperties) this.player.ownedProperties = d.ownedProperties;
    if (d.completedMissions) this.missions.completed = d.completedMissions;
    if (typeof d.timeOfDay === 'number') this.weather.timeOfDay = d.timeOfDay;
  }

  _computeInteractPrompt() {
    if (this.player.vehicle || this.player.boat) {
      return { type: 'exit_ride', label: 'Exit Vehicle / Boat (F)' };
    }
    if (this.interiors.active) {
      return this.interiors.update(this.player);
    }
    const nearBoat = this.boats.findNearest(this.player.x, this.player.z);
    if (nearBoat) return { type: 'enter_boat', target: nearBoat, label: `Board ${nearBoat.spec.name} (F)` };

    const nearVeh = this.vehicles.findNearestEnterable(this.player.x, this.player.y, this.player.z);
    if (nearVeh) {
      const action = nearVeh.driver ? 'Steal' : 'Drive';
      return { type: 'enter_veh', target: nearVeh, label: `${action} ${nearVeh.spec.name} (F)` };
    }

    for (const lm of LANDMARKS) {
      if (Math.hypot(this.player.x - lm.x, this.player.z - (lm.z + 12)) < 4.5) {
        if (lm.type === 'gas') return { type: 'gas', label: 'Refuel & Repair ($50) (E)' };
        return { type: 'enter_int', target: lm, label: `Enter ${lm.name} (E)` };
      }
    }
    return null;
  }

  _performInteract() {
    if (this.state !== 'PLAY') return;
    const act = this.currentInteract;
    if (!act) return;

    if (act.type === 'exit_ride') {
      if (this.player.vehicle) {
        this.player.vehicle.driver = null;
        this.player.x = this.player.vehicle.x - Math.cos(this.player.vehicle.yaw) * 2.4;
        this.player.z = this.player.vehicle.z + Math.sin(this.player.vehicle.yaw) * 2.4;
        this.player.vehicle = null;
      } else if (this.player.boat) {
        this.player.boat.driver = null;
        this.player.x = this.player.boat.x + 2.5;
        this.player.boat = null;
      }
      return;
    }

    if (act.type === 'enter_veh') {
      const v = act.target;
      if (v.driver === 'npc' || v.driver === 'police') {
        this.police.addCrime(v.driver === 'police' ? 180 : 95, v.driver === 'police' ? 2 : 1);
      }
      v.driver = 'player';
      this.player.vehicle = v;
      this.player.camYaw = v.yaw + Math.PI;
      return;
    }

    if (act.type === 'enter_boat') {
      const b = act.target;
      b.driver = 'player';
      this.player.boat = b;
      this.player.camYaw = b.yaw + Math.PI;
      return;
    }

    if (act.type === 'enter_int') {
      this.interiors.enter(act.target, this.player);
      return;
    }
    if (act.type === 'exit') {
      this.interiors.exit(this.player);
      return;
    }
    if (act.type === 'shop_weapons') return this._openShopModal('weapons');
    if (act.type === 'shop_gear') return this._openShopModal('gear');
    if (act.type === 'garage') return this._openGarageModal();
    if (act.type === 'heal') {
      if (this.player.money < 100) return this.hud.showToast('Need $100');
      this.player.money -= 100;
      this.player.health = this.player.maxHealth;
      this.audio.playCash();
      this.hud.showToast('Full Health Restored!');
      return;
    }
    if (act.type === 'food') {
      if (this.player.money < 40) return this.hud.showToast('Need $40');
      this.player.money -= 40;
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 50);
      this.audio.playCash();
      this.hud.showToast('Ate Meal (+50 HP)');
      return;
    }
    if (act.type === 'police_desk') {
      if (this.player.money < 300) return this.hud.showToast('Need $300');
      this.player.money -= 300;
      this.police.clearWanted();
      this.audio.playCash();
      this.hud.showToast('Wanted Level Cleared!');
      return;
    }
    if (act.type === 'save_rest') {
      this.player.health = this.player.maxHealth;
      this._saveProgress();
      this.hud.showToast('Rested & Game Saved!');
      return;
    }
    if (act.type === 'gas') {
      if (this.player.money < 50) return this.hud.showToast('Need $50');
      this.player.money -= 50;
      const v = this.vehicles.findNearestEnterable(this.player.x, this.player.y, this.player.z, 10);
      if (v) { v.hp = v.maxHp; v.boost = 100; }
      this.audio.playCash();
      this.hud.showToast('Vehicle Repaired & Nitro Refilled!');
    }
  }

  _updatePickups() {
    for (const p of this.world.pickups) {
      if (p.collected) continue;
      if (Math.hypot(this.player.x - p.x, this.player.z - p.z) < 2.8) {
        p.collected = true;
        p.timer = 40;
        if (p.type === 'cash') {
          this.player.money += p.amount;
          this.audio.playCash();
        } else if (p.type === 'health') {
          this.player.health = Math.min(this.player.maxHealth, this.player.health + p.amount);
        } else if (p.type === 'armor') {
          this.player.armor = Math.min(this.player.maxArmor, this.player.armor + p.amount);
        } else if (p.type === 'weapon') {
          if (!this.player.inventory.owned.includes(p.weaponId)) {
            this.player.inventory.owned.push(p.weaponId);
          }
          const spec = this.weapons.getSpec(p.weaponId);
          this.player.inventory.mag[p.weaponId] = spec.mag;
          this.player.inventory.reserve[p.weaponId] = (this.player.inventory.reserve[p.weaponId] || 0) + spec.mag * 3;
          this.audio.playCash();
        }
        this.hud.showToast(`Collected: ${p.label}`);
      }
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this.lastTime) * 0.001);
    this.lastTime = now;

    if (this.state === 'MENU') {
      // Scenic menu orbit camera over downtown
      const a = now * 0.00018;
      this.weather.update(dt, this.engine, [0, 20, 0]);
      this.engine.camPos = [Math.cos(a) * 140, 48, Math.sin(a) * 140];
      this.engine.camTarget = [0, 12, 0];
      this.engine.beginFrame();
      this.world.render(dt);
      this.vehicles.render();
      this.boats.render();
      this.engine.drawWater();
      return;
    }

    if (this.state === 'PLAY') {
      const inp = this.input.sample();
      const inRide = Boolean(this.player.vehicle || this.player.boat);
      this.input.updateTouchVisibility(inRide, this.input.touchMode);

      this.weather.update(dt, this.engine, [this.player.x, this.player.y, this.player.z]);

      if (this.player.vehicle) {
        this.vehicles.updatePlayerDriven(
          this.player.vehicle, inp, dt, this.engine.env.nightFactor, this.weather.rainCur, this.audio
        );
        if (this.player.vehicle.destroyed) {
          this.player.vehicle.driver = null;
          this.player.vehicle = null;
          this.player.takeDamage(35);
          haptic(160, 220);
        }
      } else if (this.player.boat) {
        this.boats.updateBoat(this.player.boat, inp, dt);
      } else if (inp.shoot) {
        const dir = this.player.getCamForward();
        const fired = this.weapons.fire(
          this.player,
          dir,
          (hx, hy, hz, dmg) => this.npcs.hitAt(hx, hy, hz, dmg, (npc) => {
            this.player.money += npc.role === 'gang' ? 120 : 40;
            this.police.addCrime(npc.role === 'police' ? 160 : 75, npc.role === 'police' ? 2 : 1);
            this.missions.onNpcKilled(npc, this.player, (m) => this.hud.showToast(m));
          }),
          (hx, hy, hz, dmg) => {
            for (const v of this.vehicles.vehicles) {
              if (!v.destroyed && v !== this.player.vehicle && Math.hypot(v.x - hx, v.z - hz) < 2.2 && Math.abs(v.y + 1 - hy) < 2) {
                this.vehicles.damageVehicle(v, dmg);
                return true;
              }
            }
            return false;
          },
          this.audio,
          haptic
        );
        if (fired) {
          this.npcs.alertNearby(this.player.x, this.player.z);
          this.police.addCrime(28, 1);
        }
      }

      this.player.update(dt, inp);
      this.vehicles.updatePassive(dt);
      this.boats.updateIdle(dt);
      this.weapons.update(dt, this.player, (ex, ey, ez, rad, dmg) => {
        haptic(220, 255);
        this.police.addCrime(120, 2);
        for (const v of this.vehicles.vehicles) {
          if (Math.hypot(v.x - ex, v.z - ez) < rad) this.vehicles.damageVehicle(v, dmg);
        }
        for (const n of this.npcs.npcs) {
          if (!n.dead && Math.hypot(n.x - ex, n.z - ez) < rad) {
            n.hp -= dmg;
            if (n.hp <= 0) {
              n.dead = true;
              this.missions.onNpcKilled(n, this.player, (m) => this.hud.showToast(m));
            }
          }
        }
      }, this.audio);

      if (!this.interiors.active) {
        this.npcs.update(dt, this.player, this.audio);
        this.police.update(dt, this.player);
        this._updatePickups();
      }
      this.missions.update(dt, this.player, (m) => {
        this.hud.showToast(m);
        this._saveProgress();
      });

      if (this.player.health <= 0) {
        this.police.clearWanted();
        this.interiors.active = null;
        this.player.respawnAtHospital();
        this.hud.showToast('WASTED — Treated at Mercy General (-$150)');
      }

      this.currentInteract = this._computeInteractPrompt();

      // Update Headlight Spotlight Uniforms
      const v = this.player.vehicle;
      if (v && v.headlights && !v.destroyed) {
        this.engine.env.headlightOn = true;
        this.engine.env.hlPos = [v.x + Math.sin(v.yaw) * 2.2, v.y + 1.0, v.z + Math.cos(v.yaw) * 2.2];
        this.engine.env.hlDir = [Math.sin(v.yaw), -0.14, Math.cos(v.yaw)];
      } else {
        this.engine.env.headlightOn = false;
      }

      // Continuous Audio
      const ride = this.player.vehicle || this.player.boat;
      const spdRatio = ride ? Math.abs(ride.speed) / ride.spec.vmax : 0;
      this.audio.updateContinuous(
        Boolean(ride), spdRatio, this.player.vehicle?.gear || 1,
        this.police.stars >= 2, this.weather.rainCur, this.engine.env.time
      );

      this.engine.updateParticles(dt);

      this.hud.updateHud(dt, {
        player: this.player,
        police: this.police,
        missions: this.missions,
        weather: this.weather,
        weapons: this.weapons,
        interactLabel: this.currentInteract?.label || null,
        inInterior: this.interiors.active,
        customWaypoint: this.customWaypoint,
      });
    }

    // Render 3D Scene
    this.engine.beginFrame();
    if (this.interiors.active) {
      this.interiors.render();
      this.player.render();
    } else {
      this.world.render(dt);
      this.vehicles.render();
      this.boats.render();
      this.npcs.render();
      this.player.render();
      this.weapons.render();
      this.missions.render();
      this.engine.drawWater();
      this.engine.drawParticles();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new VelocityRushGame();
});
