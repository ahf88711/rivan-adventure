// محاكاة الجولة بلا DOM ولا React. الصفحة ترسم الأحداث فقط.
import {
  CAR_COLORS,
  POWER_KINDS,
  POWERS,
  SPEEDS,
  worldIndexFor,
  type Entity,
  type Lane,
  type PowerKind,
  type Speed,
} from "./data.ts";

const COIN_POINTS = 15;
const RAMP_SECONDS = 150;
const RAMP_MAX = 0.6;
const HIT_FROM = 70;
const HIT_TO = 87;
const NEAR_MISS_WINDOW = 0.45;

export type GameEvent =
  | { type: "star"; points: number }
  | { type: "crash" }
  | { type: "nearMiss"; lane: Lane; points: number }
  | { type: "power"; power: PowerKind }
  | { type: "combo"; level: number }
  | { type: "hazard"; kind: string }
  | { type: "world"; index: number }
  | { type: "structure" }
  | { type: "warning"; kind: "sandstorm" | "fog" }
  | { type: "move" }
  | { type: "slide" }
  | { type: "smash"; points: number }
  | { type: "pass" };

export type StepInput = { move?: -1 | 0 | 1 };

export type RunState = {
  speed: Speed;
  elapsed: number;
  distance: number;
  roadShift: number;
  score: number;
  stars: number;
  powersTaken: number;
  nearMisses: number;
  spawn: number;
  nextRow: number;
  nextId: number;
  world: number;
  lane: Lane;
  invulnerable: number;
  crashed: boolean;
  lastLaneChange: { from: Lane; at: number };
  powers: Record<PowerKind, number>;
  passed: Set<number>;
  nearChecked: Set<number>;
  entities: Entity[];
  combo: number;
  bestCombo: number;
  comboTime: number;
  timeScale: number;
  bullet: number;
  ease: number;
  inputLock: number;
  pendingSlide: { dir: -1 | 1; t: number } | null;
  pendingMove: { dir: -1 | 1; t: number } | null;
  hazardSlow: number;
  onIce: boolean;
  iceLinger: number;
  splash: number;
  visibility: number;
  weatherKind: "none" | "sandstorm" | "fog";
  weatherPhase: "idle" | "warn" | "on";
  weatherTimer: number;
  weatherLeft: number;
  weatherRolled: boolean;
};

export function comboMultiplier(combo: number) {
  if (combo >= 35) return 5;
  if (combo >= 22) return 4;
  if (combo >= 12) return 3;
  if (combo >= 5) return 2;
  return 1;
}

export function createRun(options: { speed?: Speed; lane?: Lane } = {}): RunState {
  const lane = options.lane ?? 1;
  return {
    speed: options.speed ?? "medium",
    elapsed: 0,
    distance: 0,
    roadShift: 0,
    score: 0,
    stars: 0,
    powersTaken: 0,
    nearMisses: 0,
    spawn: 0.75,
    nextRow: 1,
    nextId: 1,
    world: 0,
    lane,
    invulnerable: 0,
    crashed: false,
    lastLaneChange: { from: lane, at: -10 },
    powers: { shield: 0, magnet: 0, nitro: 0, slowmo: 0 },
    passed: new Set(),
    nearChecked: new Set(),
    entities: [],
    combo: 0,
    bestCombo: 0,
    comboTime: 0,
    timeScale: 1,
    bullet: 0,
    ease: 0,
    inputLock: 0,
    pendingSlide: null,
    pendingMove: null,
    hazardSlow: 0,
    onIce: false,
    iceLinger: 0,
    splash: 0,
    visibility: 1,
    weatherKind: "none",
    weatherPhase: "idle",
    weatherTimer: 30,
    weatherLeft: 0,
    weatherRolled: false,
  };
}

function clampLane(value: number): Lane {
  return Math.max(0, Math.min(2, value)) as Lane;
}

export function occupiedLane(entity: Entity): Lane {
  return clampLane(Math.round(entity.x ?? entity.lane));
}

function applyMove(state: RunState, dir: -1 | 1) {
  const target = clampLane(state.lane + dir);
  if (target === state.lane) return false;
  state.lastLaneChange = { from: state.lane, at: state.elapsed };
  state.lane = target;
  return true;
}

