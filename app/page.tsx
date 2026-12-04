"use client";

import type { CSSProperties } from "react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { GameAudio } from "./game/audio";
import {
  CAR_COLORS,
  MISSION_POOL,
  POWER_KINDS,
  POWERS,
  SKINS,
  SPEEDS,
  WORLDS,
  worldIndexFor,
  type Entity,
  type Lane,
  type MissionKind,
  type PowerKind,
  type Skin,
  type Speed,
} from "./game/data";
import { loadSave, writeSave, type SaveData } from "./game/storage";

type Screen = "home" | "speed" | "garage" | "missions" | "playing" | "gameover";

const COIN_POINTS = 15;
const RAMP_SECONDS = 150;
const RAMP_MAX = 0.6;
const HIT_ZONE = { from: 70, to: 87 };
const NEAR_MISS_WINDOW = 0.45;

type Fx = { id: number; x: number; y: number; type: "spark" | "burst" | "text" | "ring"; text?: string; color?: string };

type RunResult = {
  score: number;
  stars: number;
  distance: number;
  world: number;
  newBest: boolean;
  completed: string[];
};

type PowerHud = { kind: PowerKind; ratio: number; left: number };

function Vehicle({
  color,
  player = false,
  kind = "car",
  pattern,
  className = "",
}: {
  color: string;
  player?: boolean;
  kind?: "car" | "van";
  pattern?: Skin["pattern"];
  className?: string;
}) {
  return (
    <div
      className={`vehicle-body ${player ? "rivan-car" : "traffic-car"} ${kind} ${pattern ? `pattern-${pattern}` : ""} ${className}`}
      style={{ "--car-color": color } as CSSProperties}
      aria-hidden="true"
    >
      {pattern && <span className="car-pattern" />}
      {player && <span className="car-star">★</span>}
      <span className="car-window" />
      <span className="car-bumper" />
      <span className="car-light light-a" />
      <span className="car-light light-b" />
      <span className="car-wheel wheel-a" />
      <span className="car-wheel wheel-b" />
    </div>
  );
}

function Cloud({ className }: { className: string }) {
  return <span className={`cloud ${className}`} aria-hidden="true" />;
}

function WalletChip({ wallet }: { wallet: number }) {
  return <span className="wallet-chip" aria-label={`رصيد النجوم ${wallet}`}>⭐ {wallet}</span>;
}

function HomeScreen({
  save,
  claimable,
  onStart,
  onGarage,
  onMissions,
}: {
  save: SaveData;
  claimable: number;
  onStart: () => void;
  onGarage: () => void;
  onMissions: () => void;
}) {
  const skin = SKINS.find((s) => s.id === save.skin) ?? SKINS[0];
  return (
    <section className="screen home-screen" aria-labelledby="game-title">
      <Cloud className="cloud-one" />
      <Cloud className="cloud-two" />
      <div className="sun" aria-hidden="true" />
      <div className="home-topbar">
        <WalletChip wallet={save.wallet} />
        <span className="best-chip">🏆 {save.best}</span>
      </div>
      <div className="eyebrow">رحلة عبر خمسة عوالم</div>
      <h1 id="game-title">لعبة <span>أبو علياء</span></h1>
      <p className="home-lead">تفادَ السيارات، اجمع النجوم، والتقط القوى الخاصة!</p>
      <div className="home-scene" aria-hidden="true">
        <span className="tree tree-a">♣</span>
        <span className="tree tree-b">♣</span>
        <div className="preview-road">
          <span className="preview-line line-a" />
          <span className="preview-line line-b" />
          <Vehicle color={skin.color} pattern={skin.pattern} player className="preview-car" />
        </div>
      </div>
      <button className="button primary-button" type="button" onClick={onStart}>
        <span>ابدأ</span><b aria-hidden="true">←</b>
      </button>
      <div className="home-actions">
        <button className="button menu-tile" type="button" onClick={onGarage}>
          <span aria-hidden="true">🚗</span> الكراج
        </button>
        <button className="button menu-tile" type="button" onClick={onMissions}>
          <span aria-hidden="true">📋</span> المهام
          {claimable > 0 && <b className="badge" aria-label={`${claimable} جوائز جاهزة`}>{claimable}</b>}
        </button>
      </div>
    </section>
  );
}

