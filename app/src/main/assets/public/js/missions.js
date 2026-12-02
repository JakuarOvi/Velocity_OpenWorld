// ============================================================================
// missions.js — 10 Story & Side Missions (Race, Theft, Boat, Gang, Rescue, Raid)
// ============================================================================
import { GeoBuilder, mat4TRS } from './engine3d.js';
import { getGroundHeight } from './world.js';

export const MISSIONS = [
  {
    id: 'story_1',
    title: 'Story 1: Fresh Start',
    category: 'MAIN STORY',
    reward: 800,
    desc: 'Drive to the Suburban Safe House to establish your base.',
    steps: [
      { text: 'Reach Suburban Safe House', x: -480, z: -45, r: 12 },
    ],
  },
  {
    id: 'story_2',
    title: 'Story 2: Neon Boost',
    category: 'STREET RACE',
    reward: 1400,
    timeLimit: 95,
    desc: 'Complete the 5-checkpoint Downtown & Bridge Street Race before time runs out.',
    steps: [
      { text: 'Checkpoint 1/5: Central Plaza', x: 0, z: 0, r: 14, driveOnly: true },
      { text: 'Checkpoint 2/5: North Avenue', x: 0, z: -180, r: 14, driveOnly: true },
      { text: 'Checkpoint 3/5: East Avenue', x: 220, z: -180, r: 14, driveOnly: true },
      { text: 'Checkpoint 4/5: Bridge Span', x: 430, z: -180, r: 16, driveOnly: true },
      { text: 'Finish Line: Lighthouse Plaza', x: 590, z: -180, r: 16, driveOnly: true },
    ],
  },
  {
    id: 'story_3',
    title: 'Story 3: Hotwire Express',
    category: 'CAR THEFT',
    reward: 2000,
    desc: 'Steal a supercar/sports car near the Mall and deliver it to Southside Garage.',
    steps: [
      { text: 'Find & enter a car at Metro Mall', x: -210, z: 180, r: 22, requireVehicle: true, triggerWanted: 2 },
      { text: 'Deliver the hot car to Southside Mod Garage', x: -510, z: 345, r: 16, requireVehicle: true, clearWanted: true },
    ],
  },
  {
    id: 'story_4',
    title: 'Story 4: Harbor Drop',
    category: 'BOAT MISSION',
    reward: 2200,
    desc: 'Board a boat at Harbor Docks, retrieve smuggler cargo on Smuggler Island, and return.',
    steps: [
      { text: 'Go to Harbor Boat Dock', x: 405, z: 470, r: 18 },
      { text: 'Pilot a boat to Smuggler Island', x: -160, z: 730, r: 24 },
      { text: 'Collect Cargo Crate on Smuggler Island', x: -160, z: 830, r: 12 },
      { text: 'Return to Harbor Pier', x: 350, z: 480, r: 22 },
    ],
  },
  {
    id: 'story_5',
    title: 'Story 5: Iron Syndicate',
    category: 'GANG BATTLE',
    reward: 2800,
    desc: 'Eliminate the Iron Syndicate gang squad in the Industrial District.',
    steps: [
      { text: 'Eliminate Iron Syndicate Gangsters (0/5)', x: -470, z: 440, r: 30, killCount: 5 },
    ],
  },
  {
    id: 'story_6',
    title: 'Story 6: Code Red Rescue',
    category: 'RESCUE MISSION',
    reward: 3200,
    timeLimit: 120,
    desc: 'Rescue your injured ally at the Airport and rush them to Mercy General Hospital.',
    steps: [
      { text: 'Reach the Airport Hangar & neutralize ambushers', x: -720, z: 140, r: 18, spawnAlly: true },
      { text: 'Drive to Mercy General Hospital', x: 110, z: 200, r: 16, requireVehicle: true },
    ],
  },
  {
    id: 'story_7',
    title: 'Story 7: Fort Vance Heist',
    category: 'MAIN STORY',
    reward: 5000,
    desc: 'Infiltrate Fort Vance Military Base, secure the prototype core, and escape back to Downtown.',
    steps: [
      { text: 'Infiltrate Fort Vance Command Center', x: -670, z: -410, r: 14, triggerWanted: 4 },
      { text: 'Escape back to Downtown Garage', x: 85, z: -135, r: 18, clearWanted: true },
    ],
  },
  {
    id: 'side_delivery',
    title: 'Side: Express Courier',
    category: 'DELIVERY',
    reward: 1100,
    timeLimit: 105,
    desc: 'Deliver urgent packages across 3 city businesses.',
    steps: [
      { text: 'Deliver 1/3: Neon Diner', x: -120, z: -130, r: 12 },
      { text: 'Deliver 2/3: Metro Mall', x: -240, z: 150, r: 14 },
      { text: 'Deliver 3/3: Sunset Boardwalk Cafe', x: 325, z: 165, r: 14 },
    ],
  },
  {
    id: 'side_chase',
    title: 'Side: Highway Pursuit',
    category: 'POLICE CHASE',
    reward: 1500,
    desc: 'Survive and shake off a 3-Star Police pursuit!',
    steps: [
      { text: 'Evade the 3-Star Police Hunt (escape to clear stars)', x: 0, z: 0, r: 0, surviveWanted: 3 },
    ],
  },
  {
    id: 'side_explore',
    title: 'Side: World Explorer',
    category: 'EXPLORATION',
    reward: 1800,
    desc: 'Visit Eagle Peak Mountain Summit, Lighthouse Island, and Palm Cove Island.',
    steps: [
      { text: 'Visit Eagle Peak Summit (North Mountain)', x: -80, z: -700, r: 24 },
      { text: 'Visit Lighthouse Island', x: 640, z: -180, r: 24 },
      { text: 'Visit Palm Cove Island', x: 680, z: 360, r: 24 },
    ],
  },
];

