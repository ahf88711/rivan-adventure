import assert from "node:assert/strict";
import test from "node:test";
import { MISSION_POOL, pickDailyMissions, POWER_KINDS, SKINS, WORLDS, worldIndexFor } from "../app/game/data.ts";

test("العوالم مرتبة وتُفتح حسب المسافة", () => {
  assert.equal(worldIndexFor(0), 0);
  for (let i = 1; i < WORLDS.length; i += 1) {
    assert.ok(WORLDS[i].from > WORLDS[i - 1].from);
    assert.equal(worldIndexFor(WORLDS[i].from), i);
    assert.equal(worldIndexFor(WORLDS[i].from - 1), i - 1);
  }
});

test("المهام اليومية ثلاث بأنواع مختلفة وثابتة لنفس اليوم", () => {
  for (const day of ["2026-12-04", "2026-12-05", "2027-01-01"]) {
    const a = pickDailyMissions(day);
    assert.deepEqual(a, pickDailyMissions(day));
    assert.equal(a.length, 3);
    assert.equal(new Set(a.map((i) => MISSION_POOL[i].kind)).size, 3);
  }
});

test("الكراج يبدأ بسيارة مجانية وأسعار تصاعدية، وأربع قوى خاصة", () => {
  assert.equal(SKINS[0].price, 0);
  for (let i = 1; i < SKINS.length; i += 1) assert.ok(SKINS[i].price > SKINS[i - 1].price);
  assert.deepEqual(POWER_KINDS.sort(), ["magnet", "nitro", "shield", "slowmo"]);
});
