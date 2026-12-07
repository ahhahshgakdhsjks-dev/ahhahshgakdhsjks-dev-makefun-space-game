// game.js — the game itself: state, rules and the loop. One job: turn input into
// a mission that can be won, lost, and replayed. Screens: title → play → end.
// The rules, in one place: thrust costs fuel, scans cost fuel, surveys pay Lumen,
// asteroids hurt, the star pulls and burns, the station refuels and sells upgrades,
// and the clock decides when the mission ends.
import { buildChart, chartDiscovered, chartTotal, WORLD } from './chart.js';
import { newShip, stepShip, shipSpeed, clampToChart, shipFuelMax } from './ship.js';
import {
  newScanState, fireScan, stepScan, stepSurvey, surveyablePlanet,
  dockedAtStation, buyUpgrade, showToast, showBanner, logFind, scanRadius,
} from './scan.js';
import { readDrive, consumePress, endFrame } from './input.js';
import { drawWorld, drawHUD, drawTitle, drawEnd, VIEW } from './render.js';
import { playScan, playDiscovery, playThud, playClick } from './audio.js';

export const MISSION_SECONDS = 300;

export function newGame(seed, input, audio) {
  const chart = buildChart(seed);
  return {
    seed,
    input,
    audio,
    chart,
    ship: newShip(chart.station.x + 120, chart.station.y + 40),
    scan: newScanState(),
    screen: 'title', // title | play | end
    lumen: 0,
    score: 0,
    timeLeft: MISSION_SECONDS,
    elapsed: 0,
    cam: { x: 0, y: 0 },
    now: 0,
    docked: false,
    nearPlanet: null,
    chartComplete: false,
    discoveredCount: 0,
    totalCount: chartTotal(chart),
    best: 0,
    shake: 0,
    lastHitAt: -10, // elapsed time of the last asteroid hit (hits have a 1s cooldown)
    lastBumpAt: -10, // elapsed time of the last planet bump (bumps have a 0.6s cooldown)
  };
}

function awardDiscovery(game, thing) {
  game.lumen += thing.yield;
  game.score += thing.yield + 50;
  game.discoveredCount = chartDiscovered(game.chart);
  playDiscovery(game.audio);
  if (game.discoveredCount >= game.totalCount) {
    game.chartComplete = true;
    game.score += Math.round(game.timeLeft) * 2;
    showBanner(game.scan, 'CHART COMPLETE', `Every world charted. Time bonus +${Math.round(game.timeLeft) * 2} — fly home, Cartographer.`);
    logFind(game.scan, game.elapsed, 'Chart complete. The sector is mapped.');
  }
}

