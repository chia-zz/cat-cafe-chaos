import { useSyncExternalStore } from 'react';
import { init as initSdk } from '../vendor/game-platform-sdk/game-platform-sdk.mjs';
import { SHOP_CONFIG, findProduct } from './shopConfig.js';
import { wallet as defaultWallet } from './wallet.js';

/**
 * 跟遊戲平台外框溝通（參照 mrt-squeeze 的 PlatformBridge）。整個遊戲只有這裡碰平台的 H5 SDK。
 *
 *  付款：sdk.pay({ productCode })，結果 success | failed | cancelled | pending
 *  商品：sdk.getProducts()，商店顯示平台的名稱與價格（小魚乾數量仍以 shopConfig.js 為準）
 *
 * 模式：
 *  platform：在平台外框裡
 *  mock    ：本機／測試 APK 的模擬付款（網址 ?mockPay=1，或建置時 VITE_MOCK_PAY=1）
 *  none    ：不能儲值
 */

function newRequestId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** createBridge 可注入 sdk / wallet / 計時器，方便測試；遊戲用下面的預設 bridge */
export function createBridge({
  mockPay = false,
  wallet = defaultWallet,
  products = SHOP_CONFIG.products,
  timeoutMs = SHOP_CONFIG.paymentTimeoutMs,
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
} = {}) {
  let sdk = null;
  let productsPromise = null;
  const pending = new Map();
  const listeners = new Set();

  const emit = (o) => listeners.forEach((fn) => fn(o));

  /** 平台回傳與模擬付款都走這一段；同一個 requestId 只處理一次 */
  function finish(requestId, status, orderId) {
    const req = pending.get(requestId);
    if (!req) return;
    pending.delete(requestId);
    clearTimer(req.timer);
    // DEMO：沒有遊戲伺服器，由前端加小魚乾，只供測試。
    // TODO: 正式版由平台呼叫遊戲伺服器發放，前端收到結果只重新讀餘額
    let fish = 0;
    if (status === 'success') {
      fish = findProduct(req.productId, products)?.fish ?? 0;
      wallet.add(fish);
    }
    emit({ requestId, productId: req.productId, status, fish, orderId });
  }

  const bridge = {
    /** 在平台外框裡時由 initPlatform() 設定 */
    setSdk(s) {
      sdk = s?.inFrame ? s : null;
      productsPromise = null;
    },

    get mode() {
      if (sdk) return 'platform';
      if (mockPay) return 'mock';
      return 'none';
    },

    /** 平台後台的商品（名稱、價格）；拿不到時回空的 Map，商店改用 shopConfig.js 的價格 */
    loadProducts() {
      if (!productsPromise) {
        productsPromise = Promise.resolve(sdk ? sdk.getProducts() : [])
          .then((items) => new Map(items.map((p) => [p.productId, p])))
          .catch((e) => {
            console.warn('[platform] getProducts failed', e);
            productsPromise = null;
            return new Map();
          });
      }
      return productsPromise;
    },

    /** 送出儲值請求；回傳 requestId，不能儲值（模式 none、品項不存在）回傳 null */
    requestPayment(productId) {
      const mode = bridge.mode;
      if (mode === 'none' || !findProduct(productId, products)) return null;
      const requestId = newRequestId();
      const timer = setTimer(() => {
        const req = pending.get(requestId);
        if (!req || req.timedOut) return;
        // 只解除「處理中」；之後如果平台還是回了結果，照樣處理（已付款就要給小魚乾）
        req.timedOut = true;
        emit({ requestId, productId, status: 'timeout', fish: 0 });
      }, timeoutMs);
      pending.set(requestId, { productId, timer, timedOut: false });

      if (mode === 'platform') {
        // 金額以平台為準，只帶商品 ID
        Promise.resolve()
          .then(() => sdk.pay({ productCode: productId }))
          .then((r) => finish(requestId, r.status, r.orderId))
          .catch((e) => {
            console.warn('[platform] pay failed', e);
            finish(requestId, 'failed');
          });
      }
      return requestId;
    },

    /** 模擬付款的按鈕：走同一段收結果的程式碼 */
    mockRespond(requestId, status) {
      if (bridge.mode !== 'mock') return;
      finish(requestId, status, status === 'success' ? `mock-${requestId}` : undefined);
    },

    /** 訂閱付款結果；回傳取消訂閱的函式 */
    onResult(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return bridge;
}

function readMockPay() {
  if (import.meta.env?.VITE_MOCK_PAY === '1') return true;
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get('mockPay') === '1';
  } catch {
    return false;
  }
}

export const platformBridge = createBridge({ mockPay: readMockPay() });

let initPromise = null;

/** 程式一啟動就呼叫（main.jsx）；還沒有 gameId 時不初始化 SDK */
export function initPlatform() {
  if (!initPromise) {
    const { gameId, allowedOrigins } = SHOP_CONFIG.platform;
    initPromise = !gameId
      ? Promise.resolve()
      : initSdk({ gameId, platformOrigins: allowedOrigins })
          .then((s) => platformBridge.setSdk(s))
          .catch((e) => console.error('[platform] SDK init failed', e));
    initPromise.then(() => {
      if (import.meta.env?.DEV) console.info('[platform]', { mode: platformBridge.mode });
    });
  }
  return initPromise;
}

/* ------------------------------------------------------------------ */
/* 商店開關（全域 store，任何畫面都能打開同一個商店）                     */
/* ------------------------------------------------------------------ */

let shopOpen = false;
const shopListeners = new Set();

export function openShop() {
  if (shopOpen) return;
  shopOpen = true;
  shopListeners.forEach((fn) => fn());
}

export function closeShop() {
  if (!shopOpen) return;
  shopOpen = false;
  shopListeners.forEach((fn) => fn());
}

function subscribeShop(fn) {
  shopListeners.add(fn);
  return () => shopListeners.delete(fn);
}

const getShopOpen = () => shopOpen;

export function useShopOpen() {
  return useSyncExternalStore(subscribeShop, getShopOpen, getShopOpen);
}
