// الإنجازات: تقييم نقي على إحصاءات العمر وناتج الجولة.
import { SKINS } from "./data.ts";
import { MAX_LEVEL, type UpgradeLevels } from "./upgrades.ts";

export type LifetimeStats = {
  runs: number;
  stunts: number;
  perfectLandings: number;
  bosses: number;
  fuelPickups: number;
  nearMisses: number;
  bestCombo: number;
  bestWorld: number;
  boostsUsed: number;
  bestRunStunts: number;
  bestRunStars: number;
};

export type RunSummary = {
  stars: number;
  distance: number;
  bestCombo: number;
  stunts: number;
  perfectLandings: number;
  bosses: number;
  fuelPickups: number;
  nearMisses: number;
  world: number;
  boostsUsed: number;
};

export type AchievementContext = {
  stats: LifetimeStats;
  totalStars: number;
  bestDistance: number;
  owned: string[];
  upgrades: UpgradeLevels;
};

export type Achievement = {
  id: string;
  icon: string;
  title: string;
  desc: string;
  reward: number;
  target: number;
  progress: (c: AchievementContext) => number;
};

export function defaultStats(): LifetimeStats {
  return { runs: 0, stunts: 0, perfectLandings: 0, bosses: 0, fuelPickups: 0, nearMisses: 0, bestCombo: 0, bestWorld: 0, boostsUsed: 0, bestRunStunts: 0, bestRunStars: 0 };
}

export function normalizeStats(raw: unknown): LifetimeStats {
  const base = defaultStats();
  if (raw && typeof raw === "object") {
    for (const key of Object.keys(base) as (keyof LifetimeStats)[]) {
      const value = Number((raw as Record<string, unknown>)[key]);
      if (Number.isFinite(value) && value >= 0) base[key] = value;
    }
  }
  return base;
}

export function addRunToStats(stats: LifetimeStats, run: RunSummary): LifetimeStats {
  return {
    runs: stats.runs + 1,
    stunts: stats.stunts + run.stunts,
    perfectLandings: stats.perfectLandings + run.perfectLandings,
    bosses: stats.bosses + run.bosses,
    fuelPickups: stats.fuelPickups + run.fuelPickups,
    nearMisses: stats.nearMisses + run.nearMisses,
    bestCombo: Math.max(stats.bestCombo, run.bestCombo),
    bestWorld: Math.max(stats.bestWorld, run.world),
    boostsUsed: stats.boostsUsed + run.boostsUsed,
    bestRunStunts: Math.max(stats.bestRunStunts, run.stunts),
    bestRunStars: Math.max(stats.bestRunStars, run.stars),
  };
}

const maxedCount = (c: AchievementContext) => Object.values(c.upgrades).filter((v) => v >= MAX_LEVEL).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-run", icon: "🏁", title: "البداية", desc: "أنهِ أول جولة", reward: 5, target: 1, progress: (c) => c.stats.runs },
  { id: "runs-25", icon: "🔁", title: "سائق مداوم", desc: "العب 25 جولة", reward: 40, target: 25, progress: (c) => c.stats.runs },
  { id: "stars-100", icon: "⭐", title: "جامع النجوم", desc: "اجمع 100 نجمة إجمالًا", reward: 30, target: 100, progress: (c) => c.totalStars },
  { id: "stars-500", icon: "🌟", title: "ثروة من النجوم", desc: "اجمع 500 نجمة إجمالًا", reward: 80, target: 500, progress: (c) => c.totalStars },
  { id: "dist-2000", icon: "📍", title: "مسافر", desc: "اقطع 2000 متر في جولة", reward: 30, target: 2000, progress: (c) => c.bestDistance },
  { id: "dist-5000", icon: "🛣️", title: "رحّالة", desc: "اقطع 5000 متر في جولة", reward: 80, target: 5000, progress: (c) => c.bestDistance },
  { id: "combo-5", icon: "🔥", title: "كومبو ×5", desc: "بلغ مضاعف الكومبو ×5", reward: 25, target: 35, progress: (c) => c.stats.bestCombo },
  { id: "stunts-10", icon: "🌀", title: "بهلوان", desc: "نفّذ 10 لفّات في جولة واحدة", reward: 40, target: 10, progress: (c) => c.stats.bestRunStunts },
  { id: "perfect-5", icon: "🛬", title: "هبوط مثالي", desc: "5 هبوطات مثالية إجمالًا", reward: 30, target: 5, progress: (c) => c.stats.perfectLandings },
  { id: "boss-1", icon: "🚓", title: "نجوت!", desc: "انجُ من أول زعيم", reward: 30, target: 1, progress: (c) => c.stats.bosses },
  { id: "boss-10", icon: "🏆", title: "سيد الطريق", desc: "انجُ من 10 زعماء", reward: 90, target: 10, progress: (c) => c.stats.bosses },
  { id: "fuel-20", icon: "⛽", title: "صديق المحطات", desc: "اجمع 20 علبة وقود", reward: 25, target: 20, progress: (c) => c.stats.fuelPickups },
  { id: "boost-5", icon: "🚀", title: "انطلاق", desc: "استخدم التعزيز 5 مرات", reward: 30, target: 5, progress: (c) => c.stats.boostsUsed },
  { id: "world-snow", icon: "❄️", title: "جبال الثلج", desc: "اوصل إلى العالم الخامس", reward: 60, target: 4, progress: (c) => c.stats.bestWorld },
  { id: "cars-3", icon: "🚗", title: "هاوي سيارات", desc: "امتلك 3 سيارات", reward: 30, target: 3, progress: (c) => Math.min(c.owned.length, SKINS.length) },
  { id: "upgrade-max", icon: "🔧", title: "ميكانيكي", desc: "ارفع أي ترقية للمستوى 5", reward: 70, target: 1, progress: (c) => maxedCount(c) },
];

export function isUnlocked(a: Achievement, c: AchievementContext) {
  return a.progress(c) >= a.target;
}

/** الإنجازات التي تحققت الآن ولم تكن مفتوحة من قبل (تُفتح مرة واحدة فقط). */
export function newlyUnlocked(unlocked: string[], c: AchievementContext): Achievement[] {
  return ACHIEVEMENTS.filter((a) => !unlocked.includes(a.id) && isUnlocked(a, c));
}
