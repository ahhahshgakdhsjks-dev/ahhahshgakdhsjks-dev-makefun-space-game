// scan.js — the survey loop: scan pulses, planet surveys and the discovery log.
// One job: turn "being near a place" into a discovery the player can read back.
// A scan answers (it reveals hidden anomalies in range and pings planets); a survey
// lands (holding still by a planet fills its survey ring and logs the find).
import { shipFuelMax } from './ship.js';

export const SCAN_COST = 4;
export const SCAN_BASE_RADIUS = 260;

export function scanRadius(ship) {
  return SCAN_BASE_RADIUS + ship.upgrades.scanner * 110;
}

export function newScanState() {
  return {
    pulse: null, // { x, y, r, max } while a scan ring is expanding
    surveyTarget: null, // planet being surveyed right now
    surveyProgress: 0, // 0..1
    banner: null, // { title, text, t } discovery banner on screen
    log: [], // [{ time, text }] newest last
    toast: null, // { text, t } small transient message
  };
}

export function logFind(scan, time, text) {
  scan.log.push({ time, text });
  if (scan.log.length > 40) scan.log.shift();
}

export function showBanner(scan, title, text) {
  scan.banner = { title, text, t: 0 };
}

export function showToast(scan, text) {
  scan.toast = { text, t: 0 };
}

// Fire a scan pulse. Costs fuel; reveals anomalies inside the radius and pings
// every planet inside it. Returns true when a pulse actually fired.
export function fireScan(scan, ship, chart, time) {
  if (scan.pulse || ship.fuel < SCAN_COST) return false;
  ship.fuel = Math.max(0, ship.fuel - SCAN_COST);
  scan.pulse = { x: ship.x, y: ship.y, r: 20, max: scanRadius(ship) };
  let revealed = 0;
  for (const a of chart.anomalies) {
    if (!a.found && Math.hypot(a.x - ship.x, a.y - ship.y) <= scan.pulse.max) {
      a.found = true;
      revealed += 1;
      logFind(scan, time, `Signal resolved: ${a.name} — something is out there.`);
    }
  }
  return revealed >= 0;
}

export function stepScan(scan, dt) {
  if (scan.pulse) {
    scan.pulse.r += 520 * dt;
    if (scan.pulse.r >= scan.pulse.max) scan.pulse = null;
  }
  if (scan.banner) {
    scan.banner.t += dt;
    if (scan.banner.t > 4) scan.banner = null;
  }
  if (scan.toast) {
    scan.toast.t += dt;
    if (scan.toast.t > 2.6) scan.toast = null;
  }
}

// The nearest planet the ship is close enough and slow enough to survey, if any.
export function surveyablePlanet(scan, ship, chart) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 70) return null;
  let best = null;
  let bestD = Infinity;
  for (const p of chart.planets) {
    if (p.discovered) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.r;
    if (d < 70 && d < bestD) { best = p; bestD = d; }
  }
  return best;
}

// Advance the survey of `planet` while the player holds the survey key. When the
// ring fills, the discovery lands: Lumen is paid and the log records it.
export function stepSurvey(scan, ship, chart, planet, dt, time, onDiscover) {
  if (!planet) {
    scan.surveyTarget = null;
    scan.surveyProgress = 0;
    return;
  }
  scan.surveyTarget = planet;
  scan.surveyProgress += dt / 2.2;
  if (scan.surveyProgress >= 1) {
    planet.discovered = true;
    scan.surveyTarget = null;
    scan.surveyProgress = 0;
    onDiscover(planet);
    logFind(scan, time, `${planet.name} charted — ${planet.blurb}`);
    showBanner(scan, `DISCOVERY · ${planet.name}`, `${planet.kind} — +${planet.yield} Lumen · ${planet.blurb}`);
  }
}

// Docking at Helios Station: refuel, and buy upgrades with Lumen.
export function dockedAtStation(ship, chart) {
  return Math.hypot(chart.station.x - ship.x, chart.station.y - ship.y) < chart.station.r + 60
    && Math.hypot(ship.vx, ship.vy) < 70;
}

export const UPGRADES = [
  { key: 'tank', name: 'Extended Tanks', cost: 40, desc: '+50 max fuel' },
  { key: 'scanner', name: 'Deep Scanner', cost: 30, desc: '+110 scan range' },
  { key: 'thruster', name: 'Ion Thrusters', cost: 35, desc: '+35% thrust' },
];

export function buyUpgrade(ship, scan, key, time, lumen) {
  const up = UPGRADES.find((u) => u.key === key);
  if (!up || ship.upgrades[key] >= 2) return { lumen, ok: false };
  if (lumen < up.cost) {
    showToast(scan, `Not enough Lumen for ${up.name} (${up.cost}✦).`);
    return { lumen, ok: false };
  }
  ship.upgrades[key] += 1;
  if (key === 'tank') ship.fuel = shipFuelMax(ship);
  showToast(scan, `${up.name} installed — ${up.desc}.`);
  logFind(scan, time, `Helios Station: ${up.name} installed.`);
  return { lumen: lumen - up.cost, ok: true };
}
