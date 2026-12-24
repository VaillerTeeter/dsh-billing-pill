import { BUCKET_KEYS, CURRENCY, HOLIDAY_CALENDAR_THROUGH, TIME_ZONE } from '../../shared/billing.js';
import { priceForRouteKey, splitRouteKey } from '../pricing.js';
import { sumBucket } from './state.js';

const viewCache = new WeakMap();

/**
 * Price the token buckets into the client-visible wire value.
 * Cached by the routes array reference so updates that only change `last`,
 * `routeKey` or `period` reuse the same view object and do not republish.
 *
 * @param {ReturnType<typeof createInitialState>} state projection state.
 */
export function viewState(state) {
  const cached = viewCache.get(state.routes);
  if (cached !== undefined) return cached;

  let totalUnits = 0;
  let totalTokens = 0;
  let pricedTokens = 0;
  let unpricedTokens = 0;
  const routes = [];

  for (const route of state.routes) {
    const routeTokens = sumBucket(route.peak) + sumBucket(route.off);
    if (routeTokens === 0) continue;
    const { provider, model } = splitRouteKey(route.routeKey);
    const price = priceForRouteKey(route.routeKey);
    const periods = {};
    let routeUnits = 0;
    for (const period of ['peak', 'off']) {
      const tokens = { ...route[period] };
      const rates = price?.rates[period];
      const bucketUnits = {};
      for (const key of BUCKET_KEYS) {
        bucketUnits[key] = rates === undefined ? 0 : tokens[key] * rates[key];
      }
      const units = sumBucket(bucketUnits);
      const periodTokens = sumBucket(tokens);
      routeUnits += units;
      periods[period] = {
        tokens,
        bucketUnits,
        totalUnits: units,
        totalTokens: periodTokens,
      };
    }
    const priced = price !== null;
    if (priced) pricedTokens += routeTokens;
    else unpricedTokens += routeTokens;
    totalUnits += routeUnits;
    totalTokens += routeTokens;
    routes.push({
      routeKey: route.routeKey,
      provider,
      model,
      priced,
      label: price?.displayName ?? null,
      priceModel: price?.canonical ?? null,
      totalUnits: routeUnits,
      totalTokens: routeTokens,
      periods,
    });
  }

  const view = {
    version: 1,
    currency: CURRENCY,
    timeZone: TIME_ZONE,
    holidayCalendarThrough: HOLIDAY_CALENDAR_THROUGH,
    totalUnits,
    totalTokens,
    pricedTokens,
    unpricedTokens,
    routes,
  };
  viewCache.set(state.routes, view);
  return view;
}
