import { COST_UNIT, PROJECTION } from '../constants.js';

// Display rates per million tokens, matching the host table. Only used to
// render the calculation text; all amounts come from the host projection.
export const RATE_TEXT = {
  'deepseek-flash': {
    off: { uncachedInput: '¥1', cacheRead: '¥0.02', cacheWrite: '¥0', output: '¥4' },
    peak: { uncachedInput: '¥2', cacheRead: '¥0.04', cacheWrite: '¥0', output: '¥8' },
  },
  'deepseek-v4-pro': {
    off: { uncachedInput: '¥4.5', cacheRead: '¥0.15', cacheWrite: '¥0', output: '¥13.5' },
    peak: { uncachedInput: '¥9', cacheRead: '¥0.3', cacheWrite: '¥0', output: '¥27' },
  },
};
export const BUCKETS = [
  ['uncachedInput', 'bucketUncachedInput'],
  ['cacheRead', 'bucketCacheRead'],
  ['cacheWrite', 'bucketCacheWrite'],
  ['output', 'bucketOutput'],
];
export const PERIODS = [
  ['off', 'periodOff'],
  ['peak', 'periodPeak'],
];

export function formatTokens(value) {
  return Number(value || 0).toLocaleString('en-US');
}

export function formatCost(units, digits = 4) {
  const value = Number(units || 0) / COST_UNIT;
  if (value > 0 && value < 0.00005) return '< ¥0.0001';
  return `¥${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatPill(units) {
  const value = Number(units || 0) / COST_UNIT;
  if (value === 0) return '¥0.00';
  if (value < 0.005) return '<¥0.01';
  return `¥${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isBillingView(value) {
  return value !== null && typeof value === 'object'
    && typeof value.totalUnits === 'number' && typeof value.totalTokens === 'number'
    && Array.isArray(value.routes);
}

/** All descendant subagent Session ids of `rootId`, using Session-list rows and the parent's catalog. */
export function collectSubagentIds(rootId, byId, catalog) {
  const childrenByParent = new Map();
  if (byId && typeof byId === 'object') {
    for (const row of Object.values(byId)) {
      if (!row || typeof row.id !== 'string' || typeof row.parentId !== 'string') continue;
      if (row.origin !== 'subagent') continue;
      let bucket = childrenByParent.get(row.parentId);
      if (bucket === undefined) { bucket = []; childrenByParent.set(row.parentId, bucket); }
      if (!bucket.includes(row.id)) bucket.push(row.id);
    }
  }
  if (Array.isArray(catalog)) {
    let bucket = childrenByParent.get(rootId);
    if (bucket === undefined) { bucket = []; childrenByParent.set(rootId, bucket); }
    for (const entry of catalog) {
      if (entry && typeof entry.id === 'string' && !bucket.includes(entry.id)) bucket.push(entry.id);
    }
  }
  const visited = new Set([rootId]);
  const result = [];
  const queue = [rootId];
  for (let head = 0; head < queue.length; head += 1) {
    const parent = queue[head];
    const children = childrenByParent.get(parent) || [];
    for (const childId of children) {
      if (visited.has(childId)) continue;
      visited.add(childId);
      result.push(childId);
      queue.push(childId);
    }
  }
  return result;
}

/** Prefer the opened Session's live projections, then the list row's summary block. */
export function billingViewOf(sessionsState, sessionId) {
  const opened = sessionsState?.projectionsBySession?.[sessionId]?.values?.[PROJECTION];
  if (isBillingView(opened)) return opened;
  const summary = sessionsState?.byId?.[sessionId]?.projectionValues?.[PROJECTION];
  return isBillingView(summary) ? summary : undefined;
}

export function emptyBucket() {
  return { tokens: 0, units: 0 };
}

export function emptyPeriod() {
  return {
    tokens: { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    units: { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    totalUnits: 0,
    totalTokens: 0,
  };
}

/** Sum route breakdowns from the main Session and its subagent Sessions by route. */
export function combineRoutes(views) {
  const combined = new Map();
  for (const view of views) {
    for (const route of view.routes) {
      let target = combined.get(route.routeKey);
      if (target === undefined) {
        target = {
          routeKey: route.routeKey,
          provider: route.provider,
          model: route.model,
          priced: route.priced,
          label: route.label,
          priceModel: route.priceModel,
          totalUnits: 0,
          totalTokens: 0,
          periods: { off: emptyPeriod(), peak: emptyPeriod() },
        };
        combined.set(route.routeKey, target);
      }
      target.totalUnits += route.totalUnits || 0;
      target.totalTokens += route.totalTokens || 0;
      for (const [periodKey] of PERIODS) {
        const source = route.periods?.[periodKey];
        if (!source) continue;
        const dest = target.periods[periodKey];
        dest.totalUnits += source.totalUnits || 0;
        dest.totalTokens += source.totalTokens || 0;
        for (const [bucket] of BUCKETS) {
          dest.tokens[bucket] += source.tokens?.[bucket] || 0;
          dest.units[bucket] += source.bucketUnits?.[bucket] || 0;
        }
      }
    }
  }
  return Array.from(combined.values());
}
