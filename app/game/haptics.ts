// اهتزاز قصير. يُتجاهل إن كان الجهاز أو الإعداد لا يدعمه.
export const HAPTIC = {
  star: 10,
  nearMiss: 25,
  hazard: 40,
  crash: [80, 40, 120],
  power: [20, 30, 20],
  jump: 18,
  land: 30,
  boost: [30, 20, 60],
  boss: [60, 60, 60, 60, 120],
} as const;

export function vibrate(pattern: number | readonly number[], enabled = true) {
  if (!enabled) return;
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
  } catch {
    /* بعض المتصفحات ترمي رغم وجود الدالة */
  }
}
