// ============================================================================
// controls.js — Unified Multi-Touch Joystick/Buttons + Keyboard/Mouse Input
// ============================================================================

export class InputController {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.sensitivity = 1.0;
    this.touchMode = 'auto';

    // Continuous state
    this.moveX = 0;
    this.moveY = 0;
    this.lookX = 0;
    this.lookY = 0;

    // Action flags
    this.jump = false;
    this.sprint = false;
    this.crouch = false;
    this.aim = false;
    this.shoot = false;
    this.gas = false;
    this.brake = false;
    this.left = false;
    this.right = false;
    this.boost = false;
    this.handbrake = false;

    // Single-frame event callbacks
    this.onInteract = null;
    this.onReload = null;
    this.onWeaponSlot = null;
    this.onWeaponStep = null;
    this.onToggleCam = null;
    this.onToggleLights = null;
    this.onToggleMap = null;
    this.onTogglePause = null;
    this.onAnyGesture = null;

    this._joyTouchId = null;
    this._camTouchId = null;
    this._camLastX = 0;
    this._camLastY = 0;
    this._joyVecX = 0;
    this._joyVecY = 0;
    this._touchFlags = {};

    this._bindKeyboardMouse();
    this._bindTouch();
  }

  _bindKeyboardMouse() {
    window.addEventListener('keydown', (e) => {
      this.onAnyGesture?.();
      const k = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
        e.preventDefault();
      }
      if (!this.keys.has(k)) {
        if (k === 'KeyE' || k === 'KeyF') this.onInteract?.();
        if (k === 'KeyR') this.onReload?.();
        if (k === 'KeyC') this.onToggleCam?.();
        if (k === 'KeyH') this.onToggleLights?.();
        if (k === 'KeyM') this.onToggleMap?.();
        if (k === 'Escape' || k === 'KeyP') this.onTogglePause?.();
        if (k.startsWith('Digit')) {
          const idx = parseInt(k.replace('Digit', ''), 10) - 1;
          if (idx >= 0 && idx <= 7) this.onWeaponSlot?.(idx);
        }
      }
      this.keys.add(k);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.onAnyGesture?.();
      if (document.pointerLockElement !== this.canvas && window.matchMedia('(pointer:fine)').matches) {
        this.canvas.requestPointerLock?.();
      }
      if (e.button === 0) this._touchFlags.mouseFire = true;
      if (e.button === 2) this._touchFlags.mouseAim = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this._touchFlags.mouseFire = false;
      if (e.button === 2) this._touchFlags.mouseAim = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.canvas || this._touchFlags.mouseFire || this._touchFlags.mouseAim) {
        this.lookX += e.movementX * 0.0025 * this.sensitivity;
        this.lookY += e.movementY * 0.0022 * this.sensitivity;
      }
    });
  }

  _bindTouch() {
    const joyZone = document.getElementById('joy-zone');
    const joyKnob = document.getElementById('joy-knob');
    const camZone = document.getElementById('cam-drag-zone');

    const updateJoy = (cx, cy) => {
      const rect = joyZone.getBoundingClientRect();
      const ox = rect.left + rect.width * 0.5;
      const oy = rect.top + rect.height * 0.5;
      const maxR = 44;
      let dx = cx - ox;
      let dy = cy - oy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this._joyVecX = dx / maxR;
      this._joyVecY = -dy / maxR;
    };

    const resetJoy = () => {
      this._joyTouchId = null;
      this._joyVecX = 0;
      this._joyVecY = 0;
      joyKnob.style.transform = 'translate(-50%, -50%)';
    };

    joyZone.addEventListener('touchstart', (e) => {
      this.onAnyGesture?.();
      e.preventDefault();
      const t = e.changedTouches[0];
      this._joyTouchId = t.identifier;
      updateJoy(t.clientX, t.clientY);
    }, { passive: false });

    joyZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this._joyTouchId) updateJoy(t.clientX, t.clientY);
      }
    }, { passive: false });

    joyZone.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) if (t.identifier === this._joyTouchId) resetJoy();
    });
    joyZone.addEventListener('touchcancel', resetJoy);

    camZone.addEventListener('touchstart', (e) => {
      this.onAnyGesture?.();
      const t = e.changedTouches[0];
      this._camTouchId = t.identifier;
      this._camLastX = t.clientX;
      this._camLastY = t.clientY;
    }, { passive: true });

    camZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._camTouchId) {
          const dx = t.clientX - this._camLastX;
          const dy = t.clientY - this._camLastY;
          this._camLastX = t.clientX;
          this._camLastY = t.clientY;
          this.lookX += dx * 0.0055 * this.sensitivity;
          this.lookY += dy * 0.0045 * this.sensitivity;
        }
      }
    }, { passive: true });

    camZone.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._camTouchId) this._camTouchId = null;
      }
    });

    const holdBtn = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      const set = (val, ev) => {
        this.onAnyGesture?.();
        if (ev) ev.preventDefault();
        this._touchFlags[key] = val;
        el.classList.toggle('active', val);
      };
      el.addEventListener('touchstart', (ev) => set(true, ev), { passive: false });
      el.addEventListener('touchend', (ev) => set(false, ev), { passive: false });
      el.addEventListener('touchcancel', (ev) => set(false, ev));
      el.addEventListener('mousedown', (ev) => set(true, ev));
      el.addEventListener('mouseup', (ev) => set(false, ev));
      el.addEventListener('mouseleave', () => set(false));
    };

    holdBtn('tc-shoot', 'shoot');
    holdBtn('tc-jump', 'jump');
    holdBtn('tc-sprint', 'sprint');
    holdBtn('tc-gas', 'gas');
    holdBtn('tc-brake', 'brake');
    holdBtn('tc-left', 'left');
    holdBtn('tc-right', 'right');
    holdBtn('tc-boost', 'boost');

    // Toggle Aim & Crouch on mobile for thumb ergonomics
    const aimBtn = document.getElementById('tc-aim');
    aimBtn?.addEventListener('click', () => {
      this.onAnyGesture?.();
      this._touchFlags.aim = !this._touchFlags.aim;
      aimBtn.classList.toggle('active', this._touchFlags.aim);
    });
    const crouchBtn = document.getElementById('tc-crouch');
    crouchBtn?.addEventListener('click', () => {
      this.onAnyGesture?.();
      this._touchFlags.crouch = !this._touchFlags.crouch;
      crouchBtn.classList.toggle('active', this._touchFlags.crouch);
    });

    document.getElementById('tc-reload')?.addEventListener('click', () => this.onReload?.());
    document.getElementById('tc-interact')?.addEventListener('click', () => this.onInteract?.());
    document.getElementById('tc-wep-prev')?.addEventListener('click', () => this.onWeaponStep?.(-1));
    document.getElementById('tc-wep-next')?.addEventListener('click', () => this.onWeaponStep?.(1));
    document.getElementById('tc-lights')?.addEventListener('click', () => this.onToggleLights?.());
  }

  sample() {
    const k = this.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);

    this.moveX = Math.abs(this._joyVecX) > 0.05 ? this._joyVecX : kx;
    this.moveY = Math.abs(this._joyVecY) > 0.05 ? this._joyVecY : ky;

    this.jump = k.has('Space') || Boolean(this._touchFlags.jump);
    this.sprint = k.has('ShiftLeft') || k.has('ShiftRight') || Boolean(this._touchFlags.sprint);
    this.crouch = k.has('KeyC') && false || k.has('ControlLeft') || Boolean(this._touchFlags.crouch);
    this.aim = Boolean(this._touchFlags.mouseAim || this._touchFlags.aim);
    this.shoot = Boolean(this._touchFlags.mouseFire || this._touchFlags.shoot);

    this.gas = k.has('KeyW') || k.has('ArrowUp') || Boolean(this._touchFlags.gas);
    this.brake = k.has('KeyS') || k.has('ArrowDown') || Boolean(this._touchFlags.brake);
    this.left = k.has('KeyA') || k.has('ArrowLeft') || Boolean(this._touchFlags.left);
    this.right = k.has('KeyD') || k.has('ArrowRight') || Boolean(this._touchFlags.right);
    this.boost = k.has('ShiftLeft') || Boolean(this._touchFlags.boost);
    this.handbrake = k.has('Space');

    const out = {
      moveX: this.moveX,
      moveY: this.moveY,
      lookX: this.lookX,
      lookY: this.lookY,
      jump: this.jump,
      sprint: this.sprint,
      crouch: this.crouch,
      aim: this.aim,
      shoot: this.shoot,
      gas: this.gas,
      brake: this.brake,
      left: this.left,
      right: this.right,
      boost: this.boost,
      handbrake: this.handbrake,
    };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  updateTouchVisibility(inRide, touchMode) {
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const show = touchMode === 'on' ? true : touchMode === 'off' ? false : isTouchDevice;
    document.querySelectorAll('.touch-foot').forEach((el) => {
      el.classList.toggle('hidden', !show || inRide);
    });
    document.querySelectorAll('.touch-drive').forEach((el) => {
      el.classList.toggle('hidden', !show || !inRide);
    });
  }
}
