import { describe, expect, it, vi } from 'vitest';
import { WALLET_KEYS, createWallet } from '../src/utils/wallet.js';
import { createBridge } from '../src/utils/platformBridge.js';
import { SHOP_CONFIG, findProduct } from '../src/utils/shopConfig.js';

function memoryStore(init = {}) {
  const data = { ...init };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    data,
  };
}

/** 手動推進的計時器，測逾時用 */
function fakeTimers() {
  const timers = new Map();
  let id = 0;
  return {
    setTimer: (fn) => {
      id += 1;
      timers.set(id, fn);
      return id;
    },
    clearTimer: (i) => timers.delete(i),
    fireAll: () => [...timers.values()].forEach((fn) => fn()),
    get size() {
      return timers.size;
    },
  };
}

const PRODUCT = SHOP_CONFIG.products[0];

describe('錢包', () => {
  it('第一次讀取給初始值並寫入', () => {
    const store = memoryStore();
    const w = createWallet({ store, initial: 100 });
    expect(w.balance).toBe(100);
    expect(store.data[WALLET_KEYS.FISH_KEY]).toBe('100');
  });

  it('讀取已存的餘額；壞掉的值重設為初始值', () => {
    expect(createWallet({ store: memoryStore({ [WALLET_KEYS.FISH_KEY]: '42.9' }) }).balance).toBe(42);
    expect(createWallet({ store: memoryStore({ [WALLET_KEYS.FISH_KEY]: '-5' }), initial: 7 }).balance).toBe(7);
    expect(createWallet({ store: memoryStore({ [WALLET_KEYS.FISH_KEY]: 'abc' }), initial: 7 }).balance).toBe(7);
  });

  it('加與扣；不夠不扣', () => {
    const w = createWallet({ store: memoryStore(), initial: 50 });
    const seen = [];
    w.subscribe((n) => seen.push(n));
    w.add(30);
    expect(w.spend(70)).toBe(true);
    expect(w.spend(20)).toBe(false);
    w.add(-5);
    expect(w.balance).toBe(10);
    expect(seen).toEqual([80, 10]);
  });

  it('localStorage 不能用時仍在記憶體中運作', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const w = createWallet({ store: broken, initial: 20 });
    w.add(5);
    expect(w.balance).toBe(25);
  });
});

describe('品項表', () => {
  it('id 不重複、數量與價格為正', () => {
    const ids = SHOP_CONFIG.products.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of SHOP_CONFIG.products) {
      expect(p.fish).toBeGreaterThan(0);
      expect(p.price).toBeGreaterThan(0);
    }
  });

  it('只認自己品項表裡的 id', () => {
    expect(findProduct(PRODUCT.id)).toBe(PRODUCT);
    expect(findProduct('nope')).toBeUndefined();
    expect(findProduct(123)).toBeUndefined();
  });
});

describe('付款橋接', () => {
  const setup = (opts = {}) => {
    const wallet = createWallet({ store: memoryStore(), initial: 0 });
    const timers = fakeTimers();
    const bridge = createBridge({ wallet, setTimer: timers.setTimer, clearTimer: timers.clearTimer, ...opts });
    const results = [];
    bridge.onResult((o) => results.push(o));
    return { wallet, timers, bridge, results };
  };

  it('沒有平台也沒開模擬付款時不能儲值', () => {
    const { bridge } = setup();
    expect(bridge.mode).toBe('none');
    expect(bridge.requestPayment(PRODUCT.id)).toBeNull();
  });

  it('模擬付款成功：加小魚乾、同一筆只處理一次', () => {
    const { bridge, wallet, results, timers } = setup({ mockPay: true });
    expect(bridge.mode).toBe('mock');
    expect(bridge.requestPayment('unknown')).toBeNull();
    const id = bridge.requestPayment(PRODUCT.id);
    expect(id).toBeTruthy();
    bridge.mockRespond(id, 'success');
    bridge.mockRespond(id, 'success');
    expect(wallet.balance).toBe(PRODUCT.fish);
    expect(results).toEqual([
      { requestId: id, productId: PRODUCT.id, status: 'success', fish: PRODUCT.fish, orderId: `mock-${id}` },
    ]);
    expect(timers.size).toBe(0);
  });

  it('失敗與取消不加小魚乾', () => {
    const { bridge, wallet, results } = setup({ mockPay: true });
    bridge.mockRespond(bridge.requestPayment(PRODUCT.id), 'failed');
    bridge.mockRespond(bridge.requestPayment(PRODUCT.id), 'cancelled');
    expect(wallet.balance).toBe(0);
    expect(results.map((r) => r.status)).toEqual(['failed', 'cancelled']);
  });

  it('逾時只解除處理中；之後回來的成功仍然入帳', () => {
    const { bridge, wallet, results, timers } = setup({ mockPay: true });
    const id = bridge.requestPayment(PRODUCT.id);
    timers.fireAll();
    expect(results.at(-1).status).toBe('timeout');
    bridge.mockRespond(id, 'success');
    expect(wallet.balance).toBe(PRODUCT.fish);
  });

  it('平台模式：呼叫 sdk.pay 只帶商品 ID，依結果入帳', async () => {
    const pay = vi.fn().mockResolvedValue({ status: 'success', productCode: PRODUCT.id, orderId: 'o-1' });
    const getProducts = vi.fn().mockResolvedValue([{ productId: PRODUCT.id, name: '小魚乾', price: 33, currency: 'TWD' }]);
    const { bridge, wallet, results } = setup();
    bridge.setSdk({ inFrame: true, pay, getProducts });
    expect(bridge.mode).toBe('platform');
    expect((await bridge.loadProducts()).get(PRODUCT.id).price).toBe(33);
    bridge.requestPayment(PRODUCT.id);
    await vi.waitFor(() => expect(results).toHaveLength(1));
    expect(pay).toHaveBeenCalledWith({ productCode: PRODUCT.id });
    expect(results[0]).toMatchObject({ status: 'success', orderId: 'o-1' });
    expect(wallet.balance).toBe(PRODUCT.fish);
  });

  it('平台 pay 丟錯時回報失敗', async () => {
    const { bridge, wallet, results } = setup();
    bridge.setSdk({ inFrame: true, pay: () => Promise.reject(new Error('PAYMENT_IN_PROGRESS')) });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    bridge.requestPayment(PRODUCT.id);
    await vi.waitFor(() => expect(results).toHaveLength(1));
    warn.mockRestore();
    expect(results[0].status).toBe('failed');
    expect(wallet.balance).toBe(0);
  });

  it('不在外框裡的 sdk 不算平台', () => {
    const { bridge } = setup();
    bridge.setSdk({ inFrame: false });
    expect(bridge.mode).toBe('none');
  });
});
