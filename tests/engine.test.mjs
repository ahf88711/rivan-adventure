import assert from "node:assert/strict";
import test from "node:test";
import { comboMultiplier, createRun, occupiedLane, requestMove, step } from "../app/game/engine.ts";

function lcg(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function car(id, lane, y, extra = {}) {
  return { id, row: id, lane, x: lane, y, color: "#ef5f62", kind: "car", ...extra };
}

test("مضاعف الكومبو عند العتبات ويضمحل بعد 4 ثوانٍ", () => {
  assert.equal(comboMultiplier(0), 1);
  assert.equal(comboMultiplier(4), 1);
  assert.equal(comboMultiplier(5), 2);
  assert.equal(comboMultiplier(11), 2);
  assert.equal(comboMultiplier(12), 3);
  assert.equal(comboMultiplier(21), 3);
  assert.equal(comboMultiplier(22), 4);
  assert.equal(comboMultiplier(34), 4);
  assert.equal(comboMultiplier(35), 5);

  const state = createRun({ speed: "medium" });
  state.spawn = 1000;
  state.combo = 10;
  state.comboTime = 4;
  step(state, 3.9, {}, lcg(1));
  assert.equal(state.combo, 10);
  assert.equal(comboMultiplier(state.combo), 2);
  step(state, 0.2, {}, lcg(2));
  assert.equal(state.combo, 0);
  assert.equal(comboMultiplier(state.combo), 1);
});

test("العوائق لا تسد المسارات الثلاثة في الصف نفسه", () => {
  const state = createRun({ speed: "fast" });
  state.distance = 1200;
  const rng = lcg(7);
  for (let i = 0; i < 400; i += 1) step(state, 0.05, {}, rng);
  const rows = new Map();
  for (const entity of state.entities) {
    if (entity.kind !== "car" && entity.kind !== "van" && entity.kind !== "truck" && entity.kind !== "hazard") continue;
    const lanes = rows.get(entity.row) ?? new Set();
    lanes.add(entity.lane);
    rows.set(entity.row, lanes);
  }
  for (const lanes of rows.values()) assert.ok(lanes.size < 3);
});

test("الحفرة تصفّر الكومبو وتبطئ السرعة", () => {
  const plain = createRun({ speed: "medium" });
  plain.spawn = 1000;
  step(plain, 0.05, {}, lcg(1));
  const plainBefore = plain.distance;
  step(plain, 0.5, {}, lcg(1));
  const plainGain = plain.distance - plainBefore;

  const state = createRun({ speed: "medium" });
  state.spawn = 1000;
  state.combo = 12;
  state.comboTime = 4;
  state.entities.push({ id: 1, row: 1, lane: 1, x: 1, y: 80, color: "#333", kind: "hazard", hazard: "pothole" });
  step(state, 0.05, {}, lcg(1));
  assert.equal(state.combo, 0);
  const before = state.distance;
  step(state, 0.5, {}, lcg(1));
  const gain = state.distance - before;
  assert.ok(gain < plainGain * 0.85);
  assert.ok(gain > plainGain * 0.5);
});

test("بقعة الزيت تجبر السيارة على تغيير المسار خلال نصف ثانية", () => {
  const state = createRun({ speed: "medium" });
  state.spawn = 1000;
  state.lane = 1;
  state.entities.push({ id: 1, row: 1, lane: 1, x: 1, y: 80, color: "#222", kind: "hazard", hazard: "oil" });
  let moved = false;
  for (let t = 0; t < 0.5; t += 0.05) {
    step(state, 0.05, {}, lcg(3));
    if (state.lane !== 1) moved = true;
  }
  assert.equal(moved, true);
  assert.ok(state.lane === 0 || state.lane === 2);
});

test("المرور القريب يبطئ الزمن ثم يعيده", () => {
  const state = createRun({ speed: "medium" });
  state.spawn = 1000;
  state.lane = 1;
  requestMove(state, -1);
  assert.equal(state.lane, 0);
  state.entities.push(car(1, 1, 68));
  let sawSlow = false;
  for (let i = 0; i < 30 && state.timeScale === 1; i += 1) step(state, 0.05, {}, lcg(4));
  assert.ok(state.timeScale < 1);
  sawSlow = true;
  for (let i = 0; i < 40; i += 1) step(state, 0.05, {}, lcg(4));
  assert.equal(sawSlow, true);
  assert.equal(state.timeScale, 1);
});

test("خطوة بصفر لا تغيّر الحالة", () => {
  const state = createRun({ speed: "medium" });
  state.score = 12;
  state.distance = 40;
  state.combo = 6;
  state.entities.push(car(1, 0, 20));
  const before = JSON.stringify({
    score: state.score,
    distance: state.distance,
    lane: state.lane,
    combo: state.combo,
    entities: state.entities,
    timeScale: state.timeScale,
  });
  const events = step(state, 0, { move: 1 }, lcg(1));
  const after = JSON.stringify({
    score: state.score,
    distance: state.distance,
    lane: state.lane,
    combo: state.combo,
    entities: state.entities,
    timeScale: state.timeScale,
  });
  assert.deepEqual(events, []);
  assert.equal(after, before);
});

test("مبدّل المسار لا يسد المسارات الثلاثة عند صف اللاعب", () => {
  const state = createRun({ speed: "medium" });
  state.spawn = 9999;
  state.distance = 500;
  state.entities.push(
    car(1, 0, 78),
    car(2, 1, 80),
    car(3, 1, 72, { targetLane: 2, originLane: 1, signal: 0, slide: 0, x: 1 }),
  );
  const rng = lcg(9);
  for (let i = 0; i < 20; i += 1) {
    step(state, 0.05, {}, rng);
    const lanes = new Set();
    for (const entity of state.entities) {
      if (entity.kind !== "car") continue;
      if (entity.y < 60 || entity.y > 96) continue;
      lanes.add(occupiedLane(entity));
    }
    assert.ok(lanes.size < 3);
  }
  const changer = state.entities.find((entity) => entity.id === 3);
  assert.ok(changer);
  assert.notEqual(occupiedLane(changer), 2);
});

test("120 ثانية بروبوت يتفادى دون رمي استثناء", () => {
  const rng = lcg(11);
  let state = createRun({ speed: "medium" });
  for (let t = 0; t < 120; t += 1 / 30) {
    const threat = state.entities.find((entity) => (
      (entity.kind === "car" || entity.kind === "van" || entity.kind === "truck" || entity.kind === "hazard")
      && occupiedLane(entity) === state.lane
      && entity.y > 48
      && entity.y < 82
    ));
    if (threat && state.inputLock <= 0) {
      const dir = state.lane === 0 ? 1 : state.lane === 2 ? -1 : (rng() < 0.5 ? -1 : 1);
      requestMove(state, dir);
    }
    step(state, 1 / 30, {}, rng);
    if (state.crashed) state = createRun({ speed: "medium" });
  }
  assert.ok(state.score >= 0);
});
