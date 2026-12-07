// ship.js — the survey skiff SS Kestrel: thrust, drift, fuel and hull. One job:
// how the ship moves and what moving costs. Physics is simple Newtonian drift so
// thrust is visible and every burn is a decision.
export const SHIP = {
  turnRate: 3.4, // radians per second
  thrust: 260, // acceleration, px/s^2
  maxSpeed: 320,
  brake: 200,
  fuelMax: 100,
  fuelBurn: 5.2, // per second of thrust
  hullMax: 100,
};

export function newShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2, // nose up
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    thrusting: false,
    flame: 0,
    trail: [], // recent positions, drawn as an engine trail
    upgrades: { tank: 0, scanner: 0, thruster: 0 },
  };
}

export function shipFuelMax(ship) {
  return SHIP.fuelMax + ship.upgrades.tank * 50;
}

export function shipThrustPower(ship) {
  return SHIP.thrust * (1 + ship.upgrades.thruster * 0.35);
}

// `drive` is { turn: -1|0|1, thrust: bool, brake: bool }. Returns nothing;
// the ship's position, velocity and fuel change in place.
export function stepShip(ship, drive, dt) {
  ship.angle += drive.turn * SHIP.turnRate * dt;
  ship.thrusting = false;
  if (drive.thrust && ship.fuel > 0) {
    const power = shipThrustPower(ship);
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    ship.thrusting = true;
    ship.flame = 0.6 + Math.random() * 0.4;
  } else {
    ship.flame = Math.max(0, ship.flame - dt * 4);
  }
  if (drive.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }
  // Gentle drag keeps drift controllable without killing the feel of it.
  ship.vx *= Math.pow(0.995, dt * 60);
  ship.vy *= Math.pow(0.995, dt * 60);
  const speed = Math.hypot(ship.vx, ship.vy);
  const max = SHIP.maxSpeed * (1 + ship.upgrades.thruster * 0.15);
  if (speed > max) {
    ship.vx = (ship.vx / speed) * max;
    ship.vy = (ship.vy / speed) * max;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.thrusting) {
    ship.trail.push({ x: ship.x, y: ship.y, life: 0.5 });
  }
  for (let i = ship.trail.length - 1; i >= 0; i -= 1) {
    ship.trail[i].life -= dt;
    if (ship.trail[i].life <= 0) ship.trail.splice(i, 1);
  }
  if (ship.trail.length > 90) ship.trail.splice(0, ship.trail.length - 90);
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// Keep the ship inside the chart; bouncing off the edge costs a little hull.
export function clampToChart(ship, world) {
  let hit = false;
  if (ship.x < 30) { ship.x = 30; ship.vx = Math.abs(ship.vx) * 0.5; hit = true; }
  if (ship.x > world.width - 30) { ship.x = world.width - 30; ship.vx = -Math.abs(ship.vx) * 0.5; hit = true; }
  if (ship.y < 30) { ship.y = 30; ship.vy = Math.abs(ship.vy) * 0.5; hit = true; }
  if (ship.y > world.height - 30) { ship.y = world.height - 30; ship.vy = -Math.abs(ship.vy) * 0.5; hit = true; }
  if (hit) ship.hull = Math.max(0, ship.hull - 2);
  return hit;
}
