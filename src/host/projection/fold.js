import { billingPeriodAt } from '../calendar.js';
import { adjustRoutes, bucketsEqual, isCount } from './state.js';
import { bucketsFromUsage, messageRouteKey, routeKeyOf, usageOf } from './usage.js';

function sameAttempt(last, turn, step) {
  return last !== null && last.turn === turn && last.step === step;
}

/**
 * Pure transition over one committed Session event.
 *
 * - `request/context` tracks the route used by the next request.
 * - `step/start` (and `llm/retry-started`) fixes the billing period from the
 *   attempt's start time; settlement time does not change that period.
 * - `assistant/message` / `assistant/attempt` carry provider usage. A later
 *   sample for the same turn+step replaces the earlier sample, exactly like the
 *   built-in `tokenUsage` projection; `llm/retry-started` ends that replacement
 *   scope so each billed attempt is counted.
 * - Every other event returns the same state reference.
 *
 * @param {ReturnType<typeof createInitialState>} state previous plain-JSON state.
 * @param {any} event committed Session event.
 */
export function foldEvent(state, event) {
  if (!event || typeof event !== 'object') return state;

  if (event.type === 'request/context') {
    const nextRoute = routeKeyOf(event.data?.provider, event.data?.model);
    if (nextRoute === null || nextRoute === state.routeKey) return state;
    return { ...state, routeKey: nextRoute };
  }

  if (event.type === 'step/start') {
    const nextPeriod = billingPeriodAt(event.time);
    if (nextPeriod === state.period) return state;
    return { ...state, period: nextPeriod };
  }

  if (event.type === 'llm/retry-started') {
    const resetLast = sameAttempt(state.last, event.data?.turn, event.data?.step);
    const nextPeriod = billingPeriodAt(event.time);
    if (!resetLast && nextPeriod === state.period) return state;
    const next = resetLast ? { ...state, last: null } : state;
    return nextPeriod === next.period ? next : { ...next, period: nextPeriod };
  }

  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return state;

  const sample = usageOf(event);
  if (sample === undefined) return state;
  const buckets = bucketsFromUsage(sample);
  if (buckets === null) return state;
  const turn = event.data?.turn;
  const step = event.data?.step;
  if (!isCount(turn) || !isCount(step)) return state;

  const previous = sameAttempt(state.last, turn, step) ? state.last : null;
  if (previous !== null && bucketsEqual(previous.buckets, buckets)) return state;

  let routes = state.routes;
  if (previous !== null) {
    routes = adjustRoutes(routes, previous.routeKey, previous.period, previous.buckets, -1);
  }
  const routeKey = (event.type === 'assistant/message' ? messageRouteKey(event) : null)
    ?? previous?.routeKey
    ?? state.routeKey
    ?? 'unknown/unknown';
  const period = previous?.period ?? state.period ?? billingPeriodAt(event.time);
  routes = adjustRoutes(routes, routeKey, period, buckets, 1);

  return {
    ...state,
    routes,
    last: { turn, step, routeKey, period, buckets },
  };
}
