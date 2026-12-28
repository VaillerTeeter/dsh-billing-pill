import { isCount } from './state.js';

const ASSISTANT_MESSAGE = 'assistant/message';
const ASSISTANT_ATTEMPT = 'assistant/attempt';

/**
 * @typedef {import('./state.js').TokenBuckets} TokenBuckets
 */

/**
 * Convert provider usage into the four disjoint persisted token buckets.
 * @param {unknown} usage - Provider usage payload from a Session event.
 * @returns {TokenBuckets | null} Normalized buckets, or null when the usage is malformed.
 */
export function bucketsFromUsage(usage) {
  if (usage === null || typeof usage !== 'object') {
    return null;
  }
  if (!(isCount(usage.inputTokens) && isCount(usage.outputTokens))) {
    return null;
  }
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  if (!(isCount(cacheRead) && isCount(cacheWrite))) {
    return null;
  }
  return {
    uncachedInput: usage.inputTokens,
    cacheRead,
    cacheWrite,
    output: usage.outputTokens,
  };
}

/**
 * Find the last usage chunk in an assistant stream sample.
 * @param {unknown} stream - Candidate stream entries from the event payload.
 * @returns {unknown} Last truthy usage payload, or undefined when no usage chunk is present.
 */
function lastStreamUsage(stream) {
  const items = Array.isArray(stream) ? stream : [];
  const item = items.findLast((entry) => entry?.chunk?.type === 'usage' && entry.chunk.usage);
  return item?.chunk?.usage;
}

/**
 * Mirrors the tokenUsage projection: `assistant/message.usage` wins, then final stream sample.
 * @param {object} event - Committed Session event to inspect.
 * @returns {unknown} Recorded provider usage payload, or undefined when none is present.
 */
export function usageOf(event) {
  let sample;
  if (event.type === ASSISTANT_MESSAGE && event.data.usage !== undefined) {
    sample = event.data.usage;
  } else if (event.type === ASSISTANT_MESSAGE || event.type === ASSISTANT_ATTEMPT) {
    sample = lastStreamUsage(event.data.stream);
  }
  return sample;
}

/**
 * Build a `provider/model` route key when both parts are non-empty strings.
 * @param {unknown} provider - Candidate provider id from an event payload.
 * @param {unknown} model - Candidate model id from an event payload.
 * @returns {string | null} Combined route key, or null when either part is missing.
 */
export function routeKeyOf(provider, model) {
  return typeof provider === 'string' &&
    provider !== '' &&
    typeof model === 'string' &&
    model !== ''
    ? `${provider}/${model}`
    : null;
}

/**
 * Extract the route key recorded on an assistant message source.
 * @param {object} event - Committed Session event carrying assistant message data.
 * @returns {string | null} Message source route key, or null when unavailable.
 */
export function messageRouteKey(event) {
  const source = event.type === ASSISTANT_MESSAGE ? event.data.message?.source : undefined;
  return routeKeyOf(source?.provider, source?.model);
}
