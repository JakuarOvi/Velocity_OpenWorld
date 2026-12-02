// ============================================================================
// weather.js — 24h Day/Night Cycle, Dynamic Weather, Rain & Lightning
// ============================================================================
import { clamp, lerp } from './engine3d.js';

export class WeatherSystem {
  constructor() {
    this.timeOfDay = 0.42; // 0..1 (0.25 dawn, 0.5 noon, 0.75 sunset, 0/1 midnight)
    this.timeMode = 'cycle'; // cycle, dawn, noon, sunset, night
    this.weatherMode = 'auto'; // auto, clear, fog, rain, storm
    this.currentWeather = 'clear';
    this.autoTimer = 55;

    this.fogCur = 0.0009;
    this.rainCur = 0;
    this.lightningTimer = 4;
    this.flashAlpha = 0;
  }

  setWeatherMode(m) {
    this.weatherMode = m;
    if (m !== 'auto') this.currentWeather = m;
  }

  setTimeMode(m) {
    this.timeMode = m;
    if (m === 'dawn') this.timeOfDay = 0.26;
    else if (m === 'noon') this.timeOfDay = 0.5;
    else if (m === 'sunset') this.timeOfDay = 0.76;
    else if (m === 'night') this.timeOfDay = 0.02;
  }

  getClockString() {
    const totalMin = Math.floor(this.timeOfDay * 24 * 60);
    const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  update(dt, engine, playerPos) {
    engine.env.time += dt;

    if (this.timeMode === 'cycle') {
      this.timeOfDay = (this.timeOfDay + dt / 240) % 1.0;
    }

    if (this.weatherMode === 'auto') {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        const list = ['clear', 'clear', 'fog', 'rain', 'storm'];
        this.currentWeather = list[Math.floor(Math.random() * list.length)];
        this.autoTimer = 45 + Math.random() * 45;
      }
    } else {
      this.currentWeather = this.weatherMode;
    }

    // Sun angle from timeOfDay (0.25 sunrise, 0.5 zenith, 0.75 sunset)
    const ang = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(ang);
    const sunX = Math.cos(ang);
    const sunZ = 0.35;
    const sl = Math.hypot(sunX, sunY, sunZ) || 1;
    engine.env.sunDir = [sunX / sl, Math.max(sunY / sl, -0.35), sunZ / sl];

    const dayF = clamp((sunY + 0.1) / 0.55, 0, 1);
    const duskF = clamp(1.0 - Math.abs(sunY) * 4.5, 0, 1);
    const nightF = 1.0 - dayF;
    engine.env.nightFactor = nightF;

    // Target weather params
    const targetFog =
      this.currentWeather === 'fog' ? 0.0048 :
      this.currentWeather === 'storm' ? 0.0028 :
      this.currentWeather === 'rain' ? 0.0020 : 0.00085;
    const targetRain =
      this.currentWeather === 'storm' ? 1.0 :
      this.currentWeather === 'rain' ? 0.75 : 0.0;

    this.fogCur = lerp(this.fogCur, targetFog, dt * 0.8);
    this.rainCur = lerp(this.rainCur, targetRain, dt * 1.2);
    engine.env.fogDensity = this.fogCur;
    engine.env.wetness = this.rainCur;

    // Sky & Sun Colors
    let top = [lerp(0.03, 0.16, dayF), lerp(0.05, 0.44, dayF), lerp(0.14, 0.86, dayF)];
    let hor = [lerp(0.06, 0.55, dayF), lerp(0.08, 0.76, dayF), lerp(0.18, 0.94, dayF)];
    if (duskF > 0.05) {
      top = [lerp(top[0], 0.36, duskF * 0.6), lerp(top[1], 0.22, duskF * 0.5), lerp(top[2], 0.45, duskF * 0.4)];
      hor = [lerp(hor[0], 0.95, duskF * 0.8), lerp(hor[1], 0.48, duskF * 0.6), lerp(hor[2], 0.28, duskF * 0.5)];
    }

    const overcast = clamp(this.rainCur * 0.6 + (this.currentWeather === 'fog' ? 0.45 : 0), 0, 0.85);
    const grey = lerp(0.16, 0.52, dayF);
    top = top.map((c) => lerp(c, grey * 0.85, overcast));
    hor = hor.map((c) => lerp(c, grey, overcast));

    engine.env.skyTop = top;
    engine.env.skyHor = hor;
    engine.env.fogColor = hor;
    engine.env.ambient = lerp(0.24, 0.55, dayF) * (1 - overcast * 0.25);

    let sunCol = [
      lerp(0.22, 1.0, dayF),
      lerp(0.26, 0.94 - duskF * 0.28, dayF),
      lerp(0.45, 0.86 - duskF * 0.45, dayF),
    ];
    if (this.currentWeather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.flashAlpha = 0.85;
        this.lightningTimer = 5 + Math.random() * 10;
      }
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.5);
      sunCol = [1, 1, 1];
    }
    const flashEl = document.getElementById('lightning-flash');
    if (flashEl) flashEl.style.opacity = String(this.flashAlpha * 0.55);

    engine.env.sunColor = sunCol;

    // Rain particle emitter around player
    if (this.rainCur > 0.15 && engine.quality !== 'low') {
      const count = Math.floor(this.rainCur * (engine.quality === 'high' ? 24 : 12));
      for (let i = 0; i < count; i++) {
        const rx = playerPos[0] + (Math.random() - 0.5) * 65;
        const rz = playerPos[2] + (Math.random() - 0.5) * 65;
        const ry = playerPos[1] + 18 + Math.random() * 12;
        engine.spawnParticle(rx, ry, rz, -2.5, -36, -1.5, 0.72, 0.82, 0.95, 0.55, 5, 0.75);
      }
    }
  }
}
