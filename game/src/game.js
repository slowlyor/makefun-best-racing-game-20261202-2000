// Ember Circuit game logic: states (title / countdown / racing / results),
// lap + checkpoint rules, race positions, the camera, keyboard + mouse
// input, and the deterministic ?shot= states used for screenshots.

import { Track } from './track.js';
import { Car } from './car.js';
import { AiDriver, separateCars } from './ai.js';
import { RaceAudio } from './audio.js';
import {
  VIEW_WIDTH,
  VIEW_HEIGHT,
  drawTrack,
  drawCar,
  drawSkidMarks,
  drawHud,
  drawMinimap,
  drawTitleScreen,
  drawResultsScreen,
  formatTime,
} from './render.js';

export const TOTAL_LAPS = 3;

const RIVALS = [
  { name: 'Vex', color: '#2f7de1', accent: '#9cc4ff', skill: 0.88 },
  { name: 'Mira', color: '#37b24d', accent: '#a5e8b0', skill: 0.72 },
  { name: 'Kodo', color: '#e1b12f', accent: '#ffe9a8', skill: 0.58 },
];

export class EmberCircuitGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = new Track();
    this.audio = new RaceAudio();
    this.state = 'title';
    this.countdown = null;
    this.countdownLeft = 0;
    this.raceTime = 0;
    this.lastTime = 0;
    this.camera = { x: 0, y: 0, zoom: 0.62 };
    this.keys = new Set();
    this.button = null;
    this.standings = [];
    this.bestLapStored = this.loadBestLap();
    this.shotMode = new URLSearchParams(window.location.search).get('shot');
    this.player = new Car('You', '#ff5a3c', '#ffd94a');
    this.rivals = RIVALS.map((r) => new Car(r.name, r.color, r.accent));
    this.drivers = RIVALS.map((r) => new AiDriver(r.skill));
    this.cars = [this.player, ...this.rivals];
    this.bindInput();
    this.resetRace();
    if (this.shotMode === 'race') this.startRaceForShot();
    if (this.shotMode === 'finish') this.finishForShot();
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  loadBestLap() {
    try {
      const v = window.localStorage.getItem('ember-circuit-best-lap');
      return v === null ? null : parseFloat(v);
    } catch (err) {
      return null;
    }
  }

  saveBestLap() {
    try {
      if (this.player.bestLapTime !== null) {
        window.localStorage.setItem('ember-circuit-best-lap', String(this.player.bestLapTime));
      }
    } catch (err) {
      // Storage is optional; the race still counts.
    }
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.toLowerCase());
      this.audio.ensure();
      if (e.key === 'Enter' && this.state === 'title') this.startRace();
      if ((e.key === 'r' || e.key === 'R') && (this.state === 'racing' || this.state === 'results' || this.state === 'countdown')) {
        this.resetRace();
        this.startRace();
      }
      if (e.key === 'm' || e.key === 'M') this.audio.toggleMute();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    this.canvas.addEventListener('click', (e) => {
      this.audio.ensure();
      const rect = this.canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (VIEW_WIDTH / rect.width);
      const y = (e.clientY - rect.top) * (VIEW_HEIGHT / rect.height);
      if (this.button && x >= this.button.x && x <= this.button.x + this.button.w && y >= this.button.y && y <= this.button.y + this.button.h) {
        if (this.state === 'title') this.startRace();
        else if (this.state === 'results') {
          this.resetRace();
          this.startRace();
        }
      }
    });
  }

  /** Grid the four cars behind the start line, staggered two by two. */
  resetRace() {
    this.state = 'title';
    this.countdown = null;
    this.raceTime = 0;
    this.standings = [];
    const slots = [
      { back: 46, side: -30 },
      { back: 46, side: 30 },
      { back: 92, side: -30 },
      { back: 92, side: 30 },
    ];
    this.cars.forEach((car, i) => {
      const slot = slots[i];
      const p = this.track.pointAt(-slot.back);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      car.placeAt(p.x + nx * slot.side, p.y + ny * slot.side, p.angle);
      car.sampleIndex = 0;
      car.lapStartTime = 0;
    });
    this.player.bestLapTime = this.bestLapStored;
    this.updateCamera(0);
  }

  startRace() {
    this.resetRacePositionsOnly();
    this.state = 'countdown';
    this.countdownLeft = 3.999;
    this.audio.ensure();
    this.audio.countdownBeep(false);
  }

  resetRacePositionsOnly() {
    this.raceTime = 0;
    this.standings = [];
    const slots = [
      { back: 46, side: -30 },
      { back: 46, side: 30 },
      { back: 92, side: -30 },
      { back: 92, side: 30 },
    ];
    this.cars.forEach((car, i) => {
      const slot = slots[i];
      const p = this.track.pointAt(-slot.back);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      car.placeAt(p.x + nx * slot.side, p.y + ny * slot.side, p.angle);
      car.sampleIndex = 0;
      car.lapStartTime = 0;
    });
  }

  /** Screenshot state: mid-race on lap 2, pack bunched, HUD visible. */
  startRaceForShot() {
    this.startRace();
    this.countdownLeft = 0;
    this.state = 'racing';
    this.raceTime = 96.4;
    const lap2Distance = this.track.totalLength * 1.35;
    this.cars.forEach((car, i) => {
      const d = lap2Distance - i * 55;
      const p = this.track.pointAt(d);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      car.placeAt(p.x + nx * (i % 2 === 0 ? -24 : 24), p.y + ny * (i % 2 === 0 ? -24 : 24), p.angle);
      car.speed = 240 + i * 10;
      car.lap = 2;
      car.lapStartTime = 52.1;
      car.lastLapTime = 44.83 + i * 1.7;
      car.bestLapTime = 44.83;
      car.sampleIndex = Math.floor(((d / this.track.totalLength) % 1) * this.track.count);
      car.totalProgress = d;
      car.checkpointsHit = 3;
    });
    this.player.bestLapTime = 44.83;
    // Screenshot mode only: an autopilot drives the player car so the
    // captured race shows the car on the racing line, not coasting
    // driverless into the grass. Real play always uses keyboard input.
    this.shotDriver = new AiDriver(0.8);
    this.updateCamera(0);
  }

  /** Screenshot state: results screen with a finished race. */
  finishForShot() {
    this.startRaceForShot();
    this.state = 'results';
    const times = [184.22, 187.05, 191.4, 196.8];
    this.standings = this.cars
      .map((car, i) => {
        car.finished = true;
        car.finishTime = times[i];
        return { car, time: times[i] };
      })
      .sort((a, b) => a.time - b.time);
    this.player.bestLapTime = 44.83;
  }

  playerInput() {
    const k = this.keys;
    const up = k.has('arrowup') || k.has('w');
    const down = k.has('arrowdown') || k.has('s');
    const left = k.has('arrowleft') || k.has('a');
    const right = k.has('arrowright') || k.has('d');
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
    };
  }

  update(dt) {
    if (this.state === 'countdown') {
      const prev = Math.ceil(this.countdownLeft);
      this.countdownLeft -= dt;
      const now = Math.ceil(this.countdownLeft);
      if (now !== prev && now >= 1 && now <= 3) this.audio.countdownBeep(false);
      if (this.countdownLeft <= 0) {
        this.state = 'racing';
        this.countdown = null;
        this.cars.forEach((c) => (c.lapStartTime = 0));
        this.audio.countdownBeep(true);
      } else {
        this.countdown = this.countdownLeft;
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.raceTime += dt;
    const playerDrive = this.shotDriver
      ? this.shotDriver.drive(this.player, this.track, this.player.totalProgress)
      : this.playerInput();
    this.player.update(playerDrive, dt, this.track);
    this.rivals.forEach((car, i) => {
      car.update(this.drivers[i].drive(car, this.track, this.player.totalProgress), dt, this.track);
    });
    separateCars(this.cars);
    this.checkLapCrossings();
    this.audio.updateEngine(
      Math.min(1, Math.abs(this.player.speed) / 440),
      this.player.slip,
      true,
    );
    this.updateCamera(dt);
    if (this.player.finished && this.rivals.every((c) => c.finished)) {
      this.state = 'results';
      this.standings = this.cars
        .map((car) => ({ car, time: car.finishTime }))
        .sort((a, b) => a.time - b.time);
      this.saveBestLap();
      this.audio.finishFanfare();
    }
  }

  checkLapCrossings() {
    for (const car of this.cars) {
      if (car.finished) continue;
      if (car.totalProgress >= this.track.totalLength * car.lap && car.checkpointsHit >= 3) {
        const lapTime = this.raceTime - car.lapStartTime;
        car.lastLapTime = lapTime;
        if (car.bestLapTime === null || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
        car.lap += 1;
        car.lapStartTime = this.raceTime;
        car.checkpointsHit = 0;
        if (car === this.player) this.audio.lapChime();
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.raceTime;
          if (car === this.player) this.audio.finishFanfare();
        }
      }
    }
  }

  racePosition() {
    const ordered = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    return ordered.findIndex((c) => c === this.player) + 1;
  }

  updateCamera(dt) {
    const targetZoom = 0.62;
    const lookAhead = 130;
    const tx = this.player.x + Math.cos(this.player.angle) * lookAhead - VIEW_WIDTH / targetZoom / 2;
    const ty = this.player.y + Math.sin(this.player.angle) * lookAhead - VIEW_HEIGHT / targetZoom / 2;
    if (dt === 0) {
      this.camera.x = tx;
      this.camera.y = ty;
    } else {
      const k = Math.min(1, dt * 4);
      this.camera.x += (tx - this.camera.x) * k;
      this.camera.y += (ty - this.camera.y) * k;
    }
    this.camera.zoom = targetZoom;
    // Title screen: frame the whole circuit instead of chasing the car.
    if (this.state === 'title') {
      this.camera.zoom = 0.52;
      this.camera.x = (2200 - VIEW_WIDTH / 0.52) / 2;
      this.camera.y = (1500 - VIEW_HEIGHT / 0.52) / 2;
    }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.update(dt);
    this.render();
    requestAnimationFrame((t) => this.frame(t));
  }

  render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#141a26';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.setTransform(this.camera.zoom, 0, 0, this.camera.zoom, -this.camera.x * this.camera.zoom, -this.camera.y * this.camera.zoom);
    drawTrack(ctx, this.track, this.camera);
    drawSkidMarks(ctx, this.cars);
    for (const car of this.cars) drawCar(ctx, car, car === this.player);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.state === 'title') {
      this.button = drawTitleScreen(ctx, this.bestLapStored);
      return;
    }
    if (this.state === 'results') {
      this.button = drawResultsScreen(ctx, this.standings, this.player);
      return;
    }
    this.button = null;
    drawHud(ctx, {
      player: this.player,
      position: this.racePosition(),
      raceTime: this.raceTime,
      countdown: this.state === 'countdown' ? this.countdown : null,
    });
    drawMinimap(ctx, this.track, this.cars, this.player);
  }
}

// Exposed for play-testing: state, lap and position probes.
export function exposeForTesting(game) {
  window.__emberCircuit = {
    state: () => game.state,
    lap: () => game.player.lap,
    position: () => game.racePosition(),
    speedKmh: () => game.player.speedKmh(),
    raceTime: () => game.raceTime,
  };
  return game;
}

export { formatTime };
