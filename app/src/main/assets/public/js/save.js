// ============================================================================
// save.js — Persistent Save System (Android Bridge + localStorage fallback)
// ============================================================================

const SAVE_SLOT = 'velocity_rush_save_v1';

export function hasAndroidBridge() {
  return typeof window.AndroidBridge !== 'undefined';
}

export function haptic(ms = 25, intensity = 120) {
  try {
    if (hasAndroidBridge() && window.AndroidBridge.vibrate) {
      window.AndroidBridge.vibrate(ms, intensity);
    } else if (navigator.vibrate) {
      navigator.vibrate(ms);
    }
  } catch (_) {}
}

export function saveGameData(payload) {
  try {
    const json = JSON.stringify(payload);
    if (hasAndroidBridge() && window.AndroidBridge.saveGame) {
      window.AndroidBridge.saveGame(SAVE_SLOT, json);
    }
    localStorage.setItem(SAVE_SLOT, json);
    return true;
  } catch (e) {
    console.warn('Save failed:', e);
    return false;
  }
}

export function loadGameData() {
  try {
    let raw = '';
    if (hasAndroidBridge() && window.AndroidBridge.loadGame) {
      raw = window.AndroidBridge.loadGame(SAVE_SLOT) || '';
    }
    if (!raw) {
      raw = localStorage.getItem(SAVE_SLOT) || '';
    }
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.warn('Load failed:', e);
    return null;
  }
}

export function hasSavedGame() {
  if (hasAndroidBridge() && window.AndroidBridge.hasSave) {
    if (window.AndroidBridge.hasSave(SAVE_SLOT)) return true;
  }
  return Boolean(localStorage.getItem(SAVE_SLOT));
}
