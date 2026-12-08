// Keyboard and mouse input, read as edges: a key press is reported once,
// and held keys report a direction vector every frame.

export const ACTION_START = 1;
export const ACTION_PASS = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PAUSE = 8;
export const ACTION_SWITCH = 16;

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

const ACTION_KEYS = {
  Enter: ACTION_START,
  Space: ACTION_SHOOT,
  KeyJ: ACTION_SHOOT,
  KeyX: ACTION_PASS,
  KeyK: ACTION_PASS,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Tab: ACTION_SWITCH,
  KeyC: ACTION_SWITCH,
};

export function createInput(canvas) {
  const held = new Set();
  const queued = new Set();
  let mouseClicked = false;
  let mouseX = 0;
  let mouseY = 0;

  function onKeyDown(event) {
    if (event.code === 'Tab') event.preventDefault();
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) queued.add(event.code);
    held.add(event.code);
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouseClicked = true;
    queued.add('MouseClick');
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    // The movement direction right now, normalised, or [0, 0] when idle.
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const step = MOVE_KEYS[code];
        if (step) {
          x += step[0];
          y += step[1];
        }
      }
      if (x === 0 && y === 0) return [0, 0];
      const len = Math.hypot(x, y);
      return [x / len, y / len];
    },

    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },

    // One-shot actions pressed since the last call; each is reported once.
    takeActions() {
      let flags = 0;
      for (const code of queued) {
        const flag = ACTION_KEYS[code];
        if (flag) flags |= flag;
      }
      if (mouseClicked) flags |= ACTION_START;
      queued.clear();
      mouseClicked = false;
      return flags;
    },

    // Where the last click landed, in canvas pixels.
    clickPoint() {
      return { x: mouseX, y: mouseY };
    },

    // True while the player holds any movement key.
    moving() {
      for (const code of held) if (MOVE_KEYS[code]) return true;
      return false;
    },
  };
}
