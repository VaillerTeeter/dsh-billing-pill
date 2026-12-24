/**
 * Host half of the Session billing bundle.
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

export const inject = ['sessionProjections'];

export const PROJECTION_KEY = 'sessionBilling';
export const COST_UNIT = 1e-8; // one cost unit is 1e-8 CNY
export const CURRENCY = 'CNY';
export const TIME_ZONE = 'Asia/Shanghai';
export const HOLIDAY_CALENDAR_THROUGH = 2027;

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

const BUCKET_KEYS = Object.freeze(['uncachedInput', 'cacheRead', 'cacheWrite', 'output']);

/**
 * Chinese statutory holiday dates (full-day off-peak on DeepSeek). Weekends
 * are detected separately, including adjusted weekend workdays, so only the
 * official holiday periods are listed here.
 *
 * Sources: State Council notices for 2026 (国办发明电〔2025〕7号) and 2027
 * (国办发明电〔2026〕10号); dates below follow the published holiday periods.
 * 2027 Spring Festival starts Friday 2027-02-05 per the notice's correction.
 */
function dateRange(start, end) {
  const dates = [];
  let time = Date.parse(`${start}T00:00:00Z`);
  const last = Date.parse(`${end}T00:00:00Z`);
  while (time <= last) {
    dates.push(new Date(time).toISOString().slice(0, 10));
    time += 24 * 60 * 60 * 1000;
  }
  return dates;
}

export const HOLIDAY_RANGES = Object.freeze([
  // 2026
  ['2026-01-01', '2026-01-03'],
  ['2026-02-15', '2026-02-23'],
  ['2026-04-04', '2026-04-06'],
  ['2026-05-01', '2026-05-05'],
  ['2026-06-19', '2026-06-21'],
  ['2026-09-25', '2026-09-27'],
  ['2026-10-01', '2026-10-07'],
  // 2027
  ['2027-01-01', '2027-01-03'],
  ['2027-02-05', '2027-02-13'],
  ['2027-04-03', '2027-04-05'],
  ['2027-05-01', '2027-05-05'],
  ['2027-06-09', '2027-06-09'],
  ['2027-09-15', '2027-09-15'],
  ['2027-10-01', '2027-10-07'],
]);

export const CN_HOLIDAYS = new Set(HOLIDAY_RANGES.flatMap(([start, end]) => dateRange(start, end)));

/**
 * Classify one attempt start into DeepSeek's billing period.
 *
 * Rule (official pricing page, 2026-12-23): Beijing time Monday–Friday
 * excluding Chinese statutory holidays, 09:00–12:00 and 14:00–18:00 are peak;
 * every other time is off-peak, including weekends and Chinese statutory
 * holidays in full. Off-peak is half the peak price.
 *
 * @param {number} timeMs epoch milliseconds of the request/attempt start.
 * @returns {'peak' | 'off'} billing period.
 */
export function billingPeriodAt(timeMs) {
  if (!Number.isFinite(timeMs)) return 'off';
  // Asia/Shanghai is UTC+8 with no DST.
  const shanghai = new Date(timeMs + 8 * 60 * 60 * 1000);
  const day = shanghai.getUTCDay();
  if (day === 0 || day === 6) return 'off';
  const date = shanghai.toISOString().slice(0, 10);
  if (CN_HOLIDAYS.has(date)) return 'off';
  const minutes = shanghai.getUTCHours() * 60 + shanghai.getUTCMinutes();
  const peak = (minutes >= 9 * 60 && minutes < 12 * 60)
    || (minutes >= 14 * 60 && minutes < 18 * 60);
  return peak ? 'peak' : 'off';
}

