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
export const PRICE_TABLE = Object.freeze({
  'deepseek-flash': Object.freeze({
    displayName: 'DeepSeek-V4.1-Flash',
    version: 'DeepSeek-V4.1-Flash-1214',
    rates: Object.freeze({
      peak: Object.freeze({ uncachedInput: 200, cacheRead: 4, cacheWrite: 0, output: 800 }),
      off: Object.freeze({ uncachedInput: 100, cacheRead: 2, cacheWrite: 0, output: 400 }),
    }),
  }),
  'deepseek-v4-pro': Object.freeze({
    displayName: 'DeepSeek-V4-Pro',
    version: 'DeepSeek-V4-Pro-0813',
    rates: Object.freeze({
      peak: Object.freeze({ uncachedInput: 900, cacheRead: 30, cacheWrite: 0, output: 2700 }),
      off: Object.freeze({ uncachedInput: 450, cacheRead: 15, cacheWrite: 0, output: 1350 }),
    }),
  }),
});

/** Model ids accepted by the official route; retired Flash aliases bill as Flash. */
const MODEL_ALIASES = Object.freeze({
  'deepseek-flash': 'deepseek-flash',
  'deepseek-v4-flash': 'deepseek-flash',
  'deepseek-v4-flash-vision-exp': 'deepseek-flash',
  'deepseek-v4-pro': 'deepseek-v4-pro',
});

/** Only the two first-party DeepSeek routes use the official price table. */
const OFFICIAL_PROVIDERS = new Set(['deepseek-account', 'deepseek-official']);

/** Split a route key at the first slash (provider ids never contain one). */
export function splitRouteKey(routeKey) {
  const slash = routeKey.indexOf('/');
  if (slash <= 0 || slash === routeKey.length - 1) return { provider: routeKey, model: '' };
  return { provider: routeKey.slice(0, slash), model: routeKey.slice(slash + 1) };
}

/** Look up the official price entry for one route, or null when it is not a priced DeepSeek route. */
export function priceForRouteKey(routeKey) {
  const { provider, model } = splitRouteKey(routeKey);
  if (!OFFICIAL_PROVIDERS.has(provider)) return null;
  const canonical = MODEL_ALIASES[model];
  if (canonical === undefined) return null;
  return { canonical, ...PRICE_TABLE[canonical] };
}
