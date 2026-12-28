/**
 * Official DeepSeek list prices in CNY, converted to integer cost units per
 * token (price per million tokens × 100). Peak and off-peak are mutually
 * exclusive; off-peak is exactly half of peak.
 *
 * Sources checked 2026-12-23:
 *   https://api-docs.deepseek.com/zh-cn/quick_start/pricing/
 *   https://api-docs.deepseek.com/zh-cn/guides/vision.md
 *     (image tokens are counted as input tokens, not priced separately)
 *   https://api-docs.deepseek.com/zh-cn/guides/web_tools.md
 *     (server-side search/fetch are not surcharged; only model tokens)
 */

/**
 * @typedef {object} PriceRates
 * @property {number} uncachedInput - Cost units per uncached input token.
 * @property {number} cacheRead - Cost units per cache-read token.
 * @property {number} cacheWrite - Cost units per cache-write token.
 * @property {number} output - Cost units per output token.
 */

/**
 * @typedef {object} PricedRoute
 * @property {string} canonical - Canonical model id from the official price table.
 * @property {string} displayName - Official display name of the model.
 * @property {string} version - Official model version identifier.
 * @property {{ peak: PriceRates, off: PriceRates }} rates - Peak and off-peak per-token cost units.
 */

const FLASH_MODEL = 'deepseek-flash';
const PRO_MODEL = 'deepseek-v4-pro';

const FLASH_PRICES = Object.freeze({
  displayName: 'DeepSeek-V4.1-Flash',
  version: 'DeepSeek-V4.1-Flash-1214',
  rates: Object.freeze({
    peak: Object.freeze({ uncachedInput: 200, cacheRead: 4, cacheWrite: 0, output: 800 }),
    off: Object.freeze({ uncachedInput: 100, cacheRead: 2, cacheWrite: 0, output: 400 }),
  }),
});

const PRO_PRICES = Object.freeze({
  displayName: 'DeepSeek-V4-Pro',
  version: 'DeepSeek-V4-Pro-0813',
  rates: Object.freeze({
    peak: Object.freeze({ uncachedInput: 900, cacheRead: 30, cacheWrite: 0, output: 2700 }),
    off: Object.freeze({ uncachedInput: 450, cacheRead: 15, cacheWrite: 0, output: 1350 }),
  }),
});

/** Official list prices keyed by canonical model id. */
const PRICE_TABLE = Object.freeze({
  [FLASH_MODEL]: FLASH_PRICES,
  [PRO_MODEL]: PRO_PRICES,
});

/** Model ids accepted by the official route; retired Flash aliases bill as Flash. */
const MODEL_ALIASES = new Map([
  [FLASH_MODEL, FLASH_MODEL],
  ['deepseek-v4-flash', FLASH_MODEL],
  ['deepseek-v4-flash-vision-exp', FLASH_MODEL],
  [PRO_MODEL, PRO_MODEL],
]);

/** Canonical model id -> official price entry. */
const MODEL_PRICES = new Map(Object.entries(PRICE_TABLE));

/** Only the two first-party DeepSeek routes use the official price table. */
const OFFICIAL_PROVIDERS = new Set(['deepseek-account', 'deepseek-official']);

/**
 * Split a route key at the first slash (provider ids never contain one).
 * @param {string} routeKey - Route key in `provider/model` form.
 * @returns {{ provider: string, model: string }} Provider and model parts; the model is empty when the key has no inner slash.
 */
export function splitRouteKey(routeKey) {
  const slash = routeKey.indexOf('/');
  if (slash <= 0 || slash === routeKey.length - 1) {
    return { provider: routeKey, model: '' };
  }
  return { provider: routeKey.slice(0, slash), model: routeKey.slice(slash + 1) };
}

/**
 * Look up the official price entry for one route, or null when it is not a priced DeepSeek route.
 * @param {string} routeKey - Route key in `provider/model` form.
 * @returns {PricedRoute | null} Official price entry with canonical model id, or null when the route is unpriced.
 */
export function priceForRouteKey(routeKey) {
  const { provider, model } = splitRouteKey(routeKey);
  if (!OFFICIAL_PROVIDERS.has(provider)) {
    return null;
  }
  const canonical = MODEL_ALIASES.get(model);
  if (canonical === undefined) {
    return null;
  }
  const price = MODEL_PRICES.get(canonical);
  if (price === undefined) {
    return null;
  }
  return { canonical, ...price };
}

export const pricingApi = Object.fromEntries([
  ['PRICE_TABLE', PRICE_TABLE],
  ['priceForRouteKey', priceForRouteKey],
]);
