/**
 * Register the projection on the plugin fiber. Awaiting registration inside an
 * async apply lets Cordis own the registration's disposal on unload/reload.
 * @param {any} ctx plugin context.
 */
import { billingProjection } from './projection/index.js';

export const inject = ['sessionProjections'];

export async function apply(ctx) {
  await ctx.sessionProjections.register(billingProjection);
}