/** طلب تبديل مسار. الجليد يؤجّل الحركة، وبقعة الزيت تقفل الإدخال. */
export function requestMove(state: RunState, dir: -1 | 1): "moved" | "blocked" | "queued" | "ignored" {
  if (state.crashed || state.inputLock > 0) return "ignored";
  if (state.onIce) {
    state.pendingMove = { dir, t: 0.18 };
    return "queued";
  }
  return applyMove(state, dir) ? "moved" : "blocked";
}

function gainCombo(state: RunState, amount: number, events: GameEvent[]) {
  const before = comboMultiplier(state.combo);
  state.combo += amount;
  state.comboTime = 4;
  if (state.combo > state.bestCombo) state.bestCombo = state.combo;
  const after = comboMultiplier(state.combo);
  if (after > before) events.push({ type: "combo", level: after });
}

function resetCombo(state: RunState) {
  state.combo = 0;
  state.comboTime = 0;
}

export function spawnHazard(state: RunState, kind: Entity["hazard"], lane: Lane) {
  const entity: Entity = {
    id: state.nextId++,
    row: -2,
    lane,
    x: lane,
    y: 28,
    color: "#333",
    kind: "hazard",
    hazard: kind,
  };
  state.entities.push(entity);
  return entity;
}

export function setCombo(state: RunState, n: number) {
  state.combo = Math.max(0, Math.floor(n));
  state.comboTime = state.combo > 0 ? 4 : 0;
  if (state.combo > state.bestCombo) state.bestCombo = state.combo;
}

export function forceWeather(state: RunState, kind: "sandstorm" | "fog") {
  state.weatherKind = kind;
  state.weatherPhase = "on";
  state.weatherLeft = 7;
  state.visibility = 0;
  state.weatherRolled = true;
}

function addBonus(state: RunState, base: number) {
  state.score += base * comboMultiplier(state.combo);
}

function updateBullet(state: RunState, realDt: number) {
  if (state.bullet > 0) {
    state.bullet -= realDt;
    state.timeScale = 0.35;
    if (state.bullet <= 0) {
      state.bullet = 0;
      state.ease = 0.25;
    }
    return;
  }
  if (state.ease > 0) {
    state.ease -= realDt;
    const t = 1 - Math.max(state.ease, 0) / 0.25;
    state.timeScale = 0.35 + 0.65 * Math.min(Math.max(t, 0), 1);
    if (state.ease <= 0) {
      state.ease = 0;
      state.timeScale = 1;
    }
  }
}

function isVehicle(entity: Entity) {
  return entity.kind === "car" || entity.kind === "van" || entity.kind === "truck";
}

function hazardChoices(world: number): Array<"oil" | "pothole" | "ice" | "puddle"> {
  if (world <= 0) return ["pothole"];
  if (world === 1) return ["oil", "pothole"];
  if (world === 2) return ["oil"];
  if (world === 3) return ["oil", "pothole", "puddle"];
  return ["oil", "ice"];
}

function weatherFor(world: number): "sandstorm" | "fog" | null {
  if (world === 1) return "sandstorm";
  if (world === 3) return "fog";
  return null;
}

function updateWeather(state: RunState, sim: number, rng: () => number, events: GameEvent[]) {
  const kind = weatherFor(state.world);
  if (!kind) {
    state.weatherKind = "none";
    state.weatherPhase = "idle";
    state.visibility += (1 - state.visibility) * Math.min(1, sim * 3);
    return;
  }
  if (state.weatherPhase === "idle" && state.weatherKind !== "none" && state.weatherKind !== kind) {
    state.weatherRolled = false;
  }
  if (!state.weatherRolled) {
    state.weatherRolled = true;
    state.weatherTimer = 25 + rng() * 15;
  }
  const target = state.weatherPhase === "on" ? 0 : 1;
  state.visibility += (target - state.visibility) * Math.min(1, sim * 3);

  if (state.weatherPhase === "idle") {
    state.weatherTimer -= sim;
    if (state.weatherTimer <= 0) {
      state.weatherPhase = "warn";
      state.weatherLeft = 1.5;
      state.weatherKind = kind;
      events.push({ type: "warning", kind });
    }
    return;
  }
  state.weatherLeft -= sim;
  if (state.weatherPhase === "warn" && state.weatherLeft <= 0) {
    state.weatherPhase = "on";
    state.weatherLeft = 6 + rng() * 2;
    state.weatherKind = kind;
    return;
  }
  if (state.weatherPhase === "on" && state.weatherLeft <= 0) {
    state.weatherPhase = "idle";
    state.weatherKind = kind;
    state.weatherTimer = 25 + rng() * 15;
  }
}

