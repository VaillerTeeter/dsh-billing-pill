import { isBucket, isCount } from './state.js';

/** Minimal runtime schemas (the registry only calls `.parse`). */
const bucketShape = value => isBucket(value);
export const stateSchema = {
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

export const viewSchema = {
  parse(value) {
    if (value === null || typeof value !== 'object' || value.version !== 1
      || !isCount(value.totalUnits) || !isCount(value.totalTokens) || !Array.isArray(value.routes)) {
      throw new TypeError('sessionBilling: invalid view');
    }
    return value;
  },
};
