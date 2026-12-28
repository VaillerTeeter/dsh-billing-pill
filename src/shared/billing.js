/**
Projection identity and exact-money constants shared by Host and Client.
*/
export const PROJECTION_KEY = 'sessionBilling';
const COST_UNIT = 1e-8; // one cost unit is 1e-8 CNY
export const COST_UNITS_PER_YUAN = 1e8;
export const CURRENCY = 'CNY';
export const TIME_ZONE = 'Asia/Shanghai';
export const HOLIDAY_CALENDAR_THROUGH = 2027;

/**
The four disjoint persisted token buckets, in display order.
*/
export const BUCKET_KEYS = Object.freeze(['uncachedInput', 'cacheRead', 'cacheWrite', 'output']);

export const billingApi = Object.fromEntries([
  ['BUCKET_KEYS', BUCKET_KEYS],
  ['COST_UNIT', COST_UNIT],
  ['COST_UNITS_PER_YUAN', COST_UNITS_PER_YUAN],
  ['CURRENCY', CURRENCY],
  ['HOLIDAY_CALENDAR_THROUGH', HOLIDAY_CALENDAR_THROUGH],
  ['PROJECTION_KEY', PROJECTION_KEY],
  ['TIME_ZONE', TIME_ZONE],
]);
