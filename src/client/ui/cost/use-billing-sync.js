import { billingViewOf, isBillingView } from '../../model/billing.js';
import { useEffect, useRef } from '../../runtime.js';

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
    if (!isBillingView(mainView)) {
      void sessionsService.refreshProjections(sessionId).catch(() => {});
    }
    for (const childId of childIds) {
      if (billingViewOf(sessionsState, childId) === undefined) {
        void sessionsService.refreshProjections(childId).catch(() => {});
      }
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
