// بيانات اللعبة: العوالم، القوى الخاصة، السيارات، والمهام اليومية.

export type Speed = "light" | "medium" | "fast";
export type Lane = 0 | 1 | 2;
export type PowerKind = "shield" | "magnet" | "nitro" | "slowmo";
export type EntityKind = "car" | "van" | "truck" | "coin" | "power" | "hazard" | "ramp" | "fuel" | "barrier" | "crate";
export type HazardKind = "oil" | "pothole" | "ice" | "puddle";

export type Entity = {
  id: number;
  row: number;
  lane: Lane;
  y: number;
  color: string;
  kind: EntityKind;
  power?: PowerKind;
  hazard?: HazardKind;
  /** إزاحة أفقية بالنسب المئوية (للمغناطيس). */
  dx?: number;
  /** موضع كسري للمسار (0..2) لحركة مبدّلي المسار. */
  x?: number;
  targetLane?: Lane;
  originLane?: Lane;
  /** زمن وميض الإشارة المتبقي قبل الانزلاق. */
  signal?: number;
  signalDir?: -1 | 1;
  /** تقدم الانزلاق بين المسارات 0..1. */
  slide?: number;
  touched?: boolean;
};

export const SPEEDS: Record<Speed, {
  label: string;
  hint: string;
  icon: string;
  travel: number;
  spawn: number;
  doubleChance: number;
  reward: number;
}> = {
  light: { label: "خفيف", hint: "للبداية الهادئة", icon: "🐢", travel: 25, spawn: 1.7, doubleChance: 0.2, reward: 1 },
  medium: { label: "متوسط", hint: "مرح وتحدٍ متوازن", icon: "🚙", travel: 32, spawn: 1.42, doubleChance: 0.34, reward: 1.25 },
  fast: { label: "سريع", hint: "للسائق الشجاع · نقاط أكثر", icon: "⚡", travel: 39, spawn: 1.2, doubleChance: 0.46, reward: 1.5 },
};

export type World = {
  id: string;
  name: string;
  icon: string;
  /** المسافة (بالمتر) التي يبدأ عندها العالم. */
  from: number;
  weather?: "rain" | "snow" | "sand" | "stars";
};

export const WORLDS: World[] = [
  { id: "meadow", name: "مروج الصباح", icon: "🌳", from: 0 },
  { id: "desert", name: "صحراء الظهيرة", icon: "🏜️", from: 600, weather: "sand" },
  { id: "city", name: "مدينة الليل", icon: "🌃", from: 1400, weather: "stars" },
  { id: "rain", name: "طريق المطر", icon: "🌧️", from: 2300, weather: "rain" },
  { id: "snow", name: "جبال الثلج", icon: "❄️", from: 3300, weather: "snow" },
];

export function worldIndexFor(distance: number) {
  let index = 0;
  WORLDS.forEach((world, i) => { if (distance >= world.from) index = i; });
  return index;
}

export const POWERS: Record<PowerKind, { name: string; icon: string; duration: number; color: string; hint: string }> = {
  shield: { name: "درع", icon: "🛡️", duration: 8, color: "#4fc3f7", hint: "يحميك من صدمة واحدة" },
  magnet: { name: "مغناطيس", icon: "🧲", duration: 9, color: "#ef5f62", hint: "يجذب النجوم من كل المسارات" },
  nitro: { name: "نيترو", icon: "🔥", duration: 4, color: "#ff8b42", hint: "سرعة خارقة واختراق السيارات ونقاط مضاعفة" },
  slowmo: { name: "تبطيء", icon: "⏳", duration: 6, color: "#8a66db", hint: "يبطّئ الطريق لتلتقط أنفاسك" },
};

export const POWER_KINDS = Object.keys(POWERS) as PowerKind[];

export type Skin = {
  id: string;
  name: string;
  color: string;
  price: number;
  pattern?: "stripe" | "flames" | "dots" | "checker";
};

export const SKINS: Skin[] = [
  { id: "sunny", name: "الصفراء الأصلية", color: "#ffc12e", price: 0 },
  { id: "ruby", name: "الياقوتة", color: "#ef4f5f", price: 30, pattern: "stripe" },
  { id: "ocean", name: "موج البحر", color: "#3d9be9", price: 60, pattern: "dots" },
  { id: "palm", name: "النخلة", color: "#35b56a", price: 100, pattern: "stripe" },
  { id: "violet", name: "البنفسجية", color: "#8a5be0", price: 150, pattern: "checker" },
  { id: "flame", name: "اللهب", color: "#ff7a2f", price: 220, pattern: "flames" },
  { id: "night", name: "الليلية", color: "#2c3e63", price: 300, pattern: "stripe" },
  { id: "gold", name: "الذهبية الملكية", color: "#e7b416", price: 450, pattern: "checker" },
];

export type MissionKind = "stars" | "distance" | "powers" | "world" | "runs" | "nearMiss" | "stunts" | "bosses" | "fuel";

export type MissionTemplate = {
  kind: MissionKind;
  target: number;
  reward: number;
  label: (target: number) => string;
};

export const MISSION_POOL: MissionTemplate[] = [
  { kind: "stars", target: 25, reward: 20, label: (t) => `اجمع ${t} نجمة اليوم` },
  { kind: "stars", target: 60, reward: 45, label: (t) => `اجمع ${t} نجمة اليوم` },
  { kind: "distance", target: 1500, reward: 25, label: (t) => `اقطع ${t} متر اليوم` },
  { kind: "distance", target: 4000, reward: 50, label: (t) => `اقطع ${t} متر اليوم` },
  { kind: "powers", target: 4, reward: 25, label: (t) => `التقط ${t} قوى خاصة` },
  { kind: "world", target: 2, reward: 35, label: () => "اوصل إلى «مدينة الليل»" },
  { kind: "world", target: 1, reward: 15, label: () => "اوصل إلى «صحراء الظهيرة»" },
  { kind: "runs", target: 3, reward: 15, label: (t) => `العب ${t} جولات` },
  { kind: "nearMiss", target: 10, reward: 30, label: (t) => `مرّ بجانب ${t} سيارات بفارق بسيط` },
  { kind: "stunts", target: 5, reward: 30, label: (t) => `نفّذ ${t} لفّات في الهواء` },
  { kind: "bosses", target: 1, reward: 40, label: () => "انجُ من مطاردة أو من الشاحنة العملاقة" },
  { kind: "fuel", target: 4, reward: 20, label: (t) => `اجمع ${t} علب وقود` },
];

export const CAR_COLORS = ["#ef5f62", "#4e9eea", "#8a66db", "#44b87a", "#ff8b42"];

/** رقم عشوائي ثابت لليوم (لاختيار المهام اليومية). */
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function pickDailyMissions(key: string) {
  let seed = 0;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = MISSION_POOL.map((m, i) => ({ m, i }));
  const picked: number[] = [];
  const usedKinds = new Set<MissionKind>();
  while (picked.length < 3 && pool.length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const index = seed % pool.length;
    const [{ m, i }] = pool.splice(index, 1);
    if (usedKinds.has(m.kind)) continue;
    usedKinds.add(m.kind);
    picked.push(i);
  }
  return picked;
}