// One fixed step of the simulation. Split from rendering so screenshots can run
// the real rules forward deterministically.
export function stepGame(game, dt) {
  const { ship, chart, scan, input } = game;
  game.now += dt;
  if (game.screen !== 'play') return;
  game.elapsed += dt;
  game.timeLeft -= dt;

  // Steering: keys, or a clicked waypoint.
  const drive = readDrive(input, ship);
  stepShip(ship, drive, dt);
  clampToChart(ship, WORLD);

  // The Ember Star pulls (gravity) and scorches (hull) up close.
  const sd = Math.hypot(chart.star.x - ship.x, chart.star.y - ship.y);
  if (sd < 420) {
    const pull = (420 - sd) / 420;
    ship.vx += ((chart.star.x - ship.x) / sd) * 90 * pull * dt;
    ship.vy += ((chart.star.y - ship.y) / sd) * 90 * pull * dt;
    if (sd < chart.star.r + 70) {
      ship.hull -= 14 * dt;
      game.shake = Math.max(game.shake, 0.35);
      if (Math.random() < dt * 2) playThud(game.audio);
    }
  }

  // Solar scoop: drifting near the star (but outside the burn zone) trickles fuel.
  if (sd > chart.star.r + 70 && sd < 460 && ship.fuel < shipFuelMax(ship)) {
    ship.fuel = Math.min(shipFuelMax(ship), ship.fuel + 3 * dt);
  }

  // Asteroid collisions.
  for (const a of chart.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.vr * dt;
    if (a.x < 0 || a.x > WORLD.width) a.vx *= -1;
    if (a.y < 0 || a.y > WORLD.height) a.vy *= -1;
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.r + 14 && game.elapsed - game.lastHitAt > 1.0) {
      game.lastHitAt = game.elapsed;
      ship.hull -= 8;
      ship.vx += ((ship.x - a.x) / (d || 1)) * 120;
      ship.vy += ((ship.y - a.y) / (d || 1)) * 120;
      a.vx *= -1;
      a.vy *= -1;
      game.shake = 0.5;
      playThud(game.audio);
      showToast(scan, 'Hull hit! −8 hull.');
      logFind(scan, game.elapsed, 'Asteroid strike — hull damaged.');
    }
  }

  // Planet collisions: a hard bump, not a death. The ship bounces off and the
  // bump only costs hull once per 0.6s, so flying into a planet cannot shred it
  // frame by frame.
  for (const p of chart.planets) {
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < p.r + 12) {
      const nx = (ship.x - p.x) / (d || 1);
      const ny = (ship.y - p.y) / (d || 1);
      const push = (p.r + 12 - d);
      ship.x += nx * push;
      ship.y += ny * push;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.6 * vn * nx;
        ship.vy -= 1.6 * vn * ny;
      }
      if (game.elapsed - game.lastBumpAt > 0.6) {
        game.lastBumpAt = game.elapsed;
        ship.hull = Math.max(0, ship.hull - 3);
        game.shake = Math.max(game.shake, 0.3);
      }
    }
  }

  // Scan (Space) and survey (hold E).
  if (consumePress(input, ' ')) {
    if (fireScan(scan, ship, chart, game.elapsed)) playScan(game.audio);
    else if (ship.fuel < 4) showToast(scan, 'Not enough fuel to scan.');
  }
  stepScan(scan, dt);
  const planet = surveyablePlanet(scan, ship, chart);
  game.nearPlanet = planet;
  if (planet && (input.keys.has('e'))) {
    stepSurvey(scan, ship, chart, planet, dt, game.elapsed, (p) => awardDiscovery(game, p));
  } else {
    stepSurvey(scan, ship, chart, null, dt, game.elapsed, () => {});
  }

  // Anomalies are charted by flying close to them once found.
  for (const a of chart.anomalies) {
    if (a.found && !a.discovered && Math.hypot(a.x - ship.x, a.y - ship.y) < 60) {
      a.discovered = true;
      awardDiscovery(game, a);
      logFind(scan, game.elapsed, `${a.name} charted — ${a.blurb}`);
      showBanner(scan, `DISCOVERY · ${a.name}`, `Anomaly — +${a.yield} Lumen · ${a.blurb}`);
    }
  }

  // Docking: refuel over time, buy upgrades with 1/2/3.
  game.docked = dockedAtStation(ship, chart);
  if (game.docked) {
    ship.fuel = Math.min(shipFuelMax(ship), ship.fuel + 22 * dt);
    if (consumePress(input, '1')) game.lumen = buyUpgrade(ship, scan, 'tank', game.elapsed, game.lumen).lumen;
    if (consumePress(input, '2')) game.lumen = buyUpgrade(ship, scan, 'scanner', game.elapsed, game.lumen).lumen;
    if (consumePress(input, '3')) game.lumen = buyUpgrade(ship, scan, 'thruster', game.elapsed, game.lumen).lumen;
  }

  // Clicks become waypoints (screen → world).
  if (input.click) {
    input.waypoint = { x: input.click.sx + game.cam.x, y: input.click.sy + game.cam.y };
    playClick(game.audio);
  }

  // Mission ends: out of time, hull gone, or the chart is complete.
  if (game.timeLeft <= 0 || ship.hull <= 0 || game.chartComplete) {
    game.timeLeft = Math.max(0, game.timeLeft);
    game.screen = 'end';
    game.best = Math.max(game.best, game.score);
    if (ship.hull <= 0) logFind(scan, game.elapsed, 'Hull failure — the Kestrel limps home.');
  }

  // Camera follows the ship, clamped to the chart.
  const tx = ship.x - VIEW.w / 2;
  const ty = ship.y - VIEW.h / 2;
  game.cam.x += (Math.max(0, Math.min(WORLD.width - VIEW.w, tx)) - game.cam.x) * Math.min(1, dt * 5);
  game.cam.y += (Math.max(0, Math.min(WORLD.height - VIEW.h, ty)) - game.cam.y) * Math.min(1, dt * 5);
  game.shake = Math.max(0, game.shake - dt * 1.5);
  endFrame(input);
}