function SpeedScreen({
  selected,
  onSelect,
  onPlay,
  onBack,
}: {
  selected: Speed;
  onSelect: (speed: Speed) => void;
  onPlay: () => void;
  onBack: () => void;
}) {
  return (
    <section className="screen speed-screen" aria-labelledby="speed-title">
      <Cloud className="speed-cloud" />
      <button className="round-button back-button" type="button" onClick={onBack} aria-label="العودة إلى القائمة">↩</button>
      <div className="speed-flag" aria-hidden="true">🏁</div>
      <h2 id="speed-title">اختر السرعة</h2>
      <p>السرعة الأعلى تعطيك نقاطًا أكثر</p>
      <div className="speed-list" role="radiogroup" aria-label="سرعة اللعبة">
        {(Object.keys(SPEEDS) as Speed[]).map((speed) => {
          const option = SPEEDS[speed];
          const isSelected = selected === speed;
          return (
            <button
              className={`speed-option speed-${speed}`}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-selected={isSelected}
              key={speed}
              onClick={() => onSelect(speed)}
            >
              <span className="speed-icon" aria-hidden="true">{option.icon}</span>
              <span className="speed-copy"><strong>{option.label}</strong><small>{option.hint}</small></span>
              <span className="speed-check" aria-hidden="true">✓</span>
            </button>
          );
        })}
      </div>
      <div className="power-legend" aria-label="القوى الخاصة">
        {POWER_KINDS.map((kind) => (
          <span key={kind} className="legend-item"><b aria-hidden="true">{POWERS[kind].icon}</b>{POWERS[kind].name}</span>
        ))}
      </div>
      <button className="button primary-button play-button" type="button" onClick={onPlay}>
        ابدأ اللعب <span aria-hidden="true">🚗</span>
      </button>
    </section>
  );
}

