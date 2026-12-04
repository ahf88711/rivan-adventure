// الحفظ المحلي: المحفظة، السيارات، أفضل نتيجة، والمهام اليومية.
import { defaultStats, normalizeStats, type LifetimeStats } from "./achievements.ts";
import { defaultUpgrades, normalizeUpgrades, type UpgradeLevels } from "./upgrades.ts";
import { dayKey, MISSION_POOL, pickDailyMissions, SKINS } from "./data.ts";

const KEY = "abu-alyaa-save-v1";
const LEGACY_BEST_KEY = "rivan-adventure-best";

export type DailyState = {
  day: string;
  missions: number[];
  progress: Record<string, number>;
  claimed: number[];
};

export type SaveData = {
  best: number;
  wallet: number;
  owned: string[];
  skin: string;
  muted: boolean;
  /** اهتزاز الجهاز. غائب في الحفظ القديم فيُعامل كـ true. */
  vibration: boolean;
  bestDistance: number;
  totalStars: number;
  daily: DailyState;
  /** مستويات تطوير السيارة (غائبة في الحفظ القديم) */
  upgrades: UpgradeLevels;
  /** إحصاءات العمر للإنجازات */
  stats: LifetimeStats;
  /** معرّفات الإنجازات المفتوحة */
  achievements: string[];
};

function freshDaily(): DailyState {
  const day = dayKey();
  return { day, missions: pickDailyMissions(day), progress: {}, claimed: [] };
}

export function defaultSave(): SaveData {
  return {
    best: 0,
    wallet: 0,
    owned: [SKINS[0].id],
    skin: SKINS[0].id,
    muted: false,
    vibration: true,
    bestDistance: 0,
    totalStars: 0,
    daily: freshDaily(),
    upgrades: defaultUpgrades(),
    stats: defaultStats(),
    achievements: [],
  };
}

export function loadSave(): SaveData {
  const base = defaultSave();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const merged: SaveData = { ...base, ...parsed, daily: parsed.daily ?? base.daily };
      merged.upgrades = normalizeUpgrades(parsed.upgrades);
      merged.stats = normalizeStats(parsed.stats);
      merged.achievements = Array.isArray(parsed.achievements) ? parsed.achievements.filter((x) => typeof x === "string") : [];
      if (!merged.owned.includes(SKINS[0].id)) merged.owned.unshift(SKINS[0].id);
      if (!SKINS.some((s) => s.id === merged.skin)) merged.skin = SKINS[0].id;
      if (typeof merged.vibration !== "boolean") merged.vibration = true;
      if (merged.daily.day !== dayKey()) merged.daily = freshDaily();
      merged.daily.missions = merged.daily.missions.filter((i) => i >= 0 && i < MISSION_POOL.length);
      return merged;
    }
    // ترحيل أفضل نتيجة من النسخة القديمة
    const legacy = Number.parseInt(window.localStorage.getItem(LEGACY_BEST_KEY) ?? "0", 10);
    if (Number.isFinite(legacy) && legacy > 0) base.best = legacy;
  } catch {
    /* تخزين غير متاح: نكمل بالقيم الافتراضية */
  }
  return base;
}

export function writeSave(data: SaveData) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
    window.localStorage.setItem(LEGACY_BEST_KEY, String(data.best));
  } catch {
    /* تجاهل */
  }
}