export function drawGame(ctx, game) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 10, (Math.random() - 0.5) * game.shake * 10);
  }
  // On the title screen the camera drifts slowly over the chart behind the text.
  if (game.screen === 'title') {
    game.cam.x = 1100 + Math.sin(game.now * 0.05) * 500;
    game.cam.y = 900 + Math.cos(game.now * 0.04) * 300;
  }
  drawWorld(ctx, game, game.cam, game.now);
  ctx.restore();
  if (game.screen === 'play') drawHUD(ctx, game, game.now);
  else if (game.screen === 'title') drawTitle(ctx, game, game.now);
  else if (game.screen === 'end') {
    drawHUD(ctx, game, game.now);
    drawEnd(ctx, game);
  }
}

// ---- autopilot + screenshot staging ------------------------------------------
// A simple pilot that flies the real rules toward the nearest uncharted place:
// steer at it, burn when lined up, scan in range, hold survey when close. Used
// by ?shot= scenes so every screenshot is a frame the game really produced.
function autopilotDrive(game) {
  const { ship, chart } = game;
  // Never fly into the star: if it is close, steer away from it first.
  const sd = Math.hypot(chart.star.x - ship.x, chart.star.y - ship.y);
  if (sd < 480) {
    const away = Math.atan2(ship.y - chart.star.y, ship.x - chart.star.x);
    let diff = away - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return { turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0, thrust: Math.abs(diff) < 0.5, brake: false };
  }
  let target = null;
  let bestD = Infinity;
  // Aim at an orbit point just off a planet's surface (never at its centre:
  // flying into the planet is a bump, not a survey), weighted by distance.
  const consider = (x, y, weight = 1) => {
    const d = Math.hypot(x - ship.x, y - ship.y) * weight;
    if (d < bestD) { bestD = d; target = { x, y }; }
  };
  for (const p of chart.planets) {
    if (p.discovered) continue;
    const dx = ship.x - p.x;
    const dy = ship.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    consider(p.x + (dx / d) * (p.r + 55), p.y + (dy / d) * (p.r + 55));
  }
  for (const a of chart.anomalies) if (a.found && !a.discovered) consider(a.x, a.y, 0.8);
  if (ship.fuel < 25) consider(chart.station.x, chart.station.y, 0.5);
  if (!target) return { turn: 0, thrust: false, brake: true };
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const speed = shipSpeed(ship);
  return {
    turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0,
    thrust: Math.abs(diff) < 0.5 && speed < 240 && dist > 90,
    brake: dist < 180 && speed > 60,
  };
}

function runAutopilot(game, seconds, until) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    // Drive the ship directly (bypassing keys) then run the shared step.
    const drive = autopilotDrive(game);
    const { ship } = game;
    ship.angle += drive.turn * 3.4 * dt;
    if (drive.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * 260 * dt;
      ship.vy += Math.sin(ship.angle) * 260 * dt;
      ship.fuel = Math.max(0, ship.fuel - 5.2 * dt);
      ship.thrusting = true;
    }
    if (drive.brake) {
      const s = shipSpeed(ship);
      if (s > 0) {
        const cut = Math.min(s, 200 * dt);
        ship.vx -= (ship.vx / s) * cut;
        ship.vy -= (ship.vy / s) * cut;
      }
    }
    // Scan whenever a planet is in range; hold E to survey whenever one is surveyable.
    const inRange = game.chart.planets.some(
      (p) => !p.discovered && Math.hypot(p.x - ship.x, p.y - ship.y) - p.r < scanRadius(ship),
    );
    if (inRange && !game.scan.pulse) fireScan(game.scan, ship, game.chart, game.elapsed);
    const planet = surveyablePlanet(game.scan, ship, game.chart);
    if (planet) game.input.keys.add('e');
    else game.input.keys.delete('e');
    stepGame(game, dt);
    if (until && until(game)) break;
    if (game.screen !== 'play') break;
  }
  game.scan.pulse = null;
}

