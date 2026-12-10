import { UiIcon } from './art/SceneArt.jsx';
import { useI18n } from '../i18n/index.js';
import { useFish } from '../utils/wallet.js';
import { openShop } from '../utils/platformBridge.js';

/** 「小魚乾 100 ＋」膠囊；整顆可點，點下去開商店 */
export default function FishPill({ className = '' }) {
  const { t } = useI18n();
  const fish = useFish();
  return (
    <button
      type="button"
      className={`fish-pill ${className}`}
      onClick={openShop}
      aria-label={t('shop.pillAria', { n: fish })}
    >
      <UiIcon name="fish" />
      <span className="fish-pill-value">{fish.toLocaleString()}</span>
      <span className="fish-pill-plus" aria-hidden="true">
        ＋
      </span>
    </button>
  );
}
