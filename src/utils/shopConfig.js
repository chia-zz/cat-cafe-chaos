/**
 * 小魚乾（遊戲貨幣）與儲值商店的參數集中於此。
 * 品項 id 要跟平台開發者後台「內購商品」的商品 ID 一致；小魚乾數量以這裡為準，
 * 名稱與價格在平台外框裡會改用平台 getProducts() 回傳的資料。
 */
export const SHOP_CONFIG = {
  /** 第一次玩送的小魚乾 */
  initialFish: 100,
  /** 送出付款後多久沒收到結果就解除「處理中」 */
  paymentTimeoutMs: 120000,
  products: [
    { id: 'com.testzzz.catcafechaos.fish_30', fish: 60, price: 30, currency: 'TWD' },
    { id: 'com.testzzz.catcafechaos.fish_60', fish: 120, price: 60, currency: 'TWD' },
    { id: 'com.testzzz.catcafechaos.fish_90', fish: 180, price: 90, currency: 'TWD' },
    { id: 'com.testzzz.catcafechaos.fish_200', fish: 400, price: 200, currency: 'TWD' },
    { id: 'com.testzzz.catcafechaos.fish_500', fish: 998, price: 499, currency: 'TWD' },
    { id: 'com.testzzz.catcafechaos.fish_800', fish: 1598, price: 799, currency: 'TWD' },
  ],
  platform: {
    /** 平台的遊戲 id（例如 g_41）；空字串 = 尚未申請，不初始化 SDK */
    gameId: '',
    allowedOrigins: ['https://test.is520.com', 'http://localhost:5179', 'http://127.0.0.1:5179'],
  },
};

/** 只認自己品項表裡的 id */
export function findProduct(id, products = SHOP_CONFIG.products) {
  return typeof id === 'string' ? products.find((p) => p.id === id) : undefined;
}
