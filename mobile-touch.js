// Dual-touch mobile movement & camera look controller with strict multi-touch pointer ID separation.

export function applyJoystickCurve(nx, ny, deadzone = 0.12) {
  const mag = Math.hypot(nx, ny);
  if (mag <= deadzone) return { x: 0, y: 0, mag: 0 };
  const clamped = Math.min(1, (mag - deadzone) / (1 - deadzone));
  // Smooth hybrid linear+cubic curve: precise slow walk near center, full sprint at outer edge
  const curved = clamped * (0.62 + 0.38 * clamped * clamped);
  return {
    x: (nx / mag) * curved,
    y: (ny / mag) * curved,
    mag: curved,
  };
}

export class DualTouchController {
  constructor(opts = {}) {
    this.deadzone = opts.deadzone ?? 0.12;
    this.lookSensitivity = opts.lookSensitivity ?? 0.0046;
    this.pitchSensitivity = opts.pitchSensitivity ?? 0.0038;
    this.joyPointerId = null;
    this.lookPointerId = null;
    this.lookLastX = 0;
    this.lookLastY = 0;
    this.lookTravel = 0;
    this.buttonPointers = new Set();
    this.joy = { x: 0, y: 0, active: false };
    this.smoothDx = 0;
    this.smoothDy = 0;
  }

  registerButtonPointer(pointerId) {
    this.buttonPointers.add(pointerId);
  }

  releaseButtonPointer(pointerId) {
    this.buttonPointers.delete(pointerId);
  }

  startJoy(pointerId, nx, ny) {
    if (this.joyPointerId !== null && this.joyPointerId !== pointerId) return false;
    if (pointerId === this.lookPointerId) return false;
    this.joyPointerId = pointerId;
    return this.moveJoy(pointerId, nx, ny);
  }

  moveJoy(pointerId, nx, ny) {
    if (this.joyPointerId !== pointerId) return false;
    const curved = applyJoystickCurve(nx, ny, this.deadzone);
    this.joy = { x: curved.x, y: curved.y, active: curved.mag > 0 };
    return true;
  }

  endJoy(pointerId) {
    if (this.joyPointerId !== pointerId) return false;
    this.joyPointerId = null;
    this.joy = { x: 0, y: 0, active: false };
    return true;
  }

  startLook(pointerId, clientX, clientY) {
    if (pointerId === this.joyPointerId || this.buttonPointers.has(pointerId)) return false;
    if (this.lookPointerId !== null && this.lookPointerId !== pointerId) return false;
    this.lookPointerId = pointerId;
    this.lookLastX = clientX;
    this.lookLastY = clientY;
    this.lookTravel = 0;
    this.smoothDx = 0;
    this.smoothDy = 0;
    return true;
  }

  moveLook(pointerId, clientX, clientY, sensitivityScale = 1) {
    if (this.lookPointerId !== pointerId) return null;
    const rawDx = clientX - this.lookLastX;
    const rawDy = clientY - this.lookLastY;
    this.lookLastX = clientX;
    this.lookLastY = clientY;
    // Clamp sudden OS touch jumps (e.g. palm rejection glitch)
    const dx = Math.max(-90, Math.min(90, rawDx));
    const dy = Math.max(-90, Math.min(90, rawDy));
    this.lookTravel += Math.abs(dx) + Math.abs(dy);
    // Light low-pass smoothing for buttery iPhone camera motion without lag
    this.smoothDx = this.smoothDx * 0.25 + dx * 0.75;
    this.smoothDy = this.smoothDy * 0.25 + dy * 0.75;
    return {
      dYaw: -this.smoothDx * this.lookSensitivity * sensitivityScale,
      dPitch: -this.smoothDy * this.pitchSensitivity * sensitivityScale,
      rawDx: dx,
      rawDy: dy,
      travel: this.lookTravel,
    };
  }

  endLook(pointerId) {
    if (this.lookPointerId !== pointerId) return null;
    const travel = this.lookTravel;
    this.lookPointerId = null;
    this.lookTravel = 0;
    this.smoothDx = 0;
    this.smoothDy = 0;
    return { travel, wasTap: travel < 10 };
  }

  reset() {
    this.joyPointerId = null;
    this.lookPointerId = null;
    this.buttonPointers.clear();
    this.joy = { x: 0, y: 0, active: false };
    this.lookTravel = 0;
    this.smoothDx = 0;
    this.smoothDy = 0;
  }
}

export function isTouchCapableDevice() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    (navigator.maxTouchPoints || 0) > 0
  );
}
