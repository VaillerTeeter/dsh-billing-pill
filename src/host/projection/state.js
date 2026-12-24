import { BUCKET_KEYS } from '../../shared/billing.js';

export function zeroBuckets() {
  return { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
}

export function emptyPeriods() {
  return { peak: zeroBuckets(), off: zeroBuckets() };
}

/** Fresh plain-JSON projection state for an empty log. */
export function createInitialState() {
  return { routeKey: null, period: null, last: null, routes: [] };
}

export function isCount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isBucket(value, keys = BUCKET_KEYS) {
  return value !== null && typeof value === 'object'
    && keys.every(key => isCount(value[key]));
}

export function bucketsEqual(left, right) {
  return left.uncachedInput === right.uncachedInput
    && left.cacheRead === right.cacheRead
    && left.cacheWrite === right.cacheWrite
    && left.output === right.output;
}

export function addBuckets(left, right, sign = 1) {
  return {
    uncachedInput: left.uncachedInput + sign * right.uncachedInput,
    cacheRead: left.cacheRead + sign * right.cacheRead,
    cacheWrite: left.cacheWrite + sign * right.cacheWrite,
    output: left.output + sign * right.output,
  };
}

export function sumBucket(bucket) {
  return bucket.uncachedInput + bucket.cacheRead + bucket.cacheWrite + bucket.output;
}

/** Return a new routes array with one route/period bucket adjusted. */
export function adjustRoutes(routes, routeKey, period, delta, sign) {
  const index = routes.findIndex(route => route.routeKey === routeKey);
  const previous = index >= 0 ? routes[index] : { routeKey, peak: zeroBuckets(), off: zeroBuckets() };
  const next = { ...previous, [period]: addBuckets(previous[period], delta, sign) };
  if (index >= 0) {
    const copy = routes.slice();
    copy[index] = next;
    return copy;
  }
  return [...routes, next];
}
