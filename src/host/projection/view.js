import { CURRENCY, HOLIDAY_CALENDAR_THROUGH, TIME_ZONE } from '../../shared/billing.js';
import { priceForRouteKey, splitRouteKey } from '../pricing.js';

import { sumBucket, zeroBuckets } from './state.js';

/**
 * @typedef {import('./state.js').TokenBuckets} TokenBuckets
 */

/**
 * @typedef {import('./state.js').RouteUsage} RouteUsage
 */

/**
 * @typedef {import('./state.js').ProjectionState} ProjectionState
 */

/**
 * @typedef {import('../pricing.js').PriceRates} PriceRates
 */

/**
 * @typedef {import('../pricing.js').PricedRoute} PricedRoute
 */

/**
 * @typedef {object} PeriodView
 * @property {TokenBuckets} tokens - Shallow copy of the period's token buckets.
 * @property {TokenBuckets} bucketUnits - Per-bucket cost in integer 1e-8 CNY units.
 * @property {number} totalUnits - Total cost units for the period.
 * @property {number} totalTokens - Total tokens for the period.
 */

/**
 * @typedef {object} RoutePrice
 * @property {{ peak: PeriodView, off: PeriodView }} periods - Priced peak and off-peak breakdowns.
 * @property {number} routeUnits - Combined cost units for both periods.
 */

/**
 * @typedef {object} RouteView
 * @property {string} routeKey - Combined `provider/model` route key.
 * @property {string} provider - Provider part of the route key.
 * @property {string} model - Model part of the route key.
 * @property {boolean} priced - True when the route matched the official price table.
 * @property {string | null} label - Official display name, or null when unpriced.
 * @property {string | null} priceModel - Canonical priced model id, or null when unpriced.
 * @property {number} totalUnits - Total cost units for both periods.
 * @property {number} totalTokens - Total tokens for both periods.
 * @property {{ peak: PeriodView, off: PeriodView }} periods - Peak and off-peak breakdowns.
 */

/**
 * @typedef {object} BillingView
 * @property {number} version - Wire format version, always 1.
 * @property {string} currency - Display currency code.
 * @property {string} timeZone - Billing time zone id.
 * @property {number} holidayCalendarThrough - Last calendar year covered by the holiday data.
 * @property {number} totalUnits - Total cost units across priced routes.
 * @property {number} totalTokens - Total tokens across all routes.
 * @property {number} pricedTokens - Tokens attributed to priced routes.
 * @property {number} unpricedTokens - Tokens attributed to unpriced routes.
 * @property {RouteView[]} routes - Non-empty route breakdowns in state order.
 */

const viewCache = new WeakMap();

/**
 * Price one token bucket with its period rates, or zero every counter when unpriced.
 * @param {TokenBuckets} tokens - Token bucket for one period.
 * @param {PriceRates | undefined} rates - Official rates for the period, or undefined when unpriced.
 * @returns {TokenBuckets} Integer cost units per bucket, all zero when unpriced.
 */
function priceBucket(tokens, rates) {
  if (rates === undefined) {
    return zeroBuckets();
  }
  return {
    uncachedInput: tokens.uncachedInput * rates.uncachedInput,
    cacheRead: tokens.cacheRead * rates.cacheRead,
    cacheWrite: tokens.cacheWrite * rates.cacheWrite,
    output: tokens.output * rates.output,
  };
}

/**
 * Build the priced view for one period of one route.
 * @param {TokenBuckets} tokens - Shallow copy of the period's token buckets.
 * @param {PriceRates | undefined} rates - Official rates for the period, or undefined when unpriced.
 * @returns {PeriodView} Period token copy, per-bucket units, and period totals.
 */
function buildPeriodView(tokens, rates) {
  const bucketUnits = priceBucket(tokens, rates);
  return {
    tokens,
    bucketUnits,
    totalUnits: sumBucket(bucketUnits),
    totalTokens: sumBucket(tokens),
  };
}

/**
 * Price both periods of one non-empty route.
 * @param {RouteUsage} route - Persisted route totals.
 * @param {PricedRoute | null} price - Official price entry, or null when unpriced.
 * @returns {RoutePrice} Peak and off-peak views plus combined route cost units.
 */
function priceRoutePeriods(route, price) {
  const peak = buildPeriodView({ ...route.peak }, price?.rates.peak);
  const off = buildPeriodView({ ...route.off }, price?.rates.off);
  return {
    periods: { peak, off },
    routeUnits: peak.totalUnits + off.totalUnits,
  };
}

/**
 * Build the priced view for one persisted route, or null when it holds no tokens.
 * @param {RouteUsage} route - Persisted route totals.
 * @returns {RouteView | null} Wire route breakdown, or null when both period buckets are empty.
 */
function viewRoute(route) {
  const routeTokens = sumBucket(route.peak) + sumBucket(route.off);
  if (routeTokens === 0) {
    return null;
  }
  const { provider, model } = splitRouteKey(route.routeKey);
  const price = priceForRouteKey(route.routeKey);
  const { periods, routeUnits } = priceRoutePeriods(route, price);
  return {
    routeKey: route.routeKey,
    provider,
    model,
    priced: price !== null,
    label: price?.displayName ?? null,
    priceModel: price?.canonical ?? null,
    totalUnits: routeUnits,
    totalTokens: routeTokens,
    periods,
  };
}

/**
 * Aggregate all non-empty route views into the complete wire view value.
 * @param {ProjectionState} state - Projection state to price.
 * @returns {BillingView} Fresh pricing view without touching the cache.
 */
function buildView(state) {
  const routes = [];
  let totalUnits = 0;
  let totalTokens = 0;
  let pricedTokens = 0;
  let unpricedTokens = 0;

  for (const route of state.routes) {
    const routeView = viewRoute(route);
    if (routeView === null) {
      continue;
    }
    totalUnits += routeView.totalUnits;
    totalTokens += routeView.totalTokens;
    if (routeView.priced) {
      pricedTokens += routeView.totalTokens;
    } else {
      unpricedTokens += routeView.totalTokens;
    }
    routes.push(routeView);
  }

  return {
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
}

/**
 * Price the token buckets into the client-visible wire value.
 * Cached by the routes array reference so updates that only change `last`,
 * `routeKey` or `period` reuse the same view object and do not republish.
 * @param {ProjectionState} state - Projection state produced by the fold.
 * @returns {BillingView} Priced view, cached by the identity of `state.routes`.
 */
export function viewState(state) {
  const cached = viewCache.get(state.routes);
  if (cached !== undefined) {
    return cached;
  }

  const view = buildView(state);
  viewCache.set(state.routes, view);
  return view;
}

export const viewApi = Object.fromEntries([['viewState', viewState]]);
