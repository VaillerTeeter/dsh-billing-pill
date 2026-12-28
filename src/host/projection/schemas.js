import { isBucket, isCount } from './state.js';

/**
 * Check whether a candidate value is a non-null object.
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True when value is a non-null object.
 */
function isRecord(value) {
  return value !== null && typeof value === 'object';
}

/**
 * Check whether a candidate value is one of the two billing periods.
 * @param {unknown} value - Candidate billing period.
 * @returns {boolean} True for `peak` or `off`.
 */
function isPeriod(value) {
  return value === 'peak' || value === 'off';
}

/**
 * Validate one persisted route total record.
 * @param {unknown} route - Candidate route entry.
 * @returns {boolean} True when the entry has a route key and valid peak/off buckets.
 */
function isValidRoute(route) {
  return (
    isRecord(route) &&
    typeof route.routeKey === 'string' &&
    isBucket(route.peak) &&
    isBucket(route.off)
  );
}

/**
 * Validate one persisted last-attempt record.
 * @param {unknown} last - Candidate last attempt.
 * @returns {boolean} True when the attempt has valid turn, step, route, period, and buckets.
 */
function isValidLastAttempt(last) {
  return (
    isRecord(last) &&
    isCount(last.turn) &&
    isCount(last.step) &&
    typeof last.routeKey === 'string' &&
    isPeriod(last.period) &&
    isBucket(last.buckets)
  );
}

/**
 * Reject a candidate state whose top-level fields are missing or mistyped.
 * @param {unknown} value - Candidate persisted state.
 * @returns {void} Throws a TypeError on the first invalid field.
 */
function assertStateEnvelope(value) {
  if (!isRecord(value)) {
    throw new TypeError('sessionBilling: state must be an object');
  }
  if (value.routeKey !== null && typeof value.routeKey !== 'string') {
    throw new TypeError('sessionBilling: invalid routeKey');
  }
  if (value.period !== null && !isPeriod(value.period)) {
    throw new TypeError('sessionBilling: invalid period');
  }
  if (!Array.isArray(value.routes)) {
    throw new TypeError('sessionBilling: routes must be an array');
  }
}

/**
 * Reject the first persisted route entry with an invalid shape.
 * @param {unknown[]} routes - Candidate route entries from a validated state envelope.
 * @returns {void} Throws a TypeError when any route entry is invalid.
 */
function assertValidRoutes(routes) {
  for (const route of routes) {
    if (!isValidRoute(route)) {
      throw new TypeError('sessionBilling: invalid route');
    }
  }
}

/**
 * Reject a persisted last-attempt field unless it is null or valid.
 * @param {unknown} last - Candidate last-attempt field.
 * @returns {void} Throws a TypeError when last is neither null nor a valid attempt.
 */
function assertValidLastAttempt(last) {
  if (last !== null && !isValidLastAttempt(last)) {
    throw new TypeError('sessionBilling: invalid last attempt');
  }
}

/** Runtime validator for persisted projection state. */
export const stateSchema = {
  /**
   * Validate a persisted state object without normalizing or copying it.
   * @param {unknown} value - Candidate state decoded from durable storage.
   * @returns {import('./state.js').ProjectionState} The same validated state object.
   */
  parse(value) {
    assertStateEnvelope(value);
    assertValidRoutes(value.routes);
    assertValidLastAttempt(value.last);
    return value;
  },
};

/** Runtime validator for the client-visible wire view. */
export const viewSchema = {
  /**
   * Validate a client-visible billing view without normalizing or copying it.
   * @param {unknown} value - Candidate wire view.
   * @returns {import('./view.js').BillingView} The same validated view object.
   */
  parse(value) {
    if (
      !isRecord(value) ||
      value.version !== 1 ||
      !isCount(value.totalUnits) ||
      !isCount(value.totalTokens) ||
      !Array.isArray(value.routes)
    ) {
      throw new TypeError('sessionBilling: invalid view');
    }
    return value;
  },
};
