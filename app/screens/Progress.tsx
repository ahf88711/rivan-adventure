import { ACHIEVEMENTS, type Achievement, type AchievementContext } from "../game/achievements";
import { MAX_LEVEL, UPGRADES, upgradePrice, type UpgradeId, type UpgradeLevels } from "../game/upgrades";

export function UpgradesPanel({
  wallet,
  levels,
  onBuy,
}: {
  wallet: number;
  levels: UpgradeLevels;
  onBuy: (id: UpgradeId) => void;
}) {
  return (
    <div className="upgrades-panel" data-testid="upgrades">
      <h3>🔧 تطوير السيارة</h3>
      <ul className="upgrade-list">
        {UPGRADES.map((u) => {
          const level = levels[u.id];
          const price = upgradePrice(level);
          return (
            <li className="upgrade-card" key={u.id} data-upgrade={u.id}>
              <span className="upgrade-icon" aria-hidden="true">{u.icon}</span>
              <div className="upgrade-copy">
                <strong>{u.name}</strong>
                <small>{u.desc}</small>
                <div className="upgrade-pips" aria-label={`المستوى ${level} من ${MAX_LEVEL}`}>
                  {Array.from({ length: MAX_LEVEL }, (_, i) => <i key={i} className={i < level ? "on" : ""} />)}
                </div>
              </div>
              {price === null ? (
                <span className="garage-tag">أقصى مستوى</span>
              ) : (
                <button
                  type="button"
                  className="button garage-button buy"
                  disabled={wallet < price}
                  onClick={() => onBuy(u.id)}
                  aria-label={`ترقية ${u.name} بـ ${price} نجمة`}
                >
                  ⭐ {price}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function AchievementsScreen({
  unlocked,
  context,
  onBack,
}: {
  unlocked: string[];
  context: AchievementContext;
  onBack: () => void;
}) {
  const done = ACHIEVEMENTS.filter((a) => unlocked.includes(a.id)).length;
  return (
    <section className="screen achievements-screen" aria-labelledby="ach-title">
      <button className="round-button back-button" type="button" onClick={onBack} aria-label="العودة إلى القائمة">↩</button>
      <h2 id="ach-title">🏅 الإنجازات</h2>
      <p className="garage-lead">فتحت {done} من {ACHIEVEMENTS.length}</p>
      <ul className="achievement-list">
        {ACHIEVEMENTS.map((a) => {
          const open = unlocked.includes(a.id);
          const progress = Math.min(a.progress(context), a.target);
          return (
            <li className={`achievement-card ${open ? "is-open" : "is-locked"}`} key={a.id} data-achievement={a.id}>
              <span className="achievement-icon" aria-hidden="true">{open ? a.icon : "🔒"}</span>
              <div className="achievement-copy">
                <strong>{open ? a.title : "؟؟؟"}</strong>
                <small>{a.desc}</small>
                <div className="mission-bar" aria-hidden="true"><i style={{ width: `${(progress / a.target) * 100}%` }} /></div>
              </div>
              <span className="garage-tag">{open ? "✓" : `⭐ ${a.reward}`}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AchievementToast({ item }: { item: Achievement | null }) {
  if (!item) return null;
  return (
    <div className="achievement-toast" role="status" key={item.id}>
      <span aria-hidden="true">{item.icon}</span>
      <div><strong>إنجاز جديد: {item.title}</strong><small>⭐ +{item.reward}</small></div>
    </div>
  );
}