function GarageScreen({
  save,
  onBuy,
  onSelect,
  onBack,
}: {
  save: SaveData;
  onBuy: (skin: Skin) => void;
  onSelect: (skin: Skin) => void;
  onBack: () => void;
}) {
  return (
    <section className="screen garage-screen" aria-labelledby="garage-title">
      <button className="round-button back-button" type="button" onClick={onBack} aria-label="العودة إلى القائمة">↩</button>
      <h2 id="garage-title">🚗 الكراج</h2>
      <p className="garage-lead">اجمع النجوم في الطريق واشترِ بها سيارات جديدة</p>
      <WalletChip wallet={save.wallet} />
      <div className="garage-grid">
        {SKINS.map((skin) => {
          const owned = save.owned.includes(skin.id);
          const selected = save.skin === skin.id;
          const affordable = save.wallet >= skin.price;
          return (
            <div className={`garage-card ${selected ? "is-selected" : ""}`} key={skin.id} data-skin={skin.id}>
              <div className="garage-car"><Vehicle color={skin.color} pattern={skin.pattern} player /></div>
              <strong>{skin.name}</strong>
              {selected ? (
                <span className="garage-tag">✓ مختارة</span>
              ) : owned ? (
                <button type="button" className="button garage-button" onClick={() => onSelect(skin)}>اختيار</button>
              ) : (
                <button
                  type="button"
                  className="button garage-button buy"
                  disabled={!affordable}
                  onClick={() => onBuy(skin)}
                  aria-label={`شراء ${skin.name} بـ ${skin.price} نجمة`}
                >
                  ⭐ {skin.price}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function missionProgress(save: SaveData, kind: MissionKind) {
  return save.daily.progress[kind] ?? 0;
}

function MissionsScreen({
  save,
  onClaim,
  onBack,
}: {
  save: SaveData;
  onClaim: (index: number) => void;
  onBack: () => void;
}) {
  return (
    <section className="screen missions-screen" aria-labelledby="missions-title">
      <button className="round-button back-button" type="button" onClick={onBack} aria-label="العودة إلى القائمة">↩</button>
      <h2 id="missions-title">📋 مهام اليوم</h2>
      <p className="garage-lead">تتجدد المهام كل يوم — أكملها واربح نجومًا</p>
      <WalletChip wallet={save.wallet} />
      <ul className="mission-list">
        {save.daily.missions.map((index) => {
          const mission = MISSION_POOL[index];
          const progress = Math.min(missionProgress(save, mission.kind), mission.target);
          const done = progress >= mission.target;
          const claimed = save.daily.claimed.includes(index);
          return (
            <li className={`mission-card ${done ? "is-done" : ""}`} key={index}>
              <div className="mission-copy">
                <strong>{mission.label(mission.target)}</strong>
                <div className="mission-bar" aria-hidden="true"><i style={{ width: `${(progress / mission.target) * 100}%` }} /></div>
                <small>{mission.kind === "world" ? (done ? "تم" : "لم تصل بعد") : `${Math.floor(progress)} / ${mission.target}`}</small>
              </div>
              {claimed ? (
                <span className="garage-tag">✓ استلمت</span>
              ) : (
                <button type="button" className="button garage-button buy" disabled={!done} onClick={() => onClaim(index)}>
                  ⭐ {mission.reward}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="world-legend">
        <h3>العوالم</h3>
        <ol>
          {WORLDS.map((world) => (
            <li key={world.id} className={save.bestDistance >= world.from ? "is-unlocked" : ""}>
              <span aria-hidden="true">{world.icon}</span> {world.name}
              <small>{world.from === 0 ? "البداية" : `${world.from} م`}</small>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const GameRoad = memo(function GameRoad({
  roadRef,
  lane,
  entities,
  shielded,
  nitro,
  skin,
  fx,
  onFxDone,
  register,
}: {
  roadRef: React.RefObject<HTMLDivElement | null>;
  lane: Lane;
  entities: Entity[];
  shielded: boolean;
  nitro: boolean;
  skin: Skin;
  fx: Fx[];
  onFxDone: (id: number) => void;
  register: (id: number, element: HTMLDivElement | null) => void;
}) {
  return (
    <>
      <div className="grass-pattern grass-left" aria-hidden="true"><i /><i /><i /></div>
      <div className="grass-pattern grass-right" aria-hidden="true"><i /><i /><i /></div>
      <div className="road" ref={roadRef} data-testid="three-lane-road">
        <span className="curb curb-left" />
        <span className="curb curb-right" />
        <span className="lane-divider divider-one" />
        <span className="lane-divider divider-two" />
        {entities.map((entity) => (
          <div
            className={`road-vehicle obstacle kind-${entity.kind}`}
            data-lane={entity.lane}
            data-row={entity.row}
            data-kind={entity.kind}
            data-power={entity.power}
            key={entity.id}
            ref={(element) => register(entity.id, element)}
            style={{ left: `${(entity.lane + 0.5) * 33.333}%`, top: 0 }}
          >
            {entity.kind === "coin" && <span className="star-coin" aria-hidden="true">★</span>}
            {entity.kind === "power" && entity.power && (
              <span className="power-bubble" style={{ "--power-color": POWERS[entity.power].color } as CSSProperties} aria-hidden="true">
                {POWERS[entity.power].icon}
              </span>
            )}
            {(entity.kind === "car" || entity.kind === "van") && <Vehicle color={entity.color} kind={entity.kind} />}
          </div>
        ))}
        <div
          className={`road-vehicle player-vehicle ${shielded ? "has-shield" : ""} ${nitro ? "has-nitro" : ""}`}
          data-lane={lane}
          data-testid="player-car"
          style={{ left: `${(lane + 0.5) * 33.333}%` }}
        >
          <span className="nitro-flame" aria-hidden="true" />
          <span className="dust dust-a" aria-hidden="true" />
          <span className="dust dust-b" aria-hidden="true" />
          <Vehicle color={skin.color} pattern={skin.pattern} player />
          <span className="shield-bubble" aria-hidden="true" />
        </div>
        {fx.map((item) => (
          <span
            key={item.id}
            className={`fx fx-${item.type}`}
            style={{ left: `${item.x}%`, top: `${item.y}%`, "--fx-color": item.color ?? "#ffd23f" } as CSSProperties}
            onAnimationEnd={() => onFxDone(item.id)}
            dir={item.text && !/[\u0600-\u06FF]/.test(item.text) ? "ltr" : undefined}
            aria-hidden="true"
          >
            {item.type === "text" ? item.text : item.type === "spark" || item.type === "burst" ? <><i /><i /><i /><i /><i /><i /></> : null}
          </span>
        ))}
      </div>
    </>
  );
});

function Controls({ onMove, disabled }: { onMove: (direction: -1 | 1) => void; disabled: boolean }) {
  const handleKey = (direction: -1 | 1) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onMove(direction);
    }
  };

  return (
    <div className="controls" dir="ltr" aria-label="أزرار تحريك السيارة">
      <button
        type="button"
        className="control-button control-left"
        aria-label="تحريك السيارة إلى اليسار"
        disabled={disabled}
        onPointerDown={(event) => { event.preventDefault(); onMove(-1); }}
        onKeyDown={handleKey(-1)}
      >
        <span aria-hidden="true">‹</span><strong>يسار</strong>
      </button>
      <button
        type="button"
        className="control-button control-right"
        aria-label="تحريك السيارة إلى اليمين"
        disabled={disabled}
        onPointerDown={(event) => { event.preventDefault(); onMove(1); }}
        onKeyDown={handleKey(1)}
      >
        <strong>يمين</strong><span aria-hidden="true">›</span>
      </button>
    </div>
  );
}

function createRun() {
  return {
    elapsed: 0,
    distance: 0,
    roadShift: 0,
    score: 0,
    stars: 0,
    powersTaken: 0,
    nearMisses: 0,
    spawn: 0.75,
    nextRow: 1,
    world: 0,
    invulnerable: 0,
    hudTimer: 0,
    lastLaneChange: { from: 1 as Lane, at: -10 },
    powers: { shield: 0, magnet: 0, nitro: 0, slowmo: 0 } as Record<PowerKind, number>,
    passed: new Set<number>(),
    nearChecked: new Set<number>(),
  };
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [save, setSave] = useState<SaveData>(() => (typeof window === "undefined" ? loadSaveFallback() : loadSave()));
  const [selectedSpeed, setSelectedSpeed] = useState<Speed>("medium");
  const [lane, setLane] = useState<Lane>(1);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [score, setScore] = useState(0);
  const [runStars, setRunStars] = useState(0);
  const [distance, setDistance] = useState(0);
  const [worldIndex, setWorldIndex] = useState(0);
  const [banner, setBanner] = useState<{ key: number; text: string } | null>(null);
  const [powerHud, setPowerHud] = useState<PowerHud[]>([]);
  const [crashed, setCrashed] = useState(false);
  const [shake, setShake] = useState(0);
  const [paused, setPaused] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [fx, setFx] = useState<Fx[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);

  const [audio] = useState(() => new GameAudio());

  const saveRef = useRef(save);
  const roadRef = useRef<HTMLDivElement>(null);
  const laneRef = useRef<Lane>(1);
  const entitiesRef = useRef<Entity[]>([]);
  const runRef = useRef(createRun());
  const crashedRef = useRef(false);
  const pausedRef = useRef(false);
  const frameRef = useRef(0);
  const nextIdRef = useRef(1);
  const fxIdRef = useRef(1);
  const elementsRef = useRef(new Map<number, HTMLDivElement>());
  const roadHeightRef = useRef(0);
  const gameOverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateSave = useCallback((mutate: (draft: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = mutate(prev);
      saveRef.current = next;
      writeSave(next);
      return next;
    });
  }, []);

  useEffect(() => {
    audio.setMuted(saveRef.current.muted);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
    }
    // فتح الصوت على iOS عند أول لمسة
    const unlock = () => { audio.unlock().catch(() => undefined); };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [audio]);

  const addFx = useCallback((items: Omit<Fx, "id">[]) => {
    setFx((prev) => [...prev.slice(-14), ...items.map((item) => ({ ...item, id: fxIdRef.current++ }))]);
  }, []);

  const removeFx = useCallback((id: number) => {
    setFx((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const placeElement = useCallback((entity: Entity, element: HTMLDivElement) => {
    element.style.transform = `translate3d(-50%, ${(entity.y / 100) * roadHeightRef.current}px, 0) translateY(-50%)`;
  }, []);

  const register = useCallback((id: number, element: HTMLDivElement | null) => {
    if (!element) {
      elementsRef.current.delete(id);
      return;
    }
    elementsRef.current.set(id, element);
    const entity = entitiesRef.current.find((item) => item.id === id);
    if (entity) {
      if (!roadHeightRef.current) roadHeightRef.current = element.parentElement?.clientHeight ?? 0;
      placeElement(entity, element);
    }
  }, [placeElement]);

  const pause = useCallback(() => {
    if (pausedRef.current || crashedRef.current) return;
    pausedRef.current = true;
    setPaused(true);
    setCountdown(0);
    audio.pauseEngine(true);
  }, [audio]);

  const resume = useCallback(() => {
    if (!pausedRef.current) return;
    audio.unlock().catch(() => undefined);
    audio.click();
    setPaused(false);
    setCountdown(3);
  }, [audio]);

  // أداة اختبار في وضع التطوير فقط (لا تدخل في نسخة الإنتاج)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as typeof window & { __abuAlyaa?: unknown }).__abuAlyaa = {
      setDistance: (meters: number) => { runRef.current.distance = meters; },
      givePower: (kind: PowerKind) => { runRef.current.powers[kind] = POWERS[kind].duration; },
      addWallet: (amount: number) => updateSave((draft) => ({ ...draft, wallet: draft.wallet + amount })),
    };
  }, [updateSave]);

  // عدّ تنازلي قصير قبل المتابعة حتى لا يُفاجأ اللاعب
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => {
      if (countdown === 1) {
        pausedRef.current = false;
        audio.pauseEngine(false);
      }
      setCountdown(countdown - 1);
    }, 550);
    return () => clearTimeout(timer);
  }, [audio, countdown]);

  // إيقاف تلقائي عند الخروج من التطبيق أو تغيير التبويب
  useEffect(() => {
    if (screen !== "playing") return;
    const onHide = () => { if (document.visibilityState === "hidden") pause(); };
    const onPageHide = () => pause();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("blur", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("blur", onPageHide);
    };
  }, [pause, screen]);

  const finishGame = useCallback(() => {
    if (crashedRef.current) return;
    crashedRef.current = true;
    const run = runRef.current;
    setCrashed(true);
    setShake((s) => s + 1);
    audio.stopEngine();
    audio.crash();
    const finalScore = Math.floor(run.score);
    const prev = saveRef.current;
    const newBest = finalScore > prev.best && finalScore > 0;

    // تحديث المهام اليومية
    const progress = { ...prev.daily.progress };
    const bump = (kind: MissionKind, value: number, max = false) => {
      progress[kind] = max ? Math.max(progress[kind] ?? 0, value) : (progress[kind] ?? 0) + value;
    };
    bump("stars", run.stars);
    bump("distance", Math.floor(run.distance));
    bump("powers", run.powersTaken);
    bump("runs", 1);
    bump("nearMiss", run.nearMisses);
    bump("world", run.world, true);
    const completed = prev.daily.missions
      .filter((index) => {
        const m = MISSION_POOL[index];
        return (prev.daily.progress[m.kind] ?? 0) < m.target && (progress[m.kind] ?? 0) >= m.target;
      })
      .map((index) => MISSION_POOL[index].label(MISSION_POOL[index].target));

    updateSave((draft) => ({
      ...draft,
      best: Math.max(draft.best, finalScore),
      wallet: draft.wallet + run.stars,
      totalStars: draft.totalStars + run.stars,
      bestDistance: Math.max(draft.bestDistance, Math.floor(run.distance)),
      daily: { ...draft.daily, progress },
    }));

    setResult({ score: finalScore, stars: run.stars, distance: Math.floor(run.distance), world: run.world, newBest, completed });
    gameOverTimerRef.current = setTimeout(() => {
      setScore(finalScore);
      setScreen("gameover");
    }, 700);
  }, [audio, updateSave]);

  const startGame = useCallback(async () => {
    if (gameOverTimerRef.current) clearTimeout(gameOverTimerRef.current);
    await audio.unlock();
    laneRef.current = 1;
    entitiesRef.current = [];
    runRef.current = createRun();
    crashedRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setCountdown(0);
    setLane(1);
    setEntities([]);
    setScore(0);
    setRunStars(0);
    setDistance(0);
    setWorldIndex(0);
    setPowerHud([]);
    setFx([]);
    setBanner({ key: Date.now(), text: `${WORLDS[0].icon} ${WORLDS[0].name}` });
    setCrashed(false);
    setResult(null);
    setScreen("playing");
    audio.click();
    audio.startEngine();
  }, [audio]);

  const move = useCallback((direction: -1 | 1) => {
    if (screen !== "playing" || crashedRef.current || pausedRef.current) return;
    const target = Math.max(0, Math.min(2, laneRef.current + direction)) as Lane;
    if (target === laneRef.current) {
      audio.bump();
      return;
    }
    runRef.current.lastLaneChange = { from: laneRef.current, at: runRef.current.elapsed };
    laneRef.current = target;
    setLane(target);
    audio.swoosh();
  }, [audio, screen]);

  useEffect(() => {
    if (screen !== "playing") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      } else if (event.key === "Escape" || event.key === "p" || event.key === "P") {
        event.preventDefault();
        if (pausedRef.current) resume(); else pause();
      }
    };
    window.addEventListener("keydown", onKeyDown, { passive: false });
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [move, pause, resume, screen]);

  // حلقة اللعب: تتوقف تمامًا عند الإيقاف المؤقت، وتبدأ بتوقيت جديد عند المتابعة (بدون قفزة)
  const running = screen === "playing" && !paused && countdown === 0;
  useEffect(() => {
    if (!running) return;
    const config = SPEEDS[selectedSpeed];
    let lastTime = performance.now();

    const measure = () => {
      roadHeightRef.current = roadRef.current?.clientHeight ?? 0;
      for (const entity of entitiesRef.current) {
        const element = elementsRef.current.get(entity.id);
        if (element) placeElement(entity, element);
      }
    };
    measure();
    window.addEventListener("resize", measure);

    const frame = (now: number) => {
      if (crashedRef.current || pausedRef.current) return;
      const run = runRef.current;
      const delta = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;
      run.elapsed += delta;

      for (const kind of POWER_KINDS) {
        if (run.powers[kind] > 0) run.powers[kind] = Math.max(0, run.powers[kind] - (kind === "shield" ? 0 : delta));
      }
      if (run.invulnerable > 0) run.invulnerable -= delta;

      const ramp = 1 + Math.min(run.elapsed / RAMP_SECONDS, 1) * RAMP_MAX;
      const nitro = run.powers.nitro > 0;
      const slow = run.powers.slowmo > 0;
      const speedFactor = (nitro ? 1.75 : 1) * (slow ? 0.55 : 1);
      const travel = config.travel * ramp * speedFactor;

      run.roadShift = (run.roadShift + delta * travel * 7) % 88;
      roadRef.current?.style.setProperty("--road-shift", `${run.roadShift}px`);

      run.distance += travel * delta * 0.8;
      run.score += delta * 10 * ramp * config.reward * (nitro ? 2 : 1);
      run.spawn -= delta * (slow ? 0.6 : 1) * (nitro ? 1.4 : 1);

      const list = entitiesRef.current;
      let structureChanged = false;
      for (const entity of list) entity.y += travel * delta;

      if (run.spawn <= 0) {
        const lanes: Lane[] = [0, 1, 2];
        for (let index = lanes.length - 1; index > 0; index -= 1) {
          const randomIndex = Math.floor(Math.random() * (index + 1));
          [lanes[index], lanes[randomIndex]] = [lanes[randomIndex], lanes[index]];
        }
        const count = Math.random() < Math.min(config.doubleChance * ramp, 0.62) ? 2 : 1;
        const row = run.nextRow++;
        lanes.slice(0, count).forEach((carLane, index) => {
          list.push({
            id: nextIdRef.current++,
            row,
            lane: carLane,
            y: -18 - index * 0.8,
            color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
            kind: Math.random() < 0.22 ? "van" : "car",
          });
        });
        const freeLanes = lanes.slice(count);
        const hasPowerOnRoad = list.some((e) => e.kind === "power");
        const anyPowerActive = POWER_KINDS.some((k) => run.powers[k] > 0);
        if (!hasPowerOnRoad && !anyPowerActive && run.elapsed > 6 && Math.random() < 0.16) {
          const power = POWER_KINDS[Math.floor(Math.random() * POWER_KINDS.length)];
          list.push({ id: nextIdRef.current++, row: -1, lane: freeLanes[0], y: -34, color: POWERS[power].color, kind: "power", power });
        } else if (Math.random() < 0.6) {
          // سلسلة نجوم أحيانًا
          const trail = Math.random() < 0.35 ? 3 : 1;
          for (let i = 0; i < trail; i += 1) {
            list.push({ id: nextIdRef.current++, row: -1, lane: freeLanes[0], y: -30 - i * 10, color: "#ffd23f", kind: "coin" });
          }
        }
        structureChanged = true;
        run.spawn = (config.spawn / ramp) * (0.9 + Math.random() * 0.22);
      }

      const playerLane = laneRef.current;
      const playerX = (playerLane + 0.5) * 33.333;
      for (const entity of list) {
        if (entity.y > 500) continue;
        const inZone = entity.y > HIT_ZONE.from && entity.y < HIT_ZONE.to;
        const hitting = entity.lane === playerLane && inZone;

        if (entity.kind === "coin") {
          if (run.powers.magnet > 0 && entity.y > 18 && entity.y < HIT_ZONE.to && entity.lane !== playerLane) {
            entity.lane = playerLane;
            structureChanged = true;
          }
          if (hitting) {
            entity.y = 999;
            run.stars += 1;
            run.score += COIN_POINTS;
            setRunStars(run.stars);
            audio.star();
            addFx([{ x: playerX, y: 74, type: "burst", color: "#ffd23f" }, { x: playerX, y: 64, type: "text", text: `+${COIN_POINTS}` }]);
            structureChanged = true;
          }
          continue;
        }

        if (entity.kind === "power") {
          if (hitting && entity.power) {
            const power = entity.power;
            entity.y = 999;
            run.powers[power] = POWERS[power].duration;
            run.powersTaken += 1;
            if (power === "nitro") audio.nitro(); else audio.power();
            addFx([{ x: playerX, y: 78, type: "ring", color: POWERS[power].color }, { x: playerX, y: 62, type: "text", text: `${POWERS[power].icon} ${POWERS[power].name}` }]);
            structureChanged = true;
          }
          continue;
        }

        // سيارات
        if (hitting) {
          if (nitro) {
            entity.y = 999;
            run.score += 10;
            audio.shieldBreak();
            addFx([{ x: playerX, y: 70, type: "spark", color: "#ff8b42" }, { x: playerX, y: 60, type: "text", text: "💥 +10" }]);
            structureChanged = true;
            continue;
          }
          if (run.invulnerable > 0) continue;
          if (run.powers.shield > 0) {
            run.powers.shield = 0;
            run.invulnerable = 0.8;
            entity.y = 999;
            audio.shieldBreak();
            setShake((s) => s + 1);
            addFx([{ x: playerX, y: 72, type: "spark", color: "#4fc3f7" }, { x: playerX, y: 60, type: "text", text: "🛡️ نجوت!" }]);
            structureChanged = true;
            continue;
          }
          for (const item of list) {
            const element = elementsRef.current.get(item.id);
            if (element) placeElement(item, element);
          }
          addFx([{ x: playerX, y: 76, type: "spark", color: "#ff5a3c" }]);
          finishGame();
          return;
        }

        // مرور قريب: بدّلت المسار قبل لحظات والسيارة دخلت مسارك القديم
        if (inZone && !run.nearChecked.has(entity.id)) {
          run.nearChecked.add(entity.id);
          const change = run.lastLaneChange;
          if (entity.lane === change.from && run.elapsed - change.at < NEAR_MISS_WINDOW) {
            run.nearMisses += 1;
            run.score += 5;
            audio.nearMiss();
            addFx([{ x: (entity.lane + 0.5) * 33.333, y: 66, type: "text", text: "قريب! +5", color: "#ffffff" }]);
          }
        }

        if (entity.y > 92 && !run.passed.has(entity.row)) {
          run.passed.add(entity.row);
          run.score += 8;
          audio.pass();
        }
      }

      for (const entity of list) {
        const element = elementsRef.current.get(entity.id);
        if (element) placeElement(entity, element);
      }

      if (list.some((entity) => entity.y >= 119)) {
        entitiesRef.current = list.filter((entity) => entity.y < 119);
        structureChanged = true;
      }
      if (structureChanged) setEntities([...entitiesRef.current]);

      // تحديث واجهة HUD عشر مرات في الثانية فقط
      run.hudTimer -= delta;
      if (run.hudTimer <= 0) {
        run.hudTimer = 0.1;
        setScore(Math.floor(run.score));
        setDistance(Math.floor(run.distance));
        setPowerHud(POWER_KINDS.filter((k) => run.powers[k] > 0).map((k) => ({
          kind: k,
          ratio: k === "shield" ? 1 : run.powers[k] / POWERS[k].duration,
          left: Math.ceil(run.powers[k]),
        })));
        audio.setEngineSpeed(ramp * speedFactor, nitro);
        const nextWorld = worldIndexFor(run.distance);
        if (nextWorld !== run.world) {
          run.world = nextWorld;
          setWorldIndex(nextWorld);
          setBanner({ key: Date.now(), text: `${WORLDS[nextWorld].icon} ${WORLDS[nextWorld].name}` });
          audio.fanfare();
        }
      }
      frameRef.current = requestAnimationFrame(frame);
    };

    frameRef.current = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener("resize", measure);
    };
  }, [addFx, audio, finishGame, placeElement, running, selectedSpeed]);

  useEffect(() => () => {
    cancelAnimationFrame(frameRef.current);
    if (gameOverTimerRef.current) clearTimeout(gameOverTimerRef.current);
    audio.close();
  }, [audio]);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 2200);
    return () => clearTimeout(timer);
  }, [banner]);

  const toggleSound = async () => {
    const nextMuted = !saveRef.current.muted;
    updateSave((draft) => ({ ...draft, muted: nextMuted }));
    audio.setMuted(nextMuted);
    if (!nextMuted) {
      await audio.unlock();
      audio.click();
    }
  };

  const goHome = () => {
    audio.stopEngine();
    crashedRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setCountdown(0);
    setCrashed(false);
    setScreen("home");
  };

  const buySkin = (skin: Skin) => {
    if (saveRef.current.wallet < skin.price || saveRef.current.owned.includes(skin.id)) return;
    audio.coinSpend();
    updateSave((draft) => ({ ...draft, wallet: draft.wallet - skin.price, owned: [...draft.owned, skin.id], skin: skin.id }));
  };

  const selectSkin = (skin: Skin) => {
    audio.click();
    updateSave((draft) => ({ ...draft, skin: skin.id }));
  };

  const claimMission = (index: number) => {
    const mission = MISSION_POOL[index];
    const current = saveRef.current;
    if (current.daily.claimed.includes(index) || (current.daily.progress[mission.kind] ?? 0) < mission.target) return;
    audio.coinSpend();
    updateSave((draft) => ({
      ...draft,
      wallet: draft.wallet + mission.reward,
      daily: { ...draft.daily, claimed: [...draft.daily.claimed, index] },
    }));
  };

  const claimable = save.daily.missions.filter((index) => {
    const m = MISSION_POOL[index];
    return !save.daily.claimed.includes(index) && (save.daily.progress[m.kind] ?? 0) >= m.target;
  }).length;

  const skin = SKINS.find((s) => s.id === save.skin) ?? SKINS[0];
  const world = WORLDS[worldIndex];
  const nextWorld = WORLDS[worldIndex + 1];
  const worldProgress = nextWorld ? (distance - world.from) / (nextWorld.from - world.from) : 1;
  const shielded = powerHud.some((p) => p.kind === "shield");
  const nitroOn = powerHud.some((p) => p.kind === "nitro");

  return (
    <main className={`game-shell screen-${screen}`} dir="rtl">
      {screen === "home" && (
        <HomeScreen
          save={save}
          claimable={claimable}
          onStart={() => { audio.unlock().catch(() => undefined); audio.click(); setScreen("speed"); }}
          onGarage={() => { audio.click(); setScreen("garage"); }}
          onMissions={() => { audio.click(); setScreen("missions"); }}
        />
      )}
      {screen === "speed" && (
        <SpeedScreen
          selected={selectedSpeed}
          onSelect={(speed) => { audio.click(); setSelectedSpeed(speed); }}
          onPlay={startGame}
          onBack={() => setScreen("home")}
        />
      )}
      {screen === "garage" && <GarageScreen save={save} onBuy={buySkin} onSelect={selectSkin} onBack={() => setScreen("home")} />}
      {screen === "missions" && <MissionsScreen save={save} onClaim={claimMission} onBack={() => setScreen("home")} />}
      {screen === "playing" && (
        <section
          className={`screen play-screen world-${world.id} ${paused || countdown > 0 ? "is-paused" : ""}`}
          aria-label="طريق لعبة أبو علياء"
          data-world={world.id}
        >
          <header className="game-hud">
            <button
              className="round-button pause-button"
              type="button"
              onClick={() => (paused ? resume() : pause())}
              aria-label={paused ? "متابعة اللعب" : "إيقاف مؤقت"}
              disabled={crashed}
              data-testid="pause-button"
            >
              {paused ? "▶" : "⏸"}
            </button>
            <div className="score-pill">
              <strong>النقاط: <span data-testid="score">{score}</span></strong>
              <small>⭐ {runStars} · 📍 {distance} م · 🏆 {save.best}</small>
            </div>
            <button className="round-button sound-button" type="button" onClick={toggleSound} aria-label={save.muted ? "تشغيل الصوت" : "كتم الصوت"}>
              {save.muted ? "🔇" : "🔊"}
            </button>
          </header>
          <div
            className={`game-board ${crashed ? "is-crashed" : ""} ${shake % 2 ? "shake-a" : shake ? "shake-b" : ""}`}
            data-testid="game-board"
          >
            <div className={`weather weather-${world.weather ?? "none"}`} aria-hidden="true" />
            <GameRoad
              roadRef={roadRef}
              lane={lane}
              entities={entities}
              shielded={shielded}
              nitro={nitroOn}
              skin={skin}
              fx={fx}
              onFxDone={removeFx}
              register={register}
            />
            <div className="world-strip" aria-label={`العالم الحالي: ${world.name}`}>
              <span>{world.icon} {world.name}</span>
              {nextWorld && <span className="world-next"><i style={{ width: `${Math.max(0, Math.min(1, worldProgress)) * 100}%` }} />{nextWorld.icon}</span>}
              <span className="level-pill">{SPEEDS[selectedSpeed].label}</span>
            </div>
            {powerHud.length > 0 && (
              <div className="power-hud" aria-label="القوى النشطة">
                {powerHud.map((p) => (
                  <span className="power-chip" key={p.kind} style={{ "--power-color": POWERS[p.kind].color } as CSSProperties} data-power={p.kind}>
                    <b aria-hidden="true">{POWERS[p.kind].icon}</b>
                    <span>{POWERS[p.kind].name}</span>
                    {p.kind !== "shield" && <em>{p.left}ث</em>}
                    <i style={{ width: `${p.ratio * 100}%` }} />
                  </span>
                ))}
              </div>
            )}
            {banner && <div className="world-banner" key={banner.key}>{banner.text}</div>}
            {countdown > 0 && <div className="countdown" key={countdown} aria-live="assertive">{countdown}</div>}
          </div>
          <Controls onMove={move} disabled={crashed || paused} />
          {paused && (
            <div className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
              <div className="pause-card">
                <div className="pause-icon" aria-hidden="true">⏸</div>
                <h2 id="pause-title">استراحة قصيرة</h2>
                <p>📍 {distance} م · ⭐ {runStars} · النقاط {score}</p>
                <button className="button primary-button" type="button" onClick={resume} data-testid="resume-button">▶ متابعة</button>
                <button className="button secondary-button" type="button" onClick={startGame}>↻ إعادة</button>
                <button className="button secondary-button" type="button" onClick={goHome}>🏠 القائمة</button>
                <button className="button sound-row" type="button" onClick={toggleSound}>
                  {save.muted ? "🔇 الصوت مغلق" : "🔊 الصوت يعمل"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      {screen === "gameover" && (
        <section className="screen gameover-screen" aria-labelledby="crash-title">
          <Cloud className="gameover-cloud" />
          <div className="crash-bubble" aria-hidden="true">💥</div>
          <h2 id="crash-title">اصطدمت السيارة!</h2>
          <p>{result?.newBest ? "🎉 رقم قياسي جديد!" : "حاول مرة أخرى"}</p>
          <div className="final-score-card">
            <span>النقاط</span><strong>{score}</strong>
            <div className="final-stats">
              <small>⭐ {result?.stars ?? 0} نجمة</small>
              <small>📍 {result?.distance ?? 0} م</small>
              <small>{WORLDS[result?.world ?? 0].icon} {WORLDS[result?.world ?? 0].name}</small>
            </div>
            <small>🏆 أفضل نتيجة: {save.best} · رصيدك ⭐ {save.wallet}</small>
          </div>
          {result && result.completed.length > 0 && (
            <div className="completed-missions">
              {result.completed.map((label) => <span key={label}>✅ {label}</span>)}
            </div>
          )}
          <button className="button primary-button" type="button" onClick={startGame}>إعادة اللعب <span aria-hidden="true">↻</span></button>
          <div className="home-actions">
            <button className="button menu-tile" type="button" onClick={() => setScreen("garage")}>🚗 الكراج</button>
            <button className="button menu-tile" type="button" onClick={goHome}>🏠 القائمة</button>
          </div>
        </section>
      )}
    </main>
  );
}

function loadSaveFallback(): SaveData {
  return {
    best: 0,
    wallet: 0,
    owned: [SKINS[0].id],
    skin: SKINS[0].id,
    muted: false,
    bestDistance: 0,
    totalStars: 0,
    daily: { day: "", missions: [], progress: {}, claimed: [] },
  };
}
