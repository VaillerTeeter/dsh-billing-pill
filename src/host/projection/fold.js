import { billingPeriodAt } from '../calendar.js';

import { adjustRoutes, bucketsEqual, isCount } from './state.js';
import { bucketsFromUsage, messageRouteKey, routeKeyOf, usageOf } from './usage.js';

const ASSISTANT_MESSAGE = 'assistant/message';
const ASSISTANT_ATTEMPT = 'assistant/attempt';

/**
 * @typedef {import('./state.js').ProjectionState} ProjectionState
 */

/**
 * @typedef {import('./state.js').TokenBuckets} TokenBuckets
 */

/**
 * @typedef {import('./state.js').LastAttempt} LastAttempt
 */

/**
 * Check whether the stored last attempt is the given turn and step.
 * @param {LastAttempt | null} last - Stored last attempt, if any.
 * @param {unknown} turn - Candidate turn index from the event.
 * @param {unknown} step - Candidate step index from the event.
 * @returns {boolean} True when `last` exists and matches both indexes.
 */
function sameAttempt(last, turn, step) {
  return last !== null && last.turn === turn && last.step === step;
}

/**
 * Apply one `request/context` event to the route used by the next request.
 * @param {ProjectionState} state - Previous projection state.
 * @param {object} event - Committed `request/context` event.
 * @returns {ProjectionState} State with the updated route, or the same state when unchanged.
 */
function applyRequestContext(state, event) {
  const nextRoute = routeKeyOf(event.data?.provider, event.data?.model);
  if (nextRoute === null || nextRoute === state.routeKey) {
    return state;
  }
  return { ...state, routeKey: nextRoute };
}

/**
 * Apply one `step/start` event, fixing the billing period at attempt start.
 * @param {ProjectionState} state - Previous projection state.
 * @param {object} event - Committed `step/start` event.
 * @returns {ProjectionState} State with the updated period, or the same state when unchanged.
 */
function applyStepStart(state, event) {
  const nextPeriod = billingPeriodAt(event.time);
  if (nextPeriod === state.period) {
    return state;
  }
  return { ...state, period: nextPeriod };
}

/**
 * Apply one `llm/retry-started` event, ending the previous replacement scope
 * and fixing the next attempt's billing period from the retry start time.
 * @param {ProjectionState} state - Previous projection state.
 * @param {object} event - Committed `llm/retry-started` event.
 * @returns {ProjectionState} State with the last attempt cleared and period updated as needed.
 */
function applyRetryStarted(state, event) {
  const resetLast = sameAttempt(state.last, event.data?.turn, event.data?.step);
  const nextPeriod = billingPeriodAt(event.time);
  if (!resetLast && nextPeriod === state.period) {
    return state;
  }
  const next = resetLast ? { ...state, last: null } : state;
  return nextPeriod === next.period ? next : { ...next, period: nextPeriod };
}

/**
 * Attribute validated usage buckets to one turn/step attempt.
 * @param {ProjectionState} state - Previous projection state.
 * @param {object} event - Committed assistant event that supplied the sample.
 * @param {{ buckets: TokenBuckets, turn: number, step: number }} attempt - Validated sample identity.
 * @returns {ProjectionState} Updated state with the sample attributed, or the same state when unchanged.
 */
function applyUsageBuckets(state, event, attempt) {
  const { buckets, turn, step } = attempt;
  const previous = sameAttempt(state.last, turn, step) ? state.last : null;
  if (previous !== null && bucketsEqual(previous.buckets, buckets)) {
    return state;
  }
  const baseRoutes =
    previous === null
      ? state.routes
      : adjustRoutes(state.routes, previous.routeKey, previous.period, previous.buckets, -1);
  const routeKey = resolveUsageRouteKey(event, state, previous);
  const period = previous?.period ?? state.period ?? billingPeriodAt(event.time);
  const routes = adjustRoutes(baseRoutes, routeKey, period, buckets, 1);
  return {
    ...state,
    routes,
    last: { turn, step, routeKey, period, buckets },
  };
}

/**
 * Choose the route key that bills the current usage sample.
 * @param {object} event - Committed assistant event.
 * @param {ProjectionState} state - Previous projection state.
 * @param {LastAttempt | null} previous - Previous sample for the same turn and step, if any.
 * @returns {string} Message route, then previous sample route, then pending route, then `unknown/unknown`.
 */
function resolveUsageRouteKey(event, state, previous) {
  const messageRoute = event.type === ASSISTANT_MESSAGE ? messageRouteKey(event) : null;
  return messageRoute ?? previous?.routeKey ?? state.routeKey ?? 'unknown/unknown';
}

/**
 * Apply one assistant usage-bearing event.
 * @param {ProjectionState} state - Previous projection state.
 * @param {object} event - Committed `assistant/message` or `assistant/attempt` event.
 * @returns {ProjectionState} State with the usage sample attributed, or the same state when ignored.
 */
function applyUsageEvent(state, event) {
  const sample = usageOf(event);
  if (sample === undefined) {
    return state;
  }
  const buckets = bucketsFromUsage(sample);
  if (buckets === null) {
    return state;
  }
  const turn = event.data?.turn;
  const step = event.data?.step;
  if (!(isCount(turn) && isCount(step))) {
    return state;
  }
  return applyUsageBuckets(state, event, { buckets, turn, step });
}

/**
 * Pure transition over one committed Session event.
 *
 * - `request/context` tracks the route used by the next request.
 * - `step/start` (and `llm/retry-started`) fixes the billing period from the
 * attempt's start time; settlement time does not change that period.
 * - `assistant/message` / `assistant/attempt` carry provider usage. A later
 * sample for the same turn+step replaces the earlier sample, exactly like the
 * built-in `tokenUsage` projection; `llm/retry-started` ends that replacement
 * scope so each billed attempt is counted.
 * - Every other event returns the same state reference.
 * @param {ProjectionState} state - Previous plain-JSON projection state.
 * @param {unknown} event - Committed Session event; non-object values are ignored.
 * @returns {ProjectionState} Next state, or the same state reference when the event does not affect billing.
 */
export function foldEvent(state, event) {
  if (!event || typeof event !== 'object') {
    return state;
  }
  switch (event.type) {
    case 'request/context': {
      return applyRequestContext(state, event);
    }
    case 'step/start': {
      return applyStepStart(state, event);
    }
    case 'llm/retry-started': {
      return applyRetryStarted(state, event);
    }
    case ASSISTANT_MESSAGE:
    case ASSISTANT_ATTEMPT: {
      return applyUsageEvent(state, event);
    }
    default: {
      return state;
    }
  }
}

export const foldApi = Object.fromEntries([['foldEvent', foldEvent]]);