function zeroBuckets() {
  return { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
}

function emptyPeriods() {
  return { peak: zeroBuckets(), off: zeroBuckets() };
}

/** Fresh plain-JSON projection state for an empty log. */
export function createInitialState() {
  return { routeKey: null, period: null, last: null, routes: [] };
}

function isCount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isBucket(value, keys = BUCKET_KEYS) {
  return value !== null && typeof value === 'object'
    && keys.every(key => isCount(value[key]));
}

/** Provider usage → the four disjoint persisted buckets, or null when malformed. */
function bucketsFromUsage(usage) {
  if (usage === null || typeof usage !== 'object') return null;
  if (!isCount(usage.inputTokens) || !isCount(usage.outputTokens)) return null;
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  if (!isCount(cacheRead) || !isCount(cacheWrite)) return null;
  return {
    uncachedInput: usage.inputTokens,
    cacheRead,
    cacheWrite,
    output: usage.outputTokens,
  };
}

function lastStreamUsage(stream) {
  if (!Array.isArray(stream)) return undefined;
  for (let i = stream.length - 1; i >= 0; i -= 1) {
    const item = stream[i];
    if (item && item.chunk && item.chunk.type === 'usage' && item.chunk.usage) return item.chunk.usage;
  }
  return undefined;
}

/** Mirrors the tokenUsage projection: `assistant/message.usage` wins, then final stream sample. */
function usageOf(event) {
  if (event.type === 'assistant/message' && event.data.usage !== undefined) return event.data.usage;
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined;
  return lastStreamUsage(event.data.stream);
}

function routeKeyOf(provider, model) {
  return typeof provider === 'string' && provider !== '' && typeof model === 'string' && model !== ''
    ? `${provider}/${model}`
    : null;
}

function messageRouteKey(event) {
  const source = event.type === 'assistant/message' ? event.data.message?.source : undefined;
  return routeKeyOf(source?.provider, source?.model);
}

function bucketsEqual(left, right) {
  return left.uncachedInput === right.uncachedInput
    && left.cacheRead === right.cacheRead
    && left.cacheWrite === right.cacheWrite
    && left.output === right.output;
}

function addBuckets(left, right, sign = 1) {
  return {
    uncachedInput: left.uncachedInput + sign * right.uncachedInput,
    cacheRead: left.cacheRead + sign * right.cacheRead,
    cacheWrite: left.cacheWrite + sign * right.cacheWrite,
    output: left.output + sign * right.output,
  };
}

function sumBucket(bucket) {
  return bucket.uncachedInput + bucket.cacheRead + bucket.cacheWrite + bucket.output;
}

/** Return a new routes array with one route/period bucket adjusted. */
function adjustRoutes(routes, routeKey, period, delta, sign) {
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

/** Split a route key at the first slash (provider ids never contain one). */
function splitRouteKey(routeKey) {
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

/** Minimal runtime schemas (the registry only calls `.parse`). */
const bucketShape = value => isBucket(value);
const stateSchema = {
  parse(value) {
    if (value === null || typeof value !== 'object') throw new TypeError('sessionBilling: state must be an object');
    if (value.routeKey !== null && typeof value.routeKey !== 'string') throw new TypeError('sessionBilling: invalid routeKey');
    if (value.period !== null && value.period !== 'peak' && value.period !== 'off') throw new TypeError('sessionBilling: invalid period');
    if (!Array.isArray(value.routes)) throw new TypeError('sessionBilling: routes must be an array');
    for (const route of value.routes) {
      if (route === null || typeof route !== 'object' || typeof route.routeKey !== 'string'
        || !bucketShape(route.peak) || !bucketShape(route.off)) {
        throw new TypeError('sessionBilling: invalid route');
      }
    }
    if (value.last !== null) {
      const last = value.last;
      if (last === null || typeof last !== 'object'
        || !isCount(last.turn) || !isCount(last.step) || typeof last.routeKey !== 'string'
        || (last.period !== 'peak' && last.period !== 'off') || !bucketShape(last.buckets)) {
        throw new TypeError('sessionBilling: invalid last attempt');
      }
    }
    return value;
  },
};

const viewSchema = {
  parse(value) {
    if (value === null || typeof value !== 'object' || value.version !== 1
      || !isCount(value.totalUnits) || !isCount(value.totalTokens) || !Array.isArray(value.routes)) {
      throw new TypeError('sessionBilling: invalid view');
    }
    return value;
  },
};

/** Projection definition; exported so tests and inspect can refer to it. */
export const billingProjection = {
  key: PROJECTION_KEY,
  stateVersion: 1,
  stateSchema,
  init: createInitialState,
  apply: foldEvent,
  wire: {
    viewSchema,
    view: viewState,
  },
};

/**
 * Register the projection on the plugin fiber. Awaiting registration inside an
 * async apply lets Cordis own the registration's disposal on unload/reload.
 * @param {any} ctx plugin context.
 */
export async function apply(ctx) {
  await ctx.sessionProjections.register(billingProjection);
}