function canEnter(state: RunState, entity: Entity, target: Lane) {
  if (entity.y < 60 || entity.y > 96) return true;
  const lanes = new Set<Lane>();
  for (const other of state.entities) {
    if (other.id === entity.id || !isVehicle(other)) continue;
    if (other.y < 60 || other.y > 96) continue;
    lanes.add(occupiedLane(other));
  }
  lanes.add(target);
  return lanes.size < 3;
}

function updateTraffic(state: RunState, sim: number) {
  for (const entity of state.entities) {
    if (!isVehicle(entity) || entity.targetLane === undefined) continue;
    if ((entity.signal ?? 0) > 0 && entity.slide === undefined) {
      entity.signal = (entity.signal ?? 0) - sim;
      if ((entity.signal ?? 0) > 0) continue;
      entity.signal = 0;
      if (!canEnter(state, entity, entity.targetLane)) {
        entity.targetLane = undefined;
        continue;
      }
      entity.originLane = entity.lane;
      entity.slide = 0;
    }
    if (entity.slide === undefined || entity.targetLane === undefined) continue;
    if (!canEnter(state, entity, entity.targetLane)) {
      entity.x = entity.originLane ?? entity.lane;
      entity.lane = clampLane(entity.x);
      entity.slide = undefined;
      entity.targetLane = undefined;
      continue;
    }
    entity.slide += sim / 0.45;
    const origin = entity.originLane ?? entity.lane;
    const t = Math.min(entity.slide, 1);
    entity.x = origin + (entity.targetLane - origin) * t;
    entity.lane = occupiedLane(entity);
    if (entity.slide >= 1) {
      entity.x = entity.targetLane;
      entity.lane = entity.targetLane;
      entity.slide = undefined;
      entity.targetLane = undefined;
      entity.signalDir = undefined;
    }
  }
}

function slideDir(lane: Lane, rng: () => number): -1 | 1 {
  if (lane <= 0) return 1;
  if (lane >= 2) return -1;
  return rng() < 0.5 ? -1 : 1;
}

function hitHazard(state: RunState, entity: Entity, rng: () => number, events: GameEvent[]) {
  const kind = entity.hazard;
  if (!kind) return;
  if (state.powers.nitro > 0) {
    entity.touched = true;
    entity.y = 999;
    return;
  }
  if (kind === "ice") {
    state.iceLinger = 0.22;
    if (!entity.touched) {
      entity.touched = true;
      events.push({ type: "hazard", kind: "ice" });
    }
    return;
  }
  if (entity.touched) return;
  entity.touched = true;
  entity.y = 999;
  if (kind === "oil") {
    state.inputLock = 0.4;
    state.pendingMove = null;
    state.pendingSlide = { dir: slideDir(state.lane, rng), t: 0.25 };
    events.push({ type: "hazard", kind: "oil" });
    return;
  }
  if (kind === "pothole") {
    state.hazardSlow = 0.8;
    resetCombo(state);
    events.push({ type: "hazard", kind: "pothole" });
    return;
  }
  state.splash = 0.5;
  events.push({ type: "hazard", kind: "puddle" });
}

