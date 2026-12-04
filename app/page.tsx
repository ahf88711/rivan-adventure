"use client";

import type { CSSProperties } from "react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { GameAudio } from "./game/audio";
import {
  MISSION_POOL,
  POWER_KINDS,
  POWERS,
  SKINS,
  SPEEDS,
  WORLDS,
  type Entity,
  type HazardKind,
  type Lane,
  type MissionKind,
  type PowerKind,
  type Skin,
  type Speed,
} from "./game/data";
import {
  BOSS_DURATION,
  comboMultiplier,
  createRun,
  forceWeather,
  requestBoost,
  requestMove,
  setCombo,
  spawnEntity,
  spawnHazard,
  startBoss,
  step,
  type BossKind,
  type RunState,
} from "./game/engine";
import { HAPTIC, vibrate } from "./game/haptics";
import { loadSave, writeSave, type SaveData } from "./game/storage";
import { ACHIEVEMENTS, addRunToStats, newlyUnlocked, normalizeStats, type Achievement, type AchievementContext } from "./game/achievements";
import { buyUpgrade, defaultUpgrades, upgradeEffects, type UpgradeId } from "./game/upgrades";
import { AchievementsScreen, AchievementToast, UpgradesPanel } from "./screens/Progress";

type Screen = "home" | "speed" | "garage" | "missions" | "achievements" | "playing" | "gameover";

type Fx = { id: number; x: number; y: number; type: "spark" | "burst" | "text" | "ring" | "target"; text?: string; color?: string };

type RunResult = {
  score: number;
  stars: number;
  distance: number;
  world: number;
  bestCombo: number;
  stunts: number;
  bosses: number;
  reason: string;
  unlocked: string[];
  newBest: boolean;
  completed: string[];
};

type ComboHud = { mult: number; time: number; pop: number; count?: number };

type PowerHud = { kind: PowerKind; ratio: number; left: number };

type MeterHud = { fuel: number; boost: number; boosting: number };

type BossHud = { kind: BossKind; phase: "warn" | "on"; left: number; danger: boolean } | null;

const BOSS_INFO: Record<BossKind, { icon: string; name: string; tip: string }> = {
  police: { icon: "🚓", name: "مطاردة الشرطة", tip: "لا تبقَ في مسار واحد!" },
  truck: { icon: "🚛", name: "الشاحنة العملاقة", tip: "انتبه للصناديق المتساقطة!" },
};

function endReasonText(run: RunState) {
  if (run.endReason === "fuel") return "⛽ نفد الوقود!";
  if (run.endReason === "boss") return run.boss?.kind === "truck" ? "📦 أصابك صندوق الشاحنة!" : "🚓 أمسكتك الشرطة!";
  return "اصطدمت السيارة!";
}

