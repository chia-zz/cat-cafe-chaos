import { useEffect, useRef, useState } from 'react';
import { UiIcon } from './art/SceneArt.jsx';
import { useI18n } from '../i18n/index.js';
import { SHOP_CONFIG } from '../utils/shopConfig.js';
import { useFish } from '../utils/wallet.js';
import { closeShop, platformBridge } from '../utils/platformBridge.js';

const PRODUCTS = SHOP_CONFIG.products;

/** 價格字串：語言包有 shop.price.<幣別> 就用，沒有就「幣別 價格」 */
function priceText(t, product, platform) {
  const price = platform?.price ?? product.price;
  const currency = platform?.currency ?? product.currency;
  const key = `shop.price.${currency}`;
  const text = t(key, { p: price.toLocaleString() });
  return text === key ? `${currency} ${price}` : text;
}

/** 結果 → 訊息文字 key 與顏色 */
const RESULT_TEXT = {
  success: ['shop.success', 'ok'],
  failed: ['shop.failed', 'bad'],
  cancelled: ['shop.cancelled', 'info'],
  pending: ['shop.pending', 'info'],
  timeout: ['shop.timeout', 'bad'],
};

/**
 * 儲值商店：餘額、6 個品項（2 欄）。點品項 → platformBridge 叫平台的儲值視窗。
 * 等結果時顯示「付款處理中…」，品項與關閉鈕都不能按；模擬付款模式會出現成功／失敗／取消按鈕。
 */
export default function ShopDialog() {
  const { t } = useI18n();
  const fish = useFish();
  const [waiting, setWaiting] = useState(null);
  const [message, setMessage] = useState(null); // { key, params, tone }
  const [platformProducts, setPlatformProducts] = useState(null);
  const waitingRef = useRef(null);
  const mode = platformBridge.mode;
  const busy = waiting !== null;

  useEffect(() => {
    let alive = true;
    platformBridge.loadProducts().then((map) => {
      if (alive && map.size > 0) setPlatformProducts(map);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(
    () =>
      platformBridge.onResult((o) => {
        if (o.requestId === waitingRef.current) {
          waitingRef.current = null;
          setWaiting(null);
        } else if (waitingRef.current && o.status !== 'success') {
          // 另一筆還在處理中時，舊請求（逾時後才回來的）只報成功，不蓋掉「處理中」
          return;
        }
        const [key, tone] = RESULT_TEXT[o.status] ?? RESULT_TEXT.failed;
        setMessage({ key, params: { n: o.fish.toLocaleString() }, tone });
      }),
    [],
  );

  // Esc 關閉（處理中不行）
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !waitingRef.current) closeShop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const buy = (productId) => {
    if (waitingRef.current) return; // 處理中不能重複點
    if (mode === 'none') {
      setMessage({ key: 'shop.needPlatform', tone: 'bad' });
      return;
    }
    const requestId = platformBridge.requestPayment(productId);
    if (!requestId) return;
    waitingRef.current = requestId;
    setWaiting(requestId);
    setMessage({ key: 'shop.processing', tone: 'info' });
  };

  const close = () => {
    if (!waitingRef.current) closeShop();
  };

  return (
    <div className="overlay overlay-shop" role="dialog" aria-modal="true" aria-labelledby="shop-title">
      <div className="shop-card" aria-busy={busy}>
        <button
          type="button"
          className="shop-close"
          onClick={close}
          disabled={busy}
          aria-label={t('shop.close')}
          autoFocus
        >
          ×
        </button>
        <h2 id="shop-title" className="shop-title">
          <UiIcon name="fish" />
          {t('shop.title')}
        </h2>
        <p className="shop-balance">{t('shop.balance', { n: fish.toLocaleString() })}</p>

        <ul className="shop-items">
          {PRODUCTS.map((p) => {
            const platform = platformProducts?.get(p.id);
            return (
              <li key={p.id}>
                <button type="button" className="shop-item" onClick={() => buy(p.id)} disabled={busy}>
                  {platform?.name && <span className="shop-item-name">{platform.name}</span>}
                  <span className="shop-item-fish">
                    <UiIcon name="fish" />
                    {t('shop.item', { n: p.fish.toLocaleString() })}
                  </span>
                  <span className="shop-item-price">{priceText(t, p, platform)}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className={`shop-message tone-${message?.tone ?? 'info'}`} aria-live="polite">
          {message ? t(message.key, message.params) : t('shop.hint')}
        </p>

        {busy && mode === 'mock' && (
          <div className="shop-mock" role="group" aria-label={t('shop.mockTitle')}>
            <small>{t('shop.mockTitle')}</small>
            <div className="shop-mock-buttons">
              <button type="button" className="btn mock-success" onClick={() => platformBridge.mockRespond(waiting, 'success')}>
                {t('shop.mockSuccess')}
              </button>
              <button type="button" className="btn mock-failed" onClick={() => platformBridge.mockRespond(waiting, 'failed')}>
                {t('shop.mockFailed')}
              </button>
              <button
                type="button"
                className="btn mock-cancelled"
                onClick={() => platformBridge.mockRespond(waiting, 'cancelled')}
              >
                {t('shop.mockCancelled')}
              </button>
            </div>
          </div>
        )}

        {mode === 'mock' && !busy && <p className="shop-test-note">{t('shop.testNote')}</p>}
      </div>
    </div>
  );
}
