import { COST_UNITS_PER_YUAN } from '../shared/billing.js';

export { PROJECTION_KEY as PROJECTION } from '../shared/billing.js';

export const PLUGIN_ID = '@local/session-billing';
export const NS = 'sessionBilling';
/** Client display unit: cost units per yuan. Host amounts arrive as integer 1e-8 CNY units. */
export const COST_UNIT = COST_UNITS_PER_YUAN;

export const BALANCE_POLL_VISIBLE_MS = 4000;
export const BALANCE_POLL_HIDDEN_MS = 60000;
export const BALANCE_REFRESH_SOON_MS = 1500;
export const BALANCE_BACKOFF_MAX_MS = 60000;