export class MissionManager {
  constructor(engine, npcs, police, audio) {
    this.engine = engine;
    this.npcs = npcs;
    this.police = police;
    this.audio = audio;

    this.completed = [];
    this.active = null;
    this.stepIndex = 0;
    this.timer = 0;
    this.killsDone = 0;
    this.waypoint = null; // { x, z }

    this.beaconGeo = new GeoBuilder().addCylinder(0, 8, 0, 2.2, 2.2, 16, 16, 1, 0.78, 0.1).build(engine.gl);
  }

  startMission(id, player, showToast) {
    const m = MISSIONS.find((x) => x.id === id);
    if (!m) return;
    this.active = m;
    this.stepIndex = 0;
    this.timer = m.timeLimit || 0;
    this.killsDone = 0;

    const st = m.steps[0];
    this.waypoint = st.r > 0 ? { x: st.x, z: st.z } : null;

    if (st.killCount) {
      for (let i = 0; i < st.killCount; i++) {
        this.npcs.spawnNpc('gang', st.x + (i - 2) * 8, st.z + (i % 2) * 8, {
          aggro: true,
          missionTag: m.id,
        });
      }
    }
    if (st.surviveWanted) {
      this.police.addCrime(300, st.surviveWanted);
    }
    if (st.spawnAlly) {
      this.npcs.spawnNpc('ally', st.x + 2, st.z + 2, { missionTag: m.id });
      this.npcs.spawnNpc('gang', st.x - 10, st.z - 8, { aggro: true, missionTag: m.id });
      this.npcs.spawnNpc('gang', st.x + 10, st.z - 8, { aggro: true, missionTag: m.id });
    }
    showToast(`Mission Started: ${m.title}`);
  }

  onNpcKilled(npc, player, showToast) {
    if (!this.active) return;
    const st = this.active.steps[this.stepIndex];
    if (st?.killCount && npc.missionTag === this.active.id) {
      this.killsDone++;
      if (this.killsDone >= st.killCount) {
        this._advanceStep(player, showToast);
      }
    }
  }

  _advanceStep(player, showToast) {
    const prev = this.active.steps[this.stepIndex];
    if (prev.clearWanted) this.police.clearWanted();

    this.stepIndex++;
    if (this.stepIndex >= this.active.steps.length) {
      const reward = this.active.reward;
      player.money += reward;
      if (!this.completed.includes(this.active.id)) {
        this.completed.push(this.active.id);
      }
      this.audio?.playMissionComplete();
      showToast(`MISSION PASSED! +$${reward}`);
      this.active = null;
      this.waypoint = null;
      return;
    }

    const next = this.active.steps[this.stepIndex];
    this.waypoint = next.r > 0 ? { x: next.x, z: next.z } : null;
    if (next.triggerWanted) this.police.addCrime(next.triggerWanted * 100, next.triggerWanted);
    showToast(`Objective: ${next.text}`);
  }

  update(dt, player, showToast) {
    if (!this.active) return;
    if (this.active.timeLimit) {
      this.timer -= dt;
      if (this.timer <= 0) {
        showToast('MISSION FAILED: Time expired!');
        this.active = null;
        this.waypoint = null;
        return;
      }
    }

    const st = this.active.steps[this.stepIndex];
    if (st.surviveWanted) {
      if (this.police.stars === 0) {
        this._advanceStep(player, showToast);
      }
      return;
    }
    if (st.killCount) return;

    const d = Math.hypot(player.x - st.x, player.z - st.z);
    if (d <= st.r) {
      if (st.requireVehicle && !player.vehicle) return;
      if (st.driveOnly && !player.vehicle && !player.boat) return;
      if (st.triggerWanted) this.police.addCrime(st.triggerWanted * 100, st.triggerWanted);
      this._advanceStep(player, showToast);
    }
  }

  getObjectiveText() {
    if (!this.active) return null;
    const st = this.active.steps[this.stepIndex];
    if (st.killCount) return `${st.text.replace(/\(\d+\/\d+\)/, `(${this.killsDone}/${st.killCount})`)}`;
    return st.text;
  }

  render() {
    const wp = this.waypoint;
    if (!wp) return;
    const e = this.engine;
    const gl = e.gl;
    const y = Math.max(0, getGroundHeight(wp.x, wp.z));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    mat4TRS(e.tmpM, wp.x, y, wp.z, 0, e.env.time * 2, 0, 1, 1, 1);
    e.drawMesh(this.beaconGeo, e.tmpM, [1, 0.82, 0.15], null, 0.9, 0.35);
    gl.disable(gl.BLEND);
  }
}
