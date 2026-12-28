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
import { calendarApi } from './host/calendar.js';
import { apply as applyPlugin, inject as pluginInject } from './host/plugin.js';
import { pricingApi } from './host/pricing.js';
import { foldApi } from './host/projection/fold.js';
import { projectionApi } from './host/projection/index.js';
import { stateProjectionApi } from './host/projection/state.js';
import { viewApi } from './host/projection/view.js';
import { billingApi } from './shared/billing.js';

export function apply(ctx) {
  return applyPlugin(ctx);
}

export const inject = [...pluginInject];

export const {
  BUCKET_KEYS,
  COST_UNIT,
  COST_UNITS_PER_YUAN,
  CURRENCY,
  HOLIDAY_CALENDAR_THROUGH,
  PROJECTION_KEY,
  TIME_ZONE,
} = billingApi;

export const { CN_HOLIDAYS, HOLIDAY_RANGES, billingPeriodAt } = calendarApi;

export const { PRICE_TABLE, priceForRouteKey } = pricingApi;

export const { createInitialState } = stateProjectionApi;

export const { foldEvent } = foldApi;

export const { viewState } = viewApi;

export const { billingProjection } = projectionApi;
