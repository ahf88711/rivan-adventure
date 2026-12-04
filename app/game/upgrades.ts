// تطوير السيارة: أربع ترقيات، خمسة مستويات لكل منها، تُشترى بالنجوم.
export type UpgradeId = "tank" | "engine" | "power" | "control";
export type UpgradeLevels = Record<UpgradeId, number>;

export const MAX_LEVEL = 5;
export const PRICES = [60, 120, 200, 320, 500];

export const UPGRADES: { id: UpgradeId; icon: string; name: string; desc: string }[] = [
  { id: "tank", icon: "⛽", name: "خزان الوقود", desc: "الوقود ينفد أبطأ بنسبة 7% لكل مستوى" },
  { id: "engine", icon: "🏎️", name: "المحرك", desc: "نقاط أكثر بنسبة 5% لكل مستوى" },
  { id: "power", icon: "🛡️", name: "الدرع والقوى", desc: "القوى الخاصة تدوم أطول 8% لكل مستوى" },
  { id: "control", icon: "🎯", name: "التحكم", desc: "تبديل المسار أسرع" },
];

export function defaultUpgrades(): UpgradeLevels {
  return { tank: 0, engine: 0, power: 0, control: 0 };
}

export function normalizeUpgrades(raw: unknown): UpgradeLevels {
  const base = defaultUpgrades();
  if (raw && typeof raw === "object") {
    for (const { id } of UPGRADES) {
      const value = Number((raw as Record<string, unknown>)[id]);
      if (Number.isFinite(value)) base[id] = Math.max(0, Math.min(MAX_LEVEL, Math.floor(value)));
    }
  }
  return base;
}

/** سعر المستوى التالي، أو null إذا بلغ الحد الأقصى. */
export function upgradePrice(level: number): number | null {
  return level >= MAX_LEVEL ? null : PRICES[Math.max(0, level)];
}

export function upgradeEffects(levels: Partial<UpgradeLevels> = {}) {
  const l = { ...defaultUpgrades(), ...levels };
  return {
    fuelDrain: 1 - 0.07 * l.tank,
    scoreMult: 1 + 0.05 * l.engine,
    powerMult: 1 + 0.08 * l.power,
    /** مدة انتقال المسار بالميلي ثانية */
    laneMs: Math.round(165 - 14 * l.control),
  };
}

/** يشتري مستوى واحدًا إن أمكن؛ يعيد المحفظة والمستويات الجديدة أو null. */
export function buyUpgrade(wallet: number, levels: UpgradeLevels, id: UpgradeId) {
  const price = upgradePrice(levels[id]);
  if (price === null || wallet < price) return null;
  return { wallet: wallet - price, levels: { ...levels, [id]: levels[id] + 1 } };
}
