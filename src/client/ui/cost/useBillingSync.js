import { billingViewOf, isBillingView } from '../../model/billing.js';
import { useEffect, useRef } from '../../runtime.js';

async function refreshProjection(sessionsService, sessionId) {
  try {
    await sessionsService.refreshProjections(sessionId);
  } catch {
    // Best-effort refresh; keep the cached view when the request fails.
  }
}

function projectionIdsToRefresh({ sessionsState, sessionId, mainView, childIds }) {
  const ids = [];
  if (!isBillingView(mainView)) {
    ids.push(sessionId);
  }
  for (const childId of childIds) {
    if (billingViewOf(sessionsState, childId) === undefined) {
      ids.push(childId);
    }
  }
  return ids;
}

export function useProjectionRefresh({
  sessionsService,
  sessionId,
  mainView,
  childIds,
  sessionsState,
}) {
  // Sessions opened before this bundle existed keep the projection store
  // seeded from their old summary/baseline. Ask the Host for an exact
  // projection baseline once when our key is absent, for this Session and
  // for any subagent whose cost summary has not arrived yet.
  useEffect(() => {
    if (sessionsService === undefined || typeof sessionsService.refreshProjections !== 'function') {
      return;
    }
    const ids = projectionIdsToRefresh({ sessionsState, sessionId, mainView, childIds });
    for (const id of ids) {
      refreshProjection(sessionsService, id);
    }
  }, [sessionId, mainView, childIds, sessionsState, sessionsService]);
}

export function useBalanceRefresh(usageFingerprint, balanceRuntime) {
  // A settled model call changes the billing view. Ask the balance reader
  // to take a fresh account reading shortly afterwards so the titlebar
  // follows actual usage without waiting for the regular poll.
  const lastUsageFingerprint = useRef(null);
  useEffect(() => {
    const previous = lastUsageFingerprint.current;
    lastUsageFingerprint.current = usageFingerprint;
    if (previous !== null && previous !== usageFingerprint && balanceRuntime !== undefined) {
      balanceRuntime.refreshSoon();
    }
  }, [usageFingerprint, balanceRuntime]);
}
