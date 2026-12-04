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
import { upgradeEffects, type UpgradeLevels } from "./upgrades.ts";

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
  | { type: "pass" }
  | { type: "jump" }
  | { type: "stunt"; points: number; count: number }
  | { type: "land"; perfect: boolean; points: number }
  | { type: "fuelPickup" }
  | { type: "lowFuel" }
  | { type: "outOfFuel" }
  | { type: "boostReady" }
  | { type: "boostStart" }
  | { type: "bossWarn"; kind: BossKind }
  | { type: "bossStart"; kind: BossKind }
  | { type: "bossEnd"; kind: BossKind; survived: boolean; stars: number }
  | { type: "crateWarn"; lane: Lane }
  | { type: "crateDrop"; lane: Lane }
  | { type: "truckShift"; pair: 0 | 1 };

export type BossKind = "police" | "truck";
export type EndReason = "crash" | "fuel" | "boss";

export type BossState = {
  kind: BossKind;
  phase: "warn" | "on";
  time: number;
  /** موضع سيارة الشرطة الكسري ومسارها الذي تتبعه بتأخير. */
  policeX: number;
  policeTrail: Array<{ at: number; lane: Lane }>;
  camp: number;
  /** زوج المسارات الذي تغطيه الشاحنة (0 = 0-1، 1 = 1-2). */
  pair: 0 | 1;
  truckX: number;
  shiftTimer: number;
  shiftWarn: number;
  dropTimer: number;
  pendingDrops: Array<{ lane: Lane; t: number }>;
};

export const BOSS_DURATION = 20;
export const BOSS_FIRST = 45;
export const AIR_TIME = 1.1;
export const BOOST_TIME = 3;
export const FUEL_MAX = 100;
const FUEL_DRAIN = 1.6;
const LOW_FUEL = 25;

export type StepInput = { move?: -1 | 0 | 1 };

export type RunState = {
  /** تأثيرات التطوير: وقود، نقاط، مدة القوى */
  fx: ReturnType<typeof upgradeEffects>;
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
  /** زمن الطيران المتبقي بعد المنحدر. */
  air: number;
  airTotal: number;
  jumpStunts: number;
  lastInputAt: number;
  jumps: number;
  stunts: number;
  perfectLandings: number;
  fuel: number;
  fuelPickups: number;
  lowFuelBeep: number;
  coast: number;
  boost: number;
  boostTime: number;
  boostsUsed: number;
  boostAnnounced: boolean;
  boss: BossState | null;
  bossTimer: number;
  nextBoss: BossKind;
  bossesSurvived: number;
  rampTimer: number;
  endReason: EndReason | null;
  pendingStunt: boolean;
  pendingBoost: boolean;
};

export function comboMultiplier(combo: number) {
  if (combo >= 35) return 5;
  if (combo >= 22) return 4;
  if (combo >= 12) return 3;
  if (combo >= 5) return 2;
  return 1;
}

