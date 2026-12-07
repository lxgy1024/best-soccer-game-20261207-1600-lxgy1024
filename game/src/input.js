// Keyboard and mouse input. Held keys give a movement direction; one-shot presses
// (shoot, pass, switch, start, pause) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. The mouse
// aims shots and picks a teammate to pass to: clicking a teammate passes to them,
// clicking empty pitch shoots toward the cursor.

import { FIELD, PITCH } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS = 8;
export const ACTION_SWITCH = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SHOOT_KEYS = new Set(['Space', 'KeyJ']);
const PASS_KEYS = new Set(['KeyK', 'KeyX']);
const SWITCH_KEYS = new Set(['KeyL', 'Tab']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = FIELD.width / 2;
  let mouseY = FIELD.height / 2;
  let clickX = null;
  let clickY = null;
  let clicked = false;

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      keys.add(event.code);
    } else if (SPRINT.has(event.code)) {
      keys.add(event.code);
    } else if (SHOOT_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOOT;
    } else if (PASS_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SWITCH_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWITCH;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
    clickX = p.x;
    clickY = p.y;
    clicked = true;
    actions |= ACTION_CONFIRM;
  });

  function has(codeSet) {
    for (const code of codeSet) if (keys.has(code)) return true;
    return false;
  }

  return {
    /** Movement direction, each axis -1, 0 or 1. */
    direction() {
      const dx = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
      const dy = (has(DOWN) ? 1 : 0) - (has(UP) ? 1 : 0);
      return { dx, dy };
    },
    sprinting() {
      return has(SPRINT);
    },
    /** The mouse position in logical pitch coordinates (for aiming). */
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** The last click position, if one happened since the last take. */
    takeClick() {
      if (!clicked) return null;
      clicked = false;
      return { x: clickX, y: clickY };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pitch point a click landed nearest to a home teammate, or null. */
    clickTarget(state) {
      if (clickX === null) return null;
      let best = null;
      let bestD = 48;
      for (const p of state.players) {
        if (p.team !== 'home' || p.controlled) continue;
        const d = Math.hypot(p.x - clickX, p.y - clickY);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    },
    pitchPoint() {
      return { x: mouseX, y: mouseY };
    },
  };
}

export { PITCH };
