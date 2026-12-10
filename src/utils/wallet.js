import { useSyncExternalStore } from 'react';
import { SHOP_CONFIG } from './shopConfig.js';

/**
 * 小魚乾錢包：遊戲唯一讀寫餘額的地方。
 * DEMO：沒有遊戲伺服器，餘額存在 localStorage，只供測試（玩家可以自己改）。
 * TODO: 正式版由平台通知遊戲伺服器發放，前端只讀伺服器上的餘額。
 */

const FISH_KEY = 'catCafeChaos.fish';

/** createWallet 可注入 store，方便測試；遊戲用下面的預設錢包 */
export function createWallet({ store, initial = SHOP_CONFIG.initialFish } = {}) {
  const getStore = () => {
    try {
      return store ?? globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  };
  // 另外留一份在記憶體：localStorage 不能用時（無痕模式）一次遊玩內仍然正確
  let cache = null;
  const listeners = new Set();

  const write = (n) => {
    try {
      getStore()?.setItem(FISH_KEY, String(n));
    } catch {
      /* ignore */
    }
  };

  const load = () => {
    if (cache !== null) return cache;
    let raw = null;
    try {
      raw = getStore()?.getItem(FISH_KEY) ?? null;
    } catch {
      raw = null;
    }
    const n = Number(raw);
    if (raw === null || !Number.isFinite(n) || n < 0) {
      cache = initial; // 第一次玩：給初始值
      write(cache);
    } else {
      cache = Math.floor(n);
    }
    return cache;
  };

  const save = (n) => {
    cache = Math.max(0, Math.floor(n));
    write(cache);
    listeners.forEach((fn) => fn(cache));
  };

  return {
    get balance() {
      return load();
    },
    getBalance: () => load(),
    add(n) {
      if (Number.isFinite(n) && n > 0) save(load() + n);
    },
    /** 夠就扣並回傳 true；不夠不扣，回傳 false */
    spend(n) {
      const have = load();
      if (!Number.isFinite(n) || n < 0 || have < n) return false;
      save(have - n);
      return true;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const wallet = createWallet();

/** 元件使用：const fish = useFish(); */
export function useFish() {
  return useSyncExternalStore(wallet.subscribe, wallet.getBalance, wallet.getBalance);
}

export const WALLET_KEYS = { FISH_KEY };
