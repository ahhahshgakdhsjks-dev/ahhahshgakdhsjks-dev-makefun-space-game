// render.js — everything the eye sees, and nothing else. Canvas 2D, all art drawn
// in code (no image files): nebula, planets with seeded surface detail, the ship,
// the HUD, the log and the title/end screens. The cover screenshot lives or dies
// here, so every frame is composed like a poster: deep space, one bright planet,
// a readable HUD.
import { hashString, mulberry32 } from './rng.js';
import { WORLD } from './chart.js';

export const VIEW = { w: 1280, h: 800 };

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

// ---- background -------------------------------------------------------------
let nebulaCanvas = null;
let nebulaSeed = -1;

function buildNebula(seed) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const c = document.createElement('canvas');
  c.width = 1800;
  c.height = 1300;
  const g = c.getContext('2d');
  const base = g.createLinearGradient(0, 0, 1800, 1300);
  base.addColorStop(0, '#070b1e');
  base.addColorStop(0.5, '#0a1030');
  base.addColorStop(1, '#12082b');
  g.fillStyle = base;
  g.fillRect(0, 0, 1800, 1300);
  const blobs = [
    ['#173a5e', 0.55], ['#3b1d5e', 0.5], ['#5e2a1d', 0.34],
    ['#0f4a44', 0.45], ['#4a1d4d', 0.4], ['#274b7a', 0.4],
  ];
  for (let i = 0; i < 26; i += 1) {
    const [color, alpha] = blobs[i % blobs.length];
    const x = rand() * 1800;
    const y = rand() * 1300;
    const r = 180 + rand() * 380;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color + Math.round(alpha * 255).toString(16).padStart(2, '0'));
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  nebulaCanvas = c;
  nebulaSeed = seed;
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8, 14, 34, ${alpha})`;
  ctx.strokeStyle = 'rgba(120, 200, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.12)') {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * Math.max(0, Math.min(1, frac)), h, h / 2);
  ctx.fill();
}

// ---- planets ----------------------------------------------------------------
function drawPlanet(ctx, p, now) {
  const seed = hashString(p.id);
  const rand = mulberry32(seed);
  ctx.save();
  ctx.translate(p.x, p.y);
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(0, 0, p.r * 0.8, 0, 0, p.r * 1.55);
  glow.addColorStop(0, p.atmo + '55');
  glow.addColorStop(1, p.atmo + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, p.r * 1.55, 0, Math.PI * 2);
  ctx.fill();
  // Sphere with the light coming from the star (upper right).
  const sphere = ctx.createRadialGradient(-p.r * 0.35, -p.r * 0.4, p.r * 0.1, 0, 0, p.r);
  sphere.addColorStop(0, p.light);
  sphere.addColorStop(0.45, p.base);
  sphere.addColorStop(1, p.dark);
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(0, 0, p.r, 0, Math.PI * 2);
  ctx.fill();
  // Surface detail, clipped to the disc: bands, speckles and craters.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, p.r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 14; i += 1) {
    ctx.fillStyle = rand() < 0.5 ? p.light : p.dark;
    ctx.beginPath();
    ctx.ellipse((rand() - 0.5) * p.r * 1.6, (rand() - 0.5) * p.r * 1.6, 4 + rand() * 16, 3 + rand() * 8, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.id === 'aureline' || p.id === 'glaciem') {
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = p.light;
    for (let i = 0; i < 4; i += 1) {
      ctx.lineWidth = 3 + rand() * 5;
      ctx.beginPath();
      ctx.ellipse(0, (rand() - 0.5) * p.r, p.r * 0.95, p.r * (0.2 + rand() * 0.25), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Night side.
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#02040a';
  ctx.beginPath();
  ctx.arc(p.r * 0.35, p.r * 0.35, p.r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Rings for the ringed giant.
  if (p.id === 'aureline') {
    ctx.strokeStyle = 'rgba(255, 222, 140, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.7, p.r * 0.42, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.95, p.r * 0.5, -0.28, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Name tag.
  ctx.restore();
  ctx.fillStyle = 'rgba(230, 244, 255, 0.92)';
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(p.name.toUpperCase(), p.x, p.y + p.r + 22);
  ctx.fillStyle = p.discovered ? '#ffd97a' : 'rgba(160, 200, 230, 0.75)';
  ctx.font = `11px ${FONT}`;
  ctx.fillText(p.discovered ? '✓ CHARTED' : p.kind.toUpperCase(), p.x, p.y + p.r + 38);
}

function drawAsteroid(ctx, a) {
  const rand = mulberry32(a.seed);
  const verts = [];
  for (let i = 0; i < 8; i += 1) verts.push(0.7 + rand() * 0.5);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.fillStyle = '#6b6f78';
  ctx.strokeStyle = 'rgba(200, 210, 225, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const r = a.r * verts[i];
    if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
    else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawShip(ctx, ship, now) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  // Engine trail.
  if (ship.trail.length > 1) {
    ctx.strokeStyle = 'rgba(120, 210, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ship.trail.forEach((t, i) => {
      if (i === 0) ctx.moveTo(t.x - ship.x, t.y - ship.y);
      else ctx.lineTo(t.x - ship.x, t.y - ship.y);
    });
    ctx.stroke();
  }
  ctx.rotate(ship.angle + Math.PI / 2);
  // Engine flame.
  if (ship.flame > 0.05) {
    const len = 26 * ship.flame + Math.sin(now * 40) * 5;
    const flame = ctx.createLinearGradient(0, 10, 0, 10 + len);
    flame.addColorStop(0, 'rgba(255, 240, 160, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + len);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a sleek dart silhouette with a gold spine.
  ctx.fillStyle = '#dfe9f5';
  ctx.strokeStyle = '#7fa8c9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(5, -6);
  ctx.lineTo(14, 8);
  ctx.lineTo(7, 6);
  ctx.lineTo(4, 12);
  ctx.lineTo(-4, 12);
  ctx.lineTo(-7, 6);
  ctx.lineTo(-14, 8);
  ctx.lineTo(-5, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(2.5, -4);
  ctx.lineTo(-2.5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#59d8ff';
  ctx.beginPath();
  ctx.arc(0, -6, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- world ------------------------------------------------------------------
export function drawWorld(ctx, game, cam, now) {
  const { chart, ship, scan } = game;
  if (nebulaCanvas === null || nebulaSeed !== game.seed) buildNebula(game.seed);
  // Nebula backdrop with a slow parallax.
  const px = -((cam.x * 0.25) % 520);
  const py = -((cam.y * 0.25) % 500);
  ctx.drawImage(nebulaCanvas, px - 520, py - 500);
  ctx.drawImage(nebulaCanvas, px + 1280, py - 500);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Starfield.
  for (const s of chart.stars) {
    const a = 0.45 + 0.55 * Math.abs(Math.sin(now * 0.7 + s.tw));
    ctx.fillStyle = s.warm ? `rgba(255, 225, 180, ${a})` : `rgba(220, 235, 255, ${a})`;
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  // The Ember Star: gravity well, glow, and a keep-out shimmer.
  const star = chart.star;
  const starGlow = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.r * 3.2);
  starGlow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
  starGlow.addColorStop(0.4, 'rgba(255, 120, 50, 0.16)');
  starGlow.addColorStop(1, 'rgba(255, 120, 50, 0)');
  ctx.fillStyle = starGlow;
  ctx.beginPath();
  ctx.arc(star.x, star.y, star.r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(star.x - 20, star.y - 20, 0, star.x, star.y, star.r);
  core.addColorStop(0, '#fff6d8');
  core.addColorStop(0.5, '#ffb347');
  core.addColorStop(1, '#e85d04');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(230, 244, 255, 0.9)';
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBER STAR', star.x, star.y + star.r + 22);
  // Station.
  const st = chart.station;
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(now * 0.25);
  ctx.strokeStyle = '#9fd8ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, st.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, st.r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * st.r * 0.55, Math.sin(a) * st.r * 0.55);
    ctx.lineTo(Math.cos(a) * st.r, Math.sin(a) * st.r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath();
  ctx.arc(st.x + Math.cos(now * 2) * 4, st.y + Math.sin(now * 2) * 4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(230, 244, 255, 0.92)';
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HELIOS STATION', st.x, st.y + st.r + 22);
  ctx.fillStyle = 'rgba(160, 200, 230, 0.75)';
  ctx.font = `11px ${FONT}`;
  ctx.fillText('REFUEL · UPGRADES', st.x, st.y + st.r + 38);
  // Anomalies: only visible once a scan has found them.
  for (const a of chart.anomalies) {
    if (!a.found) continue;
    const pulse = 0.6 + 0.4 * Math.sin(now * 3);
    ctx.strokeStyle = a.discovered ? 'rgba(255, 217, 122, 0.9)' : `rgba(255, 120, 200, ${0.5 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.fillStyle = a.discovered ? '#ffd97a' : '#ff78c8';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(a.discovered ? '✓' : '?', a.x, a.y + 5);
    ctx.fillStyle = 'rgba(230, 244, 255, 0.92)';
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(a.name.toUpperCase(), a.x, a.y + 34);
    if (!a.discovered) {
      ctx.fillStyle = 'rgba(255, 140, 210, 0.8)';
      ctx.font = `11px ${FONT}`;
      ctx.fillText('ANOMALY — FLY CLOSE TO CHART IT', a.x, a.y + 50);
    }
  }
  // Asteroids.
  for (const a of chart.asteroids) drawAsteroid(ctx, a);
  // Planets.
  for (const p of chart.planets) drawPlanet(ctx, p, now);
  // Scan pulse.
  if (scan.pulse) {
    const frac = scan.pulse.r / scan.pulse.max;
    ctx.strokeStyle = `rgba(90, 220, 255, ${0.9 * (1 - frac)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(scan.pulse.x, scan.pulse.y, scan.pulse.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(90, 220, 255, ${0.08 * (1 - frac)})`;
    ctx.beginPath();
    ctx.arc(scan.pulse.x, scan.pulse.y, scan.pulse.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Survey ring around the planet being surveyed.
  if (scan.surveyTarget) {
    const p = scan.surveyTarget;
    ctx.strokeStyle = 'rgba(255, 217, 122, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 16, -Math.PI / 2, -Math.PI / 2 + scan.surveyProgress * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`SURVEYING ${p.name.toUpperCase()}… ${Math.round(scan.surveyProgress * 100)}%`, p.x, p.y - p.r - 24);
  }
  // Waypoint marker.
  if (game.input.waypoint) {
    const w = game.input.waypoint;
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 10 + Math.sin(now * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w.x - 16, w.y);
    ctx.lineTo(w.x + 16, w.y);
    ctx.moveTo(w.x, w.y - 16);
    ctx.lineTo(w.x, w.y + 16);
    ctx.stroke();
  }
  drawShip(ctx, ship, now);
  ctx.restore();
}

// ---- HUD --------------------------------------------------------------------
function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function drawHUD(ctx, game, now) {
  const { ship, scan, lumen, score, timeLeft, chart } = game;
  ctx.textAlign = 'left';
  // Top-left: title + objective.
  panel(ctx, 16, 14, 250, 64);
  ctx.fillStyle = '#9fe0ff';
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText('✦ LUMEN DRIFT', 30, 38);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.85)';
  ctx.font = `12px ${FONT}`;
  const total = chart.planets.length + chart.anomalies.length;
  const done = chart.planets.filter((p) => p.discovered).length
    + chart.anomalies.filter((a) => a.discovered).length;
  ctx.fillText(`CHART  ${done}/${total}  ·  SS KESTREL`, 30, 60);
  // Top-centre: the resource figure, big and amber.
  panel(ctx, 515, 14, 250, 64);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`✦ ${lumen}`, 640, 48);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.85)';
  ctx.font = `11px ${FONT}`;
  ctx.fillText('LUMEN', 640, 66);
  ctx.textAlign = 'left';
  // Top-right: time and score.
  panel(ctx, 1014, 14, 250, 64);
  ctx.fillStyle = timeLeft < 30 ? '#ff7a6a' : '#eaf6ff';
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`TIME ${fmtTime(timeLeft)}`, 1030, 40);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.85)';
  ctx.font = `12px ${FONT}`;
  ctx.fillText(`SCORE  ${score}`, 1030, 62);
  // Bottom-left: fuel + hull.
  panel(ctx, 16, 686, 250, 100);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('FUEL', 30, 710);
  bar(ctx, 30, 720, 222, 12, ship.fuel / (100 + ship.upgrades.tank * 50), ship.fuel < 20 ? '#ff7a6a' : '#59d8ff');
  ctx.fillStyle = ship.fuel < 20 ? '#ff9a8a' : 'rgba(220,235,255,0.85)';
  ctx.font = `11px ${FONT}`;
  ctx.fillText(ship.fuel < 20 ? 'LOW — DOCK AT HELIOS STATION' : `${Math.round(ship.fuel)} / ${100 + ship.upgrades.tank * 50}`, 30, 752);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('HULL', 30, 772);
  bar(ctx, 76, 762, 176, 10, ship.hull / 100, ship.hull < 30 ? '#ff7a6a' : '#7ee787');
  // Minimap.
  const mw = 190;
  const mh = 132;
  const mx = 16;
  const my = 540;
  panel(ctx, mx, my, mw, mh);
  ctx.fillStyle = 'rgba(220, 235, 255, 0.85)';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText('STAR CHART', mx + 10, my + 18);
  const sx = mw / WORLD.width;
  const sy = mh / WORLD.height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx + 6, my + 26, mw - 12, mh - 32);
  ctx.clip();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(mx + 6 + chart.star.x * sx, my + 26 + chart.star.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const p of chart.planets) {
    ctx.fillStyle = p.discovered ? '#ffd97a' : 'rgba(160, 200, 230, 0.8)';
    ctx.beginPath();
    ctx.arc(mx + 6 + p.x * sx, my + 26 + p.y * sy, p.discovered ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const a of chart.anomalies) {
    if (!a.found) continue;
    ctx.fillStyle = a.discovered ? '#ffd97a' : '#ff78c8';
    ctx.fillRect(mx + 6 + a.x * sx - 2, my + 26 + a.y * sy - 2, 4, 4);
  }
  ctx.fillStyle = '#9fd8ff';
  ctx.fillRect(mx + 6 + chart.station.x * sx - 3, my + 26 + chart.station.y * sy - 3, 6, 6);
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(mx + 6 + ship.x * sx, my + 26 + ship.y * sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(4, 4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  // Right: the ship's log — what was found, newest at the bottom.
  const lw = 300;
  const lx = VIEW.w - lw - 16;
  panel(ctx, lx, 96, lw, 300);
  ctx.fillStyle = '#9fe0ff';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText("SHIP'S LOG", lx + 14, 120);
  ctx.strokeStyle = 'rgba(120, 200, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(lx + 14, 130);
  ctx.lineTo(lx + lw - 14, 130);
  ctx.stroke();
  ctx.font = `12px ${FONT}`;
  const entries = scan.log.slice(-7);
  entries.forEach((e, i) => {
    const y = 152 + i * 34;
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(fmtTime(e.time), lx + 14, y);
    ctx.fillStyle = 'rgba(230, 242, 255, 0.92)';
    wrapText(ctx, e.text, lx + 66, y, lw - 80, 15);
  });
  if (entries.length === 0) {
    ctx.fillStyle = 'rgba(220, 235, 255, 0.7)';
    ctx.fillText('No discoveries yet.', lx + 14, 152);
    ctx.fillText('Fly to a planet, slow down,', lx + 14, 170);
    ctx.fillText('hold E to survey it.', lx + 14, 188);
  }
  // Bottom-centre: controls.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(210, 230, 250, 0.75)';
  ctx.font = `12px ${FONT}`;
  ctx.fillText('W thrust · A/D steer · S brake · SPACE scan · E survey · CLICK set waypoint · 1/2/3 buy at station · M mute', 640, 786);
  ctx.textAlign = 'left';
  // Dock prompt.
  if (game.docked) {
    panel(ctx, 430, 640, 420, 44, 0.85);
    ctx.fillStyle = '#ffd97a';
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('DOCKED AT HELIOS STATION — 1 Tank · 2 Scanner · 3 Thrusters', 640, 667);
    ctx.textAlign = 'left';
  } else if (scan.surveyTarget) {
    // (survey progress is drawn on the planet itself)
  } else {
    const near = game.nearPlanet;
    if (near && !near.discovered) {
      panel(ctx, 430, 640, 420, 44, 0.85);
      ctx.fillStyle = '#9fe0ff';
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`HOLD E TO SURVEY ${near.name.toUpperCase()}`, 640, 667);
      ctx.textAlign = 'left';
    }
  }
  // Discovery banner.
  if (scan.banner) {
    const a = scan.banner.t < 0.4 ? scan.banner.t / 0.4 : scan.banner.t > 3.4 ? Math.max(0, (4 - scan.banner.t) / 0.6) : 1;
    ctx.globalAlpha = a;
    panel(ctx, 340, 96, 600, 92, 0.9);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(340, 96, 600, 92, 10);
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(scan.banner.title, 640, 132);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = `13px ${FONT}`;
    wrapText(ctx, scan.banner.text, 640, 158, 560, 17, true);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  // Toast.
  if (scan.toast) {
    ctx.fillStyle = 'rgba(8, 14, 34, 0.85)';
    ctx.font = `13px ${FONT}`;
    const w = ctx.measureText(scan.toast.text).width + 28;
    panel(ctx, 640 - w / 2, 600, w, 32, 0.85);
    ctx.fillStyle = '#eaf6ff';
    ctx.textAlign = 'center';
    ctx.fillText(scan.toast.text, 640, 621);
    ctx.textAlign = 'left';
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, centered = false) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((l, i) => {
    if (centered) {
      const save = ctx.textAlign;
      ctx.textAlign = 'center';
      ctx.fillText(l, x, y + i * lineHeight);
      ctx.textAlign = save;
    } else {
      ctx.fillText(l, x, y + i * lineHeight);
    }
  });
}

// ---- screens ----------------------------------------------------------------
export function drawTitle(ctx, game, now) {
  // A dark veil over the drifting chart, deepest behind the title text so the
  // words stay readable no matter what world drifts behind them.
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  veil.addColorStop(0, 'rgba(4, 7, 18, 0.78)');
  veil.addColorStop(0.35, 'rgba(4, 7, 18, 0.6)');
  veil.addColorStop(0.65, 'rgba(4, 7, 18, 0.6)');
  veil.addColorStop(1, 'rgba(4, 7, 18, 0.8)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = `300 15px ${FONT}`;
  ctx.fillText('M A K E . F U N   P R E S E N T S', 640, 150);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `bold 84px ${FONT}`;
  ctx.fillText('LUMEN DRIFT', 640, 240);
  ctx.fillStyle = '#9fe0ff';
  ctx.font = `italic 24px ${FONT}`;
  ctx.fillText('A Cartographer\'s Voyage', 640, 282);
  ctx.fillStyle = 'rgba(230, 242, 255, 0.92)';
  ctx.font = `16px ${FONT}`;
  ctx.fillText('Eleven worlds wait in the dark. Your skiff, the SS Kestrel, carries one scanner,', 640, 340);
  ctx.fillText('one tank of fuel and 300 seconds. Chart them all — and whatever else is singing out there.', 640, 366);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('W thrust · A/D steer · S brake · SPACE scan · E survey · CLICK waypoint', 640, 430);
  ctx.fillStyle = 'rgba(230, 242, 255, 0.85)';
  ctx.font = `14px ${FONT}`;
  ctx.fillText('Scan to reveal hidden anomalies · Dock at Helios Station to refuel and buy upgrades', 640, 458);
  ctx.fillText('Survey every planet and anomaly to complete the chart · Watch your fuel — the dark is far', 640, 482);
  const pulse = 0.65 + 0.35 * Math.sin(now * 3);
  ctx.fillStyle = `rgba(255, 217, 122, ${pulse})`;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', 640, 560);
  ctx.textAlign = 'left';
}

export function drawEnd(ctx, game) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  const complete = game.chartComplete;
  ctx.fillStyle = complete ? '#ffd97a' : '#9fe0ff';
  ctx.font = `bold 52px ${FONT}`;
  ctx.fillText(complete ? 'CHART COMPLETE' : 'MISSION COMPLETE', 640, 180);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `20px ${FONT}`;
  ctx.fillText(
    complete
      ? 'Every world and whisper in this sector now has a name. The Kestrel flies home a legend.'
      : 'The clock ran out — but the chart you brought home is real.',
    640, 224,
  );
  const rows = [
    ['WORLDS CHARTED', `${game.discoveredCount} / ${game.totalCount}`],
    ['LUMEN GATHERED', `✦ ${game.lumen}`],
    ['FINAL SCORE', `${game.score}`],
    ['TIME TO SPARE', fmtTime(game.timeLeft)],
  ];
  ctx.font = `bold 18px ${FONT}`;
  rows.forEach((r, i) => {
    const y = 300 + i * 44;
    ctx.fillStyle = 'rgba(160, 200, 230, 0.9)';
    ctx.textAlign = 'right';
    ctx.fillText(r[0], 600, y);
    ctx.fillStyle = '#ffd97a';
    ctx.textAlign = 'left';
    ctx.fillText(r[1], 680, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(230, 242, 255, 0.85)';
  ctx.font = `14px ${FONT}`;
  ctx.fillText('Press R to fly again', 640, 520);
  ctx.textAlign = 'left';
}
