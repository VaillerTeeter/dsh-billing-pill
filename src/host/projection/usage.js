import { isCount } from './state.js';

/** Provider usage → the four disjoint persisted buckets, or null when malformed. */
export function bucketsFromUsage(usage) {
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
export function usageOf(event) {
  if (event.type === 'assistant/message' && event.data.usage !== undefined) return event.data.usage;
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined;
  return lastStreamUsage(event.data.stream);
}

export function routeKeyOf(provider, model) {
  return typeof provider === 'string' && provider !== '' && typeof model === 'string' && model !== ''
    ? `${provider}/${model}`
    : null;
}

export function messageRouteKey(event) {
  const source = event.type === 'assistant/message' ? event.data.message?.source : undefined;
  return routeKeyOf(source?.provider, source?.model);
}
