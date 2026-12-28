import { PROJECTION_KEY as PROJECTION } from '../../../shared/billing.js';
import { collectSubagentIds } from '../../model/billing.js';
import { getReact, h, useMemo } from '../../runtime.js';
// CoinIcon is a plain element builder; alias it to call it as a render helper.
import { CoinIcon as coinIcon } from '../coinIcon.js';

import {
  collectChildViews,
  pillPresentation,
  summarizeViews,
  usageFingerprintOf,
} from './billingSummary.js';
import { CostDialog } from './costDialog.js';
import { useBillDialog } from './useBillDialog.js';
import { useBalanceRefresh, useProjectionRefresh } from './useBillingSync.js';

function pillAnchor({ rootRef, anchorName, open, panelId, aria, pillText, toggle }) {
  return h(
    'span',
    { ref: rootRef, style: { anchorName }, className: 'dsh-bill-anchor' },
    h(
      'button',
      {
        type: 'button',
        className: 'dsh-bill-pill',
        'data-composer-stat': 'cost',
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-controls': open ? panelId : undefined,
        'aria-label': aria,
        title: aria,
        onClick: toggle,
      },
      coinIcon(),
      h('span', { className: 'dsh-bill-label', 'data-bill-cost': '' }, pillText),
    ),
  );
}

function costDialogElement({
  anchorName,
  panelRef,
  panelId,
  summary,
  pendingCount,
  subagentCount,
  t,
}) {
  return h(CostDialog, {
    anchorName,
    panelRef,
    panelId,
    totalUnits: summary.totalUnits,
    unpricedTokens: summary.unpricedTokens,
    mainUnits: summary.mainUnits,
    subUnits: summary.subUnits,
    subagentCount,
    pendingCount,
    routes: summary.routes,
    calendarYear: summary.calendarYear,
    t,
  });
}

export function SessionCostPill({
  useProjection,
  useSessions,
  sessionId,
  sessionsService,
  balanceRuntime,
  t,
}) {
  const mainView = useProjection(PROJECTION);
  const catalog = useProjection('subagentCatalog');
  const sessionsState = useSessions((state) => state);
  const { open, toggle, rootRef, panelRef, anchorName, panelId } = useBillDialog();
  const byId = sessionsState?.byId;
  const childIds = useMemo(
    () => collectSubagentIds(sessionId, byId, Array.isArray(catalog) ? catalog : []),
    [sessionId, byId, catalog],
  );
  const { views: childViews, pendingCount } = collectChildViews(sessionsState, childIds);
  useProjectionRefresh({ sessionsService, sessionId, mainView, childIds, sessionsState });
  const usageFingerprint = usageFingerprintOf(mainView, sessionsState, childIds);
  useBalanceRefresh(usageFingerprint, balanceRuntime);
  const summary = summarizeViews({
    mainView,
    childViews,
    pendingCount,
    childCount: childIds.length,
  });
  if (summary === null) {
    return null;
  }
  const { pillText, aria } = pillPresentation({
    t,
    totalUnits: summary.totalUnits,
    unpricedTokens: summary.unpricedTokens,
    pendingCount,
  });
  return h(
    getReact().Fragment,
    null,
    pillAnchor({ rootRef, anchorName, open, panelId, aria, pillText, toggle }),
    open
      ? costDialogElement({
          anchorName,
          panelRef,
          panelId,
          summary,
          pendingCount,
          subagentCount: childIds.length,
          t,
        })
      : null,
  );
}
