import assert from "node:assert/strict";
import test from "node:test";
import {
  AIR_TIME,
  BOSS_DURATION,
  createRun,
  requestBoost,
  requestMove,
  spawnEntity,
  startBoss,
  step,
} from "../app/game/engine.ts";

const still = () => 0.99;

function quiet(state) {
  state.spawn = 1e9;
  state.bossTimer = 1e9;
  state.rampTimer = 1e9;
  return state;
}

function run(state, seconds, dt = 1 / 60, rng = still) {
  const events = [];
  for (let t = 0; t < seconds && !state.crashed; t += dt) events.push(...step(state, dt, {}, rng));
  return events;
}

test("المنحدر يطلق السيارة في الهواء والسيارات لا تصطدم بها أثناء الطيران", () => {
  const state = quiet(createRun({ speed: "medium" }));
  spawnEntity(state, "ramp", 1, 78);
  const events = run(state, 0.05);
  assert.ok(events.some((e) => e.type === "jump"));
  assert.ok(state.air > 0 && state.air <= AIR_TIME);
  state.entities.push({ id: 900, row: 900, lane: 1, x: 1, y: 78, color: "#f00", kind: "car" });
  run(state, 0.2);
  assert.equal(state.crashed, false);
});

test("اللفّات في الهواء تمنح نقاطًا والهبوط بلا ضغط هبوط مثالي", () => {
  const state = quiet(createRun({ speed: "medium" }));
  spawnEntity(state, "ramp", 1, 78);
  run(state, 0.05);
  assert.equal(requestMove(state, 1), "stunt");
  const stuntEvents = run(state, 0.05);
  assert.ok(stuntEvents.some((e) => e.type === "stunt" && e.points >= 25));
  assert.equal(state.stunts, 1);
  const landing = run(state, AIR_TIME + 0.2);
  const land = landing.find((e) => e.type === "land");
  assert.ok(land);
  assert.equal(land.perfect, true);
  assert.equal(state.perfectLandings, 1);
});

test("الهبوط مباشرة بعد ضغطة ليس مثاليًا", () => {
  const state = quiet(createRun({ speed: "medium" }));
  spawnEntity(state, "ramp", 1, 78);
  run(state, 0.05);
  run(state, AIR_TIME - 0.15);
  requestMove(state, -1);
  const landing = run(state, 0.3);
  const land = landing.find((e) => e.type === "land");
  assert.ok(land);
  assert.equal(land.perfect, false);
});

test("الوقود ينفد فتتوقف السيارة وتنتهي الجولة بسبب الوقود", () => {
  const state = quiet(createRun({ speed: "medium" }));
  state.fuel = 3;
  const events = run(state, 6);
  assert.ok(events.some((e) => e.type === "lowFuel"));
  assert.ok(events.some((e) => e.type === "outOfFuel"));
  assert.equal(state.crashed, true);
  assert.equal(state.endReason, "fuel");
});

test("علبة الوقود تعيد التعبئة وتنقذ السيارة أثناء التباطؤ", () => {
  const state = quiet(createRun({ speed: "medium" }));
  state.fuel = 0.01;
  run(state, 0.1);
  assert.ok(state.coast > 0);
  spawnEntity(state, "fuel", 1, 78);
  const events = run(state, 0.1);
  assert.ok(events.some((e) => e.type === "fuelPickup"));
  assert.ok(state.fuel >= 30);
  assert.equal(state.coast, 0);
  run(state, 2);
  assert.equal(state.crashed, false);
});

test("عداد التعزيز يمتلئ ثم يحطم العوائق لمدة 3 ثوانٍ", () => {
  const state = quiet(createRun({ speed: "medium" }));
  assert.equal(requestBoost(state), false);
  state.boost = 100;
  assert.equal(requestBoost(state), true);
  const start = run(state, 0.05);
  assert.ok(start.some((e) => e.type === "boostStart"));
  spawnEntity(state, "barrier", 1, 78);
  const smash = run(state, 0.1);
  assert.ok(smash.some((e) => e.type === "smash"));
  assert.equal(state.crashed, false);
  run(state, 3.1);
  assert.equal(state.boostTime, 0);
});

test("الحاجز يوقف الجولة بدون تعزيز أو درع", () => {
  const state = quiet(createRun({ speed: "medium" }));
  state.invulnerable = 0;
  spawnEntity(state, "barrier", 1, 78);
  run(state, 0.1);
  assert.equal(state.crashed, true);
});

test("مطاردة الشرطة: البقاء في مسار واحد أكثر من 2.5 ثانية ينهي الجولة", () => {
  const state = quiet(createRun({ speed: "medium" }));
  state.invulnerable = 0;
  startBoss(state, "police", 0);
  run(state, 3.2);
  assert.equal(state.crashed, true);
  assert.equal(state.endReason, "boss");
});

test("مطاردة الشرطة: التنقل المستمر ينجو ويمنح نجومًا", () => {
  const state = quiet(createRun({ speed: "medium" }));
  state.fuel = 100;
  startBoss(state, "police", 0);
  const events = [];
  let dir = 1;
  for (let t = 0; t < BOSS_DURATION + 0.5 && !state.crashed; t += 1 / 60) {
    if (Math.round(t * 60) % 90 === 0) {
      if (state.lane === 2) dir = -1;
      if (state.lane === 0) dir = 1;
      requestMove(state, dir);
    }
    state.fuel = 100;
    events.push(...step(state, 1 / 60, {}, still));
  }
  assert.equal(state.crashed, false);
  const end = events.find((e) => e.type === "bossEnd");
  assert.ok(end && end.survived && end.stars === 25);
  assert.equal(state.bossesSurvived, 1);
  assert.equal(state.boss, null);
});

test("الشاحنة العملاقة تنذر قبل إسقاط الصناديق ولا تسد المسارات الثلاثة", () => {
  let seed = 7;
  const rng = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const state = quiet(createRun({ speed: "medium" }));
  state.invulnerable = 1e6;
  startBoss(state, "truck", 0);
  const events = [];
  for (let t = 0; t < 10; t += 1 / 60) {
    state.fuel = 100;
    events.push(...step(state, 1 / 60, {}, rng));
    for (let y = 0; y < 100; y += 4) {
      const lanes = new Set(
        state.entities.filter((e) => (e.kind === "crate" || e.kind === "car") && e.y >= y && e.y < y + 12).map((e) => e.lane),
      );
      assert.ok(lanes.size < 3);
    }
  }
  const warnIndex = events.findIndex((e) => e.type === "crateWarn");
  const dropIndex = events.findIndex((e) => e.type === "crateDrop");
  assert.ok(warnIndex >= 0 && dropIndex > warnIndex);
  assert.ok(events.some((e) => e.type === "truckShift"));
});

test("الزعيم يبدأ تلقائيًا بعد 45 ثانية بتحذير ثم يتناوب النوع", () => {
  const state = createRun({ speed: "medium" });
  state.spawn = 1e9;
  state.rampTimer = 1e9;
  state.invulnerable = 1e6;
  const events = [];
  for (let t = 0; t < 48 && !state.crashed; t += 1 / 30) {
    state.fuel = 100;
    events.push(...step(state, 1 / 30, {}, still));
  }
  const warn = events.find((e) => e.type === "bossWarn");
  assert.ok(warn && warn.kind === "police");
  assert.ok(events.some((e) => e.type === "bossStart"));
  assert.equal(state.nextBoss, "truck");
});