export function step(state: RunState, dt: number, input: StepInput, rng: () => number): GameEvent[] {
  if (!(dt > 0) || state.crashed) return [];
  if (input.move === -1 || input.move === 1) requestMove(state, input.move);

  updateBullet(state, dt);
  const sim = dt * state.timeScale;
  const events: GameEvent[] = [];
  let gained = false;
  const markGain = (amount: number) => {
    gainCombo(state, amount, events);
    gained = true;
  };

  state.elapsed += sim;
  for (const kind of POWER_KINDS) {
    if (state.powers[kind] > 0 && kind !== "shield") state.powers[kind] = Math.max(0, state.powers[kind] - sim);
  }
  if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - sim);
  if (state.inputLock > 0) state.inputLock = Math.max(0, state.inputLock - sim);
  if (state.splash > 0) state.splash = Math.max(0, state.splash - sim);
  if (state.hazardSlow > 0 && state.powers.nitro <= 0) state.hazardSlow = Math.max(0, state.hazardSlow - sim);
  if (state.powers.nitro > 0) state.hazardSlow = 0;

  if (state.pendingSlide) {
    state.pendingSlide.t -= sim;
    if (state.pendingSlide.t <= 0) {
      const dir = state.pendingSlide.dir;
      state.pendingSlide = null;
      applyMove(state, dir);
      events.push({ type: "slide" });
    }
  } else if (state.pendingMove) {
    state.pendingMove.t -= sim;
    if (state.pendingMove.t <= 0) {
      const dir = state.pendingMove.dir;
      state.pendingMove = null;
      if (applyMove(state, dir)) events.push({ type: "move" });
    }
  }

  const config = SPEEDS[state.speed];
  const ramp = 1 + Math.min(state.elapsed / RAMP_SECONDS, 1) * RAMP_MAX;
  const nitro = state.powers.nitro > 0;
  const slow = state.powers.slowmo > 0;
  const speedFactor = (nitro ? 1.75 : 1) * (slow ? 0.55 : 1) * (!nitro && state.hazardSlow > 0 ? 0.7 : 1);
  const travel = config.travel * ramp * speedFactor;

  state.roadShift = (state.roadShift + sim * travel * 7) % 88;
  state.distance += travel * sim * 0.8;
  state.score += sim * 10 * ramp * config.reward * (nitro ? 2 : 1);
  state.spawn -= sim * (slow ? 0.6 : 1) * (nitro ? 1.4 : 1);

  const list = state.entities;
  for (const entity of list) {
    const scale = entity.kind === "truck" ? 0.7 : 1;
    entity.y += travel * sim * scale;
  }
  updateTraffic(state, sim);

  let structure = false;
  if (state.spawn <= 0) {
    const lanes: Lane[] = [0, 1, 2];
    for (let index = lanes.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(rng() * (index + 1));
      [lanes[index], lanes[swap]] = [lanes[swap], lanes[index]];
    }
    const count = rng() < Math.min(config.doubleChance * ramp, 0.62) ? 2 : 1;
    const row = state.nextRow++;
    const used = new Set<Lane>();
    lanes.slice(0, count).forEach((carLane, index) => {
      let kind: Entity["kind"] = rng() < 0.22 ? "van" : "car";
      if (state.distance >= 800 && rng() < 0.1) kind = "truck";
      const entity: Entity = {
        id: state.nextId++,
        row,
        lane: carLane,
        x: carLane,
        y: -18 - index * 0.8,
        color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
        kind,
      };
      if (kind === "car" && state.distance >= 300 && rng() < 0.18) {
        const options: Lane[] = [];
        if (carLane > 0) options.push(clampLane(carLane - 1));
        if (carLane < 2) options.push(clampLane(carLane + 1));
        const free = options.filter((lane) => !used.has(lane) && !lanes.slice(0, count).includes(lane));
        if (free.length) {
          const target = free[Math.floor(rng() * free.length)];
          entity.targetLane = target;
          entity.signal = 0.9;
          entity.signalDir = target > carLane ? 1 : -1;
        }
      }
      used.add(carLane);
      list.push(entity);
    });
    const freeLanes = lanes.slice(count);
    const choices = hazardChoices(state.world);
    if (freeLanes.length >= 2 && choices.length && rng() < Math.min(0.18 + state.distance / 9000, 0.42)) {
      const hazardLane = freeLanes[Math.floor(rng() * (freeLanes.length - 1))] ?? freeLanes[0];
      const hazard = choices[Math.floor(rng() * choices.length)];
      list.push({
        id: state.nextId++,
        row,
        lane: hazardLane,
        x: hazardLane,
        y: -26,
        color: "#333",
        kind: "hazard",
        hazard,
      });
    }
    const open = freeLanes.filter((lane) => !list.some((entity) => entity.row === row && entity.lane === lane && entity.kind === "hazard"));
    const hasPower = list.some((entity) => entity.kind === "power");
    const anyPower = POWER_KINDS.some((kind) => state.powers[kind] > 0);
    if (open.length && !hasPower && !anyPower && state.elapsed > 6 && rng() < 0.16) {
      const power = POWER_KINDS[Math.floor(rng() * POWER_KINDS.length)];
      list.push({
        id: state.nextId++,
        row: -1,
        lane: open[0],
        x: open[0],
        y: -34,
        color: POWERS[power].color,
        kind: "power",
        power,
      });
    } else if (open.length && rng() < 0.6) {
      const trail = rng() < 0.35 ? 3 : 1;
      for (let i = 0; i < trail; i += 1) {
        list.push({
          id: state.nextId++,
          row: -1,
          lane: open[0],
          x: open[0],
          y: -30 - i * 10,
          color: "#ffd23f",
          kind: "coin",
        });
      }
    }
    structure = true;
    state.spawn = (config.spawn / ramp) * (0.9 + rng() * 0.22);
  }

  const nextWorld = worldIndexFor(state.distance);
  if (nextWorld !== state.world) {
    state.world = nextWorld;
    if (!weatherFor(nextWorld)) {
      state.weatherPhase = "idle";
      state.weatherKind = "none";
    }
    events.push({ type: "world", index: nextWorld });
  }
  updateWeather(state, sim, rng, events);

  let touchingIce = false;
  const playerLane = state.lane;
  for (const entity of list) {
    if (entity.y > 500) continue;
    const laneNow = entity.kind === "hazard" || entity.kind === "coin" || entity.kind === "power"
      ? entity.lane
      : occupiedLane(entity);
    const inZone = entity.y > HIT_FROM && entity.y < HIT_TO;
    const hitting = laneNow === playerLane && inZone;

    if (entity.kind === "coin") {
      if (state.powers.magnet > 0 && entity.y > 18 && entity.y < HIT_TO && entity.lane !== playerLane) {
        entity.lane = playerLane;
        entity.x = playerLane;
      }
      if (hitting) {
        entity.y = 999;
        state.stars += 1;
        markGain(1);
        addBonus(state, COIN_POINTS);
        events.push({ type: "star", points: COIN_POINTS * comboMultiplier(state.combo) });
        structure = true;
      }
      continue;
    }

    if (entity.kind === "power") {
      if (hitting && entity.power) {
        const power = entity.power;
        entity.y = 999;
        state.powers[power] = POWERS[power].duration;
        state.powersTaken += 1;
        events.push({ type: "power", power });
        structure = true;
      }
      continue;
    }

    if (entity.kind === "hazard") {
      if (hitting) {
        const ice = entity.hazard === "ice";
        hitHazard(state, entity, rng, events);
        if (ice && entity.y < 500) touchingIce = true;
      }
      continue;
    }

    if (hitting) {
      if (nitro) {
        entity.y = 999;
        addBonus(state, 10);
        events.push({ type: "smash", points: 10 * comboMultiplier(state.combo) });
        structure = true;
        continue;
      }
      if (state.invulnerable > 0) continue;
      if (state.powers.shield > 0) {
        state.powers.shield = 0;
        state.invulnerable = 0.8;
        entity.y = 999;
        resetCombo(state);
        events.push({ type: "hazard", kind: "shield" });
        structure = true;
        continue;
      }
      state.crashed = true;
      events.push({ type: "crash" });
      if (structure) events.push({ type: "structure" });
      return events;
    }

    if (inZone && !state.nearChecked.has(entity.id)) {
      state.nearChecked.add(entity.id);
      const change = state.lastLaneChange;
      if (laneNow === change.from && state.elapsed - change.at < NEAR_MISS_WINDOW) {
        state.nearMisses += 1;
        markGain(2);
        addBonus(state, 5);
        state.bullet = 0.35;
        state.ease = 0;
        state.timeScale = 0.35;
        events.push({ type: "nearMiss", lane: laneNow, points: 5 * comboMultiplier(state.combo) });
      }
    }

    if (entity.y > 92 && !state.passed.has(entity.row)) {
      state.passed.add(entity.row);
      markGain(1);
      addBonus(state, 8);
      events.push({ type: "pass" });
    }
  }

  if (touchingIce) state.iceLinger = 0.22;
  else if (state.iceLinger > 0) state.iceLinger = Math.max(0, state.iceLinger - sim);
  state.onIce = touchingIce || state.iceLinger > 0;

  if (!gained && state.combo > 0) {
    state.comboTime -= sim;
    if (state.comboTime <= 0) resetCombo(state);
  }

  if (list.some((entity) => entity.y >= 119)) {
    state.entities = list.filter((entity) => entity.y < 119);
    structure = true;
  }
  if (structure) events.push({ type: "structure" });
  return events;
}
