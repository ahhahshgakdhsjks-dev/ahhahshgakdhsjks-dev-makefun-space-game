// chart.js — the star chart itself: every place worth reaching, and nothing else.
// Positions are hand-placed (a designed map: near worlds are easy, far worlds pay
// more, so the route is the decision), while asteroid drift and surface detail are
// seeded from the chart seed so the same seed rebuilds the same chart.
import { mulberry32, range } from './rng.js';

export const WORLD = { width: 3600, height: 2600 };

export const PLANETS = [
  { id: 'velmaris', name: 'Velmaris', kind: 'Ocean world', x: 700, y: 700, r: 64,
    base: '#1d7f8f', light: '#7fe3d8', dark: '#0b3a4d', atmo: '#4dd8e6',
    yield: 30, blurb: 'Warm seas under a thin sky. Tide-pools hum with slow light.' },
  { id: 'cinderfall', name: 'Cinderfall', kind: 'Volcanic world', x: 1500, y: 500, r: 58,
    base: '#b3401f', light: '#ffb347', dark: '#4a1206', atmo: '#ff7a3c',
    yield: 40, blurb: 'Rivers of glass run between black basalt plains.' },
  { id: 'glaciem', name: 'Glaciem', kind: 'Ice world', x: 2300, y: 650, r: 70,
    base: '#a8c8e8', light: '#ffffff', dark: '#4a6f96', atmo: '#bfe6ff',
    yield: 45, blurb: 'A frozen ocean, cracked in perfect hexagons. Something moves below.' },
  { id: 'thornwood', name: 'Thornwood', kind: 'Verdant world', x: 2900, y: 1100, r: 66,
    base: '#2f7d3a', light: '#9be15d', dark: '#123d1e', atmo: '#7ee787',
    yield: 55, blurb: 'One continent-wide forest. The canopy sings at dusk.' },
  { id: 'aureline', name: 'Aureline', kind: 'Ringed giant', x: 3100, y: 1900, r: 78,
    base: '#d9a441', light: '#ffe9a8', dark: '#7a4d12', atmo: '#ffd97a',
    yield: 80, blurb: 'Rings of gold dust, older than the star. A harvester\'s dream.' },
  { id: 'nyxara', name: 'Nyxara', kind: 'Crystal world', x: 2400, y: 2100, r: 60,
    base: '#7a4fd0', light: '#d9a8ff', dark: '#2e155e', atmo: '#c07dff',
    yield: 70, blurb: 'Spires of violet crystal focus the starlight into chords.' },
  { id: 'dustmere', name: 'Dustmere', kind: 'Desert world', x: 1400, y: 2050, r: 62,
    base: '#c08a3e', light: '#f2d492', dark: '#6b4213', atmo: '#e8b96a',
    yield: 50, blurb: 'Dunes like a frozen sea. Buried cities sleep under the sand.' },
  { id: 'pale-watch', name: 'Pale Watch', kind: 'Airless moon', x: 500, y: 1900, r: 40,
    base: '#9aa3ad', light: '#e8edf2', dark: '#4a525c', atmo: '#c8d2dc',
    yield: 25, blurb: 'A quiet grey moon, pocked with old impacts and older footprints.' },
];

export const ANOMALIES = [
  { id: 'derelict-ark', name: 'Derelict Ark', x: 2700, y: 400,
    yield: 110, blurb: 'A silent generation ship, gardens still growing in the dark.' },
  { id: 'signal-choir', name: 'Signal Choir', x: 600, y: 1500,
    yield: 90, blurb: 'Eleven beacons singing in harmony. No one built them. No one knows.' },
  { id: 'long-silence', name: 'The Long Silence', x: 3300, y: 1500,
    yield: 120, blurb: 'A perfect black sphere, a kilometre wide, saying nothing at all.' },
];

export const STATION = { name: 'Helios Station', x: 950, y: 1300, r: 46 };
export const STAR = { name: 'Ember Star', x: 1800, y: 1300, r: 110 };

export function buildChart(seed) {
  const rand = mulberry32(seed);
  const planets = PLANETS.map((p) => ({ ...p, discovered: false, surveyed: 0 }));
  const anomalies = ANOMALIES.map((a) => ({ ...a, found: false, discovered: false }));
  // Two drifting asteroid belts, one on each side of the star.
  const asteroids = [];
  const belts = [
    { x: 1150, y: 900, n: 26 },
    { x: 2600, y: 1650, n: 24 },
  ];
  for (const belt of belts) {
    for (let i = 0; i < belt.n; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = range(rand, 60, 260);
      asteroids.push({
        x: belt.x + Math.cos(angle) * dist,
        y: belt.y + Math.sin(angle) * dist * 0.7,
        r: range(rand, 8, 22),
        vx: range(rand, -6, 6),
        vy: range(rand, -6, 6),
        rot: rand() * Math.PI * 2,
        vr: range(rand, -0.3, 0.3),
        seed: Math.floor(rand() * 1e9),
      });
    }
  }
  // The background starfield, in world space so it parallaxes with the camera.
  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({
      x: rand() * WORLD.width,
      y: rand() * WORLD.height,
      r: range(rand, 0.6, 2.2),
      tw: rand() * Math.PI * 2,
      warm: rand() < 0.25,
    });
  }
  return { planets, anomalies, asteroids, stars, station: { ...STATION }, star: { ...STAR } };
}

export function chartTotal(chart) {
  return chart.planets.length + chart.anomalies.length;
}

export function chartDiscovered(chart) {
  let n = 0;
  for (const p of chart.planets) if (p.discovered) n += 1;
  for (const a of chart.anomalies) if (a.discovered) n += 1;
  return n;
}
