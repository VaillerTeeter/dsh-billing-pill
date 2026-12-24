/**
 * Host entry for the Session billing bundle.
 *
 * Registers the client-visible `sessionBilling` session projection: a pure,
 * replayable fold over the durable Session log that attributes provider-reported
 * token usage to the request route and the DeepSeek peak/off-peak period.
 * The projection state stores only token buckets, never money; the wire view
 * prices those buckets with the bundled official CNY price table and returns
 * integer cost units of 1e-8 yuan so the client never does floating arithmetic.
 *
 * The estimate covers conversation model calls persisted as `assistant/message`
 * or `assistant/attempt` events. Auxiliary title-generation and server-side web
 * search model turns do not report usage into the Session log and are not part
 * of this projection. Direct Search/Fetch, OCR, TTS and ASR charges are separate.
 */
export { apply, inject } from './host/plugin.js';
export {
  BUCKET_KEYS,
  COST_UNIT,
  COST_UNITS_PER_YUAN,
  CURRENCY,
  HOLIDAY_CALENDAR_THROUGH,
  PROJECTION_KEY,
  TIME_ZONE,
} from './shared/billing.js';
export { CN_HOLIDAYS, HOLIDAY_RANGES, billingPeriodAt } from './host/calendar.js';
export { PRICE_TABLE, priceForRouteKey } from './host/pricing.js';
export { createInitialState } from './host/projection/state.js';
export { foldEvent } from './host/projection/fold.js';
export { viewState } from './host/projection/view.js';
export { billingProjection } from './host/projection.js';
