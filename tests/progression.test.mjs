import assert from "node:assert/strict";
import test from "node:test";
import { createRun, step } from "../app/game/engine.ts";
import { ACHIEVEMENTS, addRunToStats, defaultStats, newlyUnlocked } from "../app/game/achievements.ts";
import { MAX_LEVEL, PRICES, buyUpgrade, defaultUpgrades, upgradeEffects, upgradePrice } from "../app/game/upgrades.ts";

const still = () => 0.99;

test("أسعار التطوير تصاعدية وتتوقف عند المستوى 5", () => {
  for (let i = 1; i < PRICES.length; i += 1) assert.ok(PRICES[i] > PRICES[i - 1]);
  assert.equal(upgradePrice(0), PRICES[0]);
  assert.equal(upgradePrice(MAX_LEVEL - 1), PRICES[MAX_LEVEL - 1]);
  assert.equal(upgradePrice(MAX_LEVEL), null);
});

test("الشراء يخصم المحفظة ويرفض عند الفقر أو الحد الأقصى", () => {
  const levels = defaultUpgrades();
  assert.equal(buyUpgrade(PRICES[0] - 1, levels, "tank"), null);
  const ok = buyUpgrade(100, levels, "tank");
  assert.equal(ok.wallet, 100 - PRICES[0]);
  assert.equal(ok.levels.tank, 1);
  assert.equal(levels.tank, 0, "لا يعدّل الأصل");
  assert.equal(buyUpgrade(9999, { ...levels, tank: MAX_LEVEL }, "tank"), null);
});

test("المحرك يطبق التطوير: وقود أبطأ ونقاط أكثر ومدة قوى أطول", () => {
  const base = createRun();
  const up = createRun({ upgrades: { tank: 5, engine: 5, power: 5, control: 5 } });
  for (const run of [base, up]) { run.spawn = 1e9; run.bossTimer = 1e9; run.rampTimer = 1e9; run.invulnerable = 999; }
  for (let i = 0; i < 100; i += 1) { step(base, 0.05, {}, still); step(up, 0.05, {}, still); }
  assert.ok(up.fuel > base.fuel, "الوقود ينقص أبطأ");
  assert.ok(up.score > base.score, "النقاط أكثر");
  assert.ok(up.fx.powerMult > 1.3);
  assert.ok(upgradeEffects({ control: 5 }).laneMs < upgradeEffects({}).laneMs);
});

test("الإنجازات تُفتح مرة واحدة فقط", () => {
  const summary = { stars: 5, distance: 2500, bestCombo: 10, stunts: 2, perfectLandings: 0, bosses: 1, fuelPickups: 1, nearMisses: 3, world: 1, boostsUsed: 0 };
  const stats = addRunToStats(defaultStats(), summary);
  const ctx = { stats, totalStars: 5, bestDistance: 2500, owned: ["a"], upgrades: defaultUpgrades() };
  const first = newlyUnlocked([], ctx).map((a) => a.id);
  assert.ok(first.includes("first-run"));
  assert.ok(first.includes("boss-1"));
  assert.ok(first.includes("dist-2000"));
  assert.ok(!first.includes("dist-5000"));
  assert.deepEqual(newlyUnlocked(first, ctx), [], "لا تتكرر");
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
});

test("ترحيل حفظ قديم بلا حقول جديدة يحفظ المحفظة وأفضل نتيجة والسيارات", async () => {
  const store = new Map();
  globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
  store.set("abu-alyaa-save-v1", JSON.stringify({ best: 777, wallet: 123, owned: ["classic", "palm"], skin: "palm" }));
  const { loadSave } = await import("../app/game/storage.ts");
  const save = loadSave();
  assert.equal(save.best, 777);
  assert.equal(save.wallet, 123);
  assert.ok(save.owned.includes("palm"));
  assert.equal(save.skin, "palm");
  assert.deepEqual(save.upgrades, defaultUpgrades());
  assert.deepEqual(save.achievements, []);
  assert.equal(save.stats.runs, 0);
  delete globalThis.window;
});
