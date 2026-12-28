import { BUCKET_KEYS } from '../../shared/billing.js';

/**
 * @typedef {object} TokenBuckets
 * @property {number} uncachedInput - Uncached prompt input tokens.
 * @property {number} cacheRead - Prompt tokens served from cache.
 * @property {number} cacheWrite - Prompt tokens written to cache.
 * @property {number} output - Generated output tokens.
 */

/**
 * @typedef {object} RouteUsage
 * @property {string} routeKey - Combined `provider/model` route key.
 * @property {TokenBuckets} peak - Tokens accumulated during peak periods.
 * @property {TokenBuckets} off - Tokens accumulated during off-peak periods.
 */

/**
 * @typedef {object} LastAttempt
 * @property {number} turn - Zero-based Session turn index.
 * @property {number} step - Zero-based step index within the turn.
 * @property {string} routeKey - Route key billed for the attempt.
 * @property {'peak' | 'off'} period - Billing period fixed at attempt start.
 * @property {TokenBuckets} buckets - Token buckets attributed to the attempt.
 */

/**
 * @typedef {object} ProjectionState
 * @property {string | null} routeKey - Route from the latest request/context, or null.
 * @property {'peak' | 'off' | null} period - Period from the latest step or retry start, or null.
 * @property {LastAttempt | null} last - Latest assistant sample, or null after a retry.
 * @property {RouteUsage[]} routes - Per-route token totals in first-seen order.
 */

/**
 * Create a fresh zeroed token bucket.
 * @returns {TokenBuckets} Bucket with all four token counters set to zero.
 */
export function zeroBuckets() {
  return { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
}

/**
 * Create fresh zeroed buckets for both billing periods.
 * @returns {{ peak: TokenBuckets, off: TokenBuckets }} Independent peak and off-peak zero buckets.
 */
export function emptyPeriods() {
  return { peak: zeroBuckets(), off: zeroBuckets() };
}

/**
 * Fresh plain-JSON projection state for an empty log.
 * @returns {ProjectionState} Empty state with no route, period, last attempt, or routes.
 */
export function createInitialState() {
  return { routeKey: null, period: null, last: null, routes: [] };
}

/**
 * Check whether a value is a non-negative safe integer token count.
 * @param {unknown} value - Candidate token count.
 * @returns {boolean} True when the value is a non-negative safe integer.
 */
export function isCount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Read one field named by a trusted key list from a non-null object.
 * @param {object} record - Object being inspected.
 * @param {string} key - Field name taken from the bucket key list.
 * @returns {unknown} Stored field value, or undefined when the field is absent.
 */
function readField(record, key) {
  return Reflect.get(record, key);
}

/**
 * Check that every requested key holds a valid token count.
 * @param {unknown} value - Candidate token bucket object.
 * @param {string[]} [keys] - Keys that must hold valid counts; defaults to BUCKET_KEYS.
 * @returns {boolean} True when value is an object with a valid count for every requested key.
 */
export function isBucket(value, keys = BUCKET_KEYS) {
  return (
    value !== null &&
    typeof value === 'object' &&
    keys.every((key) => isCount(readField(value, key)))
  );
}

/**
 * Compare two token buckets field by field.
 * @param {TokenBuckets} left - First bucket.
 * @param {TokenBuckets} right - Second bucket.
 * @returns {boolean} True when all four token counters match.
 */
export function bucketsEqual(left, right) {
  return (
    left.uncachedInput === right.uncachedInput &&
    left.cacheRead === right.cacheRead &&
    left.cacheWrite === right.cacheWrite &&
    left.output === right.output
  );
}

/**
 * Add or subtract token buckets without mutating either input.
 * @param {TokenBuckets} left - Base bucket.
 * @param {TokenBuckets} right - Bucket to add or subtract.
 * @param {number} [sign] - Use `1` to add `right` and `-1` to subtract it; defaults to 1.
 * @returns {TokenBuckets} New bucket holding `left + sign * right` for each counter.
 */
export function addBuckets(left, right, sign = 1) {
  return {
    uncachedInput: left.uncachedInput + sign * right.uncachedInput,
    cacheRead: left.cacheRead + sign * right.cacheRead,
    cacheWrite: left.cacheWrite + sign * right.cacheWrite,
    output: left.output + sign * right.output,
  };
}

/**
 * Sum the four token counters of one bucket.
 * @param {TokenBuckets} bucket - Token bucket to sum.
 * @returns {number} Total token count across all four buckets.
 */
export function sumBucket(bucket) {
  return bucket.uncachedInput + bucket.cacheRead + bucket.cacheWrite + bucket.output;
}

/**
 * Apply a bucket delta to the selected period of one route record.
 * @param {RouteUsage} route - Existing route totals.
 * @param {'peak' | 'off'} period - Billing period bucket to adjust.
 * @param {TokenBuckets} delta - Token counts to apply.
 * @param {number} sign - `1` to add `delta`, `-1` to subtract it.
 * @returns {RouteUsage} New route record with the selected period updated.
 */
function adjustPeriod(route, period, delta, sign) {
  switch (period) {
    case 'peak': {
      return { ...route, peak: addBuckets(route.peak, delta, sign) };
    }
    case 'off': {
      return { ...route, off: addBuckets(route.off, delta, sign) };
    }
    default: {
      throw new TypeError('sessionBilling: invalid period');
    }
  }
}

/**
 * Return a new routes array with one route/period bucket adjusted.
 * @param {RouteUsage[]} routes - Existing per-route token totals.
 * @param {string} routeKey - Route key whose totals are adjusted.
 * @param {'peak' | 'off'} period - Billing period bucket to adjust.
 * @param {TokenBuckets} delta - Token counts to add or subtract.
 * @param {number} sign - `1` to add `delta`, `-1` to subtract it.
 * @returns {RouteUsage[]} New array with the adjusted route appended or replaced.
 */
export function adjustRoutes(routes, routeKey, period, delta, sign) {
  const index = routes.findIndex((route) => route.routeKey === routeKey);
  const previous =
    index >= 0 ? routes.at(index) : { routeKey, peak: zeroBuckets(), off: zeroBuckets() };
  const next = adjustPeriod(previous, period, delta, sign);
  if (index >= 0) {
    return routes.map((route, routeIndex) => (routeIndex === index ? next : route));
  }
  return [...routes, next];
}
