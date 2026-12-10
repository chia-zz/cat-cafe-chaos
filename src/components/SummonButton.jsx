import { LuckyCatArt, UiIcon } from './art/SceneArt.jsx';
import { useI18n } from '../i18n/index.js';
import { GAME_CONFIG } from '../utils/gameConfig.js';

/**
 * 訂單區右上角的「召喚招財貓」按鈕。
 * 不能召喚時仍可點（顯示原因），只有次數用完才變灰。
 */
export default function SummonButton({ used, blocked, hint, onSummon }) {
  const { t } = useI18n();
  const { cost, maxPerRound } = GAME_CONFIG.luckySummon;
  const left = Math.max(0, maxPerRound - used);
  return (
    <div className="summon">
      <button
        type="button"
        className={`summon-btn ${blocked ? 'is-blocked' : ''}`}
        onClick={onSummon}
        disabled={left === 0}
        aria-label={t('summon.aria', { cost, left })}
      >
        <LuckyCatArt className="summon-art" />
        <span className="summon-text">
          <strong>{t('summon.label')}</strong>
          <span className="summon-cost">
            <UiIcon name="fish" />
            {cost}
          </span>
        </span>
        <span className="summon-left">{t('summon.left', { n: left })}</span>
      </button>
      {hint && (
        <p className="summon-hint" key={hint.id} role="status">
          {t(`summon.${hint.key}`)}
        </p>
      )}
    </div>
  );
}
