// Canvas rendering for Ember Circuit: the track, the cars, the HUD and the
// title / countdown / results screens. All art is drawn in code — vector
// shapes, gradients and the checkered start line — no image assets.

import { TRACK_WIDTH, HALF_WIDTH } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;

const GRASS_A = '#1d5c2e';
const GRASS_B = '#174a25';
const ASPHALT = '#33363d';
const ASPHALT_EDGE = '#e8e8e8';
const KERB_RED = '#d23b2e';
const KERB_WHITE = '#f2f2f2';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

/** Draw the whole track ribbon: grass, asphalt, kerbs, edge lines, start line. */
export function drawTrack(ctx, track, camera) {
  const pts = track.centreline;
  ctx.save();
  // Grass base with a subtle checker of mowed stripes.
  ctx.fillStyle = GRASS_A;
  ctx.fillRect(camera.x, camera.y, VIEW_WIDTH / camera.zoom, VIEW_HEIGHT / camera.zoom);
  ctx.fillStyle = GRASS_B;
  const stripe = 260;
  for (let gx = -stripe; gx < 2400; gx += stripe * 2) {
    ctx.fillRect(gx, 0, stripe, 1500);
  }
  // Trees and rocks scattered outside the ribbon, fixed by a seeded pattern.
  drawScenery(ctx, track);

  // Asphalt ribbon.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  // Kerb dashes along both edges.
  drawKerb(ctx, pts, 1);
  drawKerb(ctx, pts, -1);
  // Centre dashed line.
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(232, 232, 232, 0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // White edge lines.
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawStartLine(ctx, track);
  ctx.restore();
}

function drawKerb(ctx, pts, side) {
  const n = pts.length;
  for (let i = 0; i < n; i += 2) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const nx = -(b.y - a.y);
    const ny = b.x - a.x;
    const len = Math.hypot(nx, ny) || 1;
    const ox = (nx / len) * (HALF_WIDTH - 5) * side;
    const oy = (ny / len) * (HALF_WIDTH - 5) * side;
    ctx.strokeStyle = Math.floor(i / 2) % 2 === 0 ? KERB_RED : KERB_WHITE;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(a.x + ox, a.y + oy);
    ctx.lineTo(b.x + ox, b.y + oy);
    ctx.stroke();
  }
}

function drawStartLine(ctx, track) {
  const p = track.startPoint;
  const a = track.startAngle;
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const cols = 8;
  const rows = 2;
  const cellW = TRACK_WIDTH / cols;
  const cellH = 12;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-TRACK_WIDTH / 2 + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
  // "START" painted on the asphalt just past the line.
  ctx.save();
  ctx.translate(p.x + Math.cos(a) * 46, p.y + Math.sin(a) * 46);
  ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', 0, 0);
  ctx.restore();
  void nx;
  void ny;
}

// Deterministic scenery: a fixed pseudo-random scatter, seeded by index.
function drawScenery(ctx, track) {
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 90; i++) {
    const x = rand() * 2200;
    const y = rand() * 1500;
    if (track.nearestSample(x, y).distance < HALF_WIDTH + 70) continue;
    const r = 14 + rand() * 22;
    ctx.fillStyle = i % 3 === 0 ? '#2c6b34' : '#256b2f';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(x + r * 0.25, y + r * 0.3, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 24; i++) {
    const x = rand() * 2200;
    const y = rand() * 1500;
    if (track.nearestSample(x, y).distance < HALF_WIDTH + 50) continue;
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.arc(x, y, 6 + rand() * 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** One car: body, cabin, nose stripe, wheels that visibly steer, headlights. */
export function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  // Wheels (front pair steers).
  ctx.fillStyle = '#101216';
  const wheel = (wx, wy, steer) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(steer);
    ctx.fillRect(-7, -4, 14, 8);
    ctx.restore();
  };
  const frontSteer = car.steerVisual * 0.42;
  wheel(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2 - 1, frontSteer);
  wheel(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2 - 7, frontSteer);
  wheel(-CAR_LENGTH / 2 + 8, -CAR_WIDTH / 2 - 1, 0);
  wheel(-CAR_LENGTH / 2 + 8, CAR_WIDTH / 2 - 7, 0);
  // Body.
  const grad = ctx.createLinearGradient(0, -CAR_WIDTH / 2, 0, CAR_WIDTH / 2);
  grad.addColorStop(0, car.color);
  grad.addColorStop(0.5, shade(car.color, -18));
  grad.addColorStop(1, car.color);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
    ctx.stroke();
  }
  // Nose stripe + cabin.
  ctx.fillStyle = car.accent;
  ctx.fillRect(CAR_LENGTH / 2 - 12, -3, 10, 6);
  ctx.fillStyle = 'rgba(12,16,24,0.85)';
  ctx.beginPath();
  ctx.roundRect(-4, -CAR_WIDTH / 2 + 4, 13, CAR_WIDTH - 8, 4);
  ctx.fill();
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 3, 3, 4);
  ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 7, 3, 4);
  ctx.restore();
  // Name tag above AI cars.
  if (!isPlayer) {
    ctx.save();
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(car.name, car.x, car.y - CAR_WIDTH / 2 - 10);
    ctx.restore();
  }
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