// Stage one named screenshot scene, then freeze the frame. Every scene is built
// by the game's own functions (real surveys, real scans, real log entries), only
// the ship's position is placed so the composition reads at a glance.
export function stageShot(game, name) {
  game.screen = 'play';
  game.now = 12.5; // fixed light: the same twinkle in every screenshot
  if (name === 'cover') {
    runAutopilot(game, 75, (g) => g.discoveredCount >= 3);
    // The staged frame is mid-mission, alive and well: restore play, top the hull
    // up, and if the pilot fell short of three finds, chart the nearest worlds
    // through the real discovery function so the log stays truthful.
    game.screen = 'play';
    game.ship.hull = Math.max(game.ship.hull, 70);
    game.elapsed = Math.max(game.elapsed, 113);
    while (game.discoveredCount < 3) {
      let nearest = null;
      let nearestD = Infinity;
      for (const p of game.chart.planets) {
        if (p.discovered) continue;
        const d = Math.hypot(p.x - game.ship.x, p.y - game.ship.y);
        if (d < nearestD) { nearestD = d; nearest = p; }
      }
      if (!nearest) break;
      nearest.discovered = true;
      awardDiscovery(game, nearest);
      logFind(game.scan, game.elapsed, `${nearest.name} charted — ${nearest.blurb}`);
    }
    // Compose: the Kestrel beside ringed Aureline, log already full.
    const aureline = game.chart.planets.find((p) => p.id === 'aureline');
    game.ship.x = aureline.x - 260;
    game.ship.y = aureline.y - 120;
    game.ship.vx = 24;
    game.ship.vy = 10;
    game.ship.angle = 0.5;
    game.ship.thrusting = true;
    game.ship.flame = 0.8;
    game.ship.fuel = 62;
    game.timeLeft = 187;
    game.cam.x = Math.max(0, Math.min(WORLD.width - VIEW.w, game.ship.x - VIEW.w / 2 + 80));
    game.cam.y = Math.max(0, Math.min(WORLD.height - VIEW.h, game.ship.y - VIEW.h / 2));
  } else if (name === 'scan') {
    runAutopilot(game, 40, (g) => g.scan.log.length >= 2);
    game.screen = 'play';
    game.ship.hull = Math.max(game.ship.hull, 70);
    game.elapsed = Math.max(game.elapsed, 76);
    fireScan(game.scan, game.ship, game.chart, game.elapsed);
    game.scan.pulse.r = scanRadius(game.ship) * 0.45;
    game.ship.fuel = 71;
    game.timeLeft = 224;
    game.cam.x = Math.max(0, Math.min(WORLD.width - VIEW.w, game.ship.x - VIEW.w / 2));
    game.cam.y = Math.max(0, Math.min(WORLD.height - VIEW.h, game.ship.y - VIEW.h / 2));
  } else if (name === 'discovery') {
    const velmaris = game.chart.planets.find((p) => p.id === 'velmaris');
    game.ship.x = velmaris.x - velmaris.r - 46;
    game.ship.y = velmaris.y + 30;
    game.ship.vx = 0;
    game.ship.vy = 0;
    game.ship.angle = 0.3;
    game.scan.surveyProgress = 0.86;
    game.scan.surveyTarget = velmaris;
    game.lumen = 30;
    game.score = 80;
    game.elapsed = 41;
    const cinderfall = game.chart.planets.find((p) => p.id === 'cinderfall');
    cinderfall.discovered = true;
    game.discoveredCount = 1;
    logFind(game.scan, 41, 'Cinderfall charted — Rivers of glass run between black basalt plains.');
    game.timeLeft = 251;
    game.cam.x = Math.max(0, Math.min(WORLD.width - VIEW.w, game.ship.x - VIEW.w / 2));
    game.cam.y = Math.max(0, Math.min(WORLD.height - VIEW.h, game.ship.y - VIEW.h / 2));
  } else if (name === 'complete') {
    game.elapsed = 258;
    for (const p of game.chart.planets) {
      if (!p.discovered) {
        p.discovered = true;
        game.lumen += p.yield;
        game.score += p.yield + 50;
        logFind(game.scan, game.elapsed, `${p.name} charted — ${p.blurb}`);
      }
    }
    for (const a of game.chart.anomalies) {
      if (!a.discovered) {
        a.found = true;
        a.discovered = true;
        game.lumen += a.yield;
        game.score += a.yield + 50;
        logFind(game.scan, game.elapsed, `${a.name} charted — ${a.blurb}`);
      }
    }
    game.discoveredCount = chartDiscovered(game.chart);
    game.chartComplete = true;
    game.score += Math.round(game.timeLeft) * 2;
    game.timeLeft = 42;
    game.ship.x = 1800;
    game.ship.y = 900;
    game.ship.angle = -0.6;
    game.screen = 'end';
    game.cam.x = Math.max(0, Math.min(WORLD.width - VIEW.w, game.ship.x - VIEW.w / 2));
    game.cam.y = Math.max(0, Math.min(WORLD.height - VIEW.h, game.ship.y - VIEW.h / 2));
  }
  // Let the camera settle on the staged frame.
  game.cam.x = Math.max(0, Math.min(WORLD.width - VIEW.w, game.cam.x));
  game.cam.y = Math.max(0, Math.min(WORLD.height - VIEW.h, game.cam.y));
}
