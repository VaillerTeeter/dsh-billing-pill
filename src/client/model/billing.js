import {
  COST_UNITS_PER_YUAN as COST_UNIT,
  PROJECTION_KEY as PROJECTION,
} from '../../shared/billing.js';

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

export function formatTokens(value = 0) {
  return Number(value).toLocaleString('en-US');
}

export function formatCost(units = 0, digits = 4) {
  const value = Number(units) / COST_UNIT;
  return value > 0 && value < 0.00005
    ? '< ¥0.0001'
    : `¥${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatPill(units = 0) {
  const value = Number(units) / COST_UNIT;
  if (value === 0) {
    return '¥0.00';
  }
  if (value < 0.005) {
    return '<¥0.01';
  }
  return `¥${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isBillingView(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof value.totalUnits === 'number' &&
    typeof value.totalTokens === 'number' &&
    Array.isArray(value.routes)
  );
}

function isSubagentRow(row) {
  return (
    Boolean(row) &&
    typeof row.id === 'string' &&
    typeof row.parentId === 'string' &&
    row.origin === 'subagent'
  );
}

function appendChildId(childrenByParent, parentId, childId) {
  let bucket = childrenByParent.get(parentId);
  if (bucket === undefined) {
    bucket = [];
    childrenByParent.set(parentId, bucket);
  }
  if (!bucket.includes(childId)) {
    bucket.push(childId);
  }
}

function indexSubagentRows(childrenByParent, byId) {
  if (!byId || typeof byId !== 'object') {
    return;
  }
  for (const row of Object.values(byId)) {
    if (isSubagentRow(row)) {
      appendChildId(childrenByParent, row.parentId, row.id);
    }
  }
}

function appendCatalogChildren(childrenByParent, rootId, catalog) {
  if (!Array.isArray(catalog)) {
    return;
  }
  for (const entry of catalog) {
    if (entry && typeof entry.id === 'string') {
      appendChildId(childrenByParent, rootId, entry.id);
    }
  }
}

function collectDescendantIds(rootId, childrenByParent) {
  const visited = new Set([rootId]);
  const result = [];
  const queue = [rootId];
  while (queue.length > 0) {
    const parentId = queue.shift();
    const children = childrenByParent.get(parentId) || [];
    for (const childId of children) {
      if (visited.has(childId)) {
        continue;
      }
      visited.add(childId);
      result.push(childId);
      queue.push(childId);
    }
  }
  return result;
}

/**
All descendant subagent Session ids of `rootId`, using Session-list rows and the parent's catalog.
@param {string} rootId - Session id whose descendants should be collected.
@param {object} byId - Session-list rows keyed by Session id.
@param {Array<object>} catalog - Subagent catalog entries attached to the root Session.
@returns {string[]} Descendant Session ids in breadth-first discovery order, without duplicates.
*/
export function collectSubagentIds(rootId, byId, catalog) {
  const childrenByParent = new Map();
  indexSubagentRows(childrenByParent, byId);
  appendCatalogChildren(childrenByParent, rootId, catalog);
  return collectDescendantIds(rootId, childrenByParent);
}

function ownValue(record, key) {
  if (record === null || (typeof record !== 'object' && typeof record !== 'function')) {
    return null;
  }
  return Object.hasOwn(record, key) ? Reflect.get(record, key) : null;
}

/**
Prefer the opened Session's live projections, then the list row's summary block.
@param {object | null | undefined} sessionsState - Sessions store state with opened projections and list rows.
@param {string} sessionId - Session id whose billing view should be resolved.
@returns {object | undefined} Live or summary billing view, or undefined when neither is valid.
*/
export function billingViewOf(sessionsState, sessionId) {
  const projections = ownValue(sessionsState, 'projectionsBySession');
  const opened = ownValue(ownValue(ownValue(projections, sessionId), 'values'), PROJECTION);
  if (isBillingView(opened)) {
    return opened;
  }
  const byId = ownValue(sessionsState, 'byId');
  const summary = ownValue(ownValue(ownValue(byId, sessionId), 'projectionValues'), PROJECTION);
  return isBillingView(summary) ? summary : undefined;
}

function emptyPeriod() {
  return {
    tokens: { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    units: { uncachedInput: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    totalUnits: 0,
    totalTokens: 0,
  };
}

function numericOrZero(value = 0) {
  return value;
}

function mergePeriod(target, source) {
  if (!source) {
    return;
  }
  target.totalUnits += numericOrZero(source.totalUnits);
  target.totalTokens += numericOrZero(source.totalTokens);
  target.tokens.uncachedInput += numericOrZero(source.tokens?.uncachedInput);
  target.tokens.cacheRead += numericOrZero(source.tokens?.cacheRead);
  target.tokens.cacheWrite += numericOrZero(source.tokens?.cacheWrite);
  target.tokens.output += numericOrZero(source.tokens?.output);
  target.units.uncachedInput += numericOrZero(source.bucketUnits?.uncachedInput);
  target.units.cacheRead += numericOrZero(source.bucketUnits?.cacheRead);
  target.units.cacheWrite += numericOrZero(source.bucketUnits?.cacheWrite);
  target.units.output += numericOrZero(source.bucketUnits?.output);
}

function mergeRoute(target, route) {
  target.totalUnits += numericOrZero(route.totalUnits);
  target.totalTokens += numericOrZero(route.totalTokens);
  mergePeriod(target.periods.off, route.periods?.off);
  mergePeriod(target.periods.peak, route.periods?.peak);
}

function createRouteTarget(route) {
  return {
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
}

/**
Sum route breakdowns from the main Session and its subagent Sessions by route.
@param {Array<object>} views - Billing views whose route breakdowns should be combined.
@returns {Array<object>} Combined route breakdowns in first-seen route order.
*/
export function combineRoutes(views) {
  const combined = new Map();
  for (const view of views) {
    for (const route of view.routes) {
      let target = combined.get(route.routeKey);
      if (target === undefined) {
        target = createRouteTarget(route);
        combined.set(route.routeKey, target);
      }
      mergeRoute(target, route);
    }
  }
  return combined.values().toArray();
}
