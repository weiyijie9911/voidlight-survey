// input.js: keyboard and mouse, read by the loop. Keys are tracked by code so
// layouts do not matter; the mouse aims the turret and fires it.

export function createInput() {
  return {
    keys: new Set(),
    mouseX: 640,
    mouseY: 300,
    mouseDown: false,
    // Edge-triggered actions the loop consumes once per frame.
    pressed: new Set(),
  };
}

export function attachInput(input, element) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) input.pressed.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseDown = false;
  });
  element.addEventListener('mousemove', (event) => {
    const rect = element.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  });
  element.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.mouseDown = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  element.addEventListener('contextmenu', (event) => event.preventDefault());
}

function down(input, ...codes) {
  return codes.some((code) => input.keys.has(code));
}

/** The steering the world step reads this frame. */
export function readControls(input) {
  return {
    thrust: down(input, 'KeyW', 'ArrowUp'),
    left: down(input, 'KeyA', 'ArrowLeft'),
    right: down(input, 'KeyD', 'ArrowRight'),
    boost: down(input, 'ShiftLeft', 'ShiftRight'),
    fire: down(input, 'Space') || input.mouseDown,
  };
}

export function wasPressed(input, ...codes) {
  return codes.some((code) => input.pressed.has(code));
}

export function endFrame(input) {
  input.pressed.clear();
}