function Vehicle({
  color,
  player = false,
  kind = "car",
  pattern,
  signal,
  className = "",
}: {
  color: string;
  player?: boolean;
  kind?: "car" | "van" | "truck";
  pattern?: Skin["pattern"];
  signal?: -1 | 1;
  className?: string;
}) {
  return (
    <div
      className={`vehicle-body ${player ? "rivan-car" : "traffic-car"} ${kind} ${pattern ? `pattern-${pattern}` : ""} ${className}`}
      style={{ "--car-color": color } as CSSProperties}
      aria-hidden="true"
    >
      {pattern && <span className="car-pattern" />}
      {kind === "truck" && <span className="cargo-stripes" />}
      {player && <span className="car-star">★</span>}
      <span className="car-window" />
      <span className="car-bumper" />
      <span className="car-light light-a" />
      <span className="car-light light-b" />
      {signal && <span className={`turn-signal ${signal < 0 ? "sig-left" : "sig-right"}`} />}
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
  onAchievements,
  achieved,
}: {
  save: SaveData;
  claimable: number;
  onStart: () => void;
  onGarage: () => void;
  onMissions: () => void;
  onAchievements: () => void;
  achieved: number;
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
        <button className="button menu-tile" type="button" onClick={onAchievements} data-testid="achievements-button">
          <span aria-hidden="true">🏅</span> الإنجازات <small>{achieved}/{ACHIEVEMENTS.length}</small>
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
  onUpgrade,
  onBack,
}: {
  save: SaveData;
  onBuy: (skin: Skin) => void;
  onSelect: (skin: Skin) => void;
  onUpgrade: (id: UpgradeId) => void;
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
      <UpgradesPanel wallet={save.wallet} levels={save.upgrades} onBuy={onUpgrade} />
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
  spinning,
  wobbling,
  airborne,
  laneMs,
  stuntKey,
  boosting,
  boss,
  policeRef,
  truckRef,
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
  spinning: boolean;
  wobbling: boolean;
  airborne: boolean;
  laneMs: number;
  stuntKey: number;
  boosting: boolean;
  boss: BossKind | null;
  policeRef: React.RefObject<HTMLDivElement | null>;
  truckRef: React.RefObject<HTMLDivElement | null>;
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
            style={{ left: 0, top: 0 }}
          >
            {entity.kind === "coin" && <span className="star-coin" aria-hidden="true">★</span>}
            {entity.kind === "power" && entity.power && (
              <span className="power-bubble" style={{ "--power-color": POWERS[entity.power].color } as CSSProperties} aria-hidden="true">
                {POWERS[entity.power].icon}
              </span>
            )}
            {entity.kind === "hazard" && entity.hazard && <span className={`hazard hazard-${entity.hazard}`} />}
            {entity.kind === "ramp" && <span className="ramp" aria-hidden="true"><i /><b>▲</b></span>}
            {entity.kind === "fuel" && <span className="fuel-can" aria-hidden="true"><i /><b>⛽</b></span>}
            {entity.kind === "barrier" && <span className="barrier" aria-hidden="true"><i /><i /></span>}
            {entity.kind === "crate" && <span className="crate" aria-hidden="true" />}
            {(entity.kind === "car" || entity.kind === "van" || entity.kind === "truck") && (
              <Vehicle color={entity.color} kind={entity.kind} signal={entity.signalDir} />
            )}
          </div>
        ))}
        <div
          className={`road-vehicle player-vehicle ${shielded ? "has-shield" : ""} ${nitro || boosting ? "has-nitro" : ""} ${boosting ? "has-boost" : ""} ${airborne ? "is-airborne" : ""}`}
          data-lane={lane}
          data-testid="player-car"
          style={{ left: `${(lane + 0.5) * 33.333}%`, transitionDuration: `${laneMs}ms` }}
        >
          <span className="nitro-flame" aria-hidden="true" />
          <span className="dust dust-a" aria-hidden="true" />
          <span className="dust dust-b" aria-hidden="true" />
          <span className="air-shadow" aria-hidden="true" />
          <div className={`player-anim ${spinning ? "is-spinning" : ""} ${wobbling ? "is-wobbling" : ""}`}>
            <div className={`air-lift ${airborne ? "is-up" : ""}`}>
              <div className={stuntKey > 0 ? "stunt-roll" : ""} key={stuntKey}>
                <Vehicle color={skin.color} pattern={skin.pattern} player />
              </div>
            </div>
          </div>
          <span className="shield-bubble" aria-hidden="true" />
        </div>
        {boss === "police" && (
          <div className="boss-police" ref={policeRef} aria-hidden="true">
            <Vehicle color="#1d3f8f" kind="car" />
            <span className="police-lights"><i /><i /></span>
          </div>
        )}
        {boss === "truck" && (
          <div className="boss-truck" ref={truckRef} aria-hidden="true">
            <span className="boss-truck-body"><i /><i /><i /></span>
            <span className="boss-truck-cab" />
          </div>
        )}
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