/** Skid marks left by drifting cars. */
export function drawSkidMarks(ctx, cars) {
  ctx.save();
  ctx.strokeStyle = 'rgba(10,10,12,0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const car of cars) {
    for (const m of car.skidMarks) {
      ctx.globalAlpha = Math.max(0, m.life) * 0.55;
      ctx.beginPath();
      ctx.moveTo(m.x - Math.cos(m.angle) * 6, m.y - Math.sin(m.angle) * 6);
      ctx.lineTo(m.x + Math.cos(m.angle) * 6, m.y + Math.sin(m.angle) * 6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** HUD: lap, position, speed, times — drawn in screen space, off the road. */
export function drawHud(ctx, state) {
  const { player, position, raceTime, countdown } = state;
  ctx.save();
  // Top-left: lap + position.
  hudPanel(ctx, 16, 14, 250, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 32, 42);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${position}${ordinalSuffix(position)}  / 4`, 150, 42);
  ctx.fillStyle = '#aeb8cc';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('POSITION', 150, 62);
  // Top-right: speed.
  hudPanel(ctx, VIEW_WIDTH - 266, 14, 250, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${player.speedKmh()}`, VIEW_WIDTH - 96, 48);
  ctx.fillStyle = '#aeb8cc';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_WIDTH - 56, 48);
  if (player.offTrack) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('OFF TRACK — SLOW!', VIEW_WIDTH - 32, 68);
  } else {
    ctx.fillStyle = '#aeb8cc';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('EMBER CIRCUIT', VIEW_WIDTH - 32, 68);
  }
  // Bottom-left: times.
  hudPanel(ctx, 16, VIEW_HEIGHT - 92, 300, 78);
  ctx.fillStyle = '#aeb8cc';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RACE TIME', 32, VIEW_HEIGHT - 66);
  ctx.fillText('LAST LAP', 32, VIEW_HEIGHT - 42);
  ctx.fillText('BEST LAP', 32, VIEW_HEIGHT - 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(formatTime(raceTime), 150, VIEW_HEIGHT - 66);
  ctx.fillText(formatTime(player.lastLapTime), 150, VIEW_HEIGHT - 42);
  ctx.fillStyle = '#7dff9b';
  ctx.fillText(formatTime(player.bestLapTime), 150, VIEW_HEIGHT - 20);
  // Countdown lights.
  if (countdown !== null && countdown > 0) {
    const label = countdown >= 4 ? 'GO!' : String(Math.ceil(countdown));
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = countdown >= 4 ? '#7dff9b' : '#ffb347';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText(label, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 40);
    ctx.shadowBlur = 0;
    drawStartLights(ctx, Math.ceil(countdown));
  }
  ctx.restore();
}

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function ordinalSuffix(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

function drawStartLights(ctx, count) {
  const cx = VIEW_WIDTH / 2;
  const cy = VIEW_HEIGHT / 2 + 60;
  for (let i = 0; i < 3; i++) {
    const lit = i < 4 - count;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(cx + (i - 1) * 54, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Minimap in the bottom-right corner: whole track + car dots. */
export function drawMinimap(ctx, track, cars, player) {
  const w = 210;
  const h = 142;
  const x0 = VIEW_WIDTH - w - 16;
  const y0 = VIEW_HEIGHT - h - 16;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 10);
  ctx.fill();
  const sx = w / 2200;
  const sy = h / 1500;
  const s = Math.min(sx, sy);
  const ox = x0 + (w - 2200 * s) / 2;
  const oy = y0 + (h - 1500 * s) / 2;
  ctx.beginPath();
  track.centreline.forEach((p, i) => {
    const px = ox + p.x * s;
    const py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car === player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Title screen: name, tagline, controls, click-to-race button. */
export function drawTitleScreen(ctx, bestLap) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 16, 0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('M A K E . F U N   R A C I N G', VIEW_WIDTH / 2, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.fillText('EMBER CIRCUIT', VIEW_WIDTH / 2, 280);
  ctx.fillStyle = '#ff7a3d';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('Three laps. Four cars. One ember-hot track.', VIEW_WIDTH / 2, 330);
  ctx.fillStyle = '#c8d0de';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Arrows or WASD to drive  ·  brake early for the hairpin  ·  stay on the asphalt', VIEW_WIDTH / 2, 390);
  ctx.fillText('Beat the three rivals over 3 laps — checkpoints stop track-cutting.', VIEW_WIDTH / 2, 422);
  if (bestLap) {
    ctx.fillStyle = '#7dff9b';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`Your best lap here: ${formatTime(bestLap)}`, VIEW_WIDTH / 2, 462);
  }
  // Start button.
  const bx = VIEW_WIDTH / 2 - 170;
  const by = 510;
  ctx.fillStyle = '#ff7a3d';
  ctx.beginPath();
  ctx.roundRect(bx, by, 340, 72, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1208';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('START RACE', VIEW_WIDTH / 2, by + 47);
  ctx.fillStyle = '#8b94a7';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('or press ENTER  ·  M mutes the engine  ·  R restarts a race', VIEW_WIDTH / 2, 640);
  ctx.restore();
  return { x: bx, y: by, w: 340, h: 72 };
}

/** Results screen: standings, times, restart button. */
export function drawResultsScreen(ctx, standings, player) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 16, 0.72)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  const playerPlace = standings.findIndex((s) => s.car === player) + 1;
  ctx.fillStyle = playerPlace === 1 ? '#ffd94a' : '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(playerPlace === 1 ? 'YOU WIN!' : `FINISHED ${playerPlace}${ordinalSuffix(playerPlace)}`, VIEW_WIDTH / 2, 150);
  ctx.fillStyle = '#c8d0de';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Ember Circuit — 3 laps', VIEW_WIDTH / 2, 195);
  const tableX = VIEW_WIDTH / 2 - 300;
  let y = 260;
  ctx.textAlign = 'left';
  for (const [i, row] of standings.entries()) {
    const isPlayer = row.car === player;
    ctx.fillStyle = isPlayer ? 'rgba(255,122,61,0.25)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(tableX, y - 28, 600, 46, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${i + 1}${ordinalSuffix(i + 1)}`, tableX + 18, y);
    ctx.fillStyle = row.car.color;
    ctx.beginPath();
    ctx.arc(tableX + 110, y - 7, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(row.car.name + (isPlayer ? '  (YOU)' : ''), tableX + 132, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(row.time), tableX + 582, y);
    ctx.textAlign = 'left';
    y += 58;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7dff9b';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`Your best lap: ${formatTime(player.bestLapTime)}`, VIEW_WIDTH / 2, y + 30);
  const bx = VIEW_WIDTH / 2 - 170;
  const by = y + 70;
  ctx.fillStyle = '#ff7a3d';
  ctx.beginPath();
  ctx.roundRect(bx, by, 340, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1208';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('RACE AGAIN', VIEW_WIDTH / 2, by + 42);
  ctx.fillStyle = '#8b94a7';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('or press R to restart', VIEW_WIDTH / 2, by + 96);
  ctx.restore();
  return { x: bx, y: by, w: 340, h: 64 };
}
