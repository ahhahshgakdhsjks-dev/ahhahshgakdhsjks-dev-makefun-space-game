// input.js — keyboard and mouse, one job: turn player gestures into a drive
// command the ship understands. WASD/arrows steer, Space scans, E surveys,
// click sets a navigation waypoint the ship steers toward on its own.
export function newInput() {
  return {
    keys: new Set(),
    waypoint: null, // { x, y } in world space, or null
    pressed: new Set(), // keys pressed since the last frame was consumed
    click: null, // { sx, sy } screen-space click, consumed once per frame
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    input.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    input.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.click = { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  });
}

function down(input, ...names) {
  return names.some((n) => input.keys.has(n));
}

// Read the current drive command from held keys and an optional waypoint.
export function readDrive(input, ship) {
  let turn = 0;
  if (down(input, 'a', 'ArrowLeft')) turn -= 1;
  if (down(input, 'd', 'ArrowRight')) turn += 1;
  let thrust = down(input, 'w', 'ArrowUp');
  const brake = down(input, 's', 'ArrowDown');
  if (input.waypoint && !thrust) {
    const dx = input.waypoint.x - ship.x;
    const dy = input.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) {
      input.waypoint = null;
    } else {
      const want = Math.atan2(dy, dx);
      let diff = want - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      turn = diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0;
      thrust = Math.abs(diff) < 0.6;
    }
  }
  return { turn, thrust, brake };
}

export function consumePress(input, name) {
  if (input.pressed.has(name)) {
    input.pressed.delete(name);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.click = null;
}