function Controls({
  onMove,
  onBoost,
  boost,
  boosting,
  disabled,
}: {
  onMove: (direction: -1 | 1) => void;
  onBoost: () => void;
  boost: number;
  boosting: boolean;
  disabled: boolean;
}) {
  const ready = boost >= 100 && !boosting;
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
        className={`control-button control-boost ${ready ? "is-ready" : ""} ${boosting ? "is-boosting" : ""}`}
        aria-label="تعزيز السرعة"
        disabled={disabled || !ready}
        onPointerDown={(event) => { event.preventDefault(); onBoost(); }}
        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onBoost(); } }}
        data-testid="boost-button"
        style={{ "--fill": `${Math.min(100, boost)}%` } as CSSProperties}
      >
        <span aria-hidden="true">🚀</span><strong>{boosting ? "انطلق!" : ready ? "تعزيز" : `${Math.floor(boost)}%`}</strong>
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
  const [toastQueue, setToastQueue] = useState<Achievement[]>([]);
  const [banner, setBanner] = useState<{ key: number; text: string } | null>(null);
  const [powerHud, setPowerHud] = useState<PowerHud[]>([]);
  const [crashed, setCrashed] = useState(false);
  const [shake, setShake] = useState(0);
  const [paused, setPaused] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [fx, setFx] = useState<Fx[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [comboHud, setComboHud] = useState<ComboHud>({ mult: 1, time: 0, pop: 0 });
  const [spinning, setSpinning] = useState(false);
  const [wobbling, setWobbling] = useState(false);
  const [splashing, setSplashing] = useState(false);
  const [slowmo, setSlowmo] = useState(false);
  const [airborne, setAirborne] = useState(false);
  const [stuntKey, setStuntKey] = useState(0);
  const [meters, setMeters] = useState<MeterHud>({ fuel: 100, boost: 0, boosting: 0 });
  const [bossHud, setBossHud] = useState<BossHud>(null);

  const [audio] = useState(() => new GameAudio());

  const saveRef = useRef(save);
  const roadRef = useRef<HTMLDivElement>(null);
  const laneRef = useRef<Lane>(1);
  const entitiesRef = useRef<Entity[]>([]);
  const runRef = useRef(createRun({ speed: "medium" }));
  const visRef = useRef<HTMLDivElement>(null);
  const policeRef = useRef<HTMLDivElement>(null);
  const truckRef = useRef<HTMLDivElement>(null);
  const roadWidthRef = useRef(0);
  const crashedRef = useRef(false);
  const pausedRef = useRef(false);
  const frameRef = useRef(0);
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
    setFx((prev) => [...prev, ...items.map((item) => ({ ...item, id: fxIdRef.current++ }))].slice(-20));
  }, []);

  const removeFx = useCallback((id: number) => {
    setFx((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const placeElement = useCallback((entity: Entity, element: HTMLDivElement) => {
    const x = ((entity.x ?? entity.lane) + 0.5) / 3 * roadWidthRef.current;
    element.style.transform = `translate3d(${x}px, ${(entity.y / 100) * roadHeightRef.current}px, 0) translate(-50%, -50%)`;
  }, []);

  const register = useCallback((id: number, element: HTMLDivElement | null) => {
    if (!element) {
      elementsRef.current.delete(id);
      return;
    }
    elementsRef.current.set(id, element);
    const entity = runRef.current.entities.find((item) => item.id === id);
    if (entity) {
      if (!roadHeightRef.current) roadHeightRef.current = element.parentElement?.clientHeight ?? 0;
      if (!roadWidthRef.current) roadWidthRef.current = element.parentElement?.clientWidth ?? 0;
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
      god: (on = true) => { runRef.current.invulnerable = on ? 1e6 : 0; },
      givePower: (kind: PowerKind) => { runRef.current.powers[kind] = POWERS[kind].duration; },
      addWallet: (amount: number) => updateSave((draft) => ({ ...draft, wallet: draft.wallet + amount })),
      spawnHazard: (kind: HazardKind, hazardLane: Lane) => {
        spawnHazard(runRef.current, kind, hazardLane);
        entitiesRef.current = runRef.current.entities;
        setEntities([...runRef.current.entities]);
      },
      state: () => runRef.current,
      fuel: (amount: number) => { runRef.current.fuel = amount; },
      boost: (amount = 100) => { runRef.current.boost = amount; },
      spawn: (kind: "ramp" | "fuel" | "barrier" | "crate", entityLane: Lane, y = 20) => {
        spawnEntity(runRef.current, kind, entityLane, y);
        entitiesRef.current = runRef.current.entities;
        setEntities([...runRef.current.entities]);
      },
      boss: (kind: BossKind) => { startBoss(runRef.current, kind); },
      setCombo: (n: number) => {
        setCombo(runRef.current, n);
        setComboHud({ mult: comboMultiplier(n), time: runRef.current.comboTime, pop: Date.now() });
      },
      weather: (kind: "sandstorm" | "fog") => {
        forceWeather(runRef.current, kind);
        if (visRef.current) {
          visRef.current.style.opacity = "1";
          visRef.current.dataset.kind = kind;
        }
        setBanner({ key: Date.now(), text: kind === "sandstorm" ? "⚠️ عاصفة رملية قادمة!" : "⚠️ ضباب قادم!" });
      },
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
    setSlowmo(false);
    audio.stopEngine();
    audio.crash();
    if (saveRef.current.vibration) vibrate(HAPTIC.crash);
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
    bump("stunts", run.stunts);
    bump("bosses", run.bossesSurvived);
    bump("fuel", run.fuelPickups);
    const completed = prev.daily.missions
      .filter((index) => {
        const m = MISSION_POOL[index];
        return (prev.daily.progress[m.kind] ?? 0) < m.target && (progress[m.kind] ?? 0) >= m.target;
      })
      .map((index) => MISSION_POOL[index].label(MISSION_POOL[index].target));

    // الإنجازات: إحصاءات العمر ثم ما فُتح للتو (مرة واحدة فقط)
    const stats = addRunToStats(prev.stats, {
      stars: run.stars,
      distance: run.distance,
      bestCombo: run.bestCombo,
      stunts: run.stunts,
      perfectLandings: run.perfectLandings,
      bosses: run.bossesSurvived,
      fuelPickups: run.fuelPickups,
      nearMisses: run.nearMisses,
      world: run.world,
      boostsUsed: run.boostsUsed,
    });
    const nextTotal = prev.totalStars + run.stars;
    const nextDistance = Math.max(prev.bestDistance, Math.floor(run.distance));
    const unlockedNow = newlyUnlocked(prev.achievements, { stats, totalStars: nextTotal, bestDistance: nextDistance, owned: prev.owned, upgrades: prev.upgrades });
    const reward = unlockedNow.reduce((sum, a) => sum + a.reward, 0);

    updateSave((draft) => ({
      ...draft,
      best: Math.max(draft.best, finalScore),
      wallet: draft.wallet + run.stars + reward,
      totalStars: nextTotal,
      bestDistance: nextDistance,
      daily: { ...draft.daily, progress },
      stats,
      achievements: [...draft.achievements, ...unlockedNow.map((a) => a.id)],
    }));
    if (unlockedNow.length > 0) setToastQueue((q) => [...q, ...unlockedNow]);

    setResult({
      score: finalScore,
      stars: run.stars,
      distance: Math.floor(run.distance),
      world: run.world,
      bestCombo: run.bestCombo,
      stunts: run.stunts,
      bosses: run.bossesSurvived,
      reason: endReasonText(run),
      unlocked: unlockedNow.map((a) => `${a.icon} ${a.title} (⭐ +${a.reward})`),
      newBest,
      completed,
    });
    gameOverTimerRef.current = setTimeout(() => {
      setScore(finalScore);
      setScreen("gameover");
    }, 700);
  }, [audio, updateSave]);

  const startGame = useCallback(async () => {
    if (gameOverTimerRef.current) clearTimeout(gameOverTimerRef.current);
    await audio.unlock();
    laneRef.current = 1;
    runRef.current = createRun({ speed: selectedSpeed, upgrades: saveRef.current.upgrades });
    entitiesRef.current = runRef.current.entities;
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
    setComboHud({ mult: 1, time: 0, pop: 0 });
    setSpinning(false);
    setWobbling(false);
    setSplashing(false);
    setSlowmo(false);
    setAirborne(false);
    setStuntKey(0);
    setMeters({ fuel: 100, boost: 0, boosting: 0 });
    setBossHud(null);
    setFx([]);
    setBanner({ key: Date.now(), text: `${WORLDS[0].icon} ${WORLDS[0].name}` });
    setCrashed(false);
    setResult(null);
    setScreen("playing");
    audio.click();
    audio.startEngine();
  }, [audio, selectedSpeed]);

  const move = useCallback((direction: -1 | 1) => {
    if (screen !== "playing" || crashedRef.current || pausedRef.current) return;
    const run = runRef.current;
    const outcome = requestMove(run, direction);
    if (outcome === "blocked") {
      audio.bump();
      return;
    }
    if (outcome === "queued") {
      // على الجليد: الحركة تتأخر قليلًا والسيارة تتمايل
      setWobbling(true);
      return;
    }
    if (outcome === "stunt") {
      setStuntKey((k) => k + 1);
      audio.stunt();
    } else if (outcome !== "moved") return;
    laneRef.current = run.lane;
    setLane(run.lane);
    if (outcome === "moved") audio.swoosh();
  }, [audio, screen]);

  const boost = useCallback(() => {
    if (screen !== "playing" || crashedRef.current || pausedRef.current) return;
    requestBoost(runRef.current);
  }, [screen]);

  useEffect(() => {
    if (screen !== "playing") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      } else if (event.key === "ArrowUp" || event.key === " ") {
        event.preventDefault();
        boost();
      } else if (event.key === "Escape" || event.key === "p" || event.key === "P") {
        event.preventDefault();
        if (pausedRef.current) resume(); else pause();
      }
    };
    window.addEventListener("keydown", onKeyDown, { passive: false });
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [boost, move, pause, resume, screen]);

  // حلقة اللعب: المحاكاة في app/game/engine.ts، والصفحة ترسم وتتفاعل مع الأحداث فقط.
  // تتوقف تمامًا عند الإيقاف المؤقت، وتبدأ بتوقيت جديد عند المتابعة (بدون قفزة).
  const running = screen === "playing" && !paused && countdown === 0;
  useEffect(() => {
    if (!running) return;
    let lastTime = performance.now();
    let hudTimer = 0;
    let sirenTimer = 0;
    let lastPlayerLane = runRef.current.lane;

    const measure = () => {
      roadHeightRef.current = roadRef.current?.clientHeight ?? 0;
      roadWidthRef.current = roadRef.current?.clientWidth ?? 0;
      for (const entity of runRef.current.entities) {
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
      const events = step(run, delta, {}, Math.random);
      const playerX = (run.lane + 0.5) * 33.333;
      const haptics = saveRef.current.vibration;
      let structureChanged = false;

      for (const event of events) {
        switch (event.type) {
          case "structure":
            structureChanged = true;
            break;
          case "star":
            setRunStars(run.stars);
            audio.star();
            if (haptics) vibrate(HAPTIC.star);
            addFx([{ x: playerX, y: 74, type: "burst", color: "#ffd23f" }, { x: playerX, y: 64, type: "text", text: `+${event.points}` }]);
            break;
          case "power": {
            const info = POWERS[event.power];
            if (event.power === "nitro") audio.nitro(); else audio.power();
            if (haptics) vibrate(HAPTIC.power);
            addFx([{ x: playerX, y: 78, type: "ring", color: info.color }, { x: playerX, y: 62, type: "text", text: `${info.icon} ${info.name}` }]);
            break;
          }
          case "smash":
            audio.shieldBreak();
            addFx([{ x: playerX, y: 70, type: "spark", color: "#ff8b42" }, { x: playerX, y: 60, type: "text", text: `💥 +${event.points}` }]);
            break;
          case "nearMiss":
            audio.nearMiss();
            audio.slowmo();
            if (haptics) vibrate(HAPTIC.nearMiss);
            setSlowmo(true);
            addFx([{ x: (event.lane + 0.5) * 33.333, y: 64, type: "text", text: `قريب جدًا! +${event.points}`, color: "#ffffff" }]);
            break;
          case "combo":
            audio.comboUp(event.level);
            setComboHud({ mult: event.level, time: run.comboTime, pop: Date.now() });
            addFx([{ x: 50, y: 40, type: "text", text: `🔥 ×${event.level} كومبو`, color: "#ffe176" }]);
            break;
          case "hazard":
            if (event.kind === "shield") {
              audio.shieldBreak();
              setShake((s) => s + 1);
              addFx([{ x: playerX, y: 72, type: "spark", color: "#4fc3f7" }, { x: playerX, y: 60, type: "text", text: "🛡️ نجوت!" }]);
              break;
            }
            if (haptics) vibrate(HAPTIC.hazard);
            if (event.kind === "oil") {
              audio.oil();
              setSpinning(true);
              addFx([{ x: playerX, y: 62, type: "text", text: "🛢️ زيت!", color: "#ffe176" }]);
            } else if (event.kind === "pothole") {
              audio.pothole();
              setShake((s) => s + 1);
              addFx([{ x: playerX, y: 76, type: "spark", color: "#8b6b4a" }, { x: playerX, y: 62, type: "text", text: "🕳️ حفرة!", color: "#ffe176" }]);
            } else if (event.kind === "puddle") {
              audio.splash();
              setSplashing(true);
              addFx([{ x: playerX, y: 76, type: "burst", color: "#9fd8ff" }]);
            } else if (event.kind === "ice") {
              setWobbling(true);
              addFx([{ x: playerX, y: 62, type: "text", text: "🧊 جليد!", color: "#d9f3ff" }]);
            }
            break;
          case "warning":
            audio.warning();
            setBanner({ key: Date.now(), text: event.kind === "sandstorm" ? "⚠️ عاصفة رملية قادمة!" : "⚠️ ضباب قادم!" });
            break;
          case "world":
            setWorldIndex(event.index);
            setBanner({ key: Date.now(), text: `${WORLDS[event.index].icon} ${WORLDS[event.index].name}` });
            audio.fanfare();
            break;
          case "pass":
            audio.pass();
            break;
          case "slide":
          case "move":
            audio.swoosh();
            break;
          case "jump":
            audio.jump();
            if (haptics) vibrate(HAPTIC.jump);
            setAirborne(true);
            addFx([{ x: playerX, y: 62, type: "text", text: "🛫 طيران! اضغط للّفّ", color: "#ffe176" }]);
            break;
          case "stunt":
            addFx([{ x: playerX, y: 56, type: "text", text: `🌀 لفّة ×${event.count} +${event.points}`, color: "#8ff0ff" }]);
            break;
          case "land":
            audio.land(event.perfect);
            if (haptics) vibrate(HAPTIC.land);
            setAirborne(false);
            setShake((s) => s + 1);
            addFx(event.perfect
              ? [{ x: playerX, y: 80, type: "ring", color: "#7dff9a" }, { x: playerX, y: 62, type: "text", text: `✨ هبوط مثالي +${event.points}`, color: "#7dff9a" }]
              : [{ x: playerX, y: 82, type: "burst", color: "#c9b48a" }]);
            break;
          case "fuelPickup":
            audio.fuel();
            addFx([{ x: playerX, y: 76, type: "ring", color: "#ff6b5a" }, { x: playerX, y: 62, type: "text", text: "⛽ +35", color: "#ffd0c9" }]);
            break;
          case "lowFuel":
            audio.lowFuel();
            break;
          case "outOfFuel":
            setBanner({ key: Date.now(), text: "⛽ نفد الوقود! التقط علبة بسرعة" });
            break;
          case "boostReady":
            audio.boostReady();
            addFx([{ x: 50, y: 46, type: "text", text: "🚀 التعزيز جاهز!", color: "#ffb347" }]);
            break;
          case "boostStart":
            audio.boost();
            if (haptics) vibrate(HAPTIC.boost);
            setShake((s) => s + 1);
            addFx([{ x: playerX, y: 78, type: "ring", color: "#ff8b42" }, { x: playerX, y: 60, type: "text", text: "🚀 تعزيز!" }]);
            break;
          case "bossWarn":
            audio.warning();
            if (event.kind === "truck") audio.horn(); else audio.siren();
            if (haptics) vibrate(HAPTIC.boss);
            setBanner({ key: Date.now(), text: `${BOSS_INFO[event.kind].icon} ${BOSS_INFO[event.kind].name}! ${BOSS_INFO[event.kind].tip}` });
            break;
          case "bossStart":
            structureChanged = true;
            break;
          case "bossEnd":
            audio.bossWin();
            setBanner({ key: Date.now(), text: `🏆 نجوت من ${BOSS_INFO[event.kind].name}! +${event.stars} ⭐` });
            setRunStars(run.stars);
            addFx([{ x: 50, y: 50, type: "burst", color: "#ffd23f" }, { x: 30, y: 58, type: "burst", color: "#7dff9a" }, { x: 70, y: 58, type: "burst", color: "#8ff0ff" }]);
            break;
          case "crateWarn":
            addFx([{ x: (event.lane + 0.5) * 33.333, y: 22, type: "target", color: "#ff5a3c" }]);
            break;
          case "crateDrop":
            audio.crate();
            break;
          case "truckShift":
            audio.horn();
            break;
          case "crash":
            break;
        }
      }

      // تحديث المسار عند انزلاق الزيت أو تأخر الجليد
      if (run.lane !== lastPlayerLane) {
        lastPlayerLane = run.lane;
        laneRef.current = run.lane;
        setLane(run.lane);
      }

      roadRef.current?.style.setProperty("--road-shift", `${run.roadShift}px`);
      for (const entity of run.entities) {
        const element = elementsRef.current.get(entity.id);
        if (element) placeElement(entity, element);
      }
      if (visRef.current) visRef.current.style.opacity = String(1 - run.visibility);
      if (run.boss && run.boss.phase === "on") {
        if (policeRef.current) {
          const x = (run.boss.policeX + 0.5) / 3 * roadWidthRef.current;
          policeRef.current.style.transform = `translate3d(${x}px, ${0.97 * roadHeightRef.current}px, 0) translate(-50%, -50%)`;
        }
        if (truckRef.current) {
          const x = (run.boss.truckX + 0.5) / 3 * roadWidthRef.current;
          truckRef.current.style.transform = `translate3d(${x}px, ${0.17 * roadHeightRef.current}px, 0) translate(-50%, -50%)`;
          truckRef.current.classList.toggle("is-shifting", run.boss.shiftWarn > 0);
        }
      }

      if (run.crashed) {
        if (structureChanged) setEntities([...run.entities]);
        addFx([{ x: playerX, y: 76, type: "spark", color: "#ff5a3c" }]);
        finishGame();
        return;
      }
      if (structureChanged) {
        entitiesRef.current = run.entities;
        setEntities([...run.entities]);
      }

      // واجهة HUD عشر مرات في الثانية فقط
      hudTimer -= delta;
      if (hudTimer <= 0) {
        hudTimer = 0.1;
        setScore(Math.floor(run.score));
        setDistance(Math.floor(run.distance));
        setPowerHud(POWER_KINDS.filter((k) => run.powers[k] > 0).map((k) => ({
          kind: k,
          ratio: k === "shield" ? 1 : Math.min(1, run.powers[k] / (POWERS[k].duration * run.fx.powerMult)),
          left: Math.ceil(run.powers[k]),
        })));
        setComboHud((prev) => {
          const mult = comboMultiplier(run.combo);
          return { mult, time: run.combo > 0 ? run.comboTime : 0, pop: prev.mult === mult ? prev.pop : Date.now(), count: run.combo };
        });
        setSlowmo(run.timeScale < 0.95);
        if (run.pendingMove === null && run.iceLinger <= 0) setWobbling(false);
        if (run.inputLock <= 0 && run.pendingSlide === null) setSpinning(false);
        if (run.splash <= 0) setSplashing(false);
        if (run.air <= 0) setAirborne(false);
        setMeters({ fuel: Math.round(run.fuel), boost: Math.floor(run.boost), boosting: run.boostTime });
        const boss = run.boss;
        setBossHud(boss ? {
          kind: boss.kind,
          phase: boss.phase,
          left: Math.ceil(boss.time),
          danger: boss.kind === "police" && boss.camp > 1.2,
        } : null);
        if (boss?.kind === "police" && boss.phase === "on") {
          sirenTimer -= 0.1;
          if (sirenTimer <= 0) { sirenTimer = 0.9; audio.siren(); }
        }
        const ramp = 1 + Math.min(run.elapsed / 150, 1) * 0.6;
        const nitro = run.powers.nitro > 0 || run.boostTime > 0;
        const coast = run.coast > 0 ? run.coast / 1.5 : 1;
        audio.setEngineSpeed(coast * ramp * (nitro ? 1.75 : 1) * (run.powers.slowmo > 0 ? 0.55 : 1) * run.timeScale, nitro);
      }
      frameRef.current = requestAnimationFrame(frame);
    };

    frameRef.current = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener("resize", measure);
    };
  }, [addFx, audio, finishGame, placeElement, running]);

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

  // إشعار الإنجاز: واحد في كل مرة مع نغمة واهتزاز
  const toast = toastQueue[0] ?? null;
  useEffect(() => {
    if (!toast) return;
    audio.bossWin();
    if (saveRef.current.vibration) vibrate(HAPTIC.power);
    const timer = setTimeout(() => setToastQueue((q) => q.slice(1)), 3200);
    return () => clearTimeout(timer);
  }, [toast, audio]);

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

  const buyUpgradeLevel = (id: UpgradeId) => {
    const current = saveRef.current;
    const bought = buyUpgrade(current.wallet, current.upgrades, id);
    if (!bought) return;
    audio.coinSpend();
    updateSave((draft) => ({ ...draft, wallet: bought.wallet, upgrades: bought.levels }));
  };

  const achievementContext: AchievementContext = {
    stats: save.stats,
    totalStars: save.totalStars,
    bestDistance: save.bestDistance,
    owned: save.owned,
    upgrades: save.upgrades,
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
          onAchievements={() => { audio.click(); setScreen("achievements"); }}
          achieved={save.achievements.length}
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
      {screen === "garage" && <GarageScreen save={save} onBuy={buySkin} onSelect={selectSkin} onUpgrade={buyUpgradeLevel} onBack={() => setScreen("home")} />}
      {screen === "achievements" && <AchievementsScreen unlocked={save.achievements} context={achievementContext} onBack={() => setScreen("home")} />}
      <AchievementToast item={toast} />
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
            <div className={`visibility-veil veil-${world.id === "desert" ? "sandstorm" : "fog"}`} ref={visRef} aria-hidden="true" />
            {splashing && <div className="splash-veil" aria-hidden="true" />}
            {slowmo && <div className="slowmo-vignette" aria-hidden="true" />}
            <div className="meters" aria-label="الوقود والتعزيز">
              <span className={`meter meter-fuel ${meters.fuel < 25 ? "is-low" : ""}`} data-testid="fuel-meter">
                <b aria-hidden="true">⛽</b><i style={{ width: `${meters.fuel}%` }} />
              </span>
              <span className={`meter meter-boost ${meters.boost >= 100 ? "is-full" : ""} ${meters.boosting > 0 ? "is-on" : ""}`}>
                <b aria-hidden="true">🚀</b><i style={{ width: `${meters.boosting > 0 ? (meters.boosting / 3) * 100 : meters.boost}%` }} />
              </span>
            </div>
            {bossHud && (
              <div className={`boss-bar bar-${bossHud.kind} phase-${bossHud.phase}`} data-testid="boss-bar">
                <strong>{BOSS_INFO[bossHud.kind].icon} {BOSS_INFO[bossHud.kind].name}</strong>
                <span>{bossHud.phase === "warn" ? "استعد..." : `${bossHud.left}ث`}</span>
                {bossHud.phase === "on" && <i style={{ width: `${(bossHud.left / BOSS_DURATION) * 100}%` }} />}
              </div>
            )}
            {bossHud?.danger && <div className="police-danger" aria-hidden="true" />}
            {meters.boosting > 0 && <div className="boost-lines" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
            {comboHud.mult > 1 && (
              <div className="combo-badge" key={comboHud.pop} data-testid="combo-badge">
                <strong>×{comboHud.mult}</strong>
                <span>كومبو</span>
                <i style={{ width: `${Math.min(1, comboHud.time / 4) * 100}%` }} />
              </div>
            )}
            <GameRoad
              roadRef={roadRef}
              lane={lane}
              entities={entities}
              shielded={shielded}
              nitro={nitroOn}
              spinning={spinning}
              wobbling={wobbling}
              airborne={airborne}
              stuntKey={stuntKey}
              laneMs={upgradeEffects(save.upgrades).laneMs}
              boosting={meters.boosting > 0}
              boss={bossHud?.phase === "on" ? bossHud.kind : null}
              policeRef={policeRef}
              truckRef={truckRef}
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
          <Controls onMove={move} onBoost={boost} boost={meters.boost} boosting={meters.boosting > 0} disabled={crashed || paused} />
          {paused && (
            <div className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
              <div className="pause-card">
                <div className="pause-icon" aria-hidden="true">⏸</div>
                <h2 id="pause-title">استراحة قصيرة</h2>
                <p>📍 {distance} م · ⭐ {runStars} · النقاط {score}</p>
                <button className="button primary-button" type="button" onClick={resume} data-testid="resume-button">▶ متابعة</button>
                <button className="button secondary-button" type="button" onClick={startGame}>↻ إعادة</button>
                <button className="button secondary-button" type="button" onClick={goHome}>🏠 القائمة</button>
                <div className="settings-row">
                  <button className="button sound-row" type="button" onClick={toggleSound}>
                    {save.muted ? "🔇 الصوت مغلق" : "🔊 الصوت يعمل"}
                  </button>
                  <button
                    className="button sound-row"
                    type="button"
                    onClick={() => updateSave((draft) => ({ ...draft, vibration: !draft.vibration }))}
                    aria-pressed={save.vibration}
                  >
                    {save.vibration ? "📳 الاهتزاز يعمل" : "📴 الاهتزاز مغلق"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
      {screen === "gameover" && (
        <section className="screen gameover-screen" aria-labelledby="crash-title">
          <Cloud className="gameover-cloud" />
          <div className="crash-bubble" aria-hidden="true">💥</div>
          <h2 id="crash-title">{result?.reason ?? "اصطدمت السيارة!"}</h2>
          <p>{result?.newBest ? "🎉 رقم قياسي جديد!" : "حاول مرة أخرى"}</p>
          <div className="final-score-card">
            <span>النقاط</span><strong>{score}</strong>
            <div className="final-stats">
              <small>⭐ {result?.stars ?? 0} نجمة</small>
              <small>📍 {result?.distance ?? 0} م</small>
              <small>{WORLDS[result?.world ?? 0].icon} {WORLDS[result?.world ?? 0].name}</small>
              <small>🔥 أعلى كومبو: {result?.bestCombo ?? 0}</small>
              <small>🌀 لفّات: {result?.stunts ?? 0}</small>
              {(result?.bosses ?? 0) > 0 && <small>🏆 نجوت من {result?.bosses} زعيم</small>}
            </div>
            <small>🏆 أفضل نتيجة: {save.best} · رصيدك ⭐ {save.wallet}</small>
          </div>
          {result && result.unlocked.length > 0 && (
            <div className="completed-missions" data-testid="unlocked-list">
              {result.unlocked.map((label) => <span key={label}>🏅 {label}</span>)}
            </div>
          )}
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
    vibration: true,
    bestDistance: 0,
    totalStars: 0,
    daily: { day: "", missions: [], progress: {}, claimed: [] },
    upgrades: defaultUpgrades(),
    stats: normalizeStats(null),
    achievements: [],
  };
}