export function createRun(options: { speed?: Speed; lane?: Lane; upgrades?: Partial<UpgradeLevels> } = {}): RunState {
  const lane = options.lane ?? 1;
  return {
    fx: upgradeEffects(options.upgrades),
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
    air: 0,
    airTotal: 0,
    jumpStunts: 0,
    lastInputAt: -10,
    jumps: 0,
    stunts: 0,
    perfectLandings: 0,
    fuel: FUEL_MAX,
    fuelPickups: 0,
    lowFuelBeep: 0,
    coast: 0,
    boost: 0,
    boostTime: 0,
    boostsUsed: 0,
    boostAnnounced: false,
    boss: null,
    bossTimer: BOSS_FIRST,
    nextBoss: "police",
    bossesSurvived: 0,
    rampTimer: 14,
    endReason: null,
    pendingStunt: false,
    pendingBoost: false,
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
export function requestMove(state: RunState, dir: -1 | 1): "moved" | "blocked" | "queued" | "ignored" | "stunt" {
  if (state.crashed || state.inputLock > 0) return "ignored";
  state.lastInputAt = state.elapsed;
  if (state.air > 0) {
    // في الهواء: كل ضغطة لفّة بهلوانية (حتى 3) والسيارة تنتقل مسارًا إن أمكن
    applyMove(state, dir);
    if (state.jumpStunts < 3) {
      state.jumpStunts += 1;
      state.stunts += 1;
      state.pendingStunt = true;
    }
    return "stunt";
  }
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
  if (after > before) {
    events.push({ type: "combo", level: after });
    addBoost(state, 8, events);
  }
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
  state.score += base * comboMultiplier(state.combo) * state.fx.scoreMult;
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
  if (isSmashing(state)) {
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

/** تفعيل التعزيز عند امتلاء العداد. */
export function requestBoost(state: RunState) {
  if (state.crashed || state.boost < 100 || state.boostTime > 0) return false;
  state.boost = 0;
  state.boostTime = BOOST_TIME;
  state.boostsUsed += 1;
  state.boostAnnounced = false;
  state.pendingBoost = true;
  return true;
}

function addBoost(state: RunState, amount: number, events: GameEvent[]) {
  if (state.boostTime > 0) return;
  state.boost = Math.min(100, state.boost + amount);
  if (state.boost >= 100 && !state.boostAnnounced) {
    state.boostAnnounced = true;
    events.push({ type: "boostReady" });
  }
}

export function isSmashing(state: RunState) {
  return state.powers.nitro > 0 || state.boostTime > 0;
}

export function startBoss(state: RunState, kind: BossKind, warn = 2) {
  state.boss = {
    kind,
    phase: warn > 0 ? "warn" : "on",
    time: warn > 0 ? warn : BOSS_DURATION,
    policeX: state.lane,
    policeTrail: [],
    camp: 0,
    pair: state.lane >= 1 ? 1 : 0,
    truckX: state.lane >= 1 ? 1.5 : 0.5,
    shiftTimer: 3,
    shiftWarn: 0,
    dropTimer: 1.2,
    pendingDrops: [],
  };
}

export function spawnEntity(state: RunState, kind: "ramp" | "fuel" | "barrier" | "crate", lane: Lane, y = 20) {
  const entity: Entity = { id: state.nextId++, row: -3, lane, x: lane, y, color: "#555", kind };
  state.entities.push(entity);
  return entity;
}

function rowBlocked(state: RunState, lane: Lane, yFrom: number, yTo: number) {
  const lanes = new Set<Lane>([lane]);
  for (const other of state.entities) {
    if (other.y < yFrom || other.y > yTo) continue;
    if (isVehicle(other) || other.kind === "barrier" || other.kind === "crate") lanes.add(occupiedLane(other));
  }
  return lanes.size >= 3;
}

function updateBoss(state: RunState, sim: number, rng: () => number, events: GameEvent[]) {
  const boss = state.boss;
  if (!boss) {
    state.bossTimer -= sim;
    if (state.bossTimer <= 0) {
      startBoss(state, state.nextBoss);
      state.nextBoss = state.nextBoss === "police" ? "truck" : "police";
      events.push({ type: "bossWarn", kind: state.boss!.kind });
    }
    return;
  }
  boss.time -= sim;
  if (boss.phase === "warn") {
    if (boss.time <= 0) {
      boss.phase = "on";
      boss.time = BOSS_DURATION;
      events.push({ type: "bossStart", kind: boss.kind });
    }
    return;
  }
  if (boss.time <= 0) {
    const stars = boss.kind === "police" ? 25 : 30;
    state.stars += stars;
    state.score += 500 * comboMultiplier(state.combo);
    state.bossesSurvived += 1;
    state.boss = null;
    state.bossTimer = 70 + rng() * 20;
    events.push({ type: "bossEnd", kind: boss.kind, survived: true, stars });
    return;
  }

  if (boss.kind === "police") {
    // الشرطة تتبع مسارك بتأخير 0.6 ثانية
    boss.policeTrail.push({ at: state.elapsed, lane: state.lane });
    while (boss.policeTrail.length > 1 && state.elapsed - boss.policeTrail[1].at >= 0.6) boss.policeTrail.shift();
    const target = boss.policeTrail[0]?.lane ?? state.lane;
    boss.policeX += (target - boss.policeX) * Math.min(1, sim * 6);
    if (Math.round(boss.policeX) === state.lane && Math.abs(boss.policeX - state.lane) < 0.3) boss.camp += sim;
    else boss.camp = 0;
    if (boss.camp > 2.5) {
      boss.camp = 0;
      if (isSmashing(state) || state.air > 0) return;
      if (state.powers.shield > 0) {
        state.powers.shield = 0;
        state.invulnerable = 0.8;
        resetCombo(state);
        events.push({ type: "hazard", kind: "shield" });
        return;
      }
      state.crashed = true;
      state.endReason = "boss";
      events.push({ type: "crash" });
    }
    return;
  }

  // الشاحنة العملاقة: تتنقل بين زوجي المسارات وتسقط صناديق
  if (boss.shiftWarn > 0) {
    boss.shiftWarn -= sim;
    if (boss.shiftWarn <= 0) {
      boss.pair = boss.pair === 0 ? 1 : 0;
      events.push({ type: "truckShift", pair: boss.pair });
    }
  } else {
    boss.shiftTimer -= sim;
    if (boss.shiftTimer <= 0) {
      boss.shiftTimer = 3;
      boss.shiftWarn = 0.6;
    }
  }
  const targetX = boss.pair === 0 ? 0.5 : 1.5;
  boss.truckX += (targetX - boss.truckX) * Math.min(1, sim * 4);

  boss.dropTimer -= sim;
  if (boss.dropTimer <= 0) {
    boss.dropTimer = 1.05 + rng() * 0.35;
    const lane = (boss.pair + (rng() < 0.5 ? 0 : 1)) as Lane;
    boss.pendingDrops.push({ lane, t: 0.6 });
    events.push({ type: "crateWarn", lane });
  }
  for (const drop of boss.pendingDrops) {
    drop.t -= sim;
    if (drop.t <= 0) {
      if (!rowBlocked(state, drop.lane, 0, 30)) {
        const crate = spawnEntity(state, "crate", drop.lane, 14);
        crate.row = state.nextRow++;
        events.push({ type: "crateDrop", lane: drop.lane });
        events.push({ type: "structure" });
      }
    }
  }
  boss.pendingDrops = boss.pendingDrops.filter((drop) => drop.t > 0);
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

  if (state.pendingStunt) {
    state.pendingStunt = false;
    const points = 25 * comboMultiplier(state.combo);
    state.score += points;
    addBoost(state, 10, events);
    events.push({ type: "stunt", points, count: state.jumpStunts });
  }
  if (state.pendingBoost) {
    state.pendingBoost = false;
    events.push({ type: "boostStart" });
  }

  // الطيران فوق المنحدر
  if (state.air > 0) {
    state.air = Math.max(0, state.air - sim);
    if (state.air <= 0) {
      const perfect = state.elapsed - state.lastInputAt > 0.2;
      let points = 0;
      if (perfect) {
        points = 30 * comboMultiplier(state.combo);
        state.score += points;
        state.perfectLandings += 1;
      }
      events.push({ type: "land", perfect, points });
    }
  }

  if (state.boostTime > 0) state.boostTime = Math.max(0, state.boostTime - sim);

  // الوقود
  const tierDrain = state.speed === "light" ? 0.9 : state.speed === "fast" ? 1.15 : 1;
  if (state.coast <= 0) {
    state.fuel = Math.max(0, state.fuel - sim * FUEL_DRAIN * tierDrain * state.fx.fuelDrain * (state.powers.slowmo > 0 ? 0.6 : 1));
    if (state.fuel < LOW_FUEL && state.fuel > 0) {
      state.lowFuelBeep -= sim;
      if (state.lowFuelBeep <= 0) {
        state.lowFuelBeep = 2;
        events.push({ type: "lowFuel" });
      }
    }
    if (state.fuel <= 0) {
      state.coast = 1.5;
      events.push({ type: "outOfFuel" });
    }
  } else {
    state.coast -= sim;
    if (state.coast <= 0) {
      state.crashed = true;
      state.endReason = "fuel";
      events.push({ type: "crash" });
      return events;
    }
  }

  const config = SPEEDS[state.speed];
  const ramp = 1 + Math.min(state.elapsed / RAMP_SECONDS, 1) * RAMP_MAX;
  const nitro = state.powers.nitro > 0 || state.boostTime > 0;
  const slow = state.powers.slowmo > 0;
  const coastFactor = state.coast > 0 ? Math.max(0.05, state.coast / 1.5) : 1;
  const speedFactor = (state.boostTime > 0 ? 1.6 : nitro ? 1.75 : 1) * (slow ? 0.55 : 1) * (!nitro && state.hazardSlow > 0 ? 0.7 : 1) * coastFactor;
  const travel = config.travel * ramp * speedFactor;

  state.roadShift = (state.roadShift + sim * travel * 7) % 88;
  state.distance += travel * sim * 0.8;
  state.score += sim * 10 * ramp * config.reward * (nitro ? 2 : 1) * state.fx.scoreMult;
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
    // منحدر أو علبة وقود أو حاجز (أثناء المطاردة) في مسار حرّ
    const stillOpen = freeLanes.filter((lane) => !list.some((entity) => entity.row === row && entity.lane === lane));
    if (stillOpen.length) {
      const extraLane = stillOpen[Math.floor(rng() * stillOpen.length)];
      const fuelOnRoad = list.some((entity) => entity.kind === "fuel");
      const fuelChance = state.fuel < 40 ? 0.38 : 0.1;
      if (state.distance >= 200 && state.rampTimer <= 0 && !state.boss) {
        list.push({ id: state.nextId++, row, lane: extraLane, x: extraLane, y: -24, color: "#f5a623", kind: "ramp" });
        state.rampTimer = 12 + rng() * 8;
      } else if (!fuelOnRoad && rng() < fuelChance) {
        list.push({ id: state.nextId++, row, lane: extraLane, x: extraLane, y: -40, color: "#e53935", kind: "fuel" });
      } else if (state.boss?.kind === "police" && state.boss.phase === "on" && stillOpen.length >= 2 && rng() < 0.45) {
        list.push({ id: state.nextId++, row, lane: extraLane, x: extraLane, y: -20, color: "#fff", kind: "barrier" });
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
  state.rampTimer -= sim;
  updateBoss(state, sim, rng, events);
  if (state.crashed) return events;

  let touchingIce = false;
  const playerLane = state.lane;
  for (const entity of list) {
    if (entity.y > 500) continue;
    const laneNow = entity.kind === "hazard" || entity.kind === "coin" || entity.kind === "power"
      ? entity.lane
      : occupiedLane(entity);
    const inZone = entity.y > HIT_FROM && entity.y < HIT_TO;
    const hitting = laneNow === playerLane && inZone;

    if (entity.kind === "ramp") {
      if (hitting && state.air <= 0) {
        entity.touched = true;
        state.air = AIR_TIME * (isSmashing(state) ? 1.3 : 1);
        state.airTotal = state.air;
        state.jumpStunts = 0;
        state.jumps += 1;
        events.push({ type: "jump" });
      }
      continue;
    }

    if (entity.kind === "fuel") {
      if (hitting && state.air <= 0) {
        entity.y = 999;
        state.fuel = Math.min(FUEL_MAX, state.fuel + 35);
        state.fuelPickups += 1;
        if (state.coast > 0) state.coast = 0;
        events.push({ type: "fuelPickup" });
        structure = true;
      }
      continue;
    }

    if (state.air > 0 && entity.kind !== "coin") continue;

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
        addBoost(state, 2, events);
        structure = true;
      }
      continue;
    }

    if (entity.kind === "power") {
      if (hitting && entity.power) {
        const power = entity.power;
        entity.y = 999;
        state.powers[power] = POWERS[power].duration * state.fx.powerMult;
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
      state.endReason = entity.kind === "crate" ? "boss" : "crash";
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
        addBoost(state, 15, events);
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
